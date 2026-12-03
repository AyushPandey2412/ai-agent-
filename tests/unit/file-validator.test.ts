import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LocalStorageAdapter } from "../../src/integrations/storage/local-storage.adapter.js";
import {
  computeSha256,
  detectSupportedFileType,
  sanitizeOriginalFilename,
} from "../../src/modules/documents/file-validator.js";

describe("file-validator", () => {
  it("detects PDF, JPEG, and PNG magic bytes", () => {
    expect(detectSupportedFileType(Buffer.from("%PDF-1.7\n...")).mimeType).toBe(
      "application/pdf",
    );
    expect(detectSupportedFileType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])).mimeType).toBe(
      "image/jpeg",
    );
    expect(
      detectSupportedFileType(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      ).mimeType,
    ).toBe("image/png");
  });

  it("rejects spoofed or unsupported file signatures", () => {
    expect(() => detectSupportedFileType(Buffer.from("MZ\x90\x00not a pdf"))).toThrow(
      /Unsupported or invalid file signature/,
    );
  });

  it("computes deterministic SHA-256 checksums", () => {
    const buf = Buffer.from("%PDF-1.4 sample");
    expect(computeSha256(buf)).toHaveLength(64);
    expect(computeSha256(buf)).toBe(computeSha256(buf));
  });

  it("sanitizes original filenames against path traversal", () => {
    expect(sanitizeOriginalFilename("../../etc/passwd")).toBe("passwd");
    expect(sanitizeOriginalFilename("invoice #12 (final).pdf")).toBe(
      "invoice _12 _final_.pdf",
    );
  });
});

describe("LocalStorageAdapter", () => {
  it("stores, reads, and deletes objects safely while blocking path traversal", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "ledgerai-storage-"));
    const storage = new LocalStorageAdapter(tmpDir);

    try {
      await storage.putObject({
        key: "org-1/doc-1.pdf",
        data: Buffer.from("%PDF-1.7 test"),
        contentType: "application/pdf",
      });

      const content = await storage.getObject("org-1/doc-1.pdf");
      expect(content.toString("ascii")).toBe("%PDF-1.7 test");

      await expect(storage.putObject({
        key: "../escape.pdf",
        data: Buffer.from("bad"),
        contentType: "application/pdf",
      })).rejects.toThrow(/escapes base directory/);

      await storage.deleteObject("org-1/doc-1.pdf");
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
