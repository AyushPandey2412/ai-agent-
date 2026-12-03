import { describe, expect, it } from "vitest";
import {
  buildBankTransactionDedupKey,
  parseAmountToMinor,
  parseBankCsv,
  parseCsvLine,
} from "../../src/modules/bank-transactions/csv-parser.js";

describe("parseAmountToMinor", () => {
  it("converts decimal currency strings to integer minor units without float drift", () => {
    expect(parseAmountToMinor("11,800.50")).toBe(1180050);
    expect(parseAmountToMinor("500")).toBe(50000);
    expect(parseAmountToMinor("-250.05")).toBe(-25005);
    expect(parseAmountToMinor("19.99")).toBe(1999);
  });

  it("rejects >2 decimal places or invalid strings", () => {
    expect(() => parseAmountToMinor("10.123")).toThrow();
    expect(() => parseAmountToMinor("abc")).toThrow();
  });
});

describe("parseCsvLine & parseBankCsv", () => {
  it("parses quoted CSV fields with commas", () => {
    expect(
      parseCsvLine('2026-11-25,"59,000.00",INR,"NEFT INV-1001, ref",ABC Tech,UTR123'),
    ).toEqual([
      "2026-11-25",
      "59,000.00",
      "INR",
      "NEFT INV-1001, ref",
      "ABC Tech",
      "UTR123",
    ]);
  });

  it("collects row-level errors while keeping valid rows", () => {
    const csv = [
      "transaction_date,amount,currency,description,counterparty,external_reference",
      "2026-11-25,59000.00,INR,NEFT INV-1001,ABC Technologies,UTR-001",
      "2026-02-30,100.00,INR,Impossible date,Vendor X,UTR-002",
      "2026-11-26,0,INR,Zero amount,Vendor Y,UTR-003",
      "2026-11-27,1500.00,XYZ,Bad currency,Vendor Z,",
    ].join("\n");

    const parsed = parseBankCsv(csv);
    expect(parsed.totalRows).toBe(4);
    expect(parsed.validRows).toHaveLength(1);
    expect(parsed.validRows[0]!.amountMinor).toBe(5900000);
    expect(parsed.validRows[0]!.counterpartyNormalized).toBe("ABC TECHNOLOGIES");
    expect(parsed.rowErrors).toHaveLength(3);
    expect(parsed.rowErrors.map((e) => e.code)).toEqual([
      "INVALID_DATE",
      "INVALID_AMOUNT",
      "UNSUPPORTED_CURRENCY",
    ]);
  });

  it("builds stable dedup keys from external_reference or composite fingerprint", () => {
    const k1 = buildBankTransactionDedupKey({
      externalReference: "UTR-99",
      transactionDate: "2026-11-25",
      amountMinor: 10000,
      currency: "INR",
      description: "Payment",
      counterparty: "ABC",
    });
    expect(k1).toBe("ext:UTR-99");

    const fp1 = buildBankTransactionDedupKey({
      externalReference: null,
      transactionDate: "2026-11-25",
      amountMinor: 10000,
      currency: "INR",
      description: "Payment  INV-1",
      counterparty: "abc  tech",
    });
    const fp2 = buildBankTransactionDedupKey({
      externalReference: null,
      transactionDate: "2026-11-25",
      amountMinor: 10000,
      currency: "INR",
      description: "PAYMENT INV-1",
      counterparty: "ABC TECH",
    });
    expect(fp1).toMatch(/^fp:[0-9a-f]{64}$/);
    expect(fp1).toBe(fp2);
  });
});
