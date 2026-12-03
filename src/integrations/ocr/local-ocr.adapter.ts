import { createRequire } from "node:module";
import type {
  OcrAdapter,
  OcrExtractInput,
  OcrExtractResult,
} from "./ocr.interface.js";

const require = createRequire(import.meta.url);
type PdfParseFn = (dataBuffer: Buffer) => Promise<{ text: string; numpages: number }>;

/**
 * Local OCR adapter:
 * - Extracts embedded text from searchable PDFs using pdf-parse.
 * - Provides an optional image/scanned fallback hook for local dev & tests.
 */
export class LocalOcrAdapter implements OcrAdapter {
  public readonly providerName = "local";
  private readonly imageFallback?: (input: OcrExtractInput) => Promise<string>;

  constructor(options?: { imageFallback?: (input: OcrExtractInput) => Promise<string> }) {
    this.imageFallback = options?.imageFallback;
  }

  async extractText(input: OcrExtractInput): Promise<OcrExtractResult> {
    if (input.mimeType === "application/pdf") {
      // Load lib/pdf-parse.js directly to avoid pdf-parse's root test-file side effect.
      const pdfParse = require("pdf-parse/lib/pdf-parse.js") as PdfParseFn;
      const parsed = await pdfParse(input.data);
      const trimmed = parsed.text.trim();

      if (trimmed.length > 0) {
        return {
          provider: this.providerName,
          text: trimmed,
          pageCount: parsed.numpages || 1,
          method: "pdf-text",
        };
      }
    }

    if (this.imageFallback) {
      const text = (await this.imageFallback(input)).trim();
      return {
        provider: this.providerName,
        text,
        pageCount: 1,
        method: "ocr-fallback",
      };
    }

    return {
      provider: this.providerName,
      text: "",
      pageCount: 1,
      method: "ocr-fallback",
    };
  }
}
