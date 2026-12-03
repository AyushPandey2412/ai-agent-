import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type NonAttribute,
  type Sequelize,
} from "sequelize";
import type { Document } from "./document.model.js";
import type { InvoiceItem } from "./invoice-item.model.js";
import type { Organization } from "./organization.model.js";
import type { Vendor } from "./vendor.model.js";

export class Invoice extends Model<
  InferAttributes<Invoice>,
  InferCreationAttributes<Invoice>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization["id"]>;
  declare documentId: CreationOptional<ForeignKey<Document["id"]> | null>;
  declare vendorId: CreationOptional<ForeignKey<Vendor["id"]> | null>;
  declare invoiceNumber: CreationOptional<string | null>;
  declare invoiceDate: CreationOptional<string | null>;
  declare dueDate: CreationOptional<string | null>;
  declare currency: CreationOptional<string>;
  declare subtotalMinor: CreationOptional<string | number>;
  declare cgstMinor: CreationOptional<string | number>;
  declare sgstMinor: CreationOptional<string | number>;
  declare igstMinor: CreationOptional<string | number>;
  declare totalMinor: CreationOptional<string | number>;
  declare status: CreationOptional<string>;
  declare confidence: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare items?: NonAttribute<InvoiceItem[]>;
  declare vendor?: NonAttribute<Vendor | null>;
}

export function initInvoiceModel(sequelize: Sequelize): typeof Invoice {
  Invoice.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      organizationId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      documentId: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      vendorId: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      invoiceNumber: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      invoiceDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      dueDate: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      currency: {
        type: DataTypes.STRING(3),
        allowNull: false,
        defaultValue: "INR",
      },
      subtotalMinor: {
        type: DataTypes.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      cgstMinor: {
        type: DataTypes.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      sgstMinor: {
        type: DataTypes.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      igstMinor: {
        type: DataTypes.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      totalMinor: {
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
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      tableName: "invoices",
      modelName: "Invoice",
    },
  );
  return Invoice;
}
