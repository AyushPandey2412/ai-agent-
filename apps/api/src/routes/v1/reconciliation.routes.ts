import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { ReconciliationController } from "../../../../../src/modules/reconciliation/reconciliation.controller.js";

export async function reconciliationRoutes(
  app: FastifyInstance,
  controller: ReconciliationController,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  const preHandler = [requireAuth, requireTenant];
  app.post("/reconciliations", { preHandler }, controller.startRun);
  app.get("/reconciliations/:id", { preHandler }, controller.getRunById);
  app.post("/reconciliation-matches/:id/confirm", { preHandler }, controller.confirmMatch);
  app.post("/reconciliation-matches/:id/reject", { preHandler }, controller.rejectMatch);
}
