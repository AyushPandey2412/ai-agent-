import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../apps/api/src/app.js";
import { Document } from "../../src/database/models/document.model.js";
import { OrganizationMember } from "../../src/database/models/organization-member.model.js";
import { createSequelize } from "../../src/database/sequelize.js";
import type { StorageAdapter } from "../../src/integrations/storage/storage.interface.js";
import { signAccessToken } from "../../src/modules/auth/jwt.js";

const TEST_SECRET = "test_secret_that_is_at_least_32_characters_long";
const USER_A = "11111111-1111-4111-8111-111111111111";
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DOC_1 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

function createMultipartBody(filename: string, contentType: string, content: Buffer) {
  const boundary = "----LedgerAITestBoundary";
  const header = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    boundary,
    payload: Buffer.concat([header, content, footer]),
  };
}

function createTestApp(storage: StorageAdapter) {
  const sequelize = createSequelize("postgres://ledger:ledger@localhost:5432/ledger_ai");
  return buildApp({
    logger: false,
    sequelize,
    jwtSecret: TEST_SECRET,
    storage,
    maxUploadBytes: 1024 * 1024,
    healthDeps: {
      checkDatabase: async () => {},
      checkRedis: async () => {},
    },
  });
}

describe("document upload and tenant isolation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uploads a valid PDF and returns 202 Accepted", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);
    vi.spyOn(Document, "findOne").mockResolvedValueOnce(null);
    vi.spyOn(Document, "create").mockResolvedValueOnce({
      id: DOC_1,
      status: "STORED",
      checksum: "abc",
      mimeType: "application/pdf",
      fileSize: 12,
    } as unknown as Document);

    const putObject = vi.fn().mockResolvedValue(undefined);
    const storage: StorageAdapter = {
      putObject,
      getObject: vi.fn(),
      deleteObject: vi.fn(),
    };

    const app = createTestApp(storage);
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);
    const { boundary, payload } = createMultipartBody(
      "../../evil.pdf",
      "application/pdf",
      Buffer.from("%PDF-1.7 test"),
    );

    const res = await app.inject({
      method: "POST",
      url: "/v1/documents",
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
        "content-type": `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });

    expect(res.statusCode).toBe(202);
    expect(res.json().document_id).toBe(DOC_1);
    expect(res.json().status).toBe("STORED");
    expect(putObject).toHaveBeenCalledWith(
      expect.objectContaining({
        key: expect.stringMatching(new RegExp(`^${ORG_A}/[0-9a-f-]+\\.pdf$`)),
        contentType: "application/pdf",
      }),
    );

    await app.close();
  });

  it("returns 409 Conflict when uploading a duplicate file in the same org", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);
    vi.spyOn(Document, "findOne").mockResolvedValueOnce({
      id: DOC_1,
    } as Document);

    const storage: StorageAdapter = {
      putObject: vi.fn(),
      getObject: vi.fn(),
      deleteObject: vi.fn(),
    };

    const app = createTestApp(storage);
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);
    const { boundary, payload } = createMultipartBody(
      "invoice.pdf",
      "application/pdf",
      Buffer.from("%PDF-1.7 test"),
    );

    const res = await app.inject({
      method: "POST",
      url: "/v1/documents",
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
        "content-type": `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });

    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe("CONFLICT");
    expect(storage.putObject).not.toHaveBeenCalled();

    await app.close();
  });

  it("scopes GET /v1/documents/:id by organizationId", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);
    const findSpy = vi.spyOn(Document, "findOne").mockResolvedValueOnce(null);

    const storage: StorageAdapter = {
      putObject: vi.fn(),
      getObject: vi.fn(),
      deleteObject: vi.fn(),
    };

    const app = createTestApp(storage);
    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);

    const res = await app.inject({
      method: "GET",
      url: `/v1/documents/${DOC_1}`,
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
    });

    expect(res.statusCode).toBe(404);
    expect(findSpy).toHaveBeenCalledWith({
      where: { id: DOC_1, organizationId: ORG_A },
    });

    await app.close();
  });
});
