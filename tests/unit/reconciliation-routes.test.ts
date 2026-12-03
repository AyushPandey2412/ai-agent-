import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../apps/api/src/app.js";
import { AuditLog } from "../../src/database/models/audit-log.model.js";
import { BankTransaction } from "../../src/database/models/bank-transaction.model.js";
import { Invoice } from "../../src/database/models/invoice.model.js";
import { OrganizationMember } from "../../src/database/models/organization-member.model.js";
import { ReconciliationMatch } from "../../src/database/models/reconciliation-match.model.js";
import { ReconciliationRun } from "../../src/database/models/reconciliation-run.model.js";
import { createSequelize } from "../../src/database/sequelize.js";
import { signAccessToken } from "../../src/modules/auth/jwt.js";

const TEST_SECRET = "test_secret_that_is_at_least_32_characters_long";
const USER_A = "11111111-1111-4111-8111-111111111111";
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RUN_1 = "31313131-3131-4131-8131-313131313131";
const MATCH_1 = "41414141-4141-4141-8141-414141414141";
const INVOICE_1 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const TXN_1 = "51515151-5151-4151-8151-515151515151";

function createTestAppWithMockTx(enqueuer?: { enqueue: () => Promise<void> }) {
  const sequelize = createSequelize("postgres://ledger:ledger@localhost:5432/ledger_ai");
  vi.spyOn(sequelize, "transaction").mockImplementation((async (
    cb: (tx: unknown) => Promise<unknown>,
  ) => cb({})) as unknown as typeof sequelize.transaction);

  return buildApp({
    logger: false,
    sequelize,
    jwtSecret: TEST_SECRET,
    reconciliationEnqueuer: enqueuer,
    healthDeps: {
      checkDatabase: async () => {},
      checkRedis: async () => {},
    },
  });
}

describe("reconciliation routes", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("starts a reconciliation run and returns 202 Accepted", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);
    vi.spyOn(ReconciliationRun, "create").mockResolvedValueOnce({
      id: RUN_1,
      status: "QUEUED",
    } as ReconciliationRun);

    const enqueue = vi.fn().mockResolvedValue(undefined);
    const app = createTestAppWithMockTx({ enqueue });
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "POST",
      url: "/v1/reconciliations",
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
      payload: {},
    });

    expect(res.statusCode).toBe(202);
    expect(res.json().run_id).toBe(RUN_1);
    expect(enqueue).toHaveBeenCalledWith({
      runId: RUN_1,
      organizationId: ORG_A,
    });

    await app.close();
  });

  it("prevents confirming a match that would over-allocate a bank transaction (409)", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);

    vi.spyOn(ReconciliationMatch, "findOne").mockResolvedValueOnce({
      id: MATCH_1,
      organizationId: ORG_A,
      invoiceId: INVOICE_1,
      bankTransactionId: TXN_1,
      allocatedMinor: 500000,
      status: "SUGGESTED",
    } as ReconciliationMatch);

    vi.spyOn(BankTransaction, "findOne").mockResolvedValueOnce({
      id: TXN_1,
      amountMinor: 500000,
    } as BankTransaction);

    // Already confirmed 300000 on this transaction -> 300000 + 500000 > 500000
    vi.spyOn(ReconciliationMatch, "findAll").mockResolvedValueOnce([
      { allocatedMinor: 300000 } as ReconciliationMatch,
    ]);

    const app = createTestAppWithMockTx();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "POST",
      url: `/v1/reconciliation-matches/${MATCH_1}/confirm`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
    });

    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe("CONFLICT");

    await app.close();
  });

  it("confirms a valid match and writes an audit log", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);

    const matchUpdate = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(ReconciliationMatch, "findOne").mockResolvedValueOnce({
      id: MATCH_1,
      organizationId: ORG_A,
      invoiceId: INVOICE_1,
      bankTransactionId: TXN_1,
      allocatedMinor: 500000,
      status: "SUGGESTED",
      update: matchUpdate,
    } as unknown as ReconciliationMatch);

    vi.spyOn(BankTransaction, "findOne").mockResolvedValueOnce({
      id: TXN_1,
      amountMinor: 500000,
    } as BankTransaction);
    vi.spyOn(Invoice, "findOne").mockResolvedValueOnce({
      id: INVOICE_1,
      totalMinor: 500000,
    } as Invoice);
    vi.spyOn(ReconciliationMatch, "findAll").mockResolvedValue([]);
    const auditCreate = vi
      .spyOn(AuditLog, "create")
      .mockResolvedValueOnce({} as AuditLog);

    const app = createTestAppWithMockTx();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "POST",
      url: `/v1/reconciliation-matches/${MATCH_1}/confirm`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().idempotent).toBe(false);
    expect(matchUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: "CONFIRMED", reviewedBy: USER_A }),
      expect.anything(),
    );
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ action: "RECONCILIATION_CONFIRMED" }),
      expect.anything(),
    );

    await app.close();
  });
});
