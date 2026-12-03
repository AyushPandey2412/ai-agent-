import { WebhookDelivery } from "../../database/models/webhook-delivery.model.js";
import { WebhookEndpoint } from "../../database/models/webhook-endpoint.model.js";
import {
  encryptWebhookSecret,
  generateWebhookSecret,
} from "./webhook-crypto.js";
import type {
  CreateWebhookEndpointInput,
  ListWebhookDeliveriesQuery,
} from "./webhook.types.js";

export class WebhookService {
  private readonly encryptionKey: string;

  constructor(encryptionKey: string) {
    this.encryptionKey = encryptionKey;
  }

  async createEndpoint(
    organizationId: string,
    input: CreateWebhookEndpointInput,
  ) {
    const plaintextSecret = generateWebhookSecret();
    const secretEncrypted = encryptWebhookSecret(
      plaintextSecret,
      this.encryptionKey,
    );

    const endpoint = await WebhookEndpoint.create({
      organizationId,
      url: input.url,
      secretEncrypted,
      enabled: true,
    });

    return {
      endpoint: {
        id: endpoint.id,
        url: endpoint.url,
        enabled: endpoint.enabled,
        createdAt: endpoint.createdAt,
      },
      signing_secret: plaintextSecret,
    };
  }

  async listEndpoints(organizationId: string) {
    return WebhookEndpoint.findAll({
      where: { organizationId },
      attributes: ["id", "url", "enabled", "createdAt", "updatedAt"],
      order: [["createdAt", "DESC"]],
    });
  }

  async listDeliveries(
    organizationId: string,
    query: ListWebhookDeliveriesQuery,
  ) {
    const { rows, count } = await WebhookDelivery.findAndCountAll({
      where: { organizationId },
      order: [["createdAt", "DESC"]],
      limit: query.limit,
      offset: query.offset,
    });

    return {
      deliveries: rows,
      pagination: { total: count, limit: query.limit, offset: query.offset },
    };
  }
}
