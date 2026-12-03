import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";
import type { BankTransaction } from "./bank-transaction.model.js";
import type { Invoice } from "./invoice.model.js";
import type { Organization } from "./organization.model.js";
import type { ReconciliationRun } from "./reconciliation-run.model.js";
import type { User } from "./user.model.js";

export type ReconciliationMatchType = "EXACT" | "PARTIAL" | "FUZZY";
export type ReconciliationMatchStatus = "SUGGESTED" | "CONFIRMED" | "REJECTED";

export class ReconciliationMatch extends Model<
  InferAttributes<ReconciliationMatch>,
  InferCreationAttributes<ReconciliationMatch>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization["id"]>;
  declare reconciliationRunId: ForeignKey<ReconciliationRun["id"]>;
  declare invoiceId: ForeignKey<Invoice["id"]>;
  declare bankTransactionId: ForeignKey<BankTransaction["id"]>;
  declare allocatedMinor: string | number;
  declare score: string;
  declare matchType: ReconciliationMatchType;
  declare reasonCodes: string[];
  declare status: CreationOptional<ReconciliationMatchStatus>;
  declare reviewedBy: CreationOptional<ForeignKey<User["id"]> | null>;
  declare reviewedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initReconciliationMatchModel(
  sequelize: Sequelize,
): typeof ReconciliationMatch {
  ReconciliationMatch.init(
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
      reconciliationRunId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      invoiceId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      bankTransactionId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      allocatedMinor: {
        type: DataTypes.BIGINT,
        allowNull: false,
      },
      score: {
        type: DataTypes.DECIMAL(4, 3),
        allowNull: false,
      },
      matchType: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      reasonCodes: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: [],
      },
      status: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: "SUGGESTED",
      },
      reviewedBy: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      reviewedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      tableName: "reconciliation_matches",
      modelName: "ReconciliationMatch",
    },
  );
  return ReconciliationMatch;
}
