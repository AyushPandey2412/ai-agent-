import { UnrecoverableError } from "bullmq";
import { DocumentJob } from "../../../../src/database/models/document-job.model.js";
import { Document } from "../../../../src/database/models/document.model.js";
import {
  DEFAULT_MAX_JOB_ATTEMPTS,
  DOCUMENT_PROCESSING_JOB_TYPE,
  RetryableJobError,
  TerminalJobError,
  type DocumentProcessingJobPayload,
} from "../queues/document-processing.queue.js";

export interface ProcessDocumentContext {
  payload: DocumentProcessingJobPayload;
  attemptNumber: number;
  maxAttempts?: number;
  runStep?: (document: Document) => Promise<void>;
}

export interface ProcessDocumentResult {
  outcome: "COMPLETED" | "SKIPPED_ALREADY_COMPLETED";
  documentId: string;
}

/**
 * Idempotent document-processing job handler.
 * Enforces state checks in PostgreSQL rather than relying on BullMQ jobId alone.
 */
export async function processDocumentJob(
  ctx: ProcessDocumentContext,
): Promise<ProcessDocumentResult> {
  const { documentId, organizationId } = ctx.payload;
  const maxAttempts = ctx.maxAttempts ?? DEFAULT_MAX_JOB_ATTEMPTS;

  const document = await Document.findOne({
    where: { id: documentId, organizationId },
  });

  if (!document) {
    throw new UnrecoverableError(
      `Document ${documentId} not found for organization ${organizationId}`,
    );
  }

  const [jobRecord] = await DocumentJob.findOrCreate({
    where: {
      documentId: document.id,
      jobType: DOCUMENT_PROCESSING_JOB_TYPE,
    },
    defaults: {
      documentId: document.id,
      jobType: DOCUMENT_PROCESSING_JOB_TYPE,
      status: "PENDING",
      attemptCount: 0,
    },
  });

  if (jobRecord.status === "COMPLETED") {
    return {
      outcome: "SKIPPED_ALREADY_COMPLETED",
      documentId: document.id,
    };
  }

  await jobRecord.update({
    status: "PROCESSING",
    attemptCount: jobRecord.attemptCount + 1,
    startedAt: jobRecord.startedAt ?? new Date(),
    errorCode: null,
    errorMessage: null,
  });

  try {
    if (ctx.runStep) {
      await ctx.runStep(document);
    }

    await jobRecord.update({
      status: "COMPLETED",
      finishedAt: new Date(),
    });

    return {
      outcome: "COMPLETED",
      documentId: document.id,
    };
  } catch (err) {
    if (err instanceof TerminalJobError) {
      await jobRecord.update({
        status: "FAILED",
        errorCode: err.code,
        errorMessage: err.message,
        finishedAt: new Date(),
      });
      await document.update({
        status: "FAILED",
        errorCode: err.code,
      });
      throw new UnrecoverableError(err.message);
    }

    const errorCode =
      err instanceof RetryableJobError ? err.code : "UNEXPECTED_WORKER_ERROR";
    const errorMessage = err instanceof Error ? err.message : "Unknown error";
    const isExhausted = ctx.attemptNumber >= maxAttempts;

    await jobRecord.update({
      status: isExhausted ? "FAILED" : "PENDING",
      errorCode,
      errorMessage,
      ...(isExhausted ? { finishedAt: new Date() } : {}),
    });

    if (isExhausted) {
      await document.update({
        status: "FAILED",
        errorCode,
      });
    }

    throw err;
  }
}
