import { apiSuccess, withApiHandler } from "@/lib/security/api-response";
import { getDatabaseReadyState, isDatabaseConfigured } from "@/lib/database/mongoose";

export const GET = withApiHandler(async (_request, { requestId }) => {
  const dbConfigured = isDatabaseConfigured();
  const dbState = dbConfigured ? getDatabaseReadyState() : "not_configured";

  return apiSuccess(
    {
      status: "ok",
      service: "soulmate-v2",
      timestamp: new Date().toISOString(),
      database: dbState,
    },
    {
      requestId,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
});
