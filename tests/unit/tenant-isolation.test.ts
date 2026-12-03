import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../apps/api/src/app.js";
import { Invoice } from "../../src/database/models/invoice.model.js";
import { OrganizationMember } from "../../src/database/models/organization-member.model.js";
import { Vendor } from "../../src/database/models/vendor.model.js";
import { createSequelize } from "../../src/database/sequelize.js";
import { signAccessToken } from "../../src/modules/auth/jwt.js";

const TEST_SECRET = "test_secret_that_is_at_least_32_characters_long";
const USER_A = "11111111-1111-4111-8111-111111111111";
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VENDOR_B = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const INVOICE_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function createTestApp() {
  const sequelize = createSequelize("postgres://ledger:ledger@localhost:5432/ledger_ai");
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

describe("tenant isolation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("rejects requests without a Bearer token with 401", async () => {
    const app = createTestApp();
    const res = await app.inject({ method: "GET", url: "/v1/vendors" });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe("UNAUTHORIZED");
    await app.close();
  });

  it("blocks access when user specifies an organization they do not belong to (403)", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce(null);

    const app = createTestApp();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "GET",
      url: "/v1/vendors",
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_B,
      },
    });

    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe("FORBIDDEN");
    await app.close();
  });

  it("scopes vendor lookup by organizationId and returns 404 for another tenant's vendor", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);

    const findVendorSpy = vi.spyOn(Vendor, "findOne").mockResolvedValueOnce(null);

    const app = createTestApp();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "GET",
      url: `/v1/vendors/${VENDOR_B}`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
    });

    expect(res.statusCode).toBe(404);
    expect(findVendorSpy).toHaveBeenCalledWith({
      where: { id: VENDOR_B, organizationId: ORG_A },
    });
    await app.close();
  });

  it("scopes invoice lookup by organizationId and returns 404 for another tenant's invoice", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);

    const findInvoiceSpy = vi.spyOn(Invoice, "findOne").mockResolvedValueOnce(null);

    const app = createTestApp();
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "GET",
      url: `/v1/invoices/${INVOICE_B}`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
    });

    expect(res.statusCode).toBe(404);
    expect(findInvoiceSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: INVOICE_B, organizationId: ORG_A },
      }),
    );
    await app.close();
  });
});
