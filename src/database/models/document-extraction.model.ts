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
import type { Organization } from "./organization.model.js";

export type ExtractionOutcome = "SUCCESS" | "SCHEMA_ERROR" | "PROVIDER_ERROR";

export class DocumentExtraction extends Model<
  InferAttributes<DocumentExtraction>,
  InferCreationAttributes<DocumentExtraction>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization["id"]>;
  declare documentId: ForeignKey<Document["id"]>;
  declare ocrProvider: string;
  declare llmProvider: string;
  declare model: string;
  declare promptVersion: string;
  declare proposedJson: CreationOptional<Record<string, unknown> | null>;
  declare promptTokens: CreationOptional<number | null>;
  declare completionTokens: CreationOptional<number | null>;
  declare latencyMs: number;
  declare outcome: ExtractionOutcome;
  declare errorCode: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initDocumentExtractionModel(
  sequelize: Sequelize,
): typeof DocumentExtraction {
  DocumentExtraction.init(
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
        allowNull: false,
      },
      ocrProvider: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      llmProvider: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      model: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      promptVersion: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      proposedJson: {
        type: DataTypes.JSONB,
        allowNull: true,
      },
      promptTokens: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      completionTokens: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      latencyMs: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      outcome: {
        type: DataTypes.STRING(50),
        allowNull: false,
      },
      errorCode: {
        type: DataTypes.STRING(100),
        allowNull: true,
      },
      createdAt: DataTypes.DATE,
      updatedAt: DataTypes.DATE,
    },
    {
      sequelize,
      tableName: "document_extractions",
      modelName: "DocumentExtraction",
    },
  );
  return DocumentExtraction;
}
