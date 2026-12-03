import { DataTypes, type QueryInterface } from "sequelize";

export async function up({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.addColumn("invoices", "document_id", {
    type: DataTypes.UUID,
    allowNull: true,
    references: { model: "documents", key: "id" },
    onDelete: "SET NULL",
  });

  await queryInterface.addIndex("invoices", ["organization_id", "document_id"], {
    name: "idx_invoices_org_document_id",
  });

  await queryInterface.createTable("review_tasks", {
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
    document_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "documents", key: "id" },
      onDelete: "SET NULL",
    },
    invoice_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "invoices", key: "id" },
      onDelete: "CASCADE",
    },
    reason_codes: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "PENDING_REVIEW",
    },
    assigned_to: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
      onDelete: "SET NULL",
    },
    resolution_note: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    resolved_at: {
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

  await queryInterface.addIndex("review_tasks", ["organization_id", "status"], {
    name: "idx_review_tasks_org_status",
  });
  await queryInterface.addIndex("review_tasks", ["organization_id", "invoice_id"], {
    name: "idx_review_tasks_org_invoice",
  });

  await queryInterface.createTable("audit_logs", {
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
    actor_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
      onDelete: "SET NULL",
    },
    entity_type: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    entity_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    action: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    before_json: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    after_json: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  });

  await queryInterface.addIndex("audit_logs", ["organization_id", "entity_type", "entity_id"], {
    name: "idx_audit_logs_org_entity",
  });
}

export async function down({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.dropTable("audit_logs");
  await queryInterface.dropTable("review_tasks");
  await queryInterface.removeIndex("invoices", "idx_invoices_org_document_id");
  await queryInterface.removeColumn("invoices", "document_id");
}
