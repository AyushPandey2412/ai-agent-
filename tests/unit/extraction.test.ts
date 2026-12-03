import { afterEach, describe, expect, it, vi } from "vitest";
import { TerminalJobError } from "../../apps/worker/src/queues/document-processing.queue.js";
import { DocumentExtraction } from "../../src/database/models/document-extraction.model.js";
import type { Document } from "../../src/database/models/document.model.js";
import { buildExtractionUserPrompt } from "../../src/integrations/llm/extraction-prompt.js";
import { MockLlmExtractionAdapter } from "../../src/integrations/llm/mock-llm.adapter.js";
import type { OcrAdapter } from "../../src/integrations/ocr/ocr.interface.js";
import type { StorageAdapter } from "../../src/integrations/storage/storage.interface.js";
import { parseAndValidateExtraction } from "../../src/modules/extraction/extraction.schema.js";
import { ExtractionService } from "../../src/modules/extraction/extraction.service.js";
import sampleFixtures from "../fixtures/sample-invoices.json" with { type: "json" };

describe("extractedInvoiceSchema", () => {
  it("validates a well-formed extraction proposal", () => {
    const valid = parseAndValidateExtraction(
      JSON.stringify({
        vendor_name: "ABC Technologies",
        vendor_gstin: "27ABCDE1234F1Z5",
        invoice_number: "INV-1001",
        invoice_date: "2026-11-20",
        currency: "INR",
        items: [
          {
            description: "Laptop",
            quantity: "1",
            unit_price_minor: 5000000,
            taxable_amount_minor: 5000000,
            tax_rate_percent: "18",
          },
        ],
        subtotal_minor: 5000000,
        cgst_minor: 450000,
        sgst_minor: 450000,
        igst_minor: 0,
        total_minor: 5900000,
        source_evidence: { invoice_number: "INV-1001" },
        missing_fields: [],
        confidence: 0.94,
      }),
    );

    expect(valid.total_minor).toBe(5900000);
    expect(valid.due_date).toBeNull();
  });

  it("rejects unexpected extra fields and non-integer minor amounts", () => {
    expect(() =>
      parseAndValidateExtraction(
        JSON.stringify({
          vendor_name: "ABC",
          vendor_gstin: null,
          invoice_number: null,
          invoice_date: null,
          currency: "INR",
          items: [],
          subtotal_minor: 100.5,
          cgst_minor: 0,
          sgst_minor: 0,
          igst_minor: 0,
          total_minor: 100,
          source_evidence: {},
          missing_fields: [],
          confidence: 0.5,
          unexpected_field: "hacked",
        }),
      ),
    ).toThrow();
  });

  it("wraps untrusted OCR text in isolation tags for prompt-injection defense", () => {
    const prompt = buildExtractionUserPrompt(sampleFixtures[1]!.ocrText);
    expect(prompt).toContain("<UNTRUSTED_DOCUMENT_TEXT>");
    expect(prompt).toContain("</UNTRUSTED_DOCUMENT_TEXT>");
  });
});

describe("ExtractionService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("extracts text, validates proposal, persists metrics, and updates status to VALIDATING", async () => {
    const docUpdate = vi.fn().mockResolvedValue(undefined);
    const createExtraction = vi
      .spyOn(DocumentExtraction, "create")
      .mockResolvedValueOnce({} as DocumentExtraction);

    const mockDoc = {
      id: "doc-1",
      organizationId: "org-1",
      storageKey: "org-1/doc-1.pdf",
      mimeType: "application/pdf",
      update: docUpdate,
    } as unknown as Document;

    const storage: StorageAdapter = {
      putObject: vi.fn(),
      getObject: vi.fn().mockResolvedValue(Buffer.from("%PDF-1.7")),
      deleteObject: vi.fn(),
    };
    const ocr: OcrAdapter = {
      providerName: "local",
      extractText: vi.fn().mockResolvedValue({
        provider: "local",
        text: sampleFixtures[0]!.ocrText,
        pageCount: 1,
        method: "pdf-text",
      }),
    };
    const llm = new MockLlmExtractionAdapter();

    const service = new ExtractionService({ storage, ocr, llm });
    const result = await service.extractDocument(mockDoc);

    expect(result.invoice_number).toBe("INV-1001");
    expect(docUpdate).toHaveBeenNthCalledWith(1, { status: "EXTRACTING_TEXT" });
    expect(docUpdate).toHaveBeenNthCalledWith(2, { status: "STRUCTURING" });
    expect(docUpdate).toHaveBeenNthCalledWith(3, { status: "VALIDATING" });
    expect(createExtraction).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "SUCCESS",
        ocrProvider: "local",
        llmProvider: "mock",
      }),
    );
  });

  it("logs SCHEMA_ERROR and throws TerminalJobError when LLM returns invalid JSON", async () => {
    const docUpdate = vi.fn().mockResolvedValue(undefined);
    const createExtraction = vi
      .spyOn(DocumentExtraction, "create")
      .mockResolvedValueOnce({} as DocumentExtraction);

    const mockDoc = {
      id: "doc-2",
      organizationId: "org-1",
      storageKey: "org-1/doc-2.pdf",
      mimeType: "application/pdf",
      update: docUpdate,
    } as unknown as Document;

    const storage: StorageAdapter = {
      putObject: vi.fn(),
      getObject: vi.fn().mockResolvedValue(Buffer.from("%PDF-1.7")),
      deleteObject: vi.fn(),
    };
    const ocr: OcrAdapter = {
      providerName: "local",
      extractText: vi.fn().mockResolvedValue({
        provider: "local",
        text: "Some invoice text",
        pageCount: 1,
        method: "pdf-text",
      }),
    };
    const llm = new MockLlmExtractionAdapter(() => "{invalid json");

    const service = new ExtractionService({ storage, ocr, llm });

    await expect(service.extractDocument(mockDoc)).rejects.toBeInstanceOf(
      TerminalJobError,
    );
    expect(createExtraction).toHaveBeenCalledWith(
      expect.objectContaining({
        outcome: "SCHEMA_ERROR",
        errorCode: "INVALID_LLM_JSON",
      }),
    );
  });
});
