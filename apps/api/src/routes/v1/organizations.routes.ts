import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { OrganizationController } from "../../../../../src/modules/organizations/organization.controller.js";

export async function organizationRoutes(
  app: FastifyInstance,
  controller: OrganizationController,
  requireAuth: preHandlerHookHandler,
): Promise<void> {
  app.post("/organizations", { preHandler: [requireAuth] }, controller.create);
  app.get("/organizations", { preHandler: [requireAuth] }, controller.list);
}
