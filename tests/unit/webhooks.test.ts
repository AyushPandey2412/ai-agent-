import { UnrecoverableError } from "bullmq";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebhookDelivery } from "../../src/database/models/webhook-delivery.model.js";
import {
  decryptWebhookSecret,
  encryptWebhookSecret,
  signWebhookPayload,
  verifyWebhookSignature,
} from "../../src/modules/webhooks/webhook-crypto.js";
import { WebhookDeliveryService } from "../../src/modules/webhooks/webhook-delivery.service.js";

const ENC_KEY = "test_secret_that_is_at_least_32_characters_long";

describe("webhook crypto", () => {
  it("encrypts and decrypts webhook secrets with AES-256-GCM", () => {
    const secret = "whsec_1234567890abcdef";
    const encrypted = encryptWebhookSecret(secret, ENC_KEY);
    expect(encrypted).not.toContain(secret);
    expect(decryptWebhookSecret(encrypted, ENC_KEY)).toBe(secret);
  });

  it("signs payloads and enforces HMAC + replay protection window", () => {
    const secret = "whsec_test";
    const rawBody = JSON.stringify({ event_type: "invoice.validated" });
    const now = 1_700_000_000;
    const header = signWebhookPayload(rawBody, secret, now);

    expect(verifyWebhookSignature(rawBody, header, secret, now + 10)).toBe(true);
    expect(verifyWebhookSignature(rawBody, header, secret, now + 600)).toBe(false);
    expect(verifyWebhookSignature('{"tampered":true}', header, secret, now + 10)).toBe(
      false,
    );
  });
});

describe("WebhookDeliveryService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("delivers signed webhook on 200 OK and marks DELIVERED", async () => {
    const deliveryUpdate = vi.fn().mockResolvedValue(undefined);
    const encrypted = encryptWebhookSecret("whsec_abc", ENC_KEY);

    vi.spyOn(WebhookDelivery, "findOne").mockResolvedValueOnce({
      id: "del-1",
      eventId: "evt-1",
      eventType: "invoice.validated",
      payloadJson: { invoice_id: "inv-1" },
      status: "PENDING",
      attempts: 0,
      get: () => ({
        url: "https://example.com/hook",
        enabled: true,
        secretEncrypted: encrypted,
      }),
      update: deliveryUpdate,
    } as unknown as WebhookDelivery);

    const mockFetch = vi.fn().mockResolvedValueOnce(new Response("ok", { status: 200 }));
    const service = new WebhookDeliveryService(ENC_KEY, mockFetch);

    const result = await service.deliver("del-1", 1, 5);
    expect(result).toBe("DELIVERED");
    expect(mockFetch).toHaveBeenCalledWith(
      "https://example.com/hook",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "x-ledgerai-delivery-id": "del-1",
          "x-ledgerai-signature": expect.stringMatching(/^t=\d+,v1=[0-9a-f]+$/),
        }),
      }),
    );
    expect(deliveryUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: "DELIVERED", httpStatus: 200 }),
    );
  });

  it("throws UnrecoverableError on terminal 400 response", async () => {
    const deliveryUpdate = vi.fn().mockResolvedValue(undefined);
    const encrypted = encryptWebhookSecret("whsec_abc", ENC_KEY);

    vi.spyOn(WebhookDelivery, "findOne").mockResolvedValueOnce({
      id: "del-2",
      eventId: "evt-2",
      eventType: "invoice.validated",
      payloadJson: { invoice_id: "inv-2" },
      status: "PENDING",
      attempts: 0,
      get: () => ({
        url: "https://example.com/hook",
        enabled: true,
        secretEncrypted: encrypted,
      }),
      update: deliveryUpdate,
    } as unknown as WebhookDelivery);

    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(new Response("bad request", { status: 400 }));
    const service = new WebhookDeliveryService(ENC_KEY, mockFetch);

    await expect(service.deliver("del-2", 1, 5)).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
    expect(deliveryUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: "FAILED", httpStatus: 400 }),
    );
  });
});
