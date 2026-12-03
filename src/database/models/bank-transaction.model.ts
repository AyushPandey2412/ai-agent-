import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";
import type { BankImport } from "./bank-import.model.js";
import type { Organization } from "./organization.model.js";

export class BankTransaction extends Model<
  InferAttributes<BankTransaction>,
  InferCreationAttributes<BankTransaction>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization["id"]>;
  declare bankImportId: ForeignKey<BankImport["id"]>;
  declare rowNumber: number;
  declare externalReference: CreationOptional<string | null>;
  declare dedupKey: string;
  declare transactionDate: string;
  declare amountMinor: string | number;
  declare currency: string;
  declare description: string;
  declare counterparty: CreationOptional<string | null>;
  declare counterpartyNormalized: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initBankTransactionModel(
  sequelize: Sequelize,
): typeof BankTransaction {
  BankTransaction.init(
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
      bankImportId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      rowNumber: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      externalReference: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      dedupKey: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      transactionDate: {
        type: DataTypes.DATEONLY,
        allowNull: false,
      },
      amountMinor: {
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
      counterpartyNormalized: {
        type: DataTypes.STRING(255),
        allowNull: true,
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      tableName: "bank_transactions",
      modelName: "BankTransaction",
    },
  );
  return BankTransaction;
}
