import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getApiBaseUrl,
  PREVIEW_COOKIE,
  SESSION_COOKIE,
} from "./server-api";

const credentialsSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
});

const authResponseSchema = z.object({
  accessToken: z.string().min(1),
  user: z.object({
    id: z.string().optional(),
    email: z.string().email(),
    createdAt: z.string().optional(),
  }),
});

export async function authenticate(
  request: Request,
  action: "login" | "register",
): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { code: "INVALID_REQUEST", message: "Request body must be valid JSON" },
      { status: 400 },
    );
  }

  const credentials = credentialsSchema.safeParse(body);
  if (!credentials.success) {
    return NextResponse.json(
      {
        code: "VALIDATION_ERROR",
        message: "Enter a valid email address and a password of at least 8 characters",
      },
      { status: 400 },
    );
  }

  let upstream: Response;
  try {
    const url = new URL(`/v1/auth/${action}`, getApiBaseUrl());
    upstream = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(credentials.data),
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

  const responseText = await upstream.text();
  let responseBody: unknown;
  try {
    responseBody = JSON.parse(responseText);
  } catch {
    return NextResponse.json(
      {
        code: "INVALID_API_RESPONSE",
        message: "The LedgerAI API returned an invalid response",
      },
      { status: 502 },
    );
  }

  if (!upstream.ok) {
    return NextResponse.json(responseBody, { status: upstream.status });
  }

  const authResponse = authResponseSchema.safeParse(responseBody);
  if (!authResponse.success) {
    return NextResponse.json(
      {
        code: "INVALID_API_RESPONSE",
        message: "The LedgerAI API returned an invalid authentication response",
      },
      { status: 502 },
    );
  }

  const response = NextResponse.json({ user: authResponse.data.user });
  response.cookies.set(SESSION_COOKIE, authResponse.data.accessToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 12 * 60 * 60,
  });
  response.cookies.set(PREVIEW_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
