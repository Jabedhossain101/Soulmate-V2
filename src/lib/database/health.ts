import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/database/client";
import { isDatabaseConfigured } from "@/lib/database/config";
import { logger } from "@/lib/security/logger";

export type DatabaseHealthState = "not_configured" | "ready" | "unreachable";

export interface DatabaseHealthResult {
  configured: boolean;
  status: DatabaseHealthState;
}

export async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  if (!isDatabaseConfigured()) {
    return { configured: false, status: "not_configured" };
  }

  try {
    const db = getDb();
    await db.execute(sql`SELECT 1 AS ok`);
    return { configured: true, status: "ready" };
  } catch (error: unknown) {
    logger.warn("PostgreSQL health probe failed", {
      reason: error instanceof Error ? error.name : "UnknownError",
    });
    return { configured: true, status: "unreachable" };
  }
}
