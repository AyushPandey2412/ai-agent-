import { QueryTypes, type Sequelize } from "sequelize";
import {
  type EmbeddingAdapter,
  toPgVectorLiteral,
} from "../../integrations/llm/embedding.adapter.js";
import { minorToDecimalString } from "../reports/report.service.js";

export type QuestionCategory = "CALCULATION" | "LOOKUP";

export interface RagCitation {
  invoice_id: string;
  excerpt: string;
}

export interface RagAnswerResult {
  answer: string;
  category: QuestionCategory;
  citations: RagCitation[];
}

export const INSUFFICIENT_EVIDENCE_MESSAGE =
  "I couldn't find sufficient evidence";

/**
 * Classifies whether a question requires deterministic SQL aggregation
 * (totals, counts, sums) or semantic chunk retrieval.
 */
export function classifyQuestion(question: string): QuestionCategory {
  const q = question.toLowerCase();
  if (
    /\b(total|sum|how many|count|how much|average|amount)\b/.test(q)
  ) {
    return "CALCULATION";
  }
  return "LOOKUP";
}

export class RagQueryService {
  private readonly sequelize: Sequelize;
  private readonly embedder: EmbeddingAdapter;

  constructor(sequelize: Sequelize, embedder: EmbeddingAdapter) {
    this.sequelize = sequelize;
    this.embedder = embedder;
  }

  async ask(
    organizationId: string,
    question: string,
  ): Promise<RagAnswerResult> {
    const category = classifyQuestion(question);

    if (category === "CALCULATION") {
      const rows = await this.sequelize.query<{
        currency: string;
        invoice_count: string;
        total_sum_minor: string;
      }>(
        `
        SELECT currency,
               COUNT(*)::text AS invoice_count,
               COALESCE(SUM(total_minor), 0)::text AS total_sum_minor
        FROM invoices
        WHERE organization_id = :organizationId
          AND status = 'VALIDATED'
        GROUP BY currency
        ORDER BY currency ASC
        `,
        {
          replacements: { organizationId },
          type: QueryTypes.SELECT,
        },
      );

      if (rows.length === 0) {
        return {
          answer: INSUFFICIENT_EVIDENCE_MESSAGE,
          category,
          citations: [],
        };
      }

      const summary = rows
        .map(
          (r) =>
            `${r.invoice_count} validated invoice(s) totaling ${r.currency} ${minorToDecimalString(r.total_sum_minor)}`,
        )
        .join("; ");

      const sampleInvoices = await this.sequelize.query<{
        id: string;
        invoice_number: string | null;
        total_minor: string;
        currency: string;
      }>(
        `
        SELECT id, invoice_number, total_minor::text, currency
        FROM invoices
        WHERE organization_id = :organizationId
          AND status = 'VALIDATED'
        ORDER BY created_at DESC
        LIMIT 5
        `,
        {
          replacements: { organizationId },
          type: QueryTypes.SELECT,
        },
      );

      return {
        answer: `Based on validated invoices in your organization: ${summary}.`,
        category,
        citations: sampleInvoices.map((inv) => ({
          invoice_id: inv.id,
          excerpt: `Invoice ${inv.invoice_number ?? inv.id}: ${inv.currency} ${minorToDecimalString(inv.total_minor)}`,
        })),
      };
    }

    // Semantic lookup via pgvector — tenant filter enforced in SQL WHERE clause
    const queryVector = await this.embedder.embed(question);
    const vectorLiteral = toPgVectorLiteral(queryVector);

    const chunks = await this.sequelize.query<{
      invoice_id: string;
      chunk_text: string;
      distance: number;
    }>(
      `
      SELECT invoice_id,
             chunk_text,
             (embedding <=> :vectorLiteral::vector) AS distance
      FROM invoice_chunks
      WHERE organization_id = :organizationId
        AND is_active = TRUE
      ORDER BY embedding <=> :vectorLiteral::vector ASC
      LIMIT 3
      `,
      {
        replacements: { organizationId, vectorLiteral },
        type: QueryTypes.SELECT,
      },
    );

    if (chunks.length === 0) {
      return {
        answer: INSUFFICIENT_EVIDENCE_MESSAGE,
        category,
        citations: [],
      };
    }

    const citations: RagCitation[] = chunks.map((c) => ({
      invoice_id: c.invoice_id,
      excerpt: c.chunk_text.slice(0, 200),
    }));

    const answerLines = chunks.map(
      (c, idx) => `[Source ${idx + 1} - Invoice ${c.invoice_id}]: ${c.chunk_text.split("\n")[0]}`,
    );

    return {
      answer: `Matching validated invoice records:\n${answerLines.join("\n")}`,
      category,
      citations,
    };
  }
}
