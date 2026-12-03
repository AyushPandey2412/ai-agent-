import { DataTypes, type QueryInterface } from "sequelize";

export async function up({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.createTable("reconciliation_runs", {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "organizations", key: "id" },
      onDelete: "CASCADE",
    },
    bank_import_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "bank_imports", key: "id" },
      onDelete: "SET NULL",
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "QUEUED",
    },
    candidates_created: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    error_message: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    started_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    finished_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  });

  await queryInterface.addIndex("reconciliation_runs", ["organization_id", "status"], {
    name: "idx_reconciliation_runs_org_status",
  });

  await queryInterface.createTable("reconciliation_matches", {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "organizations", key: "id" },
      onDelete: "CASCADE",
    },
    reconciliation_run_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "reconciliation_runs", key: "id" },
      onDelete: "CASCADE",
    },
    invoice_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "invoices", key: "id" },
      onDelete: "CASCADE",
    },
    bank_transaction_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "bank_transactions", key: "id" },
      onDelete: "CASCADE",
    },
    allocated_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    score: {
      type: DataTypes.DECIMAL(4, 3),
      allowNull: false,
    },
    match_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    reason_codes: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "SUGGESTED",
    },
    reviewed_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
      onDelete: "SET NULL",
    },
    reviewed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  });

  await queryInterface.addIndex(
    "reconciliation_matches",
    ["organization_id", "invoice_id", "bank_transaction_id"],
    {
      unique: true,
      name: "uq_reconciliation_matches_org_inv_txn",
    },
  );
  await queryInterface.addIndex("reconciliation_matches", ["organization_id", "status"], {
    name: "idx_reconciliation_matches_org_status",
  });
}

export async function down({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.dropTable("reconciliation_matches");
  await queryInterface.dropTable("reconciliation_runs");
}
