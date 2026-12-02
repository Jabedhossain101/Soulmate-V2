import type { DatabaseEnv } from "@/config/env.server";
import { ServiceUnavailableError } from "@/lib/security/errors";

export const DEV_DB_NAMES = ["soulmate_v2_dev", "neondb"] as const;
export const STAGING_DB_NAME = "soulmate_v2_staging";
export const PROD_DB_NAME = "soulmate_v2_prod";
export const TEST_DB_PREFIX = "soulmate_v2_test";

export type DatabaseOperation =
  | "runtime"
  | "migrate"
  | "seed"
  | "destructive_test"
  | "legacy_import";

export interface ValidatePgTargetParams {
  url: string;
  databaseEnv: DatabaseEnv;
  operation: DatabaseOperation;
}

export function extractPgDatabaseName(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
      return null;
    }
    const dbName = parsed.pathname.replace(/^\/+/, "").trim();
    return dbName.length > 0 ? decodeURIComponent(dbName) : null;
  } catch {
    return null;
  }
}

export function isProductionDatabaseName(dbName: string): boolean {
  const normalized = dbName.trim().toLowerCase();
  return (
    normalized === PROD_DB_NAME ||
    normalized.endsWith("_prod") ||
    normalized === "production"
  );
}

export function isTestDatabaseName(dbName: string): boolean {
  const normalized = dbName.trim().toLowerCase();
  return normalized === TEST_DB_PREFIX || normalized.startsWith(`${TEST_DB_PREFIX}_`);
}

export function validateDatabaseTarget(params: ValidatePgTargetParams): {
  resolvedDbName: string;
} {
  const dbName = extractPgDatabaseName(params.url);
  if (!dbName) {
    throw new ServiceUnavailableError(
      "Database URL must be a valid PostgreSQL connection string with an explicit database name."
    );
  }

  const isProdTarget = params.databaseEnv === "production" || isProductionDatabaseName(dbName);

  if (params.operation === "seed" && isProdTarget) {
    throw new ServiceUnavailableError(
      "Refusing to run development seed against a production database."
    );
  }

  if (params.operation === "destructive_test") {
    if (isProdTarget) {
      throw new ServiceUnavailableError(
        "Refusing to execute destructive tests against a production database."
      );
    }
    if (params.databaseEnv !== "test" || !isTestDatabaseName(dbName)) {
      throw new ServiceUnavailableError(
        "Destructive tests require DATABASE_ENV=test and a dedicated soulmate_v2_test database."
      );
    }
    return { resolvedDbName: dbName };
  }

  if (params.operation === "seed") {
    if (params.databaseEnv === "staging" || dbName.toLowerCase() === STAGING_DB_NAME) {
      throw new ServiceUnavailableError(
        "Refusing to run development seed against a staging database."
      );
    }
    const allowedSeed =
      (DEV_DB_NAMES as readonly string[]).includes(dbName.toLowerCase()) ||
      isTestDatabaseName(dbName);
    if (!allowedSeed) {
      throw new ServiceUnavailableError(
        "Seed target must be an approved development or isolated test database."
      );
    }
    return { resolvedDbName: dbName };
  }

  if (params.operation === "runtime" || params.operation === "migrate") {
    if (params.databaseEnv !== "production" && isProductionDatabaseName(dbName)) {
      throw new ServiceUnavailableError(
        "Refusing connection to a production database outside DATABASE_ENV=production."
      );
    }
    if (params.databaseEnv === "production" && isTestDatabaseName(dbName)) {
      throw new ServiceUnavailableError(
        "Refusing connection to a test database when DATABASE_ENV=production."
      );
    }
    return { resolvedDbName: dbName };
  }

  // legacy_import
  if (params.databaseEnv !== "production" && isProductionDatabaseName(dbName)) {
    throw new ServiceUnavailableError(
      "Refusing legacy import into a production database without DATABASE_ENV=production."
    );
  }

  return { resolvedDbName: dbName };
}

export function assertConnectedDatabaseIdentity(
  actualDbName: string,
  expectedDbName: string
): void {
  if (actualDbName.trim().toLowerCase() !== expectedDbName.trim().toLowerCase()) {
    throw new ServiceUnavailableError(
      "Connected PostgreSQL database identity does not match the configured target."
    );
  }
}
