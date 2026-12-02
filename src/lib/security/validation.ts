import type { NextRequest } from "next/server";
import type { ZodError, ZodType } from "zod";
import type { ApiErrorDetail } from "@/types/api";
import { ValidationError } from "@/lib/security/errors";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function formatZodError(error: ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join(".") : undefined,
    message: issue.message,
  }));
}

export function parseWithSchema<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError("Request validation failed", formatZodError(result.error));
  }
  return result.data;
}

export async function parseJsonBody<T>(request: NextRequest, schema: ZodType<T>): Promise<T> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON");
  }

  return parseWithSchema(schema, rawBody);
}

export function parseSearchParams<T>(request: NextRequest, schema: ZodType<T>): T {
  const paramsObject: Record<string, string> = {};
  request.nextUrl.searchParams.forEach((value, key) => {
    paramsObject[key] = value;
  });
  return parseWithSchema(schema, paramsObject);
}

export function parseUuid(value: string, fieldName = "id"): string {
  const trimmed = value.trim();
  if (!UUID_REGEX.test(trimmed)) {
    throw new ValidationError(`Invalid ${fieldName} format`, [
      { field: fieldName, message: "Must be a valid UUID" },
    ]);
  }
  return trimmed.toLowerCase();
}
