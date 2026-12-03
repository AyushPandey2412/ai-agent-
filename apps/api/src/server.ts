import { Redis } from "ioredis";
import { Pool } from "pg";
import { loadEnv } from "../../../src/config/env.js";
import { initDatabaseModels } from "../../../src/database/associations.js";
import { createSequelize } from "../../../src/database/sequelize.js";
import { buildApp } from "./app.js";

async function start(): Promise<void> {
  const env = loadEnv();

  const pgPool = new Pool({
    connectionString: env.DATABASE_URL,
    connectionTimeoutMillis: 3000,
  });

  const sequelize = createSequelize(env.DATABASE_URL);
  initDatabaseModels(sequelize);

  const redis = new Redis(env.REDIS_URL, {
    connectTimeout: 3000,
    maxRetriesPerRequest: 1,
    lazyConnect: true,
  });

  const app = buildApp({
    sequelize,
    jwtSecret: env.JWT_SECRET,
    healthDeps: {
      checkDatabase: async () => {
        await pgPool.query("SELECT 1");
      },
      checkRedis: async () => {
        if (redis.status === "wait") {
          await redis.connect();
        }
        const response = await redis.ping();
        if (response !== "PONG") {
          throw new Error(`Unexpected Redis PING response: ${response}`);
        }
      },
    },
  });

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "Shutting down API server");
    await app.close();
    await Promise.allSettled([pgPool.end(), sequelize.close(), redis.quit()]);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  try {
    await app.listen({ port: env.PORT, host: "0.0.0.0" });
  } catch (err) {
    app.log.error(err, "Failed to start API server");
    await Promise.allSettled([pgPool.end(), sequelize.close(), redis.quit()]);
    process.exit(1);
  }
}

void start();
