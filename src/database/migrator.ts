import { fileURLToPath } from "node:url";
import { Sequelize } from "sequelize";
import { SequelizeStorage, Umzug } from "umzug";
import { loadEnv } from "../config/env.js";
import * as phase1Migration from "./migrations/001_phase1_core_schema.js";
import { createSequelize } from "./sequelize.js";

export function createMigrator(sequelize: Sequelize) {
  return new Umzug({
    migrations: [
      {
        name: "001_phase1_core_schema",
        up: phase1Migration.up,
        down: phase1Migration.down,
      },
    ],
    context: sequelize.getQueryInterface(),
    storage: new SequelizeStorage({ sequelize }),
    logger: console,
  });
}

async function runCli(): Promise<void> {
  const command = process.argv[2];
  if (command !== "up" && command !== "down") {
    console.error("Usage: tsx src/database/migrator.ts <up|down>");
    process.exit(1);
  }

  const env = loadEnv();
  const sequelize = createSequelize(env.DATABASE_URL);
  const migrator = createMigrator(sequelize);

  try {
    if (command === "up") {
      await migrator.up();
    } else {
      await migrator.down();
    }
  } finally {
    await sequelize.close();
  }
}

const isMainModule =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isMainModule) {
  runCli().catch((err) => {
    console.error("Migration failed:", err);
    process.exit(1);
  });
}
