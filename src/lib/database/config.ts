import "server-only";
import { getServerEnv, type DatabaseEnv } from "@/config/env.server";

export interface DatabaseRuntimeConfig {
  databaseEnv: DatabaseEnv;
  pooledUrl: string | undefined;
  directUrl: string | undefined;
  testUrl: string | undefined;
}

export function getDatabaseRuntimeConfig(): DatabaseRuntimeConfig {
  const env = getServerEnv();
  return {
    databaseEnv: env.DATABASE_ENV,
    pooledUrl: env.DATABASE_URL,
    directUrl: env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL,
    testUrl: env.TEST_DATABASE_URL,
  };
}

export function isDatabaseConfigured(): boolean {
  return Boolean(getServerEnv().DATABASE_URL);
}
