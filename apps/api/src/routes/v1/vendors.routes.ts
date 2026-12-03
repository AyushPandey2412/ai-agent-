import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { VendorController } from "../../../../../src/modules/vendors/vendor.controller.js";

export async function vendorRoutes(
  app: FastifyInstance,
  controller: VendorController,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  const preHandler = [requireAuth, requireTenant];
  app.post("/vendors", { preHandler }, controller.create);
  app.get("/vendors", { preHandler }, controller.list);
  app.get("/vendors/:id", { preHandler }, controller.getById);
}
