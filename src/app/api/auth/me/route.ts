import { apiError, apiSuccess, withApiHandler } from "@/lib/security/api-response";
import { ForbiddenError, UnauthorizedError } from "@/lib/security/errors";
import {
  clearSessionCookie,
  getSessionContext,
  toUserProfileDto,
} from "@/server/auth/session";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private, max-age=0",
  Pragma: "no-cache",
  Vary: "Cookie",
};

/**
 * GET /api/auth/me
 * Returns the authoritative server-verified PostgreSQL user profile for the active
 * HttpOnly session cookie. Never caches private session payloads across requests.
 */
export const GET = withApiHandler(async (_request, { requestId }) => {
  const session = await getSessionContext();

  if (session.status === "authenticated") {
    return apiSuccess(
      {
        authenticated: true,
        user: toUserProfileDto(session.user),
      },
      {
        requestId,
        headers: PRIVATE_NO_STORE_HEADERS,
      }
    );
  }

  if (session.status === "deleted") {
    const response = apiError(
      new ForbiddenError("This account has been deactivated."),
      { requestId, headers: PRIVATE_NO_STORE_HEADERS }
    );
    clearSessionCookie(response);
    return response;
  }

  if (session.status === "suspended" || session.status === "banned") {
    const response = apiError(
      new ForbiddenError("This account is currently restricted."),
      { requestId, headers: PRIVATE_NO_STORE_HEADERS }
    );
    clearSessionCookie(response);
    return response;
  }

  if (session.status === "unauthenticated") {
    const response = apiError(new UnauthorizedError("Authentication required."), {
      requestId,
      headers: PRIVATE_NO_STORE_HEADERS,
    });

    if (session.reason === "invalid_or_revoked_cookie" || session.reason === "user_not_found") {
      clearSessionCookie(response);
    }

    return response;
  }

  const response = apiError(new ForbiddenError("This account is currently restricted."), {
    requestId,
    headers: PRIVATE_NO_STORE_HEADERS,
  });
  clearSessionCookie(response);
  return response;
});
