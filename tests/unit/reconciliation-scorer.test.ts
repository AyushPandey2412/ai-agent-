import { describe, expect, it } from "vitest";
import { scoreReconciliationCandidate } from "../../src/modules/reconciliation/reconciliation-scorer.js";

describe("scoreReconciliationCandidate", () => {
  const baseInvoice = {
    id: "inv-1",
    invoiceNumber: "INV-1001",
    invoiceDate: "2026-11-20",
    dueDate: "2026-12-20",
    currency: "INR",
    remainingMinor: 5900000,
    vendorNormalizedName: "ABC TECHNOLOGIES PVT LTD",
  };

  it("scores an exact match (amount + reference + vendor + date) at 1.0", () => {
    const result = scoreReconciliationCandidate(baseInvoice, {
      id: "txn-1",
      transactionDate: "2026-12-10",
      availableMinor: 5900000,
      currency: "INR",
      description: "NEFT PAYMENT INV-1001",
      counterpartyNormalized: "ABC TECHNOLOGIES PVT LTD",
      externalReference: "UTR-001",
    });

    expect(result).not.toBeNull();
    expect(result!.score).toBe(1);
    expect(result!.matchType).toBe("EXACT");
    expect(result!.allocatedMinor).toBe(5900000);
    expect(result!.reasonCodes).toEqual([
      "EXACT_AMOUNT",
      "REFERENCE_MATCH",
      "VENDOR_EXACT",
      "DATE_WITHIN_15D",
    ]);
  });

  it("scores a partial payment candidate and caps allocatedMinor at available amount", () => {
    const result = scoreReconciliationCandidate(baseInvoice, {
      id: "txn-2",
      transactionDate: "2026-11-28",
      availableMinor: 2000000,
      currency: "INR",
      description: "PARTIAL PAYMENT INV-1001",
      counterpartyNormalized: "ABC TECHNOLOGIES",
      externalReference: null,
    });

    expect(result).not.toBeNull();
    expect(result!.matchType).toBe("PARTIAL");
    expect(result!.allocatedMinor).toBe(2000000);
    expect(result!.reasonCodes).toContain("PARTIAL_PAYMENT_CANDIDATE");
    expect(result!.reasonCodes).toContain("REFERENCE_MATCH");
  });

  it("returns null for currency mismatch or low-score unrelated transactions", () => {
    expect(
      scoreReconciliationCandidate(baseInvoice, {
        id: "txn-3",
        transactionDate: "2026-11-25",
        availableMinor: 5900000,
        currency: "USD",
        description: "INV-1001",
        counterpartyNormalized: "ABC TECHNOLOGIES PVT LTD",
        externalReference: null,
      }),
    ).toBeNull();

    expect(
      scoreReconciliationCandidate(baseInvoice, {
        id: "txn-4",
        transactionDate: "2025-01-01",
        availableMinor: 9999900,
        currency: "INR",
        description: "OFFICE RENT",
        counterpartyNormalized: "UNRELATED LANDLORD",
        externalReference: null,
      }),
    ).toBeNull();
  });
});
