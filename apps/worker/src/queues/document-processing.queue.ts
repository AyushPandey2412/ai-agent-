import { Queue, type ConnectionOptions } from "bullmq";

export const DOCUMENT_PROCESSING_QUEUE = "document-processing";
export const DOCUMENT_PROCESSING_JOB_TYPE = "DOCUMENT_PROCESSING";
export const DEFAULT_MAX_JOB_ATTEMPTS = 3;

export interface DocumentProcessingJobPayload {
  documentId: string;
  organizationId: string;
}

export interface DocumentProcessingEnqueuer {
  enqueue(payload: DocumentProcessingJobPayload): Promise<void>;
}

/**
 * Transient error (e.g., network timeout, rate limit) that BullMQ should retry.
 */
export class RetryableJobError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "RetryableJobError";
    this.code = code;
  }
}

/**
 * Permanent error (e.g., missing document, invalid input) that must NOT be retried.
 */
export class TerminalJobError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "TerminalJobError";
    this.code = code;
  }
}

/**
 * Computes bounded exponential backoff with jitter:
 * base * 2^(attemptsMade - 1), capped at maxMs, with +/- 25% jitter.
 */
export function computeJitteredBackoffMs(
  attemptsMade: number,
  baseMs = 1000,
  maxMs = 30_000,
  randomFn: () => number = Math.random,
): number {
  const exponent = Math.max(0, attemptsMade - 1);
  const capped = Math.min(maxMs, baseMs * 2 ** exponent);
  const jitterRange = capped * 0.25;
  const jitter = (randomFn() * 2 - 1) * jitterRange;
  return Math.max(100, Math.round(capped + jitter));
}

export function buildDocumentJobId(documentId: string): string {
  return `doc_${documentId}`;
}

export function createDocumentProcessingQueue(
  connection: ConnectionOptions,
): Queue<DocumentProcessingJobPayload> {
  return new Queue<DocumentProcessingJobPayload>(DOCUMENT_PROCESSING_QUEUE, {
    connection,
    defaultJobOptions: {
      attempts: DEFAULT_MAX_JOB_ATTEMPTS,
      backoff: {
        type: "jittered-exponential",
      },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    },
  });
}

export function createBullMqEnqueuer(
  queue: Queue<DocumentProcessingJobPayload>,
): DocumentProcessingEnqueuer {
  return {
    async enqueue(payload: DocumentProcessingJobPayload): Promise<void> {
      await queue.add("process-document", payload, {
        jobId: buildDocumentJobId(payload.documentId),
      });
    },
  };
}
