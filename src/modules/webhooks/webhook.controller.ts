import type { FastifyReply, FastifyRequest } from "fastify";
import { parseWithSchema } from "../../shared/validation.js";
import {
  createWebhookEndpointSchema,
  listDeliveriesQuerySchema,
} from "./webhook.schema.js";
import type { WebhookService } from "./webhook.service.js";

export class WebhookController {
  private readonly service: WebhookService;

  constructor(service: WebhookService) {
    this.service = service;
  }

  createEndpoint = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseWithSchema(createWebhookEndpointSchema, request.body);
    const result = await this.service.createEndpoint(
      request.tenant!.organizationId,
      input,
    );
    return reply.status(201).send(result);
  };

  listEndpoints = async (request: FastifyRequest) => {
    const endpoints = await this.service.listEndpoints(
      request.tenant!.organizationId,
    );
    return { endpoints };
  };

  listDeliveries = async (request: FastifyRequest) => {
    const query = parseWithSchema(listDeliveriesQuerySchema, request.query);
    return this.service.listDeliveries(request.tenant!.organizationId, query);
  };
}
