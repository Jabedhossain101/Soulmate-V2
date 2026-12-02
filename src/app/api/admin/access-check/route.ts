import { apiSuccess, withApiHandler } from "@/lib/security/api-response";
import { requirePermission } from "@/server/auth/rbac";
import { toUserProfileDto } from "@/server/auth/session";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private, max-age=0",
  Pragma: "no-cache",
  Vary: "Cookie",
};

/**
 * GET /api/admin/access-check
 * Server-verified administrative RBAC verification endpoint.
 * Enforces `admin:access_dashboard` strictly against authoritative PostgreSQL role.
 */
export const GET = withApiHandler(async (_request, { requestId }) => {
  const adminUser = await requirePermission("admin:access_dashboard");

  return apiSuccess(
    {
      authorized: true,
      role: adminUser.role,
      user: toUserProfileDto(adminUser),
    },
    {
      requestId,
      headers: PRIVATE_NO_STORE_HEADERS,
    }
  );
});
