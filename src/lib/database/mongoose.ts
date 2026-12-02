import "server-only";
import mongoose from "mongoose";
import { getServerEnv } from "@/config/env.server";
import { validateAppDatabaseTarget } from "@/lib/database/guard";
import {
  ConflictError,
  ServiceUnavailableError,
  ValidationError,
} from "@/lib/security/errors";
import { logger } from "@/lib/security/logger";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
  resolvedDbName: string | null;
}

declare global {
  var __soulmateMongooseCache: MongooseCache | undefined;
}

const globalCache: MongooseCache = globalThis.__soulmateMongooseCache ?? {
  conn: null,
  promise: null,
  resolvedDbName: null,
};

globalThis.__soulmateMongooseCache = globalCache;

export function isDatabaseConfigured(): boolean {
  return Boolean(getServerEnv().MONGODB_URI);
}

export function getDatabaseReadyState():
  | "disconnected"
  | "connected"
  | "connecting"
  | "disconnecting" {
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

  const { resolvedDbName } = validateAppDatabaseTarget({
    uri: env.MONGODB_URI,
    dbName: env.MONGODB_DB_NAME,
    nodeEnv: env.NODE_ENV,
  });

  if (
    globalCache.conn &&
    mongoose.connection.readyState === 1 &&
    globalCache.resolvedDbName === resolvedDbName
  ) {
    return globalCache.conn;
  }

  if (!globalCache.promise) {
    globalCache.promise = mongoose
      .connect(env.MONGODB_URI, {
        dbName: resolvedDbName,
        autoIndex: false,
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5_000,
        socketTimeoutMS: 45_000,
      })
      .then((instance) => {
        globalCache.resolvedDbName = resolvedDbName;
        logger.info("MongoDB connection established", {
          dbName: instance.connection.name,
        });
        return instance;
      })
      .catch((error: unknown) => {
        globalCache.promise = null;
        globalCache.conn = null;
        globalCache.resolvedDbName = null;
        logger.error("MongoDB connection failed", {
          reason: error instanceof Error ? error.name : "UnknownError",
        });
        throw new ServiceUnavailableError("Unable to establish database connection.");
      });
  }

  globalCache.conn = await globalCache.promise;
  return globalCache.conn;
}

export async function pingDatabase(): Promise<boolean> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }
  try {
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}

export async function disconnectDatabase(): Promise<void> {
  globalCache.promise = null;
  globalCache.conn = null;
  globalCache.resolvedDbName = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export async function withTransaction<T>(
  work: (session: mongoose.ClientSession) => Promise<T>
): Promise<T> {
  const conn = await connectToDatabase();
  const session = await conn.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result as T;
  } finally {
    await session.endSession();
  }
}

interface MongoLikeError {
  code?: number;
  name?: string;
  keyPattern?: Record<string, unknown>;
}

export function mapDatabaseError(error: unknown): never {
  const errObj = (typeof error === "object" && error !== null ? error : {}) as MongoLikeError;

  if (errObj.code === 11000) {
    const duplicateFields = errObj.keyPattern ? Object.keys(errObj.keyPattern).join(", ") : "field";
    throw new ConflictError(`Duplicate value for unique ${duplicateFields}.`);
  }

  if (errObj.name === "ValidationError" || errObj.name === "CastError") {
    throw new ValidationError("Database payload failed schema validation.");
  }

  throw new ServiceUnavailableError("Database operation failed.");
}
