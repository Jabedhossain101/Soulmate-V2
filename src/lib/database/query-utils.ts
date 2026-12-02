import { ValidationError } from "@/lib/security/errors";
import { parseUuid } from "@/lib/security/validation";
import type { PaginationMeta } from "@/types/api";

export function assertSafeFilterInput(value: unknown, path = "input", depth = 0): void {
  if (depth > 8) {
    throw new ValidationError("Input nesting exceeds allowed depth");
  }
  if (value === null || value === undefined || typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertSafeFilterInput(item, `${path}[${index}]`, depth + 1));
    return;
  }
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") {
      throw new ValidationError("Forbidden property in filter input");
    }
    assertSafeFilterInput(nested, `${path}.${key}`, depth + 1);
  }
}

export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, "\\$&");
}

export function buildCanonicalPair(
  idA: string,
  idB: string
): { userAId: string; userBId: string; pairKey: string } {
  const validA = parseUuid(idA, "userAId");
  const validB = parseUuid(idB, "userBId");

  if (validA === validB) {
    throw new ValidationError("Self-referencing relationship is not allowed");
  }

  const [userAId, userBId] = validA < validB ? [validA, validB] : [validB, validA];
  return {
    userAId,
    userBId,
    pairKey: `${userAId}:${userBId}`,
  };
}

export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  const safeLimit = Math.max(1, limit);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  return {
    page: Math.max(1, page),
    limit: safeLimit,
    total,
    totalPages,
  };
}

export function encodeMessageCursor(createdAt: Date, id: string): string {
  const payload = `${createdAt.toISOString()}|${id}`;
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeMessageCursor(cursor: string): { createdAt: Date; id: string } {
  let decoded: string;
  try {
    decoded = Buffer.from(cursor, "base64url").toString("utf8");
  } catch {
    throw new ValidationError("Invalid pagination cursor");
  }

  const [isoDate, rawId] = decoded.split("|");
  if (!isoDate || !rawId) {
    throw new ValidationError("Invalid pagination cursor");
  }

  const createdAt = new Date(isoDate);
  if (Number.isNaN(createdAt.getTime())) {
    throw new ValidationError("Invalid pagination cursor timestamp");
  }

  const id = parseUuid(rawId, "cursor");
  return { createdAt, id };
}
