import { DataTypes, type QueryInterface } from "sequelize";

export async function up({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.createTable("bank_imports", {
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
    filename: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    checksum: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "COMPLETED",
    },
    total_rows: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    imported_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    skipped_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    invalid_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    row_errors: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    imported_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
      onDelete: "SET NULL",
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

  await queryInterface.addIndex("bank_imports", ["organization_id", "checksum"], {
    unique: true,
    name: "uq_bank_imports_org_checksum",
  });
  await queryInterface.addIndex("bank_imports", ["organization_id", "created_at"], {
    name: "idx_bank_imports_org_created_at",
  });

  await queryInterface.createTable("bank_transactions", {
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
      allowNull: false,
      references: { model: "bank_imports", key: "id" },
      onDelete: "CASCADE",
    },
    row_number: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    external_reference: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    dedup_key: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    transaction_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    amount_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    currency: {
      type: DataTypes.STRING(3),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    counterparty: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    counterparty_normalized: {
      type: DataTypes.STRING(255),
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

  await queryInterface.addIndex("bank_transactions", ["organization_id", "dedup_key"], {
    unique: true,
    name: "uq_bank_transactions_org_dedup_key",
  });
  await queryInterface.addIndex("bank_transactions", ["organization_id", "transaction_date"], {
    name: "idx_bank_transactions_org_date",
  });
  await queryInterface.addIndex("bank_transactions", ["organization_id", "amount_minor"], {
    name: "idx_bank_transactions_org_amount",
  });
}

export async function down({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.dropTable("bank_transactions");
  await queryInterface.dropTable("bank_imports");
}
