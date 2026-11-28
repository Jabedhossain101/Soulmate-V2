import type { NextRequest } from "next/server";
import type { ZodError, ZodType } from "zod";
import type { ApiErrorDetail } from "@/types/api";
import { ValidationError } from "@/lib/security/errors";

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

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

export function parseObjectId(value: string, fieldName = "id"): string {
  if (!OBJECT_ID_REGEX.test(value)) {
    throw new ValidationError(`Invalid ${fieldName} format`, [
      { field: fieldName, message: "Must be a valid 24-character hex identifier" },
    ]);
  }
  return value;
}
