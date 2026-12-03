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

export type DocumentJobStatus =
  | "PENDING"
  | "PROCESSING"
  | "COMPLETED"
  | "FAILED";

export class DocumentJob extends Model<
  InferAttributes<DocumentJob>,
  InferCreationAttributes<DocumentJob>
> {
  declare id: CreationOptional<string>;
  declare documentId: ForeignKey<Document["id"]>;
  declare jobType: CreationOptional<string>;
  declare attemptCount: CreationOptional<number>;
  declare status: CreationOptional<DocumentJobStatus>;
  declare errorCode: CreationOptional<string | null>;
  declare errorMessage: CreationOptional<string | null>;
  declare startedAt: CreationOptional<Date | null>;
  declare finishedAt: CreationOptional<Date | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initDocumentJobModel(sequelize: Sequelize): typeof DocumentJob {
  DocumentJob.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      documentId: {
        type: DataTypes.UUID,
        allowNull: false,
      },
      jobType: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: "DOCUMENT_PROCESSING",
      },
      attemptCount: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
      },
      status: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: "PENDING",
      },
      errorCode: {
        type: DataTypes.STRING(100),
        allowNull: true,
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
      tableName: "document_jobs",
      modelName: "DocumentJob",
    },
  );
  return DocumentJob;
}
