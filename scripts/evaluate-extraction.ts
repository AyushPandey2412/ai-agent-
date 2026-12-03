import { readFile } from "node:fs/promises";
import path from "node:path";
import { MockLlmExtractionAdapter } from "../src/integrations/llm/mock-llm.adapter.js";
import { parseAndValidateExtraction } from "../src/modules/extraction/extraction.schema.js";
import { validateExtractedInvoice } from "../src/modules/validation/invoice-validator.js";

interface InvoiceFixture {
  id: string;
  category: string;
  ocrText: string;
  expected: {
    vendor_gstin: string | null;
    invoice_number: string | null;
    currency: string | null;
    total_minor: number | null;
  };
}

async function runEvaluation(): Promise<void> {
  const fixturePath = path.resolve("tests/fixtures/sample-invoices.json");
  const raw = await readFile(fixturePath, "utf8");
  const fixtures = JSON.parse(raw) as InvoiceFixture[];

  const llm = new MockLlmExtractionAdapter();

  let invoiceNumberMatches = 0;
  let gstinMatches = 0;
  let currencyMatches = 0;
  let totalErrors = 0;
  let routedToReview = 0;
  let totalLatencyMs = 0;

  for (const fixture of fixtures) {
    const start = Date.now();
    const response = await llm.extractInvoice(fixture.ocrText);
    totalLatencyMs += Date.now() - start;

    const proposal = parseAndValidateExtraction(response.rawJsonText);
    const validation = validateExtractedInvoice(proposal, {
      referenceDate: new Date("2026-12-01T00:00:00Z"),
    });

    if (proposal.invoice_number === fixture.expected.invoice_number) {
      invoiceNumberMatches++;
    }
    if (proposal.vendor_gstin === fixture.expected.vendor_gstin) {
      gstinMatches++;
    }
    if (proposal.currency === fixture.expected.currency) {
      currencyMatches++;
    }
    if (proposal.total_minor !== fixture.expected.total_minor) {
      totalErrors++;
    }
    if (!validation.isValid) {
      routedToReview++;
    }
  }

  const total = fixtures.length;
  console.info(
    JSON.stringify(
      {
        sample_size: total,
        provider: llm.providerName,
        model: llm.modelName,
        metrics: {
          invoice_number_exact_match_rate: Number(
            (invoiceNumberMatches / total).toFixed(3),
          ),
          gstin_exact_match_rate: Number((gstinMatches / total).toFixed(3)),
          currency_exact_match_rate: Number((currencyMatches / total).toFixed(3)),
          total_amount_error_rate: Number((totalErrors / total).toFixed(3)),
          routed_to_human_review_rate: Number((routedToReview / total).toFixed(3)),
          avg_latency_ms: Number((totalLatencyMs / total).toFixed(2)),
        },
      },
      null,
      2,
    ),
  );
}

runEvaluation().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});
