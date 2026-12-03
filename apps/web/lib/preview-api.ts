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
  if (request.method !== "GET") {
    return NextResponse.json(
      {
        code: "PREVIEW_READ_ONLY",
        message: "Writes are disabled in preview mode. Sign in to use live data.",
      },
      { status: 403 },
    );
  }

  const url = new URL(request.url);
  const route = path.join("/");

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

  return NextResponse.json(
    { code: "PREVIEW_ROUTE_NOT_FOUND", message: "This screen has no preview data" },
    { status: 404 },
  );
}
