import { Queue, type ConnectionOptions } from "bullmq";

export const RECONCILIATION_QUEUE = "reconciliation";

export interface ReconciliationJobPayload {
  runId: string;
  organizationId: string;
}

export interface ReconciliationEnqueuer {
  enqueue(payload: ReconciliationJobPayload): Promise<void>;
}

export function createReconciliationQueue(
  connection: ConnectionOptions,
): Queue<ReconciliationJobPayload> {
  return new Queue<ReconciliationJobPayload>(RECONCILIATION_QUEUE, {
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

export function createBullMqReconciliationEnqueuer(
  queue: Queue<ReconciliationJobPayload>,
): ReconciliationEnqueuer {
  return {
    async enqueue(payload: ReconciliationJobPayload): Promise<void> {
      await queue.add("run-reconciliation", payload, {
        jobId: `recon_${payload.runId}`,
      });
    },
  };
}
