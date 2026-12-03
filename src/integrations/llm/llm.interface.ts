export interface LlmExtractionResponse {
  provider: string;
  model: string;
  promptVersion: string;
  rawJsonText: string;
  promptTokens: number | null;
  completionTokens: number | null;
}

/**
 * Vendor-neutral LLM adapter for proposing structured invoice JSON from OCR text.
 */
export interface LlmExtractionAdapter {
  readonly providerName: string;
  readonly modelName: string;
  extractInvoice(ocrText: string): Promise<LlmExtractionResponse>;
}
