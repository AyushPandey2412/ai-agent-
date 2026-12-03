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

export type ReconciliationRunStatus =
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED";

export class ReconciliationRun extends Model<
  InferAttributes<ReconciliationRun>,
  InferCreationAttributes<ReconciliationRun>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization["id"]>;
  declare bankImportId: CreationOptional<ForeignKey<BankImport["id"]> | null>;
  declare status: CreationOptional<ReconciliationRunStatus>;
  declare candidatesCreated: CreationOptional<number>;
  declare errorMessage: CreationOptional<string | null>;
  declare startedAt: CreationOptional<Date | null>;
  declare finishedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initReconciliationRunModel(
  sequelize: Sequelize,
): typeof ReconciliationRun {
  ReconciliationRun.init(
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
        allowNull: true,
      },
      status: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: "QUEUED",
      },
      candidatesCreated: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      errorMessage: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      startedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      finishedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      tableName: "reconciliation_runs",
      modelName: "ReconciliationRun",
    },
  );
  return ReconciliationRun;
}
