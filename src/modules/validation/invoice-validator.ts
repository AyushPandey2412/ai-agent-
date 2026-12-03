import type { ExtractedInvoiceProposal } from "../extraction/extraction.schema.js";

export const SUPPORTED_CURRENCIES = new Set(["INR", "USD", "EUR", "GBP"]);
export const DEFAULT_MIN_CONFIDENCE = 0.85;
export const DEFAULT_ROUNDING_TOLERANCE_MINOR = 1;

export interface ValidationIssue {
  code: string;
  message: string;
  severity: "ERROR" | "WARNING";
}

export interface ValidationResult {
  isValid: boolean;
  issues: ValidationIssue[];
  reasonCodes: string[];
}

export interface ValidateInvoiceOptions {
  referenceDate?: Date;
  minConfidence?: number;
  roundingToleranceMinor?: number;
}

const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const GSTIN_CHARSET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Validates Indian GSTIN format and Mod-36 check digit.
 * Note: Format validity is NOT proof of active GST registration.
 */
export function isValidGstin(gstin: string): boolean {
  const normalized = gstin.trim().toUpperCase();
  if (!GSTIN_REGEX.test(normalized)) {
    return false;
  }

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const codePoint = GSTIN_CHARSET.indexOf(normalized[i]!);
    if (codePoint === -1) return false;
    const factor = i % 2 === 0 ? 1 : 2;
    const product = codePoint * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }

  const checkCodePoint = (36 - (sum % 36)) % 36;
  return normalized[14] === GSTIN_CHARSET[checkCodePoint];
}

/**
 * Validates YYYY-MM-DD against real calendar dates (rejects e.g. 2026-02-30).
 */
export function isValidCalendarDate(dateStr: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Multiplies an integer minor amount by a decimal string using scaled integer math
 * (4 decimal places precision) with round-half-up, avoiding JS float drift.
 */
export function multiplyMinorByDecimal(
  minorAmount: number,
  decimalStr: string,
): number {
  const scale = 10_000;
  const negative = decimalStr.startsWith("-");
  const clean = negative ? decimalStr.slice(1) : decimalStr;
  const [wholePart = "0", fracPart = ""] = clean.split(".");
  const paddedFrac = (fracPart + "0000").slice(0, 4);
  const scaledFactor = Number(wholePart) * scale + Number(paddedFrac);
  const signedFactor = negative ? -scaledFactor : scaledFactor;

  const numerator = minorAmount * signedFactor;
  return Math.round(numerator / scale);
}

/**
 * Computes tax in minor units from taxableMinor * (taxRatePercent / 100) using scaled integer math.
 */
export function computeLineTaxMinor(
  taxableMinor: number,
  taxRatePercentStr: string,
): number {
  const scale = 10_000;
  const [wholePart = "0", fracPart = ""] = taxRatePercentStr.split(".");
  const paddedFrac = (fracPart + "0000").slice(0, 4);
  const scaledRate = Number(wholePart) * scale + Number(paddedFrac);
  return Math.round((taxableMinor * scaledRate) / (100 * scale));
}

/**
 * Runs all deterministic financial, date, GSTIN, tax-split, and confidence rules.
 */
export function validateExtractedInvoice(
  proposal: ExtractedInvoiceProposal,
  options: ValidateInvoiceOptions = {},
): ValidationResult {
  const issues: ValidationIssue[] = [];
  const referenceDate = options.referenceDate ?? new Date();
  const minConfidence = options.minConfidence ?? DEFAULT_MIN_CONFIDENCE;
  const tolerance =
    options.roundingToleranceMinor ?? DEFAULT_ROUNDING_TOLERANCE_MINOR;

  // 1. Required fields
  if (!proposal.invoice_number) {
    issues.push({
      code: "MISSING_INVOICE_NUMBER",
      message: "Invoice number is missing",
      severity: "ERROR",
    });
  }
  if (!proposal.invoice_date) {
    issues.push({
      code: "MISSING_INVOICE_DATE",
      message: "Invoice date is missing",
      severity: "ERROR",
    });
  }
  if (proposal.total_minor === null) {
    issues.push({
      code: "MISSING_TOTAL",
      message: "Invoice total is missing",
      severity: "ERROR",
    });
  }

  // 2. Date validity
  if (proposal.invoice_date) {
    if (!isValidCalendarDate(proposal.invoice_date)) {
      issues.push({
        code: "INVALID_INVOICE_DATE",
        message: `Impossible invoice date: ${proposal.invoice_date}`,
        severity: "ERROR",
      });
    } else {
      const invDateMs = Date.parse(`${proposal.invoice_date}T00:00:00Z`);
      const maxAllowedMs = referenceDate.getTime() + 24 * 60 * 60 * 1000;
      if (invDateMs > maxAllowedMs) {
        issues.push({
          code: "FUTURE_INVOICE_DATE",
          message: `Invoice date ${proposal.invoice_date} is in the future`,
          severity: "WARNING",
        });
      }
    }
  }

  if (proposal.due_date) {
    if (!isValidCalendarDate(proposal.due_date)) {
      issues.push({
        code: "INVALID_DUE_DATE",
        message: `Impossible due date: ${proposal.due_date}`,
        severity: "ERROR",
      });
    } else if (
      proposal.invoice_date &&
      isValidCalendarDate(proposal.invoice_date) &&
      proposal.due_date < proposal.invoice_date
    ) {
      issues.push({
        code: "DUE_DATE_BEFORE_INVOICE_DATE",
        message: "Due date cannot be earlier than invoice date",
        severity: "ERROR",
      });
    }
  }

  // 3. Currency
  if (!proposal.currency || !SUPPORTED_CURRENCIES.has(proposal.currency)) {
    issues.push({
      code: "UNSUPPORTED_CURRENCY",
      message: `Unsupported or missing currency: ${proposal.currency ?? "null"}`,
      severity: "ERROR",
    });
  }

  // 4. GSTIN format (if provided)
  if (proposal.vendor_gstin && !isValidGstin(proposal.vendor_gstin)) {
    issues.push({
      code: "INVALID_GSTIN_FORMAT",
      message: `Invalid GSTIN format or check digit: ${proposal.vendor_gstin}`,
      severity: "ERROR",
    });
  }

  // 5. Line arithmetic & subtotal
  let sumLineTaxable = 0;
  let sumLineTax = 0;

  for (let i = 0; i < proposal.items.length; i++) {
    const item = proposal.items[i]!;
    const expectedTaxable = multiplyMinorByDecimal(
      item.unit_price_minor,
      item.quantity,
    );
    if (Math.abs(expectedTaxable - item.taxable_amount_minor) > tolerance) {
      issues.push({
        code: "LINE_ARITHMETIC_MISMATCH",
        message: `Line ${i + 1} taxable amount (${item.taxable_amount_minor}) does not match quantity * unit_price (${expectedTaxable})`,
        severity: "ERROR",
      });
    }
    sumLineTaxable += item.taxable_amount_minor;
    sumLineTax += computeLineTaxMinor(
      item.taxable_amount_minor,
      item.tax_rate_percent,
    );
  }

  if (
    proposal.subtotal_minor !== null &&
    proposal.items.length > 0 &&
    Math.abs(sumLineTaxable - proposal.subtotal_minor) > tolerance * proposal.items.length
  ) {
    issues.push({
      code: "SUBTOTAL_MISMATCH",
      message: `Sum of line taxable amounts (${sumLineTaxable}) does not match subtotal (${proposal.subtotal_minor})`,
      severity: "ERROR",
    });
  }

  // 6. Tax split (CGST+SGST vs IGST)
  const cgst = proposal.cgst_minor ?? 0;
  const sgst = proposal.sgst_minor ?? 0;
  const igst = proposal.igst_minor ?? 0;
  const totalTax = cgst + sgst + igst;

  if ((cgst > 0 || sgst > 0) && igst > 0) {
    issues.push({
      code: "MIXED_TAX_REGIME",
      message: "Invoice cannot combine CGST/SGST with IGST",
      severity: "ERROR",
    });
  }

  if (cgst !== sgst) {
    issues.push({
      code: "CGST_SGST_ASYMMETRY",
      message: `CGST (${cgst}) and SGST (${sgst}) must be equal`,
      severity: "ERROR",
    });
  }

  if (
    proposal.items.length > 0 &&
    Math.abs(sumLineTax - totalTax) > tolerance * proposal.items.length
  ) {
    issues.push({
      code: "TAX_TOTAL_MISMATCH",
      message: `Expected line taxes (${sumLineTax}) do not match invoice taxes (${totalTax})`,
      severity: "ERROR",
    });
  }

  // 7. Grand total
  if (proposal.subtotal_minor !== null && proposal.total_minor !== null) {
    const expectedTotal = proposal.subtotal_minor + totalTax;
    if (Math.abs(expectedTotal - proposal.total_minor) > tolerance) {
      issues.push({
        code: "GRAND_TOTAL_MISMATCH",
        message: `Subtotal + taxes (${expectedTotal}) does not match total (${proposal.total_minor})`,
        severity: "ERROR",
      });
    }
  }

  // 8. Confidence & missing_fields
  if (proposal.confidence < minConfidence || proposal.missing_fields.length > 0) {
    issues.push({
      code: "LOW_CONFIDENCE_OR_MISSING_FIELDS",
      message: `Confidence (${proposal.confidence}) below threshold or missing fields reported`,
      severity: "WARNING",
    });
  }

  const reasonCodes = Array.from(new Set(issues.map((issue) => issue.code)));

  return {
    isValid: issues.length === 0,
    issues,
    reasonCodes,
  };
}
