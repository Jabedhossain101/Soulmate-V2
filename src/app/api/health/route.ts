import { apiSuccess, withApiHandler } from "@/lib/security/api-response";
import {
  connectToDatabase,
  getDatabaseReadyState,
  isDatabaseConfigured,
  pingDatabase,
} from "@/lib/database/mongoose";

export const GET = withApiHandler(async (_request, { requestId }) => {
  const dbConfigured = isDatabaseConfigured();
  const timestamp = new Date().toISOString();

  if (!dbConfigured) {
    return apiSuccess(
      {
        status: "ok",
        liveness: "ok",
        readiness: "degraded",
        service: "soulmate-v2",
        timestamp,
        database: {
          configured: false,
          status: "not_configured",
        },
      },
      {
        requestId,
        status: 200,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  }

  try {
    await connectToDatabase();
    const pingOk = await pingDatabase();
    const state = getDatabaseReadyState();

    if (!pingOk || state !== "connected") {
      return apiSuccess(
        {
          status: "degraded",
          liveness: "ok",
          readiness: "unhealthy",
          service: "soulmate-v2",
          timestamp,
          database: {
            configured: true,
            status: "unreachable",
          },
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
        database: {
          configured: true,
          status: "connected",
        },
      },
      {
        requestId,
        status: 200,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  } catch {
    return apiSuccess(
      {
        status: "degraded",
        liveness: "ok",
        readiness: "unhealthy",
        service: "soulmate-v2",
        timestamp,
        database: {
          configured: true,
          status: "unreachable",
        },
      },
      {
        requestId,
        status: 503,
        headers: { "Cache-Control": "no-store, max-age=0" },
      }
    );
  }
});
