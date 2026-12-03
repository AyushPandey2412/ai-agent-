import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";
import type { Organization } from "./organization.model.js";
import type { User } from "./user.model.js";

export interface BankImportRowError {
  rowNumber: number;
  code: string;
  message: string;
}

export type BankImportStatus =
  | "COMPLETED"
  | "COMPLETED_WITH_ERRORS"
  | "FAILED";

export class BankImport extends Model<
  InferAttributes<BankImport>,
  InferCreationAttributes<BankImport>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization["id"]>;
  declare filename: string;
  declare checksum: string;
  declare status: CreationOptional<BankImportStatus>;
  declare totalRows: CreationOptional<number>;
  declare importedCount: CreationOptional<number>;
  declare skippedCount: CreationOptional<number>;
  declare invalidCount: CreationOptional<number>;
  declare rowErrors: CreationOptional<BankImportRowError[]>;
  declare importedBy: CreationOptional<ForeignKey<User["id"]> | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initBankImportModel(sequelize: Sequelize): typeof BankImport {
  BankImport.init(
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
      totalRows: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      importedCount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      skippedCount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      invalidCount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      rowErrors: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      importedBy: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      tableName: "bank_imports",
      modelName: "BankImport",
    },
  );
  return BankImport;
}
