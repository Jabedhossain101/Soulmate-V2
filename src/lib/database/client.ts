import "server-only";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import ws from "ws";
import { getDatabaseRuntimeConfig } from "@/lib/database/config";
import { validateDatabaseTarget } from "@/lib/database/guard";
import { ServiceUnavailableError } from "@/lib/security/errors";
import * as schema from "@/server/db/schema";

neonConfig.webSocketConstructor = ws;

export type AppDatabase = NeonDatabase<typeof schema>;

interface PgPoolCache {
  pool: Pool | null;
  db: AppDatabase | null;
  url: string | null;
}

declare global {
  var __soulmatePgPoolCache: PgPoolCache | undefined;
}

const poolCache: PgPoolCache = globalThis.__soulmatePgPoolCache ?? {
  pool: null,
  db: null,
  url: null,
};

globalThis.__soulmatePgPoolCache = poolCache;

export function getDb(): AppDatabase {
  const cfg = getDatabaseRuntimeConfig();
  if (!cfg.pooledUrl) {
    throw new ServiceUnavailableError(
      "Database is not configured. Set DATABASE_URL in your local environment."
    );
  }

  validateDatabaseTarget({
    url: cfg.pooledUrl,
    databaseEnv: cfg.databaseEnv,
    operation: "runtime",
  });

  if (poolCache.db && poolCache.pool && poolCache.url === cfg.pooledUrl) {
    return poolCache.db;
  }

  const pool = new Pool({
    connectionString: cfg.pooledUrl,
    max: 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
  });

  const db = drizzle({ client: pool, schema });
  poolCache.pool = pool;
  poolCache.db = db;
  poolCache.url = cfg.pooledUrl;

  return db;
}

export function createDirectDatabaseClient(connectionString: string): {
  pool: Pool;
  db: AppDatabase;
} {
  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 10_000,
  });
  const db = drizzle({ client: pool, schema });
  return { pool, db };
}

export async function closeDatabasePool(): Promise<void> {
  const existingPool = poolCache.pool;
  poolCache.pool = null;
  poolCache.db = null;
  poolCache.url = null;
  if (existingPool) {
    await existingPool.end();
  }
}
