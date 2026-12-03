import { UnrecoverableError } from "bullmq";
import { afterEach, describe, expect, it, vi } from "vitest";
import { processDocumentJob } from "../../apps/worker/src/processors/document-processing.processor.js";
import {
  buildDocumentJobId,
  computeJitteredBackoffMs,
  RetryableJobError,
  TerminalJobError,
} from "../../apps/worker/src/queues/document-processing.queue.js";
import { DocumentJob } from "../../src/database/models/document-job.model.js";
import { Document } from "../../src/database/models/document.model.js";

const DOC_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const ORG_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("worker backoff and job IDs", () => {
  it("builds deterministic BullMQ job IDs without colons", () => {
    expect(buildDocumentJobId(DOC_ID)).toBe(`doc_${DOC_ID}`);
    expect(buildDocumentJobId(DOC_ID)).not.toContain(":");
  });

  it("computes bounded exponential backoff with jitter", () => {
    const min1 = computeJitteredBackoffMs(1, 1000, 30_000, () => 0);
    const max1 = computeJitteredBackoffMs(1, 1000, 30_000, () => 1);
    expect(min1).toBe(750);
    expect(max1).toBe(1250);

    const capped = computeJitteredBackoffMs(10, 1000, 30_000, () => 0.5);
    expect(capped).toBe(30_000);
  });
});

describe("processDocumentJob", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("skips duplicate execution when job is already COMPLETED in PostgreSQL", async () => {
    vi.spyOn(Document, "findOne").mockResolvedValueOnce({
      id: DOC_ID,
      organizationId: ORG_ID,
    } as Document);
    vi.spyOn(DocumentJob, "findOrCreate").mockResolvedValueOnce([
      {
        id: "job-1",
        status: "COMPLETED",
        attemptCount: 1,
      } as DocumentJob,
      false,
    ]);

    const runStep = vi.fn();
    const result = await processDocumentJob({
      payload: { documentId: DOC_ID, organizationId: ORG_ID },
      attemptNumber: 1,
      runStep,
    });

    expect(result.outcome).toBe("SKIPPED_ALREADY_COMPLETED");
    expect(runStep).not.toHaveBeenCalled();
  });

  it("wraps TerminalJobError into UnrecoverableError and marks job FAILED immediately", async () => {
    const docUpdate = vi.fn().mockResolvedValue(undefined);
    const jobUpdate = vi.fn().mockResolvedValue(undefined);

    vi.spyOn(Document, "findOne").mockResolvedValueOnce({
      id: DOC_ID,
      organizationId: ORG_ID,
      update: docUpdate,
    } as unknown as Document);
    vi.spyOn(DocumentJob, "findOrCreate").mockResolvedValueOnce([
      {
        id: "job-1",
        status: "PENDING",
        attemptCount: 0,
        startedAt: null,
        update: jobUpdate,
      } as unknown as DocumentJob,
      false,
    ]);

    await expect(
      processDocumentJob({
        payload: { documentId: DOC_ID, organizationId: ORG_ID },
        attemptNumber: 1,
        maxAttempts: 3,
        runStep: async () => {
          throw new TerminalJobError("CORRUPT_PDF", "PDF header is corrupt");
        },
      }),
    ).rejects.toBeInstanceOf(UnrecoverableError);

    expect(jobUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: "FAILED",
        errorCode: "CORRUPT_PDF",
      }),
    );
    expect(docUpdate).toHaveBeenCalledWith({
      status: "FAILED",
      errorCode: "CORRUPT_PDF",
    });
  });

  it("rethrows RetryableJobError without marking FAILED before maxAttempts", async () => {
    const docUpdate = vi.fn().mockResolvedValue(undefined);
    const jobUpdate = vi.fn().mockResolvedValue(undefined);

    vi.spyOn(Document, "findOne").mockResolvedValueOnce({
      id: DOC_ID,
      organizationId: ORG_ID,
      update: docUpdate,
    } as unknown as Document);
    vi.spyOn(DocumentJob, "findOrCreate").mockResolvedValueOnce([
      {
        id: "job-1",
        status: "PENDING",
        attemptCount: 0,
        startedAt: null,
        update: jobUpdate,
      } as unknown as DocumentJob,
      false,
    ]);

    await expect(
      processDocumentJob({
        payload: { documentId: DOC_ID, organizationId: ORG_ID },
        attemptNumber: 1,
        maxAttempts: 3,
        runStep: async () => {
          throw new RetryableJobError("PROVIDER_TIMEOUT", "Timed out");
        },
      }),
    ).rejects.toBeInstanceOf(RetryableJobError);

    expect(jobUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: "PENDING",
        errorCode: "PROVIDER_TIMEOUT",
      }),
    );
    expect(docUpdate).not.toHaveBeenCalled();
  });
});
