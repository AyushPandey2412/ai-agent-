import { TerminalJobError } from "../../../apps/worker/src/queues/document-processing.queue.js";
import { DocumentExtraction } from "../../database/models/document-extraction.model.js";
import type { Document } from "../../database/models/document.model.js";
import type { LlmExtractionAdapter } from "../../integrations/llm/llm.interface.js";
import type { OcrAdapter } from "../../integrations/ocr/ocr.interface.js";
import type { StorageAdapter } from "../../integrations/storage/storage.interface.js";
import {
  parseAndValidateExtraction,
  type ExtractedInvoiceProposal,
} from "./extraction.schema.js";

export interface ExtractionServiceDeps {
  storage: StorageAdapter;
  ocr: OcrAdapter;
  llm: LlmExtractionAdapter;
}

export class ExtractionService {
  private readonly storage: StorageAdapter;
  private readonly ocr: OcrAdapter;
  private readonly llm: LlmExtractionAdapter;

  constructor(deps: ExtractionServiceDeps) {
    this.storage = deps.storage;
    this.ocr = deps.ocr;
    this.llm = deps.llm;
  }

  async extractDocument(document: Document): Promise<ExtractedInvoiceProposal> {
    await document.update({ status: "EXTRACTING_TEXT" });

    const fileBytes = await this.storage.getObject(document.storageKey);
    const ocrResult = await this.ocr.extractText({
      data: fileBytes,
      mimeType: document.mimeType,
    });

    if (!ocrResult.text.trim()) {
      throw new TerminalJobError(
        "EMPTY_EXTRACTION_TEXT",
        "No readable text found in document",
      );
    }

    await document.update({ status: "STRUCTURING" });

    const startedAt = Date.now();
    const llmResponse = await this.llm.extractInvoice(ocrResult.text);
    const latencyMs = Date.now() - startedAt;

    let proposal: ExtractedInvoiceProposal;
    try {
      proposal = parseAndValidateExtraction(llmResponse.rawJsonText);
    } catch {
      await DocumentExtraction.create({
        organizationId: document.organizationId,
        documentId: document.id,
        ocrProvider: ocrResult.provider,
        llmProvider: llmResponse.provider,
        model: llmResponse.model,
        promptVersion: llmResponse.promptVersion,
        proposedJson: null,
        promptTokens: llmResponse.promptTokens,
        completionTokens: llmResponse.completionTokens,
        latencyMs,
        outcome: "SCHEMA_ERROR",
        errorCode: "INVALID_LLM_JSON",
      });

      throw new TerminalJobError(
        "INVALID_LLM_JSON",
        "LLM output failed strict Zod schema validation",
      );
    }

    await DocumentExtraction.create({
      organizationId: document.organizationId,
      documentId: document.id,
      ocrProvider: ocrResult.provider,
      llmProvider: llmResponse.provider,
      model: llmResponse.model,
      promptVersion: llmResponse.promptVersion,
      proposedJson: proposal as unknown as Record<string, unknown>,
      promptTokens: llmResponse.promptTokens,
      completionTokens: llmResponse.completionTokens,
      latencyMs,
      outcome: "SUCCESS",
    });

    await document.update({ status: "VALIDATING" });

    return proposal;
  }
}
