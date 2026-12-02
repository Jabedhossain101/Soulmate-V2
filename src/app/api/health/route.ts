import { apiSuccess, withApiHandler } from "@/lib/security/api-response";
import { checkDatabaseHealth } from "@/lib/database/health";

export const GET = withApiHandler(async (_request, { requestId }) => {
  const timestamp = new Date().toISOString();
  const dbHealth = await checkDatabaseHealth();

  if (!dbHealth.configured) {
    return apiSuccess(
      {
        status: "ok",
        liveness: "ok",
        readiness: "degraded",
        service: "soulmate-v2",
        timestamp,
        database: dbHealth,
      },
      {
        requestId,
        status: 200,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  }

  if (dbHealth.status !== "ready") {
    return apiSuccess(
      {
        status: "degraded",
        liveness: "ok",
        readiness: "unhealthy",
        service: "soulmate-v2",
        timestamp,
        database: dbHealth,
      },
      {
        requestId,
        status: 503,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  }

  return apiSuccess(
    {
      status: "ok",
      liveness: "ok",
      readiness: "ready",
      service: "soulmate-v2",
      timestamp,
      database: dbHealth,
    },
    {
      requestId,
      status: 200,
      headers: { "Cache-Control": "no-store, max-age=0" },
    }
  );
});
