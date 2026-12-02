import { describe, expect, it } from "vitest";
import { createBiodataSchema, updateBiodataSchema } from "@/schemas/biodata.schema";
import { emailSchema } from "@/schemas/common";
import { canViewBiodata, canViewPrivateContact, canViewUnblurredPhoto } from "@/server/policies/biodata-privacy.policy";
import {
  canTransitionContactRequestStatus,
  canTransitionInterestStatus,
} from "@/server/services/relationship-transitions";

describe("Domain Zod validation and policies", () => {
  it("normalizes email addresses to lowercase trimmed strings", () => {
    expect(emailSchema.parse("  User.Name@Example.COM  ")).toBe("user.name@example.com");
  });

  it("rejects minors (< 18 years old) during biodata validation", () => {
    const minorYear = new Date().getUTCFullYear() - 16;
    const result = createBiodataSchema.safeParse({
      biodataType: "male",
      fullName: "Young Member",
      dob: `${minorYear}-05-10`,
      maritalStatus: "single",
      educationLevel: "HSC",
      occupation: "Student",
      fathersName: "Father Name",
      mothersName: "Mother Name",
      permanentDivision: "Dhaka",
      presentDivision: "Dhaka",
      expectedPartnerAgeMin: 18,
      expectedPartnerAgeMax: 25,
      privateContact: {
        contactEmail: "member@example.invalid",
        mobileNumber: "+8801700000000",
      },
    });

    expect(result.success).toBe(false);
  });

  it("rejects mass-assignment of privileged fields like isPremium or biodataId", () => {
    const result = updateBiodataSchema.safeParse({
      occupation: "Engineer",
      isPremium: true,
      biodataId: 999,
    });
    expect(result.success).toBe(false);
  });

  it("validates interest and contact request state transitions", () => {
    expect(canTransitionInterestStatus("pending", "accepted")).toBe(true);
    expect(canTransitionInterestStatus("pending", "declined")).toBe(true);
    expect(canTransitionInterestStatus("accepted", "declined")).toBe(false);

    expect(canTransitionContactRequestStatus("pending", "approved")).toBe(true);
    expect(canTransitionContactRequestStatus("rejected", "approved")).toBe(false);
  });

  it("enforces privacy policy for blocked users, blurred photos, and contact unlocking", () => {
    const target = {
      userId: "user-owner",
      publicationStatus: "published" as const,
      privacySetting: "blurred" as const,
      deletedAt: null,
    };

    expect(
      canViewBiodata(target, {
        viewerUserId: "user-other",
        viewerRole: "user",
        viewerMembershipTier: "free",
        isBlockedBetween: true,
        isMatchedOrAcceptedConnection: false,
        hasApprovedContactRequest: false,
      })
    ).toBe(false);

    expect(
      canViewUnblurredPhoto(target, {
        viewerUserId: "user-other",
        viewerRole: "user",
        viewerMembershipTier: "free",
        isBlockedBetween: false,
        isMatchedOrAcceptedConnection: false,
        hasApprovedContactRequest: false,
      })
    ).toBe(false);

    expect(
      canViewPrivateContact(target, {
        viewerUserId: "user-other",
        viewerRole: "user",
        viewerMembershipTier: "free",
        isBlockedBetween: false,
        isMatchedOrAcceptedConnection: false,
        hasApprovedContactRequest: true,
      })
    ).toBe(true);
  });
});
