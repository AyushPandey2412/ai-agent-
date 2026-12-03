import { fileURLToPath } from "node:url";
import { Sequelize } from "sequelize";
import { SequelizeStorage, Umzug } from "umzug";
import { loadEnv } from "../config/env.js";
import * as phase1Migration from "./migrations/001_phase1_core_schema.js";
import * as phase2Migration from "./migrations/002_phase2_documents.js";
import * as phase3Migration from "./migrations/003_phase3_document_jobs.js";
import * as phase4Migration from "./migrations/004_phase4_extractions.js";
import * as phase5Migration from "./migrations/005_phase5_validation_reviews.js";
import * as phase6Migration from "./migrations/006_phase6_bank_imports.js";
import * as phase7Migration from "./migrations/007_phase7_reconciliation.js";
import * as phase8Migration from "./migrations/008_phase8_webhooks.js";
import * as phase9Migration from "./migrations/009_phase9_pgvector_rag.js";
import { createSequelize } from "./sequelize.js";

export function createMigrator(sequelize: Sequelize) {
  return new Umzug({
    migrations: [
      {
        name: "001_phase1_core_schema",
        up: phase1Migration.up,
        down: phase1Migration.down,
      },
      {
        name: "002_phase2_documents",
        up: phase2Migration.up,
        down: phase2Migration.down,
      },
      {
        name: "003_phase3_document_jobs",
        up: phase3Migration.up,
        down: phase3Migration.down,
      },
      {
        name: "004_phase4_extractions",
        up: phase4Migration.up,
        down: phase4Migration.down,
      },
      {
        name: "005_phase5_validation_reviews",
        up: phase5Migration.up,
        down: phase5Migration.down,
      },
      {
        name: "006_phase6_bank_imports",
        up: phase6Migration.up,
        down: phase6Migration.down,
      },
      {
        name: "007_phase7_reconciliation",
        up: phase7Migration.up,
        down: phase7Migration.down,
      },
      {
        name: "008_phase8_webhooks",
        up: phase8Migration.up,
        down: phase8Migration.down,
      },
      {
        name: "009_phase9_pgvector_rag",
        up: phase9Migration.up,
        down: phase9Migration.down,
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
