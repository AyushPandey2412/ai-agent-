import { Op, type Sequelize } from "sequelize";
import { BankImport } from "../../database/models/bank-import.model.js";
import { BankTransaction } from "../../database/models/bank-transaction.model.js";
import {
  AppError,
  conflictError,
  notFoundError,
  validationError,
} from "../../shared/errors.js";
import {
  computeSha256,
  sanitizeOriginalFilename,
} from "../documents/file-validator.js";
import type { ImportBankCsvInput } from "./bank-import.types.js";
import {
  parseBankCsv,
  type ParsedBankTransactionRow,
} from "./csv-parser.js";

export class BankImportService {
  private readonly sequelize: Sequelize;
  private readonly maxUploadBytes: number;

  constructor(sequelize: Sequelize, maxUploadBytes: number) {
    this.sequelize = sequelize;
    this.maxUploadBytes = maxUploadBytes;
  }

  async importCsv(
    organizationId: string,
    importedBy: string,
    input: ImportBankCsvInput,
  ) {
    if (input.truncated || input.buffer.length > this.maxUploadBytes) {
      throw new AppError(
        413,
        "FILE_TOO_LARGE",
        `CSV exceeds maximum allowed size of ${this.maxUploadBytes} bytes`,
      );
    }

    if (input.buffer.length === 0) {
      throw validationError("Uploaded CSV file is empty");
    }

    const checksum = computeSha256(input.buffer);
    const existingImport = await BankImport.findOne({
      where: { organizationId, checksum },
    });
    if (existingImport) {
      throw conflictError(
        `Duplicate bank import: identical CSV already imported (${existingImport.id})`,
      );
    }

    const csvText = input.buffer.toString("utf8");
    const parsed = parseBankCsv(csvText);

    const seenInFile = new Set<string>();
    const uniqueCandidateRows: ParsedBankTransactionRow[] = [];
    let inFileSkipped = 0;

    for (const row of parsed.validRows) {
      if (seenInFile.has(row.dedupKey)) {
        inFileSkipped++;
        continue;
      }
      seenInFile.add(row.dedupKey);
      uniqueCandidateRows.push(row);
    }

    const result = await this.sequelize.transaction(async (transaction) => {
      const dedupKeys = uniqueCandidateRows.map((r) => r.dedupKey);
      const existingTxns =
        dedupKeys.length > 0
          ? await BankTransaction.findAll({
              where: {
                organizationId,
                dedupKey: { [Op.in]: dedupKeys },
              },
              attributes: ["dedupKey"],
              transaction,
            })
          : [];

      const existingKeySet = new Set(existingTxns.map((t) => t.dedupKey));
      const rowsToInsert = uniqueCandidateRows.filter(
        (r) => !existingKeySet.has(r.dedupKey),
      );
      const skippedCount =
        inFileSkipped + (uniqueCandidateRows.length - rowsToInsert.length);
      const invalidCount = parsed.rowErrors.length;
      const status = invalidCount > 0 ? "COMPLETED_WITH_ERRORS" : "COMPLETED";

      const bankImport = await BankImport.create(
        {
          organizationId,
          filename: sanitizeOriginalFilename(input.filename),
          checksum,
          status,
          totalRows: parsed.totalRows,
          importedCount: rowsToInsert.length,
          skippedCount,
          invalidCount,
          rowErrors: parsed.rowErrors,
          importedBy,
        },
        { transaction },
      );

      if (rowsToInsert.length > 0) {
        await BankTransaction.bulkCreate(
          rowsToInsert.map((r) => ({
            organizationId,
            bankImportId: bankImport.id,
            rowNumber: r.rowNumber,
            externalReference: r.externalReference,
            dedupKey: r.dedupKey,
            transactionDate: r.transactionDate,
            amountMinor: r.amountMinor,
            currency: r.currency,
            description: r.description,
            counterparty: r.counterparty,
            counterpartyNormalized: r.counterpartyNormalized,
          })),
          { transaction },
        );
      }

      return bankImport;
    });

    return {
      import_id: result.id,
      status: result.status,
      total_rows: result.totalRows,
      imported_count: result.importedCount,
      skipped_count: result.skippedCount,
      invalid_count: result.invalidCount,
      row_errors: result.rowErrors,
    };
  }

  async getById(organizationId: string, id: string) {
    const bankImport = await BankImport.findOne({
      where: { id, organizationId },
    });
    if (!bankImport) {
      throw notFoundError("Bank import not found");
    }
    return bankImport;
  }
}
