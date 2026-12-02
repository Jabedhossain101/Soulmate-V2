import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/config/env.server";
import { ForbiddenError, ValidationError } from "@/lib/security/errors";

export const CSRF_COOKIE_NAME = "soulmate_csrf";
export const CSRF_HEADER_NAME = "x-csrf-token";
const CSRF_TOKEN_BYTES = 32;
const CSRF_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 hours

export function generateCsrfToken(): string {
  return randomBytes(CSRF_TOKEN_BYTES).toString("base64url");
}

export function shouldUseSecureCookies(): boolean {
  const env = getServerEnv();
  if (env.NODE_ENV === "production") {
    return env.NEXT_PUBLIC_APP_URL.startsWith("https://");
  }
  return false;
}

export function setCsrfCookie(response: NextResponse, token: string): void {
  response.cookies.set(CSRF_COOKIE_NAME, token, {
    httpOnly: true,
    secure: shouldUseSecureCookies(),
    sameSite: "lax",
    path: "/",
    maxAge: CSRF_COOKIE_MAX_AGE_SECONDS,
  });
}

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length || bufA.length === 0) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/**
 * Validates Origin (or Referer fallback) against the configured application origin
 * and current request host to block cross-origin state-mutating requests.
 */
export function assertValidOrigin(request: NextRequest): void {
  const env = getServerEnv();
  const allowedOrigins = new Set<string>();

  try {
    allowedOrigins.add(new URL(env.NEXT_PUBLIC_APP_URL).origin);
  } catch {
    // Ignored — validated by env schema
  }

  const hostHeader = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const protoHeader =
    request.headers.get("x-forwarded-proto") ??
    (request.nextUrl.protocol ? request.nextUrl.protocol.replace(/:$/, "") : "http");

  if (hostHeader) {
    allowedOrigins.add(`${protoHeader}://${hostHeader}`);
  }

  const originHeader = request.headers.get("origin");
  if (originHeader) {
    if (!allowedOrigins.has(originHeader)) {
      throw new ForbiddenError("Cross-origin request rejected.");
    }
    return;
  }

  const refererHeader = request.headers.get("referer");
  if (refererHeader) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      if (!allowedOrigins.has(refererOrigin)) {
        throw new ForbiddenError("Cross-origin referer rejected.");
      }
      return;
    } catch (error: unknown) {
      if (error instanceof ForbiddenError) {
        throw error;
      }
      throw new ForbiddenError("Invalid request origin.");
    }
  }

  // State-mutating browser requests must supply Origin or Referer
  throw new ForbiddenError("Missing request origin header.");
}

/**
 * Enforces double-submit CSRF verification comparing the HttpOnly cookie against
 * the `x-csrf-token` request header using constant-time equality.
 */
export function assertValidCsrf(request: NextRequest): void {
  const cookieToken = request.cookies.get(CSRF_COOKIE_NAME)?.value;
  const headerToken = request.headers.get(CSRF_HEADER_NAME);

  if (!cookieToken || !headerToken || !constantTimeMatch(cookieToken, headerToken)) {
    throw new ForbiddenError("Invalid or missing CSRF token. Please refresh and try again.");
  }
}

export function assertRequestBodyLimit(request: NextRequest, maxBytes = 16_384): void {
  const contentLengthHeader = request.headers.get("content-length");
  if (!contentLengthHeader) {
    return;
  }

  const contentLength = Number(contentLengthHeader);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new ValidationError("Request payload exceeds maximum allowed size.");
  }
}
