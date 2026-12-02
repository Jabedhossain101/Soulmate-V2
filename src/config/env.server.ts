import "server-only";
import { z } from "zod";
import { emptyToUndefined, optionalNonEmpty, optionalUrl, publicEnvSchema } from "./env";

const mongoUriSchema = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .refine(
      (val) => val.startsWith("mongodb://") || val.startsWith("mongodb+srv://"),
      "MONGODB_URI must start with mongodb:// or mongodb+srv://"
    )
    .optional()
);

export const serverEnvSchema = publicEnvSchema.extend({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

  // Database (Phase 3+)
  MONGODB_URI: mongoUriSchema,
  MONGODB_DB_NAME: optionalNonEmpty,

  // Migration CLI (explicit, separate source credentials)
  MIGRATION_SOURCE_MONGODB_URI: mongoUriSchema,
  MIGRATION_SOURCE_DB_NAME: optionalNonEmpty,
  MIGRATION_ALLOW_EXECUTE: z.preprocess(
    emptyToUndefined,
    z.enum(["true", "false"]).optional()
  ),

  // Firebase Admin SDK (Phase 4+)
  FIREBASE_ADMIN_PROJECT_ID: optionalNonEmpty,
  FIREBASE_ADMIN_CLIENT_EMAIL: z.preprocess(emptyToUndefined, z.string().email().optional()),
  FIREBASE_ADMIN_PRIVATE_KEY: optionalNonEmpty,
  INITIAL_ADMIN_EMAILS: optionalNonEmpty,

  // Cloudinary (Phase 6+)
  CLOUDINARY_API_KEY: optionalNonEmpty,
  CLOUDINARY_API_SECRET: optionalNonEmpty,

  // Ably (Phase 8+)
  ABLY_API_KEY: optionalNonEmpty,

  // Stripe (Phase 9+)
  STRIPE_SECRET_KEY: optionalNonEmpty,
  STRIPE_WEBHOOK_SECRET: optionalNonEmpty,

  // Upstash Redis (Phase 11+)
  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalNonEmpty,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid server environment configuration: ${issues}`);
  }

  return result.data;
}

let cachedServerEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (!cachedServerEnv) {
    cachedServerEnv = parseServerEnv(process.env);
  }
  return cachedServerEnv;
}

export function resetServerEnvCache(): void {
  cachedServerEnv = null;
}

export function requireServerEnvKey<K extends keyof ServerEnv>(key: K): NonNullable<ServerEnv[K]> {
  const env = getServerEnv();
  const value = env[key];
  if (value === undefined || value === null || value === "") {
    throw new Error(`Missing required server environment variable: ${String(key)}`);
  }
  return value as NonNullable<ServerEnv[K]>;
}
