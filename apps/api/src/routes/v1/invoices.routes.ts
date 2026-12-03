import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { InvoiceController } from "../../../../../src/modules/invoices/invoice.controller.js";

export async function invoiceRoutes(
  app: FastifyInstance,
  controller: InvoiceController,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  const preHandler = [requireAuth, requireTenant];
  app.get("/invoices", { preHandler }, controller.list);
  app.get("/invoices/:id", { preHandler }, controller.getById);
  app.patch("/invoices/:id", { preHandler }, controller.patch);
}
