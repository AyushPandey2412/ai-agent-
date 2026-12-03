import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../apps/api/src/app.js";
import { AuditLog } from "../../src/database/models/audit-log.model.js";
import { Invoice } from "../../src/database/models/invoice.model.js";
import { OrganizationMember } from "../../src/database/models/organization-member.model.js";
import { createSequelize } from "../../src/database/sequelize.js";
import { signAccessToken } from "../../src/modules/auth/jwt.js";
import {
  escapeCsvCell,
  minorToDecimalString,
} from "../../src/modules/reports/report.service.js";

const TEST_SECRET = "test_secret_that_is_at_least_32_characters_long";
const USER_A = "11111111-1111-4111-8111-111111111111";
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("CSV export helpers", () => {
  it("formats minor units as 2-decimal strings without float drift", () => {
    expect(minorToDecimalString(5900000)).toBe("59000.00");
    expect(minorToDecimalString("1005")).toBe("10.05");
    expect(minorToDecimalString(-250)).toBe("-2.50");
  });

  it("neutralizes CSV formula injection and quotes RFC-4180 cells", () => {
    expect(escapeCsvCell("=CMD()")).toBe("'=CMD()");
    expect(escapeCsvCell("+1234")).toBe("'+1234");
    expect(escapeCsvCell('ABC, "Pvt" Ltd')).toBe('"ABC, ""Pvt"" Ltd"');
  });
});

describe("GET /v1/reports/invoices.csv", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exports tenant-scoped filtered invoices as CSV and writes an audit log", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);

    const findInvoicesSpy = vi.spyOn(Invoice, "findAll").mockResolvedValueOnce([
      {
        id: "inv-1",
        invoiceNumber: "INV-1001",
        invoiceDate: "2026-11-20",
        dueDate: "2026-12-20",
        currency: "INR",
        subtotalMinor: 5000000,
        cgstMinor: 450000,
        sgstMinor: 450000,
        igstMinor: 0,
        totalMinor: 5900000,
        status: "VALIDATED",
        get: () => ({ normalizedName: "ABC TECH", gstin: "27ABCDE1234F1Z0" }),
      } as unknown as Invoice,
    ]);

    const auditCreate = vi
      .spyOn(AuditLog, "create")
      .mockResolvedValueOnce({} as AuditLog);

    const sequelize = createSequelize("postgres://ledger:ledger@localhost:5432/ledger_ai");
    const app = buildApp({
      logger: false,
      sequelize,
      jwtSecret: TEST_SECRET,
      healthDeps: { checkDatabase: async () => {}, checkRedis: async () => {} },
    });

    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);
    const res = await app.inject({
      method: "GET",
      url: "/v1/reports/invoices.csv?status=VALIDATED",
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/csv");
    expect(res.body).toContain("invoice_id,invoice_number,vendor_name");
    expect(res.body).toContain("inv-1,INV-1001,ABC TECH,27ABCDE1234F1Z0");
    expect(res.body).toContain("50000.00,4500.00,4500.00,0.00,59000.00,VALIDATED");
    expect(findInvoicesSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORG_A, status: "VALIDATED" },
      }),
    );
    expect(auditCreate).toHaveBeenCalledWith(
      expect.objectContaining({ action: "REPORT_EXPORTED" }),
    );

    await app.close();
  });
});
