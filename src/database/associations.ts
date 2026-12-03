import type { Sequelize } from "sequelize";
import { AuditLog, initAuditLogModel } from "./models/audit-log.model.js";
import { BankImport, initBankImportModel } from "./models/bank-import.model.js";
import {
  BankTransaction,
  initBankTransactionModel,
} from "./models/bank-transaction.model.js";
import {
  DocumentExtraction,
  initDocumentExtractionModel,
} from "./models/document-extraction.model.js";
import { DocumentJob, initDocumentJobModel } from "./models/document-job.model.js";
import { Document, initDocumentModel } from "./models/document.model.js";
import { initInvoiceChunkModel, InvoiceChunk } from "./models/invoice-chunk.model.js";
import { initInvoiceItemModel, InvoiceItem } from "./models/invoice-item.model.js";
import { initInvoiceModel, Invoice } from "./models/invoice.model.js";
import {
  initOrganizationMemberModel,
  OrganizationMember,
} from "./models/organization-member.model.js";
import {
  initOrganizationModel,
  Organization,
} from "./models/organization.model.js";
import {
  initReconciliationMatchModel,
  ReconciliationMatch,
} from "./models/reconciliation-match.model.js";
import {
  initReconciliationRunModel,
  ReconciliationRun,
} from "./models/reconciliation-run.model.js";
import { initReviewTaskModel, ReviewTask } from "./models/review-task.model.js";
import { initUserModel, User } from "./models/user.model.js";
import { initVendorModel, Vendor } from "./models/vendor.model.js";
import {
  initWebhookDeliveryModel,
  WebhookDelivery,
} from "./models/webhook-delivery.model.js";
import {
  initWebhookEndpointModel,
  WebhookEndpoint,
} from "./models/webhook-endpoint.model.js";

/**
 * Initializes all Sequelize models and registers their associations.
 */
export function initDatabaseModels(sequelize: Sequelize): void {
  initUserModel(sequelize);
  initOrganizationModel(sequelize);
  initOrganizationMemberModel(sequelize);
  initVendorModel(sequelize);
  initInvoiceModel(sequelize);
  initInvoiceItemModel(sequelize);
  initDocumentModel(sequelize);
  initDocumentJobModel(sequelize);
  initDocumentExtractionModel(sequelize);
  initReviewTaskModel(sequelize);
  initAuditLogModel(sequelize);
  initBankImportModel(sequelize);
  initBankTransactionModel(sequelize);
  initReconciliationRunModel(sequelize);
  initReconciliationMatchModel(sequelize);
  initWebhookEndpointModel(sequelize);
  initWebhookDeliveryModel(sequelize);
  initInvoiceChunkModel(sequelize);

  Organization.hasMany(OrganizationMember, {
    foreignKey: "organizationId",
    as: "members",
  });
  OrganizationMember.belongsTo(Organization, {
    foreignKey: "organizationId",
    as: "organization",
  });

  User.hasMany(OrganizationMember, {
    foreignKey: "userId",
    as: "memberships",
  });
  OrganizationMember.belongsTo(User, {
    foreignKey: "userId",
    as: "user",
  });

  Organization.hasMany(Vendor, {
    foreignKey: "organizationId",
    as: "vendors",
  });
  Vendor.belongsTo(Organization, {
    foreignKey: "organizationId",
    as: "organization",
  });

  Organization.hasMany(Invoice, {
    foreignKey: "organizationId",
    as: "invoices",
  });
  Invoice.belongsTo(Organization, {
    foreignKey: "organizationId",
    as: "organization",
  });

  Vendor.hasMany(Invoice, {
    foreignKey: "vendorId",
    as: "invoices",
  });
  Invoice.belongsTo(Vendor, {
    foreignKey: "vendorId",
    as: "vendor",
  });

  Invoice.hasMany(InvoiceItem, {
    foreignKey: "invoiceId",
    as: "items",
  });
  InvoiceItem.belongsTo(Invoice, {
    foreignKey: "invoiceId",
    as: "invoice",
  });

  Organization.hasMany(Document, {
    foreignKey: "organizationId",
    as: "documents",
  });
  Document.belongsTo(Organization, {
    foreignKey: "organizationId",
    as: "organization",
  });

  User.hasMany(Document, {
    foreignKey: "uploadedBy",
    as: "uploadedDocuments",
  });
  Document.belongsTo(User, {
    foreignKey: "uploadedBy",
    as: "uploader",
  });

  Document.hasMany(DocumentJob, {
    foreignKey: "documentId",
    as: "jobs",
  });
  DocumentJob.belongsTo(Document, {
    foreignKey: "documentId",
    as: "document",
  });

  Document.hasMany(DocumentExtraction, {
    foreignKey: "documentId",
    as: "extractions",
  });
  DocumentExtraction.belongsTo(Document, {
    foreignKey: "documentId",
    as: "document",
  });

  Invoice.hasMany(ReviewTask, {
    foreignKey: "invoiceId",
    as: "reviewTasks",
  });
  ReviewTask.belongsTo(Invoice, {
    foreignKey: "invoiceId",
    as: "invoice",
  });

  Document.hasMany(ReviewTask, {
    foreignKey: "documentId",
    as: "reviewTasks",
  });
  ReviewTask.belongsTo(Document, {
    foreignKey: "documentId",
    as: "document",
  });

  Organization.hasMany(AuditLog, {
    foreignKey: "organizationId",
    as: "auditLogs",
  });
  AuditLog.belongsTo(Organization, {
    foreignKey: "organizationId",
    as: "organization",
  });

  BankImport.hasMany(BankTransaction, {
    foreignKey: "bankImportId",
    as: "transactions",
  });
  BankTransaction.belongsTo(BankImport, {
    foreignKey: "bankImportId",
    as: "bankImport",
  });

  ReconciliationRun.hasMany(ReconciliationMatch, {
    foreignKey: "reconciliationRunId",
    as: "matches",
  });
  ReconciliationMatch.belongsTo(ReconciliationRun, {
    foreignKey: "reconciliationRunId",
    as: "run",
  });

  Invoice.hasMany(ReconciliationMatch, {
    foreignKey: "invoiceId",
    as: "reconciliationMatches",
  });
  ReconciliationMatch.belongsTo(Invoice, {
    foreignKey: "invoiceId",
    as: "invoice",
  });

  BankTransaction.hasMany(ReconciliationMatch, {
    foreignKey: "bankTransactionId",
    as: "reconciliationMatches",
  });
  ReconciliationMatch.belongsTo(BankTransaction, {
    foreignKey: "bankTransactionId",
    as: "bankTransaction",
  });

  WebhookEndpoint.hasMany(WebhookDelivery, {
    foreignKey: "endpointId",
    as: "deliveries",
  });
  WebhookDelivery.belongsTo(WebhookEndpoint, {
    foreignKey: "endpointId",
    as: "endpoint",
  });

  Invoice.hasMany(InvoiceChunk, {
    foreignKey: "invoiceId",
    as: "chunks",
  });
  InvoiceChunk.belongsTo(Invoice, {
    foreignKey: "invoiceId",
    as: "invoice",
  });
}
