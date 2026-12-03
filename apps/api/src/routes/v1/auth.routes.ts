import type { FastifyInstance } from "fastify";
import type { AuthController } from "../../../../../src/modules/auth/auth.controller.js";

export async function authRoutes(
  app: FastifyInstance,
  controller: AuthController,
): Promise<void> {
  app.post("/auth/register", controller.register);
  app.post("/auth/login", controller.login);
}
