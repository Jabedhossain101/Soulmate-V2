import { sql } from "drizzle-orm";
import { loadCliEnvironment } from "./lib/load-env";
import { createDirectDatabaseClient } from "@/lib/database/client";
import { getDatabaseRuntimeConfig } from "@/lib/database/config";
import { assertConnectedDatabaseIdentity, validateDatabaseTarget } from "@/lib/database/guard";

async function main(): Promise<void> {
  loadCliEnvironment();
  const cfg = getDatabaseRuntimeConfig();

  if (!cfg.pooledUrl) {
    process.stdout.write(
      JSON.stringify({
        status: "not_configured",
        message: "DATABASE_URL is not set in .env.local or process environment.",
      }) + "\n"
    );
    process.exitCode = 1;
    return;
  }

  const { resolvedDbName } = validateDatabaseTarget({
    url: cfg.pooledUrl,
    databaseEnv: cfg.databaseEnv,
    operation: "runtime",
  });

  const { pool, db } = createDirectDatabaseClient(cfg.pooledUrl);
  try {
    const res = await db.execute<{ db_name: string; pg_version: string }>(
      sql`SELECT current_database() AS db_name, version() AS pg_version`
    );
    const row = res.rows[0];
    if (!row) {
      throw new Error("Empty response from PostgreSQL readiness check");
    }
    assertConnectedDatabaseIdentity(row.db_name, resolvedDbName);

    process.stdout.write(
      JSON.stringify({
        status: "ready",
        databaseEnv: cfg.databaseEnv,
        dbName: row.db_name,
        engine: row.pg_version.split(" ").slice(0, 2).join(" "),
      }) + "\n"
    );
  } catch (error: unknown) {
    process.stderr.write(
      JSON.stringify({
        status: "error",
        message: error instanceof Error ? error.message : "PostgreSQL check failed",
      }) + "\n"
    );
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

void main();
