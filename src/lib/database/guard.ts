import { ServiceUnavailableError } from "@/lib/security/errors";

export const LEGACY_DB_NAME = "metrimonyDB";
export const DEV_DB_NAME = "soulmate_v2_dev";
export const PROD_DB_NAME = "soulmate_v2_prod";
export const TEST_DB_PREFIX = "soulmate_v2_test";

export interface DatabaseTargetParams {
  uri: string;
  dbName?: string;
  nodeEnv?: string;
}

export function extractDbNameFromUri(uri: string): string | null {
  const withoutScheme = uri.replace(/^mongodb(\+srv)?:\/\//i, "");
  const slashIndex = withoutScheme.indexOf("/");
  if (slashIndex === -1) {
    return null;
  }
  const pathAndQuery = withoutScheme.slice(slashIndex + 1);
  const queryIndex = pathAndQuery.indexOf("?");
  const rawPath = (queryIndex === -1 ? pathAndQuery : pathAndQuery.slice(0, queryIndex)).trim();
  return rawPath.length > 0 ? decodeURIComponent(rawPath) : null;
}

function isLegacyDbName(name: string | null | undefined): boolean {
  if (!name) return false;
  return name.trim().toLowerCase() === LEGACY_DB_NAME.toLowerCase();
}

function isAllowedTestDbName(name: string): boolean {
  return name === TEST_DB_PREFIX || name.startsWith(`${TEST_DB_PREFIX}_`);
}

function resolveTargetDbName(uri: string, explicitDbName?: string): string {
  const uriDbName = extractDbNameFromUri(uri);

  if (isLegacyDbName(uriDbName) || isLegacyDbName(explicitDbName)) {
    throw new ServiceUnavailableError(
      "Refusing database connection: legacy database target is forbidden."
    );
  }

  const trimmedExplicit = explicitDbName?.trim();
  if (trimmedExplicit && uriDbName && trimmedExplicit !== uriDbName) {
    throw new ServiceUnavailableError(
      "Database configuration conflict: MONGODB_DB_NAME does not match URI database path."
    );
  }

  const resolved = trimmedExplicit || uriDbName;
  if (!resolved) {
    throw new ServiceUnavailableError(
      "Database configuration error: explicit MONGODB_DB_NAME or URI database name is required."
    );
  }

  return resolved;
}

export function validateAppDatabaseTarget(params: DatabaseTargetParams): {
  resolvedDbName: string;
} {
  const resolvedDbName = resolveTargetDbName(params.uri, params.dbName);
  const envMode = params.nodeEnv ?? process.env.NODE_ENV ?? "development";

  if (resolvedDbName === PROD_DB_NAME) {
    if (envMode !== "production") {
      throw new ServiceUnavailableError(
        "Refusing production database connection in non-production runtime."
      );
    }
    return { resolvedDbName };
  }

  if (resolvedDbName === DEV_DB_NAME) {
    if (envMode === "production") {
      throw new ServiceUnavailableError(
        "Refusing development database connection in production runtime."
      );
    }
    return { resolvedDbName };
  }

  if (isAllowedTestDbName(resolvedDbName)) {
    if (envMode !== "test") {
      throw new ServiceUnavailableError(
        "Refusing test database connection outside test runtime."
      );
    }
    return { resolvedDbName };
  }

  throw new ServiceUnavailableError(
    "Database target is not in the approved Soulmate 2.0 allowlist."
  );
}

export function assertSeedableDatabaseTarget(params: DatabaseTargetParams): {
  resolvedDbName: string;
} {
  const resolvedDbName = resolveTargetDbName(params.uri, params.dbName);

  if (resolvedDbName === PROD_DB_NAME) {
    throw new ServiceUnavailableError("Refusing to run seed script against production database.");
  }

  if (resolvedDbName === DEV_DB_NAME || isAllowedTestDbName(resolvedDbName)) {
    return { resolvedDbName };
  }

  throw new ServiceUnavailableError(
    "Seed target must be soulmate_v2_dev or an isolated soulmate_v2_test database."
  );
}

export function assertMigrationTargetAllowed(params: {
  uri: string;
  dbName?: string;
}): { resolvedDbName: string } {
  const resolvedDbName = resolveTargetDbName(params.uri, params.dbName);

  if (
    resolvedDbName === DEV_DB_NAME ||
    resolvedDbName === PROD_DB_NAME ||
    isAllowedTestDbName(resolvedDbName)
  ) {
    return { resolvedDbName };
  }

  throw new ServiceUnavailableError(
    "Migration target database is not in the approved Soulmate 2.0 allowlist."
  );
}
