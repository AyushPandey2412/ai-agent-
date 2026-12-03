import { describe, expect, it } from "vitest";
import { parseEnv } from "../../src/config/env.js";

describe("parseEnv", () => {
  const validEnv = {
    NODE_ENV: "development",
    PORT: "3000",
    API_BASE_URL: "http://localhost:3000",
    DATABASE_URL: "postgres://ledger:ledger@localhost:5432/ledger_ai",
    REDIS_URL: "redis://localhost:6379",
    JWT_SECRET: "test_secret_that_is_at_least_32_characters_long",
  };

  it("parses valid environment variables and coerces PORT", () => {
    const parsed = parseEnv(validEnv);

    expect(parsed.NODE_ENV).toBe("development");
    expect(parsed.PORT).toBe(3000);
    expect(parsed.API_BASE_URL).toBe("http://localhost:3000");
    expect(parsed.DATABASE_URL).toBe(validEnv.DATABASE_URL);
    expect(parsed.REDIS_URL).toBe(validEnv.REDIS_URL);
    expect(parsed.JWT_SECRET).toBe(validEnv.JWT_SECRET);
  });

  it("throws when DATABASE_URL is missing", () => {
    const { DATABASE_URL: _removed, ...missingDb } = validEnv;
    expect(() => parseEnv(missingDb)).toThrow(/DATABASE_URL/i);
  });

  it("throws when DATABASE_URL is not a postgres connection string", () => {
    expect(() =>
      parseEnv({
        ...validEnv,
        DATABASE_URL: "mysql://localhost:3306/db",
      }),
    ).toThrow(/PostgreSQL/i);
  });

  it("throws when REDIS_URL is missing or invalid", () => {
    expect(() =>
      parseEnv({
        ...validEnv,
        REDIS_URL: "http://localhost:6379",
      }),
    ).toThrow(/Redis/i);
  });

  it("throws when JWT_SECRET is too short", () => {
    expect(() =>
      parseEnv({
        ...validEnv,
        JWT_SECRET: "short",
      }),
    ).toThrow(/JWT_SECRET/i);
  });
});
