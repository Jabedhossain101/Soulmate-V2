import { describe, expect, it } from "vitest";
import { deterministicUuidFromLegacyId } from "../../scripts/migrations/deterministic-uuid";
import { SYNTHETIC_LEGACY_FIXTURES } from "../../scripts/migrations/fixtures";
import { runLegacyImportToPostgres } from "../../scripts/migrations/runner";
import { normalizeDivision, transformLegacyDataset } from "../../scripts/migrations/transformers";

describe("MongoDB-to-PostgreSQL legacy transformers and dry-run safety", () => {
  it("generates repeatable RFC 4122 deterministic UUIDs from legacy ObjectIds", () => {
    const a = deterministicUuidFromLegacyId("users", "65f000000000000000000001");
    const b = deterministicUuidFromLegacyId("users", "65f000000000000000000001");
    const c = deterministicUuidFromLegacyId("biodatas", "65f000000000000000000001");

    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("normalizes legacy division spelling variants", () => {
    expect(normalizeDivision("Chattagram")).toBe("Chattogram");
    expect(normalizeDivision("Chittagong")).toBe("Chattogram");
    expect(normalizeDivision("Dhaka")).toBe("Dhaka");
    expect(normalizeDivision("UnknownDivision")).toBeNull();
  });

  it("detects UID conflicts without auto-merging, catches orphans, and produces legacy mappings", () => {
    const transformed = transformLegacyDataset(SYNTHETIC_LEGACY_FIXTURES);

    expect(transformed.users).toHaveLength(2);
    expect(transformed.biodatas).toHaveLength(2);
    expect(transformed.favourites).toHaveLength(1);
    expect(transformed.contactRequests).toHaveLength(1);
    expect(transformed.premiumRequests).toHaveLength(1);
    expect(transformed.successStories).toHaveLength(1);
    expect(transformed.legacyIdMappings).toHaveLength(8);

    expect(transformed.conflicts.some((c) => c.reason.includes("never auto-merged"))).toBe(true);
    expect(transformed.orphans).toHaveLength(1);

    const nadia = transformed.users.find((u) => u.email === "nadia.synthetic@example.invalid");
    expect(nadia?.role).toBe("user");
    expect(nadia?.membershipTier).toBe("premium");

    const tariqBio = transformed.biodatas.find((b) => b.biodataId === 101);
    expect(tariqBio?.permanentDivision).toBe("Chattogram");
    expect(tariqBio?.age).toBeGreaterThanOrEqual(18);
  });

  it("executes dry-run mode with zero PostgreSQL writes even without a target URL", async () => {
    const report = await runLegacyImportToPostgres({
      dryRun: true,
      dataset: SYNTHETIC_LEGACY_FIXTURES,
      sourceMode: "fixtures",
    });

    expect(report.mode).toBe("dry-run");
    expect(report.collections.users.insertedOrUpdated).toBe(0);
    expect(report.collections.biodatas.insertedOrUpdated).toBe(0);
    expect(report.legacyIdMappingsCount).toBe(8);
    expect(report.checkpoints).toHaveLength(0);
    expect(report.maxBiodataId).toBe(102);
  });
});
