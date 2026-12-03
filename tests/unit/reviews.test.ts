import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../apps/api/src/app.js";
import { AuditLog } from "../../src/database/models/audit-log.model.js";
import { Document } from "../../src/database/models/document.model.js";
import { Invoice } from "../../src/database/models/invoice.model.js";
import { OrganizationMember } from "../../src/database/models/organization-member.model.js";
import { ReviewTask } from "../../src/database/models/review-task.model.js";
import { createSequelize } from "../../src/database/sequelize.js";
import { signAccessToken } from "../../src/modules/auth/jwt.js";

const TEST_SECRET = "test_secret_that_is_at_least_32_characters_long";
const USER_A = "11111111-1111-4111-8111-111111111111";
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REVIEW_1 = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const INVOICE_1 = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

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

describe("review workflow and idempotency", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("approves a pending review task, updates invoice/document, and writes audit log", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);

    const reviewUpdate = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(ReviewTask, "findOne").mockResolvedValueOnce({
      id: REVIEW_1,
      organizationId: ORG_A,
      invoiceId: INVOICE_1,
      documentId: "doc-1",
      status: "PENDING_REVIEW",
      update: reviewUpdate,
    } as unknown as ReviewTask);

    const invoiceUpdate = vi.spyOn(Invoice, "update").mockResolvedValueOnce([1]);
    const docUpdate = vi.spyOn(Document, "update").mockResolvedValueOnce([1]);
    const auditCreate = vi
      .spyOn(AuditLog, "create")
      .mockResolvedValueOnce({} as AuditLog);

    const app = createTestAppWithMockTx();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "POST",
      url: `/v1/reviews/${REVIEW_1}/approve`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
      payload: { note: "Verified against PDF" },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().idempotent).toBe(false);
    expect(reviewUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: "APPROVED", assignedTo: USER_A }),
      expect.anything(),
    );
    expect(invoiceUpdate).toHaveBeenCalled();
    expect(docUpdate).toHaveBeenCalled();
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ action: "REVIEW_APPROVED" }),
      expect.anything(),
    );

    await app.close();
  });

  it("makes repeated approve calls idempotent without creating duplicate audit logs", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);

    vi.spyOn(ReviewTask, "findOne").mockResolvedValueOnce({
      id: REVIEW_1,
      organizationId: ORG_A,
      invoiceId: INVOICE_1,
      status: "APPROVED",
    } as ReviewTask);

    const auditCreate = vi.spyOn(AuditLog, "create");

    const app = createTestAppWithMockTx();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "POST",
      url: `/v1/reviews/${REVIEW_1}/approve`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
      payload: {},
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().idempotent).toBe(true);
    expect(auditCreate).not.toHaveBeenCalled();

    await app.close();
  });

  it("blocks cross-tenant review approval with 404", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);

    const findReviewSpy = vi.spyOn(ReviewTask, "findOne").mockResolvedValueOnce(null);

    const app = createTestAppWithMockTx();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "POST",
      url: `/v1/reviews/${REVIEW_1}/approve`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
      payload: {},
    });

    expect(res.statusCode).toBe(404);
    expect(findReviewSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: REVIEW_1, organizationId: ORG_A },
      }),
    );

    await app.close();
  });
});
