import { apiSuccess, withApiHandler } from "@/lib/security/api-response";
import {
  assertRequestBodyLimit,
  assertValidCsrf,
  assertValidOrigin,
} from "@/lib/security/csrf";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { parseJsonBody } from "@/lib/security/validation";
import { sessionExchangeSchema } from "@/schemas/auth.schema";
import {
  clearSessionCookie,
  establishSessionFromIdToken,
  getSessionContext,
  setSessionCookie,
  toUserProfileDto,
} from "@/server/auth/session";
import { auditLogRepository } from "@/server/repositories/audit-log.repository";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private, max-age=0",
  Pragma: "no-cache",
  Vary: "Cookie",
};

/**
 * POST /api/auth/session
 * Verifies a freshly obtained Firebase ID token, synchronizes the verified identity
 * into PostgreSQL via Drizzle ORM, and sets an HttpOnly Firebase session cookie.
 */
export const POST = withApiHandler(async (request, { requestId }) => {
  assertValidOrigin(request);
  assertValidCsrf(request);
  assertRequestBodyLimit(request, 16_384);
  await enforceRateLimit(request, "auth:session");

  const body = await parseJsonBody(request, sessionExchangeSchema);
  const ipAddress = getClientIp(request);
  const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;

  const result = await establishSessionFromIdToken({
    idToken: body.idToken,
    fallbackDisplayName: body.displayName,
    auditContext: {
      requestId,
      ipAddress,
      userAgent,
    },
  });

  const response = apiSuccess(
    {
      authenticated: true,
      outcome: result.outcome,
      user: toUserProfileDto(result.user),
    },
    {
      status: result.outcome === "created" ? 201 : 200,
      requestId,
      headers: PRIVATE_NO_STORE_HEADERS,
    }
  );
  setSessionCookie(response, result.sessionCookie);
  return response;
});

/**
 * DELETE /api/auth/session
 * Normal single-device logout: clears the HttpOnly session cookie on this browser
 * without revoking refresh tokens on other signed-in devices.
 */
export const DELETE = withApiHandler(async (request, { requestId }) => {
  assertValidOrigin(request);
  assertValidCsrf(request);
  await enforceRateLimit(request, "auth:logout");

  const session = await getSessionContext();
  if (session.status === "authenticated") {
    await auditLogRepository.append({
      actorUserId: session.user.id,
      actorRole: session.user.role,
      action: "auth.logout",
      resourceType: "session",
      resourceId: session.user.id,
      requestId,
      ipAddress: getClientIp(request),
      userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
    });
  }

  const response = apiSuccess(
    { loggedOut: true },
    {
      requestId,
      headers: PRIVATE_NO_STORE_HEADERS,
    }
  );
  clearSessionCookie(response);
  return response;
});
