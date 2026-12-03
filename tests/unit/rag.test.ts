import { afterEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../../apps/api/src/app.js";
import { InvoiceChunk } from "../../src/database/models/invoice-chunk.model.js";
import { Invoice } from "../../src/database/models/invoice.model.js";
import { OrganizationMember } from "../../src/database/models/organization-member.model.js";
import { createSequelize } from "../../src/database/sequelize.js";
import {
  EMBEDDING_DIMENSIONS,
  MockEmbeddingAdapter,
} from "../../src/integrations/llm/embedding.adapter.js";
import { signAccessToken } from "../../src/modules/auth/jwt.js";
import {
  buildInvoiceChunks,
  RagIndexingService,
} from "../../src/modules/chat/rag-indexing.service.js";
import {
  classifyQuestion,
  INSUFFICIENT_EVIDENCE_MESSAGE,
  RagQueryService,
} from "../../src/modules/chat/rag-query.service.js";

const TEST_SECRET = "test_secret_that_is_at_least_32_characters_long";
const USER_A = "11111111-1111-4111-8111-111111111111";
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("RAG embeddings, chunking, and question classification", () => {
  it("generates deterministic 1536-dim embeddings", async () => {
    const embedder = new MockEmbeddingAdapter();
    const v1 = await embedder.embed("ABC Technologies Laptop INV-1001");
    const v2 = await embedder.embed("ABC Technologies Laptop INV-1001");
    expect(v1).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(v1).toEqual(v2);
  });

  it("classifies calculation vs lookup questions", () => {
    expect(classifyQuestion("What is the total amount of validated invoices?")).toBe(
      "CALCULATION",
    );
    expect(classifyQuestion("Which invoice is for Laptop from ABC Technologies?")).toBe(
      "LOOKUP",
    );
  });

  it("builds deterministic chunks from an invoice", () => {
    const mockInvoice = {
      id: "inv-1",
      invoiceNumber: "INV-1001",
      invoiceDate: "2026-11-20",
      dueDate: "2026-12-20",
      currency: "INR",
      subtotalMinor: 5000000,
      totalMinor: 5900000,
      status: "VALIDATED",
      get: (key: string) =>
        key === "vendor"
          ? { normalizedName: "ABC TECH", gstin: "27ABCDE1234F1Z0" }
          : [
              {
                description: "Laptop",
                quantity: "1",
                taxableMinor: 5000000,
                taxRate: "18",
                taxMinor: 900000,
                lineTotalMinor: 5900000,
              },
            ],
    } as unknown as Invoice;

    const chunks = buildInvoiceChunks(mockInvoice);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toContain("INV-1001");
    expect(chunks[1]).toContain("Laptop");
  });
});

describe("RagIndexingService & RagQueryService", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retires prior active chunks when re-indexing an invoice", async () => {
    const sequelize = createSequelize("postgres://ledger:ledger@localhost:5432/ledger_ai");
    vi.spyOn(sequelize, "transaction").mockImplementation((async (
      cb: (tx: unknown) => Promise<unknown>,
    ) => cb({})) as unknown as typeof sequelize.transaction);

    vi.spyOn(Invoice, "findOne").mockResolvedValueOnce({
      id: "inv-1",
      organizationId: ORG_A,
      invoiceNumber: "INV-1001",
      invoiceDate: "2026-11-20",
      dueDate: "2026-12-20",
      currency: "INR",
      subtotalMinor: 100000,
      totalMinor: 118000,
      status: "VALIDATED",
      get: () => undefined,
    } as unknown as Invoice);

    const retireSpy = vi.spyOn(InvoiceChunk, "update").mockResolvedValueOnce([1]);
    const createSpy = vi
      .spyOn(InvoiceChunk, "create")
      .mockResolvedValueOnce({} as InvoiceChunk);

    const service = new RagIndexingService(sequelize, new MockEmbeddingAdapter());
    const count = await service.indexInvoice("inv-1", ORG_A, 2);

    expect(count).toBe(1);
    expect(retireSpy).toHaveBeenCalledWith(
      { isActive: false },
      expect.objectContaining({
        where: { organizationId: ORG_A, invoiceId: "inv-1", isActive: true },
      }),
    );
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({ version: 2, isActive: true }),
      expect.anything(),
    );
  });

  it("enforces organization_id in SQL and returns insufficient evidence when empty", async () => {
    const sequelize = createSequelize("postgres://ledger:ledger@localhost:5432/ledger_ai");
    const querySpy = vi
      .spyOn(sequelize, "query")
      .mockResolvedValueOnce(
        [] as unknown as Awaited<ReturnType<typeof sequelize.query>>,
      );

    const service = new RagQueryService(sequelize, new MockEmbeddingAdapter());
    const result = await service.ask(ORG_A, "Find the invoice for cloud hosting");

    expect(result.answer).toBe(INSUFFICIENT_EVIDENCE_MESSAGE);
    expect(result.citations).toEqual([]);
    expect(querySpy).toHaveBeenCalledWith(
      expect.stringContaining("WHERE organization_id = :organizationId"),
      expect.objectContaining({
        replacements: expect.objectContaining({ organizationId: ORG_A }),
      }),
    );
  });

  it("answers POST /v1/chat/ask with SQL-calculated totals and source invoice citations", async () => {
    vi.spyOn(OrganizationMember, "findOne").mockResolvedValueOnce({
      organizationId: ORG_A,
      userId: USER_A,
      role: "owner",
    } as OrganizationMember);

    const sequelize = createSequelize("postgres://ledger:ledger@localhost:5432/ledger_ai");
    vi.spyOn(sequelize, "query")
      .mockResolvedValueOnce([
        { currency: "INR", invoice_count: "2", total_sum_minor: "1180000" },
      ] as unknown as Awaited<ReturnType<typeof sequelize.query>>)
      .mockResolvedValueOnce([
        {
          id: "inv-1",
          invoice_number: "INV-1001",
          total_minor: "590000",
          currency: "INR",
        },
      ] as unknown as Awaited<ReturnType<typeof sequelize.query>>);

    const app = buildApp({
      logger: false,
      sequelize,
      jwtSecret: TEST_SECRET,
      healthDeps: { checkDatabase: async () => {}, checkRedis: async () => {} },
    });

    const token = signAccessToken({ userId: USER_A, email: "a@example.com" }, TEST_SECRET);
    const res = await app.inject({
      method: "POST",
      url: "/v1/chat/ask",
      headers: {
        authorization: `Bearer ${token}`,
        "x-organization-id": ORG_A,
      },
      payload: { question: "What is the total amount of validated invoices?" },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.category).toBe("CALCULATION");
    expect(body.answer).toContain("INR 11800.00");
    expect(body.citations).toHaveLength(1);
    expect(body.citations[0].invoice_id).toBe("inv-1");

    await app.close();
  });
});
