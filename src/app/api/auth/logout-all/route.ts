import { apiSuccess, withApiHandler } from "@/lib/security/api-response";
import { assertValidCsrf, assertValidOrigin } from "@/lib/security/csrf";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { requireAuth } from "@/server/auth/rbac";
import { clearSessionCookie, revokeAllUserSessions } from "@/server/auth/session";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private, max-age=0",
  Pragma: "no-cache",
  Vary: "Cookie",
};

/**
 * POST /api/auth/logout-all
 * Revokes all Firebase refresh tokens and active session cookies across every device
 * for the authenticated user, records an audit event, and clears the current cookie.
 */
export const POST = withApiHandler(async (request, { requestId }) => {
  assertValidOrigin(request);
  assertValidCsrf(request);
  await enforceRateLimit(request, "auth:logout-all");

  const user = await requireAuth();

  await revokeAllUserSessions(user, {
    requestId,
    ipAddress: getClientIp(request),
    userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
  });

  const response = apiSuccess(
    { revokedAllDevices: true },
    {
      requestId,
      headers: PRIVATE_NO_STORE_HEADERS,
    }
  );
  clearSessionCookie(response);
  return response;
});
