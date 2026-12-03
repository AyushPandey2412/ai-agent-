import { describe, expect, it } from "vitest";
import type { ExtractedInvoiceProposal } from "../../src/modules/extraction/extraction.schema.js";
import {
  isValidCalendarDate,
  isValidGstin,
  multiplyMinorByDecimal,
  validateExtractedInvoice,
} from "../../src/modules/validation/invoice-validator.js";

function makeValidProposal(
  overrides: Partial<ExtractedInvoiceProposal> = {},
): ExtractedInvoiceProposal {
  return {
    vendor_name: "ABC Technologies Pvt Ltd",
    vendor_gstin: "27ABCDE1234F1Z0",
    invoice_number: "INV-1001",
    invoice_date: "2026-11-20",
    due_date: "2026-12-20",
    currency: "INR",
    items: [
      {
        description: "Laptop",
        quantity: "1",
        unit_price_minor: 5000000,
        taxable_amount_minor: 5000000,
        tax_rate_percent: "18",
      },
    ],
    subtotal_minor: 5000000,
    cgst_minor: 450000,
    sgst_minor: 450000,
    igst_minor: 0,
    total_minor: 5900000,
    source_evidence: { invoice_number: "INV-1001" },
    missing_fields: [],
    confidence: 0.94,
    ...overrides,
  };
}

describe("deterministic invoice validator", () => {
  const refDate = new Date("2026-12-01T00:00:00Z");

  it("passes a valid CGST+SGST invoice", () => {
    const result = validateExtractedInvoice(makeValidProposal(), {
      referenceDate: refDate,
    });
    expect(result.isValid).toBe(true);
    expect(result.reasonCodes).toEqual([]);
  });

  it("passes a valid IGST interstate invoice", () => {
    const result = validateExtractedInvoice(
      makeValidProposal({
        cgst_minor: 0,
        sgst_minor: 0,
        igst_minor: 900000,
      }),
      { referenceDate: refDate },
    );
    expect(result.isValid).toBe(true);
  });

  it("flags grand total mismatch, mixed tax regimes, and CGST/SGST asymmetry", () => {
    const result = validateExtractedInvoice(
      makeValidProposal({
        cgst_minor: 450000,
        sgst_minor: 400000,
        igst_minor: 50000,
        total_minor: 6000000,
      }),
      { referenceDate: refDate },
    );
    expect(result.isValid).toBe(false);
    expect(result.reasonCodes).toContain("MIXED_TAX_REGIME");
    expect(result.reasonCodes).toContain("CGST_SGST_ASYMMETRY");
    expect(result.reasonCodes).toContain("GRAND_TOTAL_MISMATCH");
  });

  it("rejects impossible calendar dates and invalid GSTIN check digits", () => {
    expect(isValidCalendarDate("2026-02-30")).toBe(false);
    expect(isValidCalendarDate("2026-02-28")).toBe(true);
    expect(isValidGstin("27ABCDE1234F1Z0")).toBe(true);
    expect(isValidGstin("27ABCDE1234F1Z5")).toBe(false);

    const result = validateExtractedInvoice(
      makeValidProposal({
        invoice_date: "2026-02-30",
        vendor_gstin: "27ABCDE1234F1Z5",
      }),
      { referenceDate: refDate },
    );
    expect(result.reasonCodes).toContain("INVALID_INVOICE_DATE");
    expect(result.reasonCodes).toContain("INVALID_GSTIN_FORMAT");
  });

  it("performs decimal-safe minor-unit multiplication without float drift", () => {
    expect(multiplyMinorByDecimal(10005, "1.5")).toBe(15008);
    expect(multiplyMinorByDecimal(1999, "3")).toBe(5997);
  });
});
