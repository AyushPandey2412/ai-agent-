import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { ChatController } from "../../../../../src/modules/chat/chat.controller.js";

export async function chatRoutes(
  app: FastifyInstance,
  controller: ChatController,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  const preHandler = [requireAuth, requireTenant];
  app.post("/chat/ask", { preHandler }, controller.ask);
}
