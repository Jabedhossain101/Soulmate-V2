import "server-only";
import mongoose from "mongoose";
import { getServerEnv } from "@/config/env.server";
import { ServiceUnavailableError } from "@/lib/security/errors";
import { logger } from "@/lib/security/logger";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var __soulmateMongooseCache: MongooseCache | undefined;
}

const globalCache: MongooseCache = globalThis.__soulmateMongooseCache ?? {
  conn: null,
  promise: null,
};

globalThis.__soulmateMongooseCache = globalCache;

const LEGACY_PROD_DB_NAME = "metrimonyDB";

export function isDatabaseConfigured(): boolean {
  return Boolean(getServerEnv().MONGODB_URI);
}

export function getDatabaseReadyState(): "disconnected" | "connected" | "connecting" | "disconnecting" {
  switch (mongoose.connection.readyState) {
    case 1:
      return "connected";
    case 2:
      return "connecting";
    case 3:
      return "disconnecting";
    default:
      return "disconnected";
  }
}

export async function connectToDatabase(): Promise<typeof mongoose> {
  const env = getServerEnv();

  if (!env.MONGODB_URI) {
    throw new ServiceUnavailableError(
      "Database is not configured. Set MONGODB_URI in your local environment."
    );
  }

  // Guardrail: prevent accidental writes to the legacy production database during development/test
  if (
    env.NODE_ENV !== "production" &&
    (env.MONGODB_DB_NAME === LEGACY_PROD_DB_NAME ||
      env.MONGODB_URI.includes(`/${LEGACY_PROD_DB_NAME}`))
  ) {
    throw new ServiceUnavailableError(
      "Refusing to connect to the legacy production database in a non-production environment."
    );
  }

  if (globalCache.conn && mongoose.connection.readyState === 1) {
    return globalCache.conn;
  }

  if (!globalCache.promise) {
    const dbName = env.MONGODB_DB_NAME;

    globalCache.promise = mongoose
      .connect(env.MONGODB_URI, {
        ...(dbName ? { dbName } : {}),
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5_000,
        socketTimeoutMS: 45_000,
      })
      .then((instance) => {
        logger.info("MongoDB connection established", {
          dbName: instance.connection.name,
        });
        return instance;
      })
      .catch((error: unknown) => {
        globalCache.promise = null;
        logger.error("MongoDB connection failed", {
          reason: error instanceof Error ? error.name : "UnknownError",
        });
        throw new ServiceUnavailableError("Unable to establish database connection.");
      });
  }

  globalCache.conn = await globalCache.promise;
  return globalCache.conn;
}
