import Fastify, { type FastifyInstance } from "fastify";
import type { Sequelize } from "sequelize";
import { registerAuthRoutes } from "../../../src/modules/auth/auth.routes.js";
import { registerInvoiceRoutes } from "../../../src/modules/invoices/invoice.routes.js";
import { registerOrganizationRoutes } from "../../../src/modules/organizations/organization.routes.js";
import { registerVendorRoutes } from "../../../src/modules/vendors/vendor.routes.js";
import { AppError } from "../../../src/shared/errors.js";
import { createRequireAuth, requireTenant } from "./plugins/auth.js";

export interface HealthDependencies {
  checkDatabase: () => Promise<void>;
  checkRedis: () => Promise<void>;
}

export interface BuildAppOptions {
  healthDeps: HealthDependencies;
  sequelize?: Sequelize;
  jwtSecret?: string;
  logger?: boolean;
}

/**
 * Builds the Fastify application instance with health and Phase 1 routes.
 */
export function buildApp(options: BuildAppOptions): FastifyInstance {
  const app = Fastify({
    logger: options.logger ?? true,
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        code: error.code,
        message: error.message,
        request_id: request.id,
        ...(error.fieldErrors ? { field_errors: error.fieldErrors } : {}),
      });
    }

    request.log.error(error, "Unhandled request error");
    return reply.status(500).send({
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred",
      request_id: request.id,
    });
  });

  app.get("/health", async (_request, reply) => {
    const [dbResult, redisResult] = await Promise.allSettled([
      options.healthDeps.checkDatabase(),
      options.healthDeps.checkRedis(),
    ]);

    const databaseStatus = dbResult.status === "fulfilled" ? "ok" : "error";
    const redisStatus = redisResult.status === "fulfilled" ? "ok" : "error";
    const isHealthy = databaseStatus === "ok" && redisStatus === "ok";

    return reply.status(isHealthy ? 200 : 503).send({
      status: isHealthy ? "ok" : "degraded",
      checks: {
        database: databaseStatus,
        redis: redisStatus,
      },
      timestamp: new Date().toISOString(),
    });
  });

  if (options.sequelize && options.jwtSecret) {
    const requireAuth = createRequireAuth(options.jwtSecret);
    void registerAuthRoutes(app, options.jwtSecret);
    void registerOrganizationRoutes(app, options.sequelize, requireAuth);
    void registerVendorRoutes(app, requireAuth, requireTenant);
    void registerInvoiceRoutes(app, requireAuth, requireTenant);
  }

  return app;
}
