export interface ImportBankCsvInput {
  filename: string | undefined;
  buffer: Buffer;
  truncated: boolean;
}
