import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { ReportController } from "../../../../../src/modules/reports/report.controller.js";

export async function reportRoutes(
  app: FastifyInstance,
  controller: ReportController,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  const preHandler = [requireAuth, requireTenant];
  app.get("/reports/invoices.csv", { preHandler }, controller.exportInvoicesCsv);
}
