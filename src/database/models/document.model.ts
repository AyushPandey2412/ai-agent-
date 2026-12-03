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

export type DocumentStatus =
  | "RECEIVED"
  | "STORED"
  | "QUEUED"
  | "EXTRACTING_TEXT"
  | "STRUCTURING"
  | "VALIDATING"
  | "NEEDS_REVIEW"
  | "FAILED"
  | "VALIDATED"
  | "READY_FOR_RECONCILIATION";

export class Document extends Model<
  InferAttributes<Document>,
  InferCreationAttributes<Document>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization["id"]>;
  declare uploadedBy: CreationOptional<ForeignKey<User["id"]> | null>;
  declare originalFilename: string;
  declare storageKey: string;
  declare mimeType: string;
  declare fileSize: string | number;
  declare checksum: string;
  declare status: CreationOptional<DocumentStatus>;
  declare errorCode: CreationOptional<string | null>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

export function initDocumentModel(sequelize: Sequelize): typeof Document {
  Document.init(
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
      uploadedBy: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      originalFilename: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      storageKey: {
        type: DataTypes.STRING(500),
        allowNull: false,
        unique: true,
      },
      mimeType: {
        type: DataTypes.STRING(100),
        allowNull: false,
      },
      fileSize: {
        type: DataTypes.BIGINT,
        allowNull: false,
      },
      checksum: {
        type: DataTypes.STRING(64),
        allowNull: false,
      },
      status: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: "RECEIVED",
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
      tableName: "documents",
      modelName: "Document",
    },
  );
  return Document;
}
