import {
  ConflictError,
  ServiceUnavailableError,
  ValidationError,
} from "@/lib/security/errors";

interface PgErrorShape {
  code?: string;
  constraint?: string;
  cause?: PgErrorShape;
}

export function extractPgErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const shaped = error as PgErrorShape;
  if (typeof shaped.code === "string") return shaped.code;
  if (shaped.cause && typeof shaped.cause.code === "string") return shaped.cause.code;
  return undefined;
}

export function extractPgConstraintName(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const shaped = error as PgErrorShape;
  if (typeof shaped.constraint === "string") return shaped.constraint;
  if (shaped.cause && typeof shaped.cause.constraint === "string") {
    return shaped.cause.constraint;
  }
  return undefined;
}

export function isRetryablePgError(error: unknown): boolean {
  const code = extractPgErrorCode(error);
  return code === "40001" || code === "40P01";
}

export function mapDatabaseError(error: unknown): never {
  const code = extractPgErrorCode(error);
  const constraint = extractPgConstraintName(error);

  if (code === "23505") {
    const target = constraint ? ` (${constraint})` : "";
    throw new ConflictError(`Duplicate value violates unique constraint${target}.`);
  }

  if (code === "23503") {
    throw new ValidationError("Referenced record does not exist or violates relational integrity.");
  }

  if (code === "23514") {
    throw new ValidationError("Value violates database check constraint.");
  }

  if (code === "22P02") {
    throw new ValidationError("Invalid identifier or data format.");
  }

  if (code === "40001" || code === "40P01") {
    throw new ServiceUnavailableError("Database concurrency conflict. Please retry.");
  }

  throw new ServiceUnavailableError("Database operation failed.");
}
