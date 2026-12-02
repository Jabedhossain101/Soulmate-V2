import path from "node:path";
import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { loadCliEnvironment } from "./lib/load-env";
import { createDirectDatabaseClient } from "@/lib/database/client";
import { getDatabaseRuntimeConfig } from "@/lib/database/config";
import { assertConnectedDatabaseIdentity, validateDatabaseTarget } from "@/lib/database/guard";

async function main(): Promise<void> {
  loadCliEnvironment();
  const cfg = getDatabaseRuntimeConfig();
  const migrationUrl = cfg.directUrl;

  if (!migrationUrl) {
    process.stderr.write("Error: DATABASE_URL_UNPOOLED (or DATABASE_URL) is not configured.\n");
    process.exitCode = 1;
    return;
  }

  const { resolvedDbName } = validateDatabaseTarget({
    url: migrationUrl,
    databaseEnv: cfg.databaseEnv,
    operation: "migrate",
  });

  const { pool, db } = createDirectDatabaseClient(migrationUrl);
  try {
    const res = await db.execute<{ db_name: string }>(sql`SELECT current_database() AS db_name`);
    const actualDb = res.rows[0]?.db_name ?? "";
    assertConnectedDatabaseIdentity(actualDb, resolvedDbName);

    const migrationsFolder = path.resolve(process.cwd(), "drizzle");
    await migrate(db, { migrationsFolder });

    process.stdout.write(
      JSON.stringify({
        status: "migrated",
        databaseEnv: cfg.databaseEnv,
        dbName: actualDb,
        migrationsFolder: "drizzle",
      }) + "\n"
    );
  } finally {
    await pool.end();
  }
}

void main();
