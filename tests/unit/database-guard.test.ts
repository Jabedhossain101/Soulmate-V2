import { describe, expect, it } from "vitest";
import {
  assertMigrationTargetAllowed,
  assertSeedableDatabaseTarget,
  extractDbNameFromUri,
  validateAppDatabaseTarget,
} from "@/lib/database/guard";
import {
  assertNoMongoOperators,
  buildCanonicalPairKey,
  buildPaginationMeta,
  escapeRegex,
  parseSortSpec,
} from "@/lib/database/query-utils";

describe("Database isolation guardrails", () => {
  it("extracts database name from mongodb+srv and mongodb URIs cleanly", () => {
    expect(
      extractDbNameFromUri("mongodb+srv://user:pass@cluster0.example.net/soulmate_v2_dev?retryWrites=true")
    ).toBe("soulmate_v2_dev");
    expect(extractDbNameFromUri("mongodb://127.0.0.1:27017/soulmate_v2_test_1")).toBe(
      "soulmate_v2_test_1"
    );
    expect(extractDbNameFromUri("mongodb://127.0.0.1:27017/")).toBeNull();
  });

  it("unconditionally blocks metrimonyDB in development, test, and production", () => {
    for (const mode of ["development", "test", "production"]) {
      expect(() =>
        validateAppDatabaseTarget({
          uri: "mongodb+srv://u:p@cluster.example.net/metrimonyDB",
          nodeEnv: mode,
        })
      ).toThrow("legacy database target is forbidden");

      expect(() =>
        validateAppDatabaseTarget({
          uri: "mongodb+srv://u:p@cluster.example.net/soulmate_v2_dev",
          dbName: "metrimonyDB",
          nodeEnv: mode,
        })
      ).toThrow("legacy database target is forbidden");
    }
  });

  it("prevents NODE_ENV bypass across dev, prod, and test databases", () => {
    expect(() =>
      validateAppDatabaseTarget({
        uri: "mongodb+srv://u:p@cluster.example.net/soulmate_v2_prod",
        nodeEnv: "development",
      })
    ).toThrow("Refusing production database connection in non-production runtime");

    expect(() =>
      validateAppDatabaseTarget({
        uri: "mongodb+srv://u:p@cluster.example.net/soulmate_v2_dev",
        nodeEnv: "production",
      })
    ).toThrow("Refusing development database connection in production runtime");

    expect(
      validateAppDatabaseTarget({
        uri: "mongodb+srv://u:p@cluster.example.net/soulmate_v2_dev",
        nodeEnv: "development",
      })
    ).toEqual({ resolvedDbName: "soulmate_v2_dev" });
  });

  it("rejects mismatched MONGODB_DB_NAME vs URI database path", () => {
    expect(() =>
      validateAppDatabaseTarget({
        uri: "mongodb+srv://u:p@cluster.example.net/soulmate_v2_dev",
        dbName: "soulmate_v2_prod",
        nodeEnv: "production",
      })
    ).toThrow("does not match URI database path");
  });

  it("blocks seed script from touching production or legacy databases", () => {
    expect(() =>
      assertSeedableDatabaseTarget({
        uri: "mongodb+srv://u:p@cluster.example.net/soulmate_v2_prod",
        nodeEnv: "production",
      })
    ).toThrow("Refusing to run seed script against production database");

    expect(() =>
      assertSeedableDatabaseTarget({
        uri: "mongodb+srv://u:p@cluster.example.net/metrimonyDB",
        nodeEnv: "development",
      })
    ).toThrow("legacy database target is forbidden");

    expect(
      assertSeedableDatabaseTarget({
        uri: "mongodb+srv://u:p@cluster.example.net/soulmate_v2_dev",
        nodeEnv: "development",
      })
    ).toEqual({ resolvedDbName: "soulmate_v2_dev" });
  });

  it("allows migration target only for approved Soulmate 2.0 databases", () => {
    expect(() =>
      assertMigrationTargetAllowed({
        uri: "mongodb+srv://u:p@cluster.example.net/metrimonyDB",
      })
    ).toThrow("legacy database target is forbidden");

    expect(
      assertMigrationTargetAllowed({
        uri: "mongodb+srv://u:p@cluster.example.net/soulmate_v2_dev",
      })
    ).toEqual({ resolvedDbName: "soulmate_v2_dev" });
  });
});

describe("Query safety and pagination utilities", () => {
  it("rejects MongoDB operator injection ($gt, $where, dotted paths)", () => {
    expect(() => assertNoMongoOperators({ age: { $gt: 18 } })).toThrow("Forbidden query operator");
    expect(() => assertNoMongoOperators({ "privateContact.mobile": "123" })).toThrow(
      "Forbidden query operator"
    );
    expect(() => assertNoMongoOperators({ division: "Dhaka", minAge: 22 })).not.toThrow();
  });

  it("escapes regex metacharacters safely", () => {
    expect(escapeRegex("a+b(c)?.*")).toBe("a\\+b\\(c\\)\\?\\.\\*");
  });

  it("builds deterministic canonical pair keys and rejects self-pairs", () => {
    const id1 = "65f000000000000000000001";
    const id2 = "65f000000000000000000002";
    expect(buildCanonicalPairKey(id2, id1)).toBe(`${id1}:${id2}`);
    expect(() => buildCanonicalPairKey(id1, id1)).toThrow("Self-referencing relationship");
  });

  it("computes pagination metadata and allowlisted sort specs", () => {
    expect(buildPaginationMeta(2, 10, 25)).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
    });
    expect(parseSortSpec("age", ["createdAt", "age"] as const, "createdAt", "asc")).toEqual({
      age: 1,
      _id: 1,
    });
    expect(parseSortSpec("$where", ["createdAt", "age"] as const, "createdAt", "desc")).toEqual({
      createdAt: -1,
      _id: -1,
    });
  });
});
