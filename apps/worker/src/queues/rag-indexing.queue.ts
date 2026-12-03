import { Queue, type ConnectionOptions } from "bullmq";

export const RAG_INDEXING_QUEUE = "rag-indexing";

export interface RagIndexingJobPayload {
  invoiceId: string;
  organizationId: string;
  version: number;
}

export function createRagIndexingQueue(
  connection: ConnectionOptions,
): Queue<RagIndexingJobPayload> {
  return new Queue<RagIndexingJobPayload>(RAG_INDEXING_QUEUE, {
    connection,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 1000,
      },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    },
  });
}
