import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { BankImportController } from "../../../../../src/modules/bank-transactions/bank-import.controller.js";

export async function bankImportRoutes(
  app: FastifyInstance,
  controller: BankImportController,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  const preHandler = [requireAuth, requireTenant];
  app.post("/bank-imports", { preHandler }, controller.importCsv);
  app.get("/bank-imports/:id", { preHandler }, controller.getById);
}
