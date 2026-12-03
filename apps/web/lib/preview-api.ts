import { NextResponse } from "next/server";

const organizationId = "00000000-0000-4000-8000-000000000001";

const invoices = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    organizationId,
    invoiceNumber: "DEMO-2026-014",
    invoiceDate: "2026-12-02",
    dueDate: "2026-12-30",
    currency: "INR",
    totalMinor: "1285000",
    status: "VALIDATED",
    confidence: "0.982",
    createdAt: "2026-12-02T10:15:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    organizationId,
    invoiceNumber: "DEMO-2026-013",
    invoiceDate: "2026-12-01",
    dueDate: null,
    currency: "INR",
    totalMinor: "845000",
    status: "NEEDS_REVIEW",
    confidence: "0.741",
    createdAt: "2026-12-01T14:32:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    organizationId,
    invoiceNumber: "DEMO-2026-012",
    invoiceDate: "2026-11-28",
    dueDate: "2026-12-28",
    currency: "INR",
    totalMinor: "2450000",
    status: "READY_FOR_RECONCILIATION",
    confidence: "0.956",
    createdAt: "2026-11-28T09:10:00.000Z",
  },
];

const documents = [
  {
    id: "00000000-0000-4000-8000-000000000201",
    organizationId,
    originalFilename: "preview-invoice-014.pdf",
    status: "READY_FOR_RECONCILIATION",
    mimeType: "application/pdf",
    fileSize: 248_120,
    createdAt: "2026-12-02T10:14:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000202",
    organizationId,
    originalFilename: "preview-invoice-013.jpg",
    status: "NEEDS_REVIEW",
    mimeType: "image/jpeg",
    fileSize: 531_400,
    createdAt: "2026-12-01T14:31:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000203",
    organizationId,
    originalFilename: "preview-invoice-012.pdf",
    status: "QUEUED",
    mimeType: "application/pdf",
    fileSize: 181_760,
    createdAt: "2026-11-28T09:08:00.000Z",
  },
];

const reviews = [
  {
    id: "00000000-0000-4000-8000-000000000301",
    organizationId,
    documentId: "00000000-0000-4000-8000-000000000202",
    invoiceId: "00000000-0000-4000-8000-000000000102",
    reasonCodes: ["LOW_CONFIDENCE", "TOTAL_MISMATCH"],
    status: "PENDING_REVIEW",
    createdAt: "2026-12-01T14:33:00.000Z",
  },
];

const bankImport = {
  id: "00000000-0000-4000-8000-000000000401",
  organizationId,
  filename: "preview-bank-statement.csv",
  status: "COMPLETED_WITH_ERRORS",
  totalRows: 3,
  importedCount: 2,
  skippedCount: 0,
  invalidCount: 1,
  rowErrors: [
    {
      rowNumber: 4,
      code: "INVALID_AMOUNT",
      message: "Amount must be a positive number.",
    },
  ],
  createdAt: "2026-12-02T10:20:00.000Z",
};

const reconciliationRun = {
  id: "preview-run",
  organizationId,
  bankImportId: bankImport.id,
  status: "COMPLETED",
  candidatesCreated: 1,
  errorMessage: null,
  createdAt: "2026-12-02T10:25:00.000Z",
  matches: [
    {
      id: "00000000-0000-4000-8000-000000000501",
      organizationId,
      reconciliationRunId: "preview-run",
      invoiceId: invoices[0].id,
      bankTransactionId: "00000000-0000-4000-8000-000000000502",
      allocatedMinor: "1285000",
      score: "0.960",
      matchType: "EXACT",
      reasonCodes: ["AMOUNT_MATCH", "REFERENCE_MATCH"],
      status: "SUGGESTED",
    },
  ],
};

const vendors = [
  {
    id: "00000000-0000-4000-8000-000000000601",
    organizationId,
    normalizedName: "NORTHSTAR OFFICE SUPPLIES",
    gstin: "27AABCU9603R1ZM",
    address: "Mumbai, Maharashtra",
    createdAt: "2026-11-28T09:00:00.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000602",
    organizationId,
    normalizedName: "KITE CLOUD SERVICES",
    gstin: null,
    address: null,
    createdAt: "2026-11-21T11:30:00.000Z",
  },
];

const webhookEndpoints = [
  {
    id: "00000000-0000-4000-8000-000000000701",
    url: "https://example.com/webhooks/ledgerai",
    enabled: true,
    createdAt: "2026-11-27T09:00:00.000Z",
  },
];

const webhookDeliveries = [
  {
    id: "00000000-0000-4000-8000-000000000702",
    endpointId: webhookEndpoints[0].id,
    eventId: "00000000-0000-4000-8000-000000000703",
    eventType: "invoice.validated",
    status: "DELIVERED",
    attempts: 1,
    httpStatus: 200,
    lastError: null,
    createdAt: "2026-12-02T10:16:00.000Z",
    deliveredAt: "2026-12-02T10:16:01.000Z",
  },
  {
    id: "00000000-0000-4000-8000-000000000704",
    endpointId: webhookEndpoints[0].id,
    eventId: "00000000-0000-4000-8000-000000000705",
    eventType: "invoice.review_required",
    status: "FAILED",
    attempts: 5,
    httpStatus: 503,
    lastError: "HTTP 503",
    createdAt: "2026-12-01T14:35:00.000Z",
    deliveredAt: null,
  },
];

function paginated<T>(
  values: T[],
  url: URL,
): { values: T[]; pagination: { total: number; limit: number; offset: number } } {
  const parsedLimit = Number(url.searchParams.get("limit") ?? 20);
  const parsedOffset = Number(url.searchParams.get("offset") ?? 0);
  const limit = Number.isInteger(parsedLimit) && parsedLimit > 0 ? parsedLimit : 20;
  const offset =
    Number.isInteger(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0;
  return {
    values: values.slice(offset, offset + limit),
    pagination: { total: values.length, limit, offset },
  };
}

export function previewApiResponse(
  request: Request,
  path: string[],
): Response {
  const url = new URL(request.url);
  const route = path.join("/");

  if (request.method === "POST" && route === "chat/ask") {
    return NextResponse.json({
      answer:
        "Based on the sample workspace, invoice DEMO-2026-014 is validated for INR 12,850.00.",
      category: "LOOKUP",
      citations: [
        {
          invoice_id: invoices[0].id,
          excerpt: "DEMO-2026-014 · INR 12,850.00 · VALIDATED",
        },
      ],
    });
  }

  if (request.method !== "GET") {
    return NextResponse.json(
      {
        code: "PREVIEW_READ_ONLY",
        message: "Writes are disabled in preview mode. Sign in to use live data.",
      },
      { status: 403 },
    );
  }

  if (route === "organizations") {
    return NextResponse.json({
      organizations: [
        {
          id: organizationId,
          name: "Example Workspace",
          role: "owner",
        },
      ],
    });
  }

  if (route === "invoices") {
    const status = url.searchParams.get("status");
    const filtered = status
      ? invoices.filter((invoice) => invoice.status === status)
      : invoices;
    const result = paginated(filtered, url);
    return NextResponse.json({
      invoices: result.values,
      pagination: result.pagination,
    });
  }

  if (route === "documents") {
    const status = url.searchParams.get("status");
    const filtered = status
      ? documents.filter((document) => document.status === status)
      : documents;
    const result = paginated(filtered, url);
    return NextResponse.json({
      documents: result.values,
      pagination: result.pagination,
    });
  }

  if (route === "reviews") {
    const status = url.searchParams.get("status");
    const filtered = status
      ? reviews.filter((review) => review.status === status)
      : reviews;
    const result = paginated(filtered, url);
    return NextResponse.json({
      reviews: result.values,
      pagination: result.pagination,
    });
  }

  if (route === "bank-imports/preview-import") {
    return NextResponse.json({ bank_import: bankImport });
  }

  if (route === "reconciliations/preview-run") {
    return NextResponse.json({ reconciliation_run: reconciliationRun });
  }

  if (route === "vendors") {
    const result = paginated(vendors, url);
    return NextResponse.json({
      vendors: result.values,
      pagination: result.pagination,
    });
  }

  if (route === "webhooks/endpoints") {
    return NextResponse.json({ endpoints: webhookEndpoints });
  }

  if (route === "webhooks/deliveries") {
    const result = paginated(webhookDeliveries, url);
    return NextResponse.json({
      deliveries: result.values,
      pagination: result.pagination,
    });
  }

  if (route === "reports/invoices.csv") {
    const csv = [
      "invoice_number,invoice_date,due_date,currency,total,status",
      ...invoices.map((invoice) =>
        [
          invoice.invoiceNumber,
          invoice.invoiceDate,
          invoice.dueDate ?? "",
          invoice.currency,
          (Number(invoice.totalMinor) / 100).toFixed(2),
          invoice.status,
        ].join(","),
      ),
    ].join("\r\n");
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="preview-invoices.csv"',
      },
    });
  }

  return NextResponse.json(
    { code: "PREVIEW_ROUTE_NOT_FOUND", message: "This screen has no preview data" },
    { status: 404 },
  );
}
