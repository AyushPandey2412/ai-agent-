import { UnrecoverableError } from "bullmq";
import { WebhookDelivery } from "../../database/models/webhook-delivery.model.js";
import { WebhookEndpoint } from "../../database/models/webhook-endpoint.model.js";
import {
  decryptWebhookSecret,
  signWebhookPayload,
} from "./webhook-crypto.js";

export type WebhookFetchFn = typeof fetch;

export class WebhookDeliveryService {
  private readonly encryptionKey: string;
  private readonly fetchFn: WebhookFetchFn;

  constructor(encryptionKey: string, fetchFn: WebhookFetchFn = fetch) {
    this.encryptionKey = encryptionKey;
    this.fetchFn = fetchFn;
  }

  async deliver(
    deliveryId: string,
    attemptNumber: number,
    maxAttempts = 5,
  ): Promise<"DELIVERED" | "SKIPPED"> {
    const delivery = await WebhookDelivery.findOne({
      where: { id: deliveryId },
      include: [{ model: WebhookEndpoint, as: "endpoint" }],
    });

    if (!delivery) {
      throw new UnrecoverableError(`WebhookDelivery ${deliveryId} not found`);
    }

    if (delivery.status === "DELIVERED") {
      return "SKIPPED";
    }

    const endpoint = delivery.get("endpoint") as WebhookEndpoint | undefined;
    if (!endpoint || !endpoint.enabled) {
      await delivery.update({
        status: "FAILED",
        lastError: "Webhook endpoint disabled or missing",
      });
      throw new UnrecoverableError("Webhook endpoint disabled or missing");
    }

    const secret = decryptWebhookSecret(
      endpoint.secretEncrypted,
      this.encryptionKey,
    );
    const rawBody = JSON.stringify({
      event_id: delivery.eventId,
      event_type: delivery.eventType,
      data: delivery.payloadJson,
    });
    const timestampSeconds = Math.floor(Date.now() / 1000);
    const signature = signWebhookPayload(rawBody, secret, timestampSeconds);

    const nextAttempts = delivery.attempts + 1;

    let response: Response;
    try {
      response = await this.fetchFn(endpoint.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-ledgerai-delivery-id": delivery.id,
          "x-ledgerai-timestamp": String(timestampSeconds),
          "x-ledgerai-signature": signature,
        },
        body: rawBody,
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      const exhausted = attemptNumber >= maxAttempts;
      await delivery.update({
        attempts: nextAttempts,
        status: exhausted ? "FAILED" : "PENDING",
        lastError: msg,
      });
      throw err;
    }

    if (response.ok) {
      await delivery.update({
        attempts: nextAttempts,
        status: "DELIVERED",
        httpStatus: response.status,
        lastError: null,
        deliveredAt: new Date(),
      });
      return "DELIVERED";
    }

    const errorText = `HTTP ${response.status}`;
    const isRetryable = response.status === 429 || response.status >= 500;

    if (!isRetryable) {
      await delivery.update({
        attempts: nextAttempts,
        status: "FAILED",
        httpStatus: response.status,
        lastError: errorText,
      });
      throw new UnrecoverableError(`Terminal webhook HTTP status: ${response.status}`);
    }

    const exhausted = attemptNumber >= maxAttempts;
    await delivery.update({
      attempts: nextAttempts,
      status: exhausted ? "FAILED" : "PENDING",
      httpStatus: response.status,
      lastError: errorText,
    });
    throw new Error(`Retryable webhook failure: ${errorText}`);
  }
}
