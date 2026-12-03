import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { WebhookController } from "../../../../../src/modules/webhooks/webhook.controller.js";

export async function webhookRoutes(
  app: FastifyInstance,
  controller: WebhookController,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  const preHandler = [requireAuth, requireTenant];
  app.post("/webhooks/endpoints", { preHandler }, controller.createEndpoint);
  app.get("/webhooks/endpoints", { preHandler }, controller.listEndpoints);
  app.get("/webhooks/deliveries", { preHandler }, controller.listDeliveries);
}
