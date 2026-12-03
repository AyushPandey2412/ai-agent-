import { DataTypes, type QueryInterface } from "sequelize";

export async function up({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.createTable("users", {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false,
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

  await queryInterface.createTable("organizations", {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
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

  await queryInterface.createTable("organization_members", {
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
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "users", key: "id" },
      onDelete: "CASCADE",
    },
    role: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "member",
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

  await queryInterface.addIndex("organization_members", ["organization_id", "user_id"], {
    unique: true,
    name: "uq_organization_members_org_user",
  });

  await queryInterface.createTable("vendors", {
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
    normalized_name: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    gstin: {
      type: DataTypes.STRING(15),
      allowNull: true,
    },
    address: {
      type: DataTypes.TEXT,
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

  await queryInterface.addIndex("vendors", ["organization_id", "normalized_name"], {
    name: "idx_vendors_org_normalized_name",
  });
  await queryInterface.addIndex("vendors", ["organization_id", "gstin"], {
    name: "idx_vendors_org_gstin",
  });

  await queryInterface.createTable("invoices", {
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
    vendor_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "vendors", key: "id" },
      onDelete: "SET NULL",
    },
    invoice_number: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    invoice_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    due_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },
    currency: {
      type: DataTypes.STRING(3),
      allowNull: false,
      defaultValue: "INR",
    },
    subtotal_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    cgst_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    sgst_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    igst_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    total_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    status: {
      type: DataTypes.STRING(50),
      allowNull: false,
      defaultValue: "DRAFT",
    },
    confidence: {
      type: DataTypes.DECIMAL(4, 3),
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

  await queryInterface.addIndex("invoices", ["organization_id", "status"], {
    name: "idx_invoices_org_status",
  });
  await queryInterface.addIndex("invoices", ["organization_id", "invoice_date"], {
    name: "idx_invoices_org_invoice_date",
  });
  await queryInterface.addIndex("invoices", ["organization_id", "created_at"], {
    name: "idx_invoices_org_created_at",
  });
  await queryInterface.addIndex("invoices", ["organization_id", "vendor_id", "invoice_number"], {
    name: "idx_invoices_org_vendor_number",
  });

  await queryInterface.createTable("invoice_items", {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
      allowNull: false,
    },
    invoice_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "invoices", key: "id" },
      onDelete: "CASCADE",
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    quantity: {
      type: DataTypes.DECIMAL(12, 4),
      allowNull: false,
      defaultValue: 1,
    },
    unit_price_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    taxable_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    tax_rate: {
      type: DataTypes.DECIMAL(6, 3),
      allowNull: false,
      defaultValue: 0,
    },
    tax_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
    },
    line_total_minor: {
      type: DataTypes.BIGINT,
      allowNull: false,
      defaultValue: 0,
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

  await queryInterface.addIndex("invoice_items", ["invoice_id"], {
    name: "idx_invoice_items_invoice_id",
  });
}

export async function down({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.dropTable("invoice_items");
  await queryInterface.dropTable("invoices");
  await queryInterface.dropTable("vendors");
  await queryInterface.dropTable("organization_members");
  await queryInterface.dropTable("organizations");
  await queryInterface.dropTable("users");
}
