import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from "sequelize";
import type { Document } from "./document.model.js";
import type { Invoice } from "./invoice.model.js";
import type { Organization } from "./organization.model.js";
import type { User } from "./user.model.js";

export type ReviewTaskStatus =
  | "PENDING_REVIEW"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED";

export class ReviewTask extends Model<
  InferAttributes<ReviewTask>,
  InferCreationAttributes<ReviewTask>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization["id"]>;
  declare documentId: CreationOptional<ForeignKey<Document["id"]> | null>;
  declare invoiceId: ForeignKey<Invoice["id"]>;
  declare reasonCodes: string[];
  declare status: CreationOptional<ReviewTaskStatus>;
  declare assignedTo: CreationOptional<ForeignKey<User["id"]> | null>;
  declare resolutionNote: CreationOptional<string | null>;
  declare resolvedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initReviewTaskModel(sequelize: Sequelize): typeof ReviewTask {
  ReviewTask.init(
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
      invoiceId: {
        type: DataTypes.UUID,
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
        defaultValue: "PENDING_REVIEW",
      },
      assignedTo: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      resolutionNote: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      resolvedAt: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      tableName: "review_tasks",
      modelName: "ReviewTask",
    },
  );
  return ReviewTask;
}
