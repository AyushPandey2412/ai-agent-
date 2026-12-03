import { Sequelize } from "sequelize";

/**
 * Creates a Sequelize instance configured for PostgreSQL with snake_case columns.
 */
export function createSequelize(databaseUrl: string): Sequelize {
  return new Sequelize(databaseUrl, {
    dialect: "postgres",
    logging: false,
    define: {
      underscored: true,
      timestamps: true,
    },
  });
}
