import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { previewApiResponse } from "./preview-api";

export const SESSION_COOKIE = "ledgerai_session";
export const PREVIEW_COOKIE = "ledgerai_preview";

function apiBaseUrl(): URL {
  const value = process.env.LEDGERAI_API_URL ?? "http://localhost:3000";
  const url = new URL(value);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("LEDGERAI_API_URL must use HTTP or HTTPS");
  }
  return url;
}

export async function proxyApiRequest(
  request: Request,
  path: string[],
): Promise<Response> {
  if (
    !path.length ||
    path.some(
      (part) =>
        !/^[a-zA-Z0-9_-]+$/.test(part) &&
        !/^[a-zA-Z0-9_-]+\.csv$/.test(part),
    )
  ) {
    return NextResponse.json(
      { code: "INVALID_PATH", message: "Invalid API path" },
      { status: 400 },
    );
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const isPreview =
    process.env.NODE_ENV !== "production" &&
    cookieStore.get(PREVIEW_COOKIE)?.value === "1";

  if (!token && isPreview) {
    return previewApiResponse(request, path);
  }

  if (!token) {
    return NextResponse.json(
      { code: "UNAUTHORIZED", message: "Please sign in to continue" },
      { status: 401 },
    );
  }

  const baseUrl = apiBaseUrl();
  const incomingUrl = new URL(request.url);
  const upstreamUrl = new URL(
    `/v1/${path.map(encodeURIComponent).join("/")}${incomingUrl.search}`,
    baseUrl,
  );
  const headers = new Headers();
  headers.set("authorization", `Bearer ${token}`);

  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);

  const organizationId = request.headers.get("x-organization-id");
  if (organizationId) headers.set("x-organization-id", organizationId);

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body:
        request.method === "GET" || request.method === "HEAD"
          ? undefined
          : await request.arrayBuffer(),
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      {
        code: "API_UNAVAILABLE",
        message: "The LedgerAI API could not be reached",
      },
      { status: 503 },
    );
  }

  const responseHeaders = new Headers();
  const upstreamContentType = upstream.headers.get("content-type");
  if (upstreamContentType) {
    responseHeaders.set("content-type", upstreamContentType);
  }
  responseHeaders.set("cache-control", "no-store");

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export function getApiBaseUrl(): URL {
  return apiBaseUrl();
}
