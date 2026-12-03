export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  const organizationId =
    typeof window !== "undefined"
      ? window.localStorage.getItem("ledgerai.organization")
      : null;

  if (organizationId) headers.set("x-organization-id", organizationId);
  if (init.body && !(init.body instanceof FormData) && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const response = await fetch(`/api/v1${path}`, {
    ...init,
    headers,
    credentials: "same-origin",
    cache: "no-store",
  });

  const contentType = response.headers.get("content-type") ?? "";
  const payload: unknown = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const details =
      typeof payload === "object" && payload !== null
        ? (payload as { message?: unknown; code?: unknown })
        : undefined;
    throw new ApiError(
      typeof details?.message === "string"
        ? details.message
        : `Request failed with status ${response.status}`,
      response.status,
      typeof details?.code === "string" ? details.code : undefined,
    );
  }

  return payload as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}

export interface Organization {
  id: string;
  name: string | null;
  role: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  currency: string;
  totalMinor: string | number;
  status: string;
  confidence: string | number | null;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  originalFilename: string;
  status: string;
  mimeType: string;
  fileSize: number | string;
  createdAt: string;
}

export interface ReviewRecord {
  id: string;
  invoiceId: string;
  reasonCodes: string[];
  status: string;
  createdAt: string;
}

export interface Paginated<T> {
  pagination: {
    total: number;
    limit: number;
    offset: number;
  };
  [key: string]: unknown;
}

export function formatMoney(
  minorUnits: string | number,
  currency = "INR",
): string {
  const amount = Number(minorUnits);
  if (!Number.isFinite(amount)) return "—";

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount / 100);
  } catch {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount / 100);
  }
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function readableStatus(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}
