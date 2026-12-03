import type { Sequelize } from "sequelize";
import { InvoiceChunk } from "../../database/models/invoice-chunk.model.js";
import { InvoiceItem } from "../../database/models/invoice-item.model.js";
import { Invoice } from "../../database/models/invoice.model.js";
import { Vendor } from "../../database/models/vendor.model.js";
import {
  type EmbeddingAdapter,
  toPgVectorLiteral,
} from "../../integrations/llm/embedding.adapter.js";
import { minorToDecimalString } from "../reports/report.service.js";

/**
 * Formats a validated invoice into deterministic text chunks for RAG indexing.
 */
export function buildInvoiceChunks(invoice: Invoice): string[] {
  const vendor = invoice.get("vendor") as Vendor | undefined;
  const items = (invoice.get("items") as InvoiceItem[] | undefined) ?? [];

  const summaryChunk = [
    `Invoice Number: ${invoice.invoiceNumber ?? "UNKNOWN"}`,
    `Vendor: ${vendor?.normalizedName ?? "UNKNOWN"} (GSTIN: ${vendor?.gstin ?? "N/A"})`,
    `Invoice Date: ${invoice.invoiceDate ?? "N/A"}, Due Date: ${invoice.dueDate ?? "N/A"}`,
    `Currency: ${invoice.currency}, Subtotal: ${minorToDecimalString(invoice.subtotalMinor)}, Total: ${minorToDecimalString(invoice.totalMinor)}`,
    `Status: ${invoice.status}`,
  ].join("\n");

  if (items.length === 0) {
    return [summaryChunk];
  }

  const itemLines = items.map(
    (item, idx) =>
      `Item ${idx + 1}: ${item.description} | Qty ${item.quantity} | Taxable ${minorToDecimalString(item.taxableMinor)} | Tax ${item.taxRate}% (${minorToDecimalString(item.taxMinor)}) | Total ${minorToDecimalString(item.lineTotalMinor)}`,
  );

  return [summaryChunk, itemLines.join("\n")];
}

export class RagIndexingService {
  private readonly sequelize: Sequelize;
  private readonly embedder: EmbeddingAdapter;

  constructor(sequelize: Sequelize, embedder: EmbeddingAdapter) {
    this.sequelize = sequelize;
    this.embedder = embedder;
  }

  /**
   * Indexes or re-indexes a validated invoice, retiring prior active chunks
   * so outdated facts are never retrieved.
   */
  async indexInvoice(
    invoiceId: string,
    organizationId: string,
    version = 1,
  ): Promise<number> {
    const invoice = await Invoice.findOne({
      where: { id: invoiceId, organizationId },
      include: [
        { model: Vendor, as: "vendor" },
        { model: InvoiceItem, as: "items" },
      ],
    });

    if (!invoice || invoice.status !== "VALIDATED") {
      return 0;
    }

    const chunks = buildInvoiceChunks(invoice);
    const embeddings = await Promise.all(
      chunks.map((text) => this.embedder.embed(text)),
    );

    await this.sequelize.transaction(async (transaction) => {
      await InvoiceChunk.update(
        { isActive: false },
        {
          where: { organizationId, invoiceId: invoice.id, isActive: true },
          transaction,
        },
      );

      for (let i = 0; i < chunks.length; i++) {
        await InvoiceChunk.create(
          {
            organizationId,
            invoiceId: invoice.id,
            chunkIndex: i,
            version,
            isActive: true,
            chunkText: chunks[i]!,
            embedding: toPgVectorLiteral(embeddings[i]!),
            metadata: {
              invoiceNumber: invoice.invoiceNumber,
              invoiceDate: invoice.invoiceDate,
              currency: invoice.currency,
            },
          },
          { transaction },
        );
      }
    });

    return chunks.length;
  }
}
