import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, withApiHandler } from "@/lib/security/api-response";
import { ForbiddenError } from "@/lib/security/errors";
import { parseUuid, parseWithSchema } from "@/lib/security/validation";
import { REQUEST_ID_HEADER } from "@/lib/security/request-id";

describe("API response and validation utilities", () => {
  it("formats standardized success responses with requestId", async () => {
    const response = apiSuccess({ ok: true }, { status: 201, requestId: "req-123" });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get(REQUEST_ID_HEADER)).toBe("req-123");
    expect(body).toEqual({
      success: true,
      data: { ok: true },
      requestId: "req-123",
    });
  });

  it("formats standardized error responses without leaking internals", async () => {
    const response = apiError(new ForbiddenError("Admin access required"), {
      requestId: "req-456",
    });
    const body = await response.json();

    expect(response.status).toBe(403);
    expect(body).toEqual({
      success: false,
      error: {
        code: "FORBIDDEN",
        message: "Admin access required",
      },
      requestId: "req-456",
    });
  });

  it("wraps route handlers with requestId propagation and error catching", async () => {
    const handler = withApiHandler(async () => {
      throw new Error("Unexpected internal failure");
    });

    const req = new NextRequest("http://localhost:3000/api/test", {
      headers: { [REQUEST_ID_HEADER]: "trace-abc" },
    });

    const res = await handler(req, { params: Promise.resolve({}) });
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(res.headers.get(REQUEST_ID_HEADER)).toBe("trace-abc");
    expect(body.success).toBe(false);
    expect(body.error.code).toBe("INTERNAL_ERROR");
  });

  it("validates RFC 4122 UUIDs and Zod schemas", () => {
    expect(parseUuid("11111111-1111-4111-8111-111111111101")).toBe(
      "11111111-1111-4111-8111-111111111101"
    );
    expect(() => parseUuid("not-a-uuid")).toThrow("Invalid id format");

    const schema = z.object({ age: z.number().min(18) }).strict();
    expect(parseWithSchema(schema, { age: 25 })).toEqual({ age: 25 });
    expect(() => parseWithSchema(schema, { age: 15 })).toThrow("Request validation failed");
  });
});
