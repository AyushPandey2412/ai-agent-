import { Op, type Sequelize } from "sequelize";
import type { Document } from "../../database/models/document.model.js";
import { InvoiceItem } from "../../database/models/invoice-item.model.js";
import { Invoice } from "../../database/models/invoice.model.js";
import { ReviewTask } from "../../database/models/review-task.model.js";
import { Vendor } from "../../database/models/vendor.model.js";
import type { ExtractedInvoiceProposal } from "../extraction/extraction.schema.js";
import { normalizeVendorName } from "../vendors/vendor.service.js";
import {
  computeLineTaxMinor,
  validateExtractedInvoice,
} from "./invoice-validator.js";

export interface PersistValidatedInvoiceResult {
  invoiceId: string;
  invoiceStatus: "VALIDATED" | "NEEDS_REVIEW";
  reviewTaskId: string | null;
  reasonCodes: string[];
}

export class InvoicePersistenceService {
  private readonly sequelize: Sequelize;

  constructor(sequelize: Sequelize) {
    this.sequelize = sequelize;
  }

  /**
   * Runs deterministic validation + duplicate candidate detection and persists
   * the vendor, invoice, line items, and review task (if needed) in one transaction.
   */
  async persistProposal(
    document: Document,
    proposal: ExtractedInvoiceProposal,
  ): Promise<PersistValidatedInvoiceResult> {
    const validation = validateExtractedInvoice(proposal);
    const reasonCodes = [...validation.reasonCodes];

    return this.sequelize.transaction(async (transaction) => {
      let vendor: Vendor | null = null;
      if (proposal.vendor_name) {
        const normalizedName = normalizeVendorName(proposal.vendor_name);
        const [foundOrCreated] = await Vendor.findOrCreate({
          where: {
            organizationId: document.organizationId,
            normalizedName,
          },
          defaults: {
            organizationId: document.organizationId,
            normalizedName,
            gstin: proposal.vendor_gstin,
          },
          transaction,
        });
        vendor = foundOrCreated;
      }

      // Duplicate candidate detection scoped by organization_id
      if (
        proposal.invoice_number &&
        proposal.invoice_date &&
        proposal.total_minor !== null
      ) {
        const duplicate = await Invoice.findOne({
          where: {
            organizationId: document.organizationId,
            vendorId: vendor?.id ?? null,
            invoiceNumber: proposal.invoice_number,
            invoiceDate: proposal.invoice_date,
            totalMinor: proposal.total_minor,
            status: { [Op.ne]: "REJECTED" },
          },
          transaction,
        });

        if (duplicate) {
          reasonCodes.push("DUPLICATE_INVOICE_CANDIDATE");
        }
      }

      const uniqueReasons = Array.from(new Set(reasonCodes));
      const needsReview = uniqueReasons.length > 0;
      const invoiceStatus = needsReview ? "NEEDS_REVIEW" : "VALIDATED";

      const invoice = await Invoice.create(
        {
          organizationId: document.organizationId,
          documentId: document.id,
          vendorId: vendor?.id ?? null,
          invoiceNumber: proposal.invoice_number,
          invoiceDate: proposal.invoice_date,
          dueDate: proposal.due_date ?? null,
          currency: proposal.currency ?? "INR",
          subtotalMinor: proposal.subtotal_minor ?? 0,
          cgstMinor: proposal.cgst_minor ?? 0,
          sgstMinor: proposal.sgst_minor ?? 0,
          igstMinor: proposal.igst_minor ?? 0,
          totalMinor: proposal.total_minor ?? 0,
          status: invoiceStatus,
          confidence: proposal.confidence.toFixed(3),
        },
        { transaction },
      );

      if (proposal.items.length > 0) {
        await InvoiceItem.bulkCreate(
          proposal.items.map((item) => {
            const taxMinor = computeLineTaxMinor(
              item.taxable_amount_minor,
              item.tax_rate_percent,
            );
            return {
              invoiceId: invoice.id,
              description: item.description,
              quantity: item.quantity,
              unitPriceMinor: item.unit_price_minor,
              taxableMinor: item.taxable_amount_minor,
              taxRate: item.tax_rate_percent,
              taxMinor,
              lineTotalMinor: item.taxable_amount_minor + taxMinor,
            };
          }),
          { transaction },
        );
      }

      let reviewTaskId: string | null = null;
      if (needsReview) {
        const reviewTask = await ReviewTask.create(
          {
            organizationId: document.organizationId,
            documentId: document.id,
            invoiceId: invoice.id,
            reasonCodes: uniqueReasons,
            status: "PENDING_REVIEW",
          },
          { transaction },
        );
        reviewTaskId = reviewTask.id;
      }

      await document.update(
        {
          status: needsReview ? "NEEDS_REVIEW" : "READY_FOR_RECONCILIATION",
        },
        { transaction },
      );

      return {
        invoiceId: invoice.id,
        invoiceStatus,
        reviewTaskId,
        reasonCodes: uniqueReasons,
      };
    });
  }
}
