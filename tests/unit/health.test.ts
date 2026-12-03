import { describe, expect, it } from "vitest";
import { buildApp } from "../../apps/api/src/app.js";

describe("GET /health", () => {
  it("returns 200 when database and redis checks succeed", async () => {
    const app = buildApp({
      logger: false,
      healthDeps: {
        checkDatabase: async () => {},
        checkRedis: async () => {},
      },
    });

    const response = await app.inject({
      method: "GET",
      url: "/health",
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.status).toBe("ok");
    expect(body.checks).toEqual({ database: "ok", redis: "ok" });
    expect(typeof body.timestamp).toBe("string");

    await app.close();
  });

  it("returns 503 when database check fails", async () => {
    const app = buildApp({
      logger: false,
      healthDeps: {
        checkDatabase: async () => {
          throw new Error("Connection refused");
        },
        checkRedis: async () => {},
      },
    });

    const response = await app.inject({
      method: "GET",
      url: "/health",
    });

    expect(response.statusCode).toBe(503);
    const body = response.json();
    expect(body.status).toBe("degraded");
    expect(body.checks).toEqual({ database: "error", redis: "ok" });

    await app.close();
  });

  it("returns 503 when redis check fails", async () => {
    const app = buildApp({
      logger: false,
      healthDeps: {
        checkDatabase: async () => {},
        checkRedis: async () => {
          throw new Error("Redis unavailable");
        },
      },
    });

    const response = await app.inject({
      method: "GET",
      url: "/health",
    });

    expect(response.statusCode).toBe(503);
    const body = response.json();
    expect(body.status).toBe("degraded");
    expect(body.checks).toEqual({ database: "ok", redis: "error" });

    await app.close();
  });
});
