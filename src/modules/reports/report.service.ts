import { Op } from "sequelize";
import { AuditLog } from "../../database/models/audit-log.model.js";
import { Invoice } from "../../database/models/invoice.model.js";
import { Vendor } from "../../database/models/vendor.model.js";
import type { ExportInvoicesQuery } from "./report.types.js";

/**
 * Formats integer minor units (e.g. paise) as a 2-decimal string without JS floats.
 */
export function minorToDecimalString(minor: string | number): string {
  const value = BigInt(minor);
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole.toString()}.${frac}`;
}

/**
 * Neutralizes CSV formula injection (=, +, -, @, tab, CR) and quotes RFC-4180 cells.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function formatInvoicesCsv(invoices: Invoice[]): string {
  const headers = [
    "invoice_id",
    "invoice_number",
    "vendor_name",
    "vendor_gstin",
    "invoice_date",
    "due_date",
    "currency",
    "subtotal",
    "cgst",
    "sgst",
    "igst",
    "total",
    "status",
  ];

  const rows = invoices.map((inv) => {
    const vendor = inv.get("vendor") as Vendor | undefined;
    return [
      escapeCsvCell(inv.id),
      escapeCsvCell(inv.invoiceNumber),
      escapeCsvCell(vendor?.normalizedName ?? ""),
      escapeCsvCell(vendor?.gstin ?? ""),
      escapeCsvCell(inv.invoiceDate),
      escapeCsvCell(inv.dueDate),
      escapeCsvCell(inv.currency),
      escapeCsvCell(minorToDecimalString(inv.subtotalMinor)),
      escapeCsvCell(minorToDecimalString(inv.cgstMinor)),
      escapeCsvCell(minorToDecimalString(inv.sgstMinor)),
      escapeCsvCell(minorToDecimalString(inv.igstMinor)),
      escapeCsvCell(minorToDecimalString(inv.totalMinor)),
      escapeCsvCell(inv.status),
    ].join(",");
  });

  return [headers.join(","), ...rows].join("\n");
}

export class ReportService {
  async exportInvoicesCsv(
    organizationId: string,
    actorId: string,
    query: ExportInvoicesQuery,
  ): Promise<string> {
    const where: Record<string, unknown> = { organizationId };
    if (query.status) {
      where.status = query.status;
    }
    if (query.from_date || query.to_date) {
      where.invoiceDate = {
        ...(query.from_date ? { [Op.gte]: query.from_date } : {}),
        ...(query.to_date ? { [Op.lte]: query.to_date } : {}),
      };
    }

    const invoices = await Invoice.findAll({
      where,
      include: [{ model: Vendor, as: "vendor" }],
      order: [["createdAt", "DESC"]],
    });

    const csv = formatInvoicesCsv(invoices);

    await AuditLog.create({
      organizationId,
      actorId,
      entityType: "report",
      entityId: organizationId,
      action: "REPORT_EXPORTED",
      beforeJson: null,
      afterJson: {
        format: "csv",
        rowCount: invoices.length,
        status: query.status ?? null,
        fromDate: query.from_date ?? null,
        toDate: query.to_date ?? null,
      },
    });

    return csv;
  }
}
