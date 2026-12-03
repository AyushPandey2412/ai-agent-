export interface OcrExtractInput {
  data: Buffer;
  mimeType: string;
}

export interface OcrExtractResult {
  provider: string;
  text: string;
  pageCount: number;
  method: "pdf-text" | "ocr-fallback";
}

/**
 * Vendor-neutral OCR / text extraction adapter interface.
 */
export interface OcrAdapter {
  readonly providerName: string;
  extractText(input: OcrExtractInput): Promise<OcrExtractResult>;
}
