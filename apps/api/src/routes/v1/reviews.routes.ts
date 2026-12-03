import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { ReviewController } from "../../../../../src/modules/reviews/review.controller.js";

export async function reviewRoutes(
  app: FastifyInstance,
  controller: ReviewController,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  const preHandler = [requireAuth, requireTenant];
  app.get("/reviews", { preHandler }, controller.list);
  app.post("/reviews/:id/approve", { preHandler }, controller.approve);
  app.post("/reviews/:id/reject", { preHandler }, controller.reject);
}
