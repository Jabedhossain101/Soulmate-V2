import { describe, expect, it } from "vitest";
import { SYNTHETIC_LEGACY_FIXTURES } from "../../scripts/migrations/fixtures";
import { runLegacyMigration } from "../../scripts/migrations/runner";
import { normalizeDivision, transformLegacyDataset } from "../../scripts/migrations/transformers";

describe("Legacy migration transformers and dry-run safety", () => {
  it("normalizes legacy division spelling variants", () => {
    expect(normalizeDivision("Chattagram")).toBe("Chattogram");
    expect(normalizeDivision("Chittagong")).toBe("Chattogram");
    expect(normalizeDivision("Dhaka")).toBe("Dhaka");
    expect(normalizeDivision("UnknownDivision")).toBeNull();
  });

  it("detects UID conflicts without auto-merging and catches orphaned references", () => {
    const transformed = transformLegacyDataset(SYNTHETIC_LEGACY_FIXTURES);

    expect(transformed.users).toHaveLength(2);
    expect(transformed.biodatas).toHaveLength(2);
    expect(transformed.favourites).toHaveLength(1);
    expect(transformed.contactRequests).toHaveLength(1);
    expect(transformed.premiumRequests).toHaveLength(1);
    expect(transformed.successStories).toHaveLength(1);

    // Conflicting UID on same email is flagged rather than auto-merged
    expect(transformed.conflicts.some((c) => c.reason.includes("never auto-merged"))).toBe(true);
    // Missing userEmail on favourite is flagged as orphan
    expect(transformed.orphans).toHaveLength(1);
    // Legacy role='premium' normalized to role='user' + membershipTier='premium'
    const nadia = transformed.users.find((u) => u.email === "nadia.synthetic@example.invalid");
    expect(nadia?.role).toBe("user");
    expect(nadia?.membershipTier).toBe("premium");
    // Legacy Chattagram typo normalized on biodata
    const tariqBio = transformed.biodatas.find((b) => b.biodataId === 101);
    expect(tariqBio?.permanentDivision).toBe("Chattogram");
    expect(tariqBio?.age).toBeGreaterThanOrEqual(18);
  });

  it("rejects underage legacy biodatas", () => {
    const minorYear = new Date().getUTCFullYear() - 15;
    const result = transformLegacyDataset({
      users: [
        {
          _id: "65f000000000000000000010",
          uid: "uid-minor",
          name: "Minor Test",
          email: "minor@example.invalid",
        },
      ],
      biodatas: [
        {
          _id: "65f100000000000000000010",
          biodataId: 201,
          biodataType: "male",
          dob: `${minorYear}-01-01`,
          permanentDivision: "Dhaka",
          presentDivision: "Dhaka",
          contactEmail: "minor@example.invalid",
        },
      ],
      favourites: [],
      contactRequests: [],
      premiumRequests: [],
      successStories: [],
    });

    expect(result.biodatas).toHaveLength(0);
    expect(result.conflicts.some((c) => c.reason.includes("adult eligibility bounds"))).toBe(true);
  });

  it("executes dry-run mode with zero database writes even without a target URI", async () => {
    const report = await runLegacyMigration({
      dryRun: true,
      dataset: SYNTHETIC_LEGACY_FIXTURES,
      sourceMode: "fixtures",
    });

    expect(report.mode).toBe("dry-run");
    expect(report.collections.users.insertedOrUpdated).toBe(0);
    expect(report.collections.biodatas.insertedOrUpdated).toBe(0);
    expect(report.checkpoints).toHaveLength(0);
    expect(report.maxBiodataId).toBe(102);
  });
});
