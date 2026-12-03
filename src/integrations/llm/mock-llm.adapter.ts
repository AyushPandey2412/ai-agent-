import { EXTRACTION_PROMPT_VERSION } from "./extraction-prompt.js";
import type {
  LlmExtractionAdapter,
  LlmExtractionResponse,
} from "./llm.interface.js";

/**
 * Deterministic mock LLM adapter for local development and automated tests.
 */
export class MockLlmExtractionAdapter implements LlmExtractionAdapter {
  public readonly providerName = "mock";
  public readonly modelName = "mock-invoice-extractor-v1";
  private readonly overrideFn?: (ocrText: string) => Promise<string> | string;

  constructor(overrideFn?: (ocrText: string) => Promise<string> | string) {
    this.overrideFn = overrideFn;
  }

  async extractInvoice(ocrText: string): Promise<LlmExtractionResponse> {
    if (this.overrideFn) {
      const rawJsonText = await this.overrideFn(ocrText);
      return {
        provider: this.providerName,
        model: this.modelName,
        promptVersion: EXTRACTION_PROMPT_VERSION,
        rawJsonText,
        promptTokens: 120,
        completionTokens: 85,
      };
    }

    const invoiceNumberMatch = ocrText.match(/INV[-/]\d+/i);
    const gstinMatch = ocrText.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/);
    const missingFields: string[] = [];
    if (!invoiceNumberMatch) missingFields.push("invoice_number");

    const proposal = {
      vendor_name: "Sample Vendor Pvt Ltd",
      vendor_gstin: gstinMatch ? gstinMatch[0] : null,
      invoice_number: invoiceNumberMatch ? invoiceNumberMatch[0] : null,
      invoice_date: "2026-11-20",
      due_date: "2026-12-20",
      currency: "INR",
      items: [
        {
          description: "Software Services",
          quantity: "1",
          unit_price_minor: 1000000,
          taxable_amount_minor: 1000000,
          tax_rate_percent: "18",
        },
      ],
      subtotal_minor: 1000000,
      cgst_minor: 90000,
      sgst_minor: 90000,
      igst_minor: 0,
      total_minor: 1180000,
      source_evidence: {
        ...(invoiceNumberMatch ? { invoice_number: invoiceNumberMatch[0] } : {}),
        total: "11,800.00",
      },
      missing_fields: missingFields,
      confidence: missingFields.length === 0 ? 0.94 : 0.65,
    };

    return {
      provider: this.providerName,
      model: this.modelName,
      promptVersion: EXTRACTION_PROMPT_VERSION,
      rawJsonText: JSON.stringify(proposal),
      promptTokens: 150,
      completionTokens: 110,
    };
  }
}
