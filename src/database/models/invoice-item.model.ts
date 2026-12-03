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

export class InvoiceItem extends Model<
  InferAttributes<InvoiceItem>,
  InferCreationAttributes<InvoiceItem>
> {
  declare id: CreationOptional<string>;
  declare invoiceId: ForeignKey<Invoice["id"]>;
  declare description: string;
  declare quantity: CreationOptional<string>;
  declare unitPriceMinor: CreationOptional<string | number>;
  declare taxableMinor: CreationOptional<string | number>;
  declare taxRate: CreationOptional<string>;
  declare taxMinor: CreationOptional<string | number>;
  declare lineTotalMinor: CreationOptional<string | number>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initInvoiceItemModel(sequelize: Sequelize): typeof InvoiceItem {
  InvoiceItem.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      invoiceId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: false,
      },
      quantity: {
        type: DataTypes.DECIMAL(12, 4),
        allowNull: false,
        defaultValue: "1",
      },
      unitPriceMinor: {
        type: DataTypes.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      taxableMinor: {
        type: DataTypes.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      taxRate: {
        type: DataTypes.DECIMAL(6, 3),
        allowNull: false,
        defaultValue: "0",
      },
      taxMinor: {
        type: DataTypes.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      lineTotalMinor: {
        type: DataTypes.BIGINT,
        allowNull: false,
        defaultValue: 0,
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      tableName: "invoice_items",
      modelName: "InvoiceItem",
    },
  );
  return InvoiceItem;
}
