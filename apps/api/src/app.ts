import multipart from "@fastify/multipart";
import Fastify, { type FastifyInstance } from "fastify";
import type { Sequelize } from "sequelize";
import type { EmbeddingAdapter } from "../../../src/integrations/llm/embedding.adapter.js";
import type { StorageAdapter } from "../../../src/integrations/storage/storage.interface.js";
import { AppError } from "../../../src/shared/errors.js";
import type { DocumentProcessingEnqueuer } from "../../worker/src/queues/document-processing.queue.js";
import type { ReconciliationEnqueuer } from "../../worker/src/queues/reconciliation.queue.js";
import { registerV1Routes } from "./routes/v1/index.js";

export interface HealthDependencies {
  checkDatabase: () => Promise<void>;
  checkRedis: () => Promise<void>;
}

export interface BuildAppOptions {
  healthDeps: HealthDependencies;
  sequelize?: Sequelize;
  jwtSecret?: string;
  storage?: StorageAdapter;
  maxUploadBytes?: number;
  enqueuer?: DocumentProcessingEnqueuer;
  reconciliationEnqueuer?: ReconciliationEnqueuer;
  embeddingAdapter?: EmbeddingAdapter;
  logger?: boolean;
}

/**
 * Builds the Fastify application instance with health and versioned v1 routes.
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
    const maxUploadBytes = options.maxUploadBytes ?? 15_000_000;
    const sequelize = options.sequelize;
    const jwtSecret = options.jwtSecret;

    void app.register(multipart, {
      limits: {
        files: 1,
        fileSize: maxUploadBytes,
      },
    });

    void app.register(
      async (v1App) => {
        await registerV1Routes(v1App, {
          sequelize,
          jwtSecret,
          maxUploadBytes,
          storage: options.storage,
          enqueuer: options.enqueuer,
          reconciliationEnqueuer: options.reconciliationEnqueuer,
          embeddingAdapter: options.embeddingAdapter,
        });
      },
      { prefix: "/v1" },
    );
  }

  return app;
}
