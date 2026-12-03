import { DataTypes, type QueryInterface } from "sequelize";

export async function up({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.createTable("documents", {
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
    uploaded_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "users", key: "id" },
      onDelete: "SET NULL",
    },
    original_filename: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    storage_key: {
      type: DataTypes.STRING(500),
      allowNull: false,
      unique: true,
    },
    mime_type: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    file_size: {
      type: DataTypes.BIGINT,
      allowNull: false,
    },
    checksum: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "RECEIVED",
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

  await queryInterface.addIndex("documents", ["organization_id", "checksum"], {
    unique: true,
    name: "uq_documents_org_checksum",
  });
  await queryInterface.addIndex("documents", ["organization_id", "status"], {
    name: "idx_documents_org_status",
  });
  await queryInterface.addIndex("documents", ["organization_id", "created_at"], {
    name: "idx_documents_org_created_at",
  });
}

export async function down({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.dropTable("documents");
}
