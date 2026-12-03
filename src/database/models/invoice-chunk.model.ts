import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";
import type { Invoice } from "./invoice.model.js";
import type { Organization } from "./organization.model.js";

export class InvoiceChunk extends Model<
  InferAttributes<InvoiceChunk>,
  InferCreationAttributes<InvoiceChunk>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization["id"]>;
  declare invoiceId: ForeignKey<Invoice["id"]>;
  declare chunkIndex: number;
  declare version: CreationOptional<number>;
  declare isActive: CreationOptional<boolean>;
  declare chunkText: string;
  declare embedding: string;
  declare metadata: CreationOptional<Record<string, unknown>>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initInvoiceChunkModel(
  sequelize: Sequelize,
): typeof InvoiceChunk {
  InvoiceChunk.init(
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
      invoiceId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      chunkIndex: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      version: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 1,
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      chunkText: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      embedding: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      metadata: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: {},
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      tableName: "invoice_chunks",
      modelName: "InvoiceChunk",
    },
  );
  return InvoiceChunk;
}
