import { describe, expect, it } from "vitest";
import { isRetryablePgError, mapDatabaseError } from "@/lib/database/errors";
import {
  assertConnectedDatabaseIdentity,
  extractPgDatabaseName,
  validateDatabaseTarget,
} from "@/lib/database/guard";
import {
  assertSafeFilterInput,
  buildCanonicalPair,
  buildPaginationMeta,
  decodeMessageCursor,
  encodeMessageCursor,
  escapeLikePattern,
} from "@/lib/database/query-utils";

describe("PostgreSQL isolation guardrails and SQLSTATE mapping", () => {
  it("extracts PostgreSQL database name cleanly from connection URLs", () => {
    expect(
      extractPgDatabaseName(
        "postgresql://user:pass@ep-example.aws.neon.tech/soulmate_v2_dev?sslmode=require"
      )
    ).toBe("soulmate_v2_dev");
    expect(extractPgDatabaseName("https://not-postgres.example.com/db")).toBeNull();
  });

  it("blocks production databases on seed and destructive_test regardless of NODE_ENV", () => {
    expect(() =>
      validateDatabaseTarget({
        url: "postgresql://u:p@host/soulmate_v2_prod?sslmode=require",
        databaseEnv: "production",
        operation: "seed",
      })
    ).toThrow("Refusing to run development seed against a production database");

    expect(() =>
      validateDatabaseTarget({
        url: "postgresql://u:p@host/soulmate_v2_prod?sslmode=require",
        databaseEnv: "development",
        operation: "runtime",
      })
    ).toThrow("Refusing connection to a production database outside DATABASE_ENV=production");

    expect(() =>
      validateDatabaseTarget({
        url: "postgresql://u:p@host/neondb?sslmode=require",
        databaseEnv: "development",
        operation: "destructive_test",
      })
    ).toThrow("Destructive tests require DATABASE_ENV=test and a dedicated soulmate_v2_test");

    expect(
      validateDatabaseTarget({
        url: "postgresql://u:p@host/soulmate_v2_test?sslmode=require",
        databaseEnv: "test",
        operation: "destructive_test",
      })
    ).toEqual({ resolvedDbName: "soulmate_v2_test" });
  });

  it("verifies connected database identity strictly", () => {
    expect(() => assertConnectedDatabaseIdentity("neondb", "neondb")).not.toThrow();
    expect(() => assertConnectedDatabaseIdentity("soulmate_v2_prod", "soulmate_v2_dev")).toThrow(
      "does not match"
    );
  });

  it("maps PostgreSQL SQLSTATE codes to sanitized AppErrors", () => {
    expect(() => mapDatabaseError({ code: "23505", constraint: "users_email_unique" })).toThrow(
      "Duplicate value violates unique constraint"
    );
    expect(() => mapDatabaseError({ code: "23503" })).toThrow("relational integrity");
    expect(() => mapDatabaseError({ code: "23514" })).toThrow("check constraint");
    expect(isRetryablePgError({ code: "40001" })).toBe(true);
    expect(isRetryablePgError({ code: "40P01" })).toBe(true);
    expect(isRetryablePgError({ code: "23505" })).toBe(false);
  });
});

describe("PostgreSQL query, cursor, and pair utilities", () => {
  it("escapes SQL LIKE metacharacters safely and rejects prototype keys", () => {
    expect(escapeLikePattern("50%_off\\deal")).toBe("50\\%\\_off\\\\deal");
    const malicious = JSON.parse('{"__proto__":{"admin":true}}') as unknown;
    expect(() => assertSafeFilterInput(malicious)).toThrow("Forbidden property");
  });

  it("builds canonical ordered UUID pairs and rejects self-pairs", () => {
    const id1 = "11111111-1111-4111-8111-111111111101";
    const id2 = "22222222-2222-4222-8222-222222222202";
    expect(buildCanonicalPair(id2, id1)).toEqual({
      userAId: id1,
      userBId: id2,
      pairKey: `${id1}:${id2}`,
    });
    expect(() => buildCanonicalPair(id1, id1)).toThrow("Self-referencing relationship");
  });

  it("round-trips composite message cursors and computes pagination metadata", () => {
    const ts = new Date("2026-12-01T12:00:00.000Z");
    const id = "11111111-1111-4111-8111-111111111101";
    const encoded = encodeMessageCursor(ts, id);
    const decoded = decodeMessageCursor(encoded);
    expect(decoded.createdAt.toISOString()).toBe(ts.toISOString());
    expect(decoded.id).toBe(id);

    expect(buildPaginationMeta(2, 10, 25)).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
    });
  });
});
