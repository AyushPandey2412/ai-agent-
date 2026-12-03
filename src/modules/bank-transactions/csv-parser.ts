import { createHash } from "node:crypto";
import type { BankImportRowError } from "../../database/models/bank-import.model.js";
import { validationError } from "../../shared/errors.js";
import {
  isValidCalendarDate,
  SUPPORTED_CURRENCIES,
} from "../validation/invoice-validator.js";
import { normalizeVendorName } from "../vendors/vendor.service.js";

export const MAX_CSV_ROWS = 5000;

export interface ParsedBankTransactionRow {
  rowNumber: number;
  transactionDate: string;
  amountMinor: number;
  currency: string;
  description: string;
  counterparty: string | null;
  counterpartyNormalized: string | null;
  externalReference: string | null;
  dedupKey: string;
}

export interface BankCsvParseResult {
  totalRows: number;
  validRows: ParsedBankTransactionRow[];
  rowErrors: BankImportRowError[];
}

/**
 * Parses a decimal currency string (e.g. "11,800.50" or "-500") into integer minor units
 * using string splitting—never JavaScript floating-point multiplication.
 */
export function parseAmountToMinor(rawAmount: string): number {
  const cleaned = rawAmount.trim().replace(/,/g, "");
  const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(cleaned);
  if (!match) {
    throw new Error(`Invalid amount format: "${rawAmount}"`);
  }

  const sign = match[1] === "-" ? -1 : 1;
  const whole = match[2]!;
  const frac = match[3] ?? "";

  if (frac.length > 2) {
    throw new Error(`Amount has more than 2 decimal places: "${rawAmount}"`);
  }

  const minor = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`Amount exceeds safe integer range: "${rawAmount}"`);
  }

  return sign * minor;
}

/**
 * Parses a single RFC-4180 CSV line supporting quoted fields and escaped quotes ("").
 */
export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Unterminated quoted CSV field");
  }

  fields.push(current.trim());
  return fields;
}

/**
 * Computes a deterministic deduplication key:
 * - Uses external_reference when present.
 * - Falls back to a SHA-256 composite fingerprint otherwise.
 */
export function buildBankTransactionDedupKey(input: {
  externalReference: string | null;
  transactionDate: string;
  amountMinor: number;
  currency: string;
  description: string;
  counterparty: string | null;
}): string {
  if (input.externalReference) {
    return `ext:${input.externalReference.trim()}`;
  }

  const normalizedDesc = input.description.trim().replace(/\s+/g, " ").toUpperCase();
  const normalizedCp = input.counterparty
    ? normalizeVendorName(input.counterparty)
    : "";
  const canonical = `${input.transactionDate}|${input.amountMinor}|${input.currency}|${normalizedDesc}|${normalizedCp}`;
  const digest = createHash("sha256").update(canonical).digest("hex");
  return `fp:${digest}`;
}

/**
 * Parses and validates a bank statement CSV using the documented template:
 * transaction_date,amount,currency,description,counterparty,external_reference
 */
export function parseBankCsv(
  csvText: string,
  maxRows = MAX_CSV_ROWS,
): BankCsvParseResult {
  const withoutBom = csvText.replace(/^\uFEFF/, "");
  const lines = withoutBom
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw validationError(
      "CSV must include a header row and at least one transaction row",
    );
  }

  const headers = parseCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const requiredHeaders = ["transaction_date", "amount", "currency", "description"];
  for (const req of requiredHeaders) {
    if (!headers.includes(req)) {
      throw validationError(`Missing required CSV header: ${req}`);
    }
  }

  const dataLines = lines.slice(1);
  if (dataLines.length > maxRows) {
    throw validationError(
      `CSV exceeds maximum row limit of ${maxRows} (found ${dataLines.length})`,
    );
  }

  const colIndex = (name: string) => headers.indexOf(name);
  const idxDate = colIndex("transaction_date");
  const idxAmount = colIndex("amount");
  const idxCurrency = colIndex("currency");
  const idxDescription = colIndex("description");
  const idxCounterparty = colIndex("counterparty");
  const idxExternalRef = colIndex("external_reference");

  const validRows: ParsedBankTransactionRow[] = [];
  const rowErrors: BankImportRowError[] = [];

  for (let i = 0; i < dataLines.length; i++) {
    const rowNumber = i + 2; // 1-based including header row
    let cols: string[];
    try {
      cols = parseCsvLine(dataLines[i]!);
    } catch (err) {
      rowErrors.push({
        rowNumber,
        code: "MALFORMED_CSV_ROW",
        message: err instanceof Error ? err.message : "Malformed CSV row",
      });
      continue;
    }

    const transactionDate = cols[idxDate] ?? "";
    const rawAmount = cols[idxAmount] ?? "";
    const currency = (cols[idxCurrency] ?? "").toUpperCase();
    const description = cols[idxDescription] ?? "";
    const counterparty =
      idxCounterparty >= 0 && cols[idxCounterparty] ? cols[idxCounterparty]! : null;
    const externalReference =
      idxExternalRef >= 0 && cols[idxExternalRef] ? cols[idxExternalRef]! : null;

    if (!isValidCalendarDate(transactionDate)) {
      rowErrors.push({
        rowNumber,
        code: "INVALID_DATE",
        message: `Invalid transaction_date: "${transactionDate}"`,
      });
      continue;
    }

    let amountMinor: number;
    try {
      amountMinor = parseAmountToMinor(rawAmount);
      if (amountMinor === 0) {
        throw new Error("Amount must be non-zero");
      }
    } catch (err) {
      rowErrors.push({
        rowNumber,
        code: "INVALID_AMOUNT",
        message: err instanceof Error ? err.message : "Invalid amount",
      });
      continue;
    }

    if (!SUPPORTED_CURRENCIES.has(currency)) {
      rowErrors.push({
        rowNumber,
        code: "UNSUPPORTED_CURRENCY",
        message: `Unsupported currency: "${currency}"`,
      });
      continue;
    }

    if (!description) {
      rowErrors.push({
        rowNumber,
        code: "MISSING_DESCRIPTION",
        message: "Description is required",
      });
      continue;
    }

    const dedupKey = buildBankTransactionDedupKey({
      externalReference,
      transactionDate,
      amountMinor,
      currency,
      description,
      counterparty,
    });

    validRows.push({
      rowNumber,
      transactionDate,
      amountMinor,
      currency,
      description,
      counterparty,
      counterpartyNormalized: counterparty
        ? normalizeVendorName(counterparty)
        : null,
      externalReference,
      dedupKey,
    });
  }

  return {
    totalRows: dataLines.length,
    validRows,
    rowErrors,
  };
}
