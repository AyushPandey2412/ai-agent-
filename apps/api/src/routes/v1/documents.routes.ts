import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { DocumentController } from "../../../../../src/modules/documents/document.controller.js";

export async function documentRoutes(
  app: FastifyInstance,
  controller: DocumentController,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  const preHandler = [requireAuth, requireTenant];
  app.post("/documents", { preHandler }, controller.upload);
  app.get("/documents", { preHandler }, controller.list);
  app.get("/documents/:id", { preHandler }, controller.getById);
}
