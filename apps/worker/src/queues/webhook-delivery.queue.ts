import { Queue, type ConnectionOptions } from "bullmq";

export const WEBHOOK_DELIVERY_QUEUE = "webhook-delivery";
export const DEFAULT_WEBHOOK_MAX_ATTEMPTS = 5;

export interface WebhookDeliveryJobPayload {
  deliveryId: string;
}

export function createWebhookDeliveryQueue(
  connection: ConnectionOptions,
): Queue<WebhookDeliveryJobPayload> {
  return new Queue<WebhookDeliveryJobPayload>(WEBHOOK_DELIVERY_QUEUE, {
    connection,
    defaultJobOptions: {
      attempts: DEFAULT_WEBHOOK_MAX_ATTEMPTS,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
      removeOnComplete: 1000,
      removeOnFail: 5000,
    },
  });
}
