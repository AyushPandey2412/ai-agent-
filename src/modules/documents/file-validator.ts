import { createHash } from "node:crypto";
import path from "node:path";
import { validationError } from "../../shared/errors.js";

export interface DetectedFileType {
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  extension: "pdf" | "jpg" | "png";
}

/**
 * Inspects file magic bytes instead of trusting Content-Type or filename extension.
 */
export function detectSupportedFileType(buffer: Buffer): DetectedFileType {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { mimeType: "application/pdf", extension: "pdf" };
  }

  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mimeType: "image/jpeg", extension: "jpg" };
  }

  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: "image/png", extension: "png" };
  }

  throw validationError(
    "Unsupported or invalid file signature. Allowed formats: PDF, JPEG, PNG",
  );
}

/**
 * Computes a lowercase SHA-256 hex digest for deduplication and integrity checks.
 */
export function computeSha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

/**
 * Sanitizes an uploaded filename for metadata storage only (never used for disk paths).
 */
export function sanitizeOriginalFilename(filename: string | undefined): string {
  const base = path.basename(filename ?? "upload");
  const cleaned = base.replace(/[^\w.\- ]+/g, "_").trim();
  return (cleaned || "upload").slice(0, 255);
}
