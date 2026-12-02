import { NextResponse, type NextRequest } from "next/server";
import { sanitizeReturnUrl } from "@/lib/security/redirect";

const SESSION_COOKIE_NAME = "__session";
const PROTECTED_PREFIXES = ["/dashboard", "/admin", "/verify-email"];

/**
 * Lightweight optimistic navigation guard (Next.js 16 `proxy.ts`).
 *
 * SECURITY NOTE: Proxy checks ONLY session cookie presence for fast UX redirects
 * and NEVER replaces server-side Firebase Admin + PostgreSQL authorization.
 * Every protected Server Component and Route Handler enforces authoritative
 * session verification, account status checks, and RBAC independently.
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected) {
    return NextResponse.next();
  }

  // Allow incoming email verification action links (`/verify-email?mode=verifyEmail&oobCode=...`)
  // even when the user opens the link from another browser without an active session cookie.
  if (pathname === "/verify-email" && request.nextUrl.searchParams.has("oobCode")) {
    return NextResponse.next();
  }

  const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!hasSessionCookie) {
    const loginUrl = new URL("/login", request.url);
    const safeTarget = sanitizeReturnUrl(`${pathname}${search}`, "/dashboard");
    loginUrl.searchParams.set("returnUrl", safeTarget);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/verify-email"],
};
