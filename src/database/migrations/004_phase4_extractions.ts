import { DataTypes, type QueryInterface } from "sequelize";

export async function up({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.createTable("document_extractions", {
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
      allowNull: false,
      references: { model: "documents", key: "id" },
      onDelete: "CASCADE",
    },
    ocr_provider: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    llm_provider: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    model: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    prompt_version: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    proposed_json: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    prompt_tokens: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    completion_tokens: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    latency_ms: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    outcome: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    error_code: {
      type: DataTypes.STRING(100),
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

  await queryInterface.addIndex("document_extractions", ["organization_id", "document_id"], {
    name: "idx_document_extractions_org_doc",
  });
  await queryInterface.addIndex("document_extractions", ["organization_id", "outcome"], {
    name: "idx_document_extractions_org_outcome",
  });
}

export async function down({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.dropTable("document_extractions");
}
