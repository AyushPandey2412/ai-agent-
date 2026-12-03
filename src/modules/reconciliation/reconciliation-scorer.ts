import type { ReconciliationMatchType } from "../../database/models/reconciliation-match.model.js";

export const DEFAULT_MIN_MATCH_SCORE = 0.5;

export interface ReconciliationInvoiceInput {
  id: string;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  currency: string;
  remainingMinor: number;
  vendorNormalizedName: string | null;
}

export interface ReconciliationTransactionInput {
  id: string;
  transactionDate: string;
  availableMinor: number;
  currency: string;
  description: string;
  counterpartyNormalized: string | null;
  externalReference: string | null;
}

export interface ScoredMatchCandidate {
  invoiceId: string;
  bankTransactionId: string;
  allocatedMinor: number;
  score: number;
  matchType: ReconciliationMatchType;
  reasonCodes: string[];
}

function daysBetweenIsoDates(a: string, b: string): number {
  const msA = Date.parse(`${a}T00:00:00Z`);
  const msB = Date.parse(`${b}T00:00:00Z`);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return Infinity;
  return Math.abs(Math.round((msA - msB) / (1000 * 60 * 60 * 24)));
}

function hasTokenOverlap(a: string, b: string): boolean {
  const tokensA = new Set(a.split(/\s+/).filter((t) => t.length >= 3));
  const tokensB = b.split(/\s+/).filter((t) => t.length >= 3);
  return tokensB.some((t) => tokensA.has(t));
}

/**
 * Scores a single (invoice, bank_transaction) pair using deterministic signals:
 * - Amount (40%): exact remaining match, 1% fee tolerance, or partial payment
 * - Reference (30%): invoice number present in description or external reference
 * - Vendor (20%): exact or token overlap with counterparty_normalized
 * - Date proximity (10%): <= 15 days or <= 45 days
 */
export function scoreReconciliationCandidate(
  invoice: ReconciliationInvoiceInput,
  txn: ReconciliationTransactionInput,
  minScore = DEFAULT_MIN_MATCH_SCORE,
): ScoredMatchCandidate | null {
  if (
    invoice.currency !== txn.currency ||
    invoice.remainingMinor <= 0 ||
    txn.availableMinor <= 0
  ) {
    return null;
  }

  let score = 0;
  const reasonCodes: string[] = [];
  let isExactAmount = false;
  let isPartialAmount = false;

  // 1. Amount signal (0.40 max)
  if (txn.availableMinor === invoice.remainingMinor) {
    score += 0.4;
    isExactAmount = true;
    reasonCodes.push("EXACT_AMOUNT");
  } else if (
    Math.abs(txn.availableMinor - invoice.remainingMinor) <=
    Math.max(100, Math.round(invoice.remainingMinor * 0.01))
  ) {
    score += 0.25;
    reasonCodes.push("NEAR_AMOUNT_WITHIN_1PCT");
  } else if (txn.availableMinor < invoice.remainingMinor) {
    score += 0.15;
    isPartialAmount = true;
    reasonCodes.push("PARTIAL_PAYMENT_CANDIDATE");
  }

  // 2. Reference signal (0.30 max)
  let hasReferenceMatch = false;
  if (invoice.invoiceNumber) {
    const needle = invoice.invoiceNumber.trim().toUpperCase();
    const haystack = `${txn.description} ${txn.externalReference ?? ""}`.toUpperCase();
    if (needle.length >= 2 && haystack.includes(needle)) {
      score += 0.3;
      hasReferenceMatch = true;
      reasonCodes.push("REFERENCE_MATCH");
    }
  }

  // 3. Vendor signal (0.20 max)
  let hasExactVendor = false;
  if (invoice.vendorNormalizedName && txn.counterpartyNormalized) {
    if (invoice.vendorNormalizedName === txn.counterpartyNormalized) {
      score += 0.2;
      hasExactVendor = true;
      reasonCodes.push("VENDOR_EXACT");
    } else if (
      invoice.vendorNormalizedName.includes(txn.counterpartyNormalized) ||
      txn.counterpartyNormalized.includes(invoice.vendorNormalizedName) ||
      hasTokenOverlap(invoice.vendorNormalizedName, txn.counterpartyNormalized)
    ) {
      score += 0.12;
      reasonCodes.push("VENDOR_SIMILAR");
    }
  }

  // 4. Date proximity (0.10 max)
  const anchorDate = invoice.dueDate ?? invoice.invoiceDate;
  if (anchorDate) {
    const diffDays = daysBetweenIsoDates(anchorDate, txn.transactionDate);
    if (diffDays <= 15) {
      score += 0.1;
      reasonCodes.push("DATE_WITHIN_15D");
    } else if (diffDays <= 45) {
      score += 0.05;
      reasonCodes.push("DATE_WITHIN_45D");
    }
  }

  const roundedScore = Math.round(score * 1000) / 1000;
  if (roundedScore < minScore) {
    return null;
  }

  let matchType: ReconciliationMatchType = "FUZZY";
  if (isExactAmount && (hasReferenceMatch || hasExactVendor)) {
    matchType = "EXACT";
  } else if (isPartialAmount) {
    matchType = "PARTIAL";
  }

  return {
    invoiceId: invoice.id,
    bankTransactionId: txn.id,
    allocatedMinor: Math.min(invoice.remainingMinor, txn.availableMinor),
    score: roundedScore,
    matchType,
    reasonCodes,
  };
}
