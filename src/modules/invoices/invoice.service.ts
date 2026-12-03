import type { Sequelize } from "sequelize";
import { AuditLog } from "../../database/models/audit-log.model.js";
import { InvoiceItem } from "../../database/models/invoice-item.model.js";
import { Invoice } from "../../database/models/invoice.model.js";
import { Vendor } from "../../database/models/vendor.model.js";
import { notFoundError, validationError } from "../../shared/errors.js";
import {
  isValidCalendarDate,
  SUPPORTED_CURRENCIES,
} from "../validation/invoice-validator.js";
import type { ListInvoicesQuery, PatchInvoiceInput } from "./invoice.types.js";

export class InvoiceService {
  private readonly sequelize: Sequelize;

  constructor(sequelize: Sequelize) {
    this.sequelize = sequelize;
  }

  async list(organizationId: string, query: ListInvoicesQuery) {
    const where: Record<string, unknown> = { organizationId };
    if (query.status) {
      where.status = query.status;
    }

    const { rows, count } = await Invoice.findAndCountAll({
      where,
      order: [["createdAt", "DESC"]],
      limit: query.limit,
      offset: query.offset,
    });

    return {
      invoices: rows,
      pagination: { total: count, limit: query.limit, offset: query.offset },
    };
  }

  async getById(organizationId: string, id: string) {
    const invoice = await Invoice.findOne({
      where: { id, organizationId },
      include: [
        { model: InvoiceItem, as: "items" },
        { model: Vendor, as: "vendor" },
      ],
    });

    if (!invoice) {
      throw notFoundError("Invoice not found");
    }

    return invoice;
  }

  async patch(
    organizationId: string,
    actorId: string,
    id: string,
    body: PatchInvoiceInput,
  ) {
    if (body.invoice_date && !isValidCalendarDate(body.invoice_date)) {
      throw validationError("Invalid calendar date for invoice_date");
    }
    if (body.due_date && !isValidCalendarDate(body.due_date)) {
      throw validationError("Invalid calendar date for due_date");
    }
    if (body.currency && !SUPPORTED_CURRENCIES.has(body.currency)) {
      throw validationError(`Unsupported currency: ${body.currency}`);
    }

    return this.sequelize.transaction(async (transaction) => {
      const invoice = await Invoice.findOne({
        where: { id, organizationId },
        transaction,
      });

      if (!invoice) {
        throw notFoundError("Invoice not found");
      }

      const beforeJson = {
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate,
        dueDate: invoice.dueDate,
        currency: invoice.currency,
        subtotalMinor: invoice.subtotalMinor,
        cgstMinor: invoice.cgstMinor,
        sgstMinor: invoice.sgstMinor,
        igstMinor: invoice.igstMinor,
        totalMinor: invoice.totalMinor,
      };

      const updates: Partial<{
        invoiceNumber: string;
        invoiceDate: string;
        dueDate: string | null;
        currency: string;
        subtotalMinor: number;
        cgstMinor: number;
        sgstMinor: number;
        igstMinor: number;
        totalMinor: number;
      }> = {};

      if (body.invoice_number !== undefined) updates.invoiceNumber = body.invoice_number;
      if (body.invoice_date !== undefined) updates.invoiceDate = body.invoice_date;
      if (body.due_date !== undefined) updates.dueDate = body.due_date;
      if (body.currency !== undefined) updates.currency = body.currency;
      if (body.subtotal_minor !== undefined) updates.subtotalMinor = body.subtotal_minor;
      if (body.cgst_minor !== undefined) updates.cgstMinor = body.cgst_minor;
      if (body.sgst_minor !== undefined) updates.sgstMinor = body.sgst_minor;
      if (body.igst_minor !== undefined) updates.igstMinor = body.igst_minor;
      if (body.total_minor !== undefined) updates.totalMinor = body.total_minor;

      await invoice.update(updates, { transaction });

      await AuditLog.create(
        {
          organizationId,
          actorId,
          entityType: "invoice",
          entityId: invoice.id,
          action: "INVOICE_CORRECTED",
          beforeJson,
          afterJson: { ...beforeJson, ...updates, reason: body.reason },
        },
        { transaction },
      );

      return invoice;
    });
  }
}
