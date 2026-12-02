import "server-only";
import { getDb, type AppDatabase } from "@/lib/database/client";
import { isRetryablePgError, mapDatabaseError } from "@/lib/database/errors";

export type DbTransaction = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];
export type DbExecutor = AppDatabase | DbTransaction;

export interface TransactionOptions {
  /**
   * Number of retries on retryable serialization/deadlock errors (40001, 40P01).
   * Defaults to 0 so non-idempotent operations are never retried implicitly.
   */
  maxRetries?: number;
  db?: AppDatabase;
}

export async function withTransaction<T>(
  work: (tx: DbTransaction) => Promise<T>,
  options: TransactionOptions = {}
): Promise<T> {
  const db = options.db ?? getDb();
  const maxRetries = Math.max(0, options.maxRetries ?? 0);

  let attempt = 0;
  while (true) {
    try {
      return await db.transaction(async (tx) => work(tx));
    } catch (error: unknown) {
      if (attempt < maxRetries && isRetryablePgError(error)) {
        attempt += 1;
        await new Promise((resolve) => setTimeout(resolve, 50 * attempt));
        continue;
      }
      if (error instanceof Error && error.name.endsWith("Error") && "statusCode" in error) {
        throw error;
      }
      mapDatabaseError(error);
    }
  }
}
