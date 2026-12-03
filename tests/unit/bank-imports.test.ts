import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../apps/api/src/app.js";
import { BankImport } from "../../src/database/models/bank-import.model.js";
import { BankTransaction } from "../../src/database/models/bank-transaction.model.js";
import { OrganizationMember } from "../../src/database/models/organization-member.model.js";
import { createSequelize } from "../../src/database/sequelize.js";
import { signAccessToken } from "../../src/modules/auth/jwt.js";

const TEST_SECRET = "test_secret_that_is_at_least_32_characters_long";
const USER_A = "11111111-1111-4111-8111-111111111111";
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const IMPORT_1 = "12121212-1212-4121-8121-121212121212";

function createCsvMultipartBody(filename: string, csvText: string) {
  const boundary = "----LedgerAICsvBoundary";
  const payload = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: text/csv\r\n\r\n${csvText}\r\n--${boundary}--\r\n`,
  );
  return { boundary, payload };
}

function createTestAppWithMockTx() {
  const sequelize = createSequelize("postgres://ledger:ledger@localhost:5432/ledger_ai");
  vi.spyOn(sequelize, "transaction").mockImplementation((async (
    cb: (tx: unknown) => Promise<unknown>,
  ) => cb({})) as unknown as typeof sequelize.transaction);

  return buildApp({
    logger: false,
    sequelize,
    jwtSecret: TEST_SECRET,
    healthDeps: {
      checkDatabase: async () => {},
      checkRedis: async () => {},
    },
  });
}

describe("bank CSV import routes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("imports valid rows, skips duplicate rows, and reports row-level errors", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);
    vi.spyOn(BankImport, "findOne").mockResolvedValueOnce(null);
    vi.spyOn(BankTransaction, "findAll").mockResolvedValueOnce([]);

    const createImportSpy = vi.spyOn(BankImport, "create").mockResolvedValueOnce({
      id: IMPORT_1,
      status: "COMPLETED_WITH_ERRORS",
      totalRows: 3,
      importedCount: 1,
      skippedCount: 1,
      invalidCount: 1,
      rowErrors: [{ rowNumber: 4, code: "INVALID_DATE", message: "bad" }],
    } as unknown as BankImport);

    const bulkCreateSpy = vi
      .spyOn(BankTransaction, "bulkCreate")
      .mockResolvedValueOnce([]);

    const csv = [
      "transaction_date,amount,currency,description,counterparty,external_reference",
      "2026-11-25,59000.00,INR,NEFT INV-1001,ABC Tech,UTR-1",
      "2026-11-25,59000.00,INR,NEFT INV-1001,ABC Tech,UTR-1",
      "2026-02-30,100.00,INR,Bad date,Vendor X,UTR-2",
    ].join("\n");

    const app = createTestAppWithMockTx();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);
    const { boundary, payload } = createCsvMultipartBody("bank.csv", csv);

    const res = await app.inject({
      method: "POST",
      url: "/v1/bank-imports",
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
        "content-type": `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });

    expect(res.statusCode).toBe(201);
    expect(res.json().import_id).toBe(IMPORT_1);
    expect(createImportSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_A,
        totalRows: 3,
        importedCount: 1,
        skippedCount: 1,
        invalidCount: 1,
      }),
      expect.anything(),
    );
    expect(bulkCreateSpy).toHaveBeenCalledTimes(1);

    await app.close();
  });

  it("rejects duplicate CSV file uploads with 409 Conflict", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);
    vi.spyOn(BankImport, "findOne").mockResolvedValueOnce({
      id: IMPORT_1,
    } as BankImport);

    const app = createTestAppWithMockTx();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);
    const { boundary, payload } = createCsvMultipartBody(
      "bank.csv",
      "transaction_date,amount,currency,description\n2026-11-25,100.00,INR,Test",
    );

    const res = await app.inject({
      method: "POST",
      url: "/v1/bank-imports",
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
        "content-type": `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });

    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe("CONFLICT");

    await app.close();
  });

  it("scopes GET /v1/bank-imports/:id by organizationId", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);
    const findSpy = vi.spyOn(BankImport, "findOne").mockResolvedValueOnce(null);

    const app = createTestAppWithMockTx();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "GET",
      url: `/v1/bank-imports/${IMPORT_1}`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
    });

    expect(res.statusCode).toBe(404);
    expect(findSpy).toHaveBeenCalledWith({
      where: { id: IMPORT_1, organizationId: ORG_A },
    });

    await app.close();
  });
});
