import { ValidationError } from "@/lib/security/errors";
import type { PaginationMeta } from "@/types/api";

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export function assertNoMongoOperators(value: unknown, path = "input", depth = 0): void {
  if (depth > 8) {
    throw new ValidationError("Input nesting exceeds allowed depth");
  }
  if (value === null || value === undefined || typeof value !== "object") {
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoMongoOperators(item, `${path}[${index}]`, depth + 1));
    return;
  }

  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (key.startsWith("$") || key.includes(".")) {
      throw new ValidationError("Forbidden query operator in input", [
        { field: `${path}.${key}`, message: "Keys starting with '$' or containing '.' are not allowed" },
      ]);
    }
    assertNoMongoOperators(nested, `${path}.${key}`, depth + 1);
  }
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildCanonicalPairKey(idA: string, idB: string): string {
  if (!OBJECT_ID_REGEX.test(idA) || !OBJECT_ID_REGEX.test(idB)) {
    throw new ValidationError("Invalid participant identifier format");
  }
  if (idA.toLowerCase() === idB.toLowerCase()) {
    throw new ValidationError("Self-referencing relationship is not allowed");
  }
  return [idA.toLowerCase(), idB.toLowerCase()].sort().join(":");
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

export function parseSortSpec<T extends string>(
  sortField: string | undefined,
  allowedFields: readonly T[],
  defaultField: T,
  direction: "asc" | "desc" = "desc"
): Record<string, 1 | -1> {
  const field = sortField && allowedFields.includes(sortField as T) ? (sortField as T) : defaultField;
  const order: 1 | -1 = direction === "asc" ? 1 : -1;
  return { [field]: order, _id: order };
}
