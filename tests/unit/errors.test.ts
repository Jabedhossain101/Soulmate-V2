import { describe, expect, it } from "vitest";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  sanitizeError,
  UnauthorizedError,
  ValidationError,
} from "@/lib/security/errors";
import { redactSensitiveData } from "@/lib/security/logger";

describe("Error handling and sanitization", () => {
  it("preserves safe operational AppError fields", () => {
    const err = new ValidationError("Invalid email", [
      { field: "email", message: "Must be a valid email" },
    ]);
    const sanitized = sanitizeError(err);

    expect(sanitized).toEqual({
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "Invalid email",
      details: [{ field: "email", message: "Must be a valid email" }],
    });
  });

  it("maps standard HTTP error classes accurately", () => {
    expect(sanitizeError(new UnauthorizedError()).statusCode).toBe(401);
    expect(sanitizeError(new ForbiddenError()).statusCode).toBe(403);
    expect(sanitizeError(new NotFoundError()).statusCode).toBe(404);
    expect(sanitizeError(new ConflictError()).statusCode).toBe(409);
  });

  it("hides raw messages from unexpected internal errors", () => {
    const rawDbError = new Error("postgresql://admin:secret@ep.neon.tech/prod failed");
    const sanitized = sanitizeError(rawDbError);

    expect(sanitized.statusCode).toBe(500);
    expect(sanitized.code).toBe("INTERNAL_ERROR");
    expect(sanitized.message).not.toContain("postgresql://");
    expect(sanitized.message).not.toContain("secret");
  });

  it("redacts sensitive keys and PostgreSQL URLs in structured logs", () => {
    const redacted = redactSensitiveData({
      email: "member@example.com",
      password: "super-secret-password",
      apiKey: "sk_test_123",
      nested: {
        dbUrl: "postgresql://user:pass@ep-example.aws.neon.tech/neondb?sslmode=require",
      },
    }) as Record<string, unknown>;

    expect(redacted.email).toBe("member@example.com");
    expect(redacted.password).toBe("[REDACTED]");
    expect(redacted.apiKey).toBe("[REDACTED]");
    expect((redacted.nested as Record<string, unknown>).dbUrl).toBe("[REDACTED_POSTGRES_URL]");
  });
});
