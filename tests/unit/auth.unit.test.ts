import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { DecodedIdToken } from "firebase-admin/auth";
import { resetServerEnvCache } from "@/config/env.server";
import { assertVerifiedTokenClaims } from "@/lib/firebase/admin";
import { mapFirebaseAuthError } from "@/lib/firebase/errors";
import {
  assertRequestBodyLimit,
  assertValidCsrf,
  assertValidOrigin,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
  generateCsrfToken,
} from "@/lib/security/csrf";
import { checkRateLimit, resetEmergencyRateLimitStoreForTests } from "@/lib/security/rate-limit";
import { sanitizeReturnUrl } from "@/lib/security/redirect";
import {
  evaluatePasswordStrength,
  registerFormSchema,
  sessionExchangeSchema,
} from "@/schemas/auth.schema";
import {
  assertActiveAccount,
  assertOwnership,
  roleHasPermission,
} from "@/server/auth/rbac";
import { buildSessionCookieOptions, toUserProfileDto } from "@/server/auth/session";
import type { UserRow } from "@/server/db/schema/users";

const ORIGINAL_ENV = { ...process.env };

function makeUserRow(overrides: Partial<UserRow> = {}): UserRow {
  const now = new Date("2026-12-01T12:00:00.000Z");
  return {
    id: "11111111-1111-4111-8111-111111111111",
    firebaseUid: "fb_uid_001",
    email: "member@example.com",
    displayName: "Nadia Rahman",
    photoUrl: null,
    role: "user",
    accountStatus: "active",
    emailVerified: true,
    verificationStatus: "unverified",
    membershipTier: "free",
    membershipExpiresAt: null,
    lastLoginAt: now,
    lastSeenAt: now,
    statusReason: "internal-note-must-not-leak",
    deletedAt: null,
    deletedReason: "internal-delete-reason",
    legacyMongoId: "65f000000000000000000001",
    legacyMigrated: false,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  process.env = { ...ORIGINAL_ENV };
  resetServerEnvCache();
  resetEmergencyRateLimitStoreForTests();
});

describe("Auth schemas & password policy", () => {
  it("validates strong registration inputs and rejects weak passwords or mismatched confirmation", () => {
    const valid = registerFormSchema.safeParse({
      displayName: "Tariq Ahmed",
      email: "Tariq@Example.com",
      password: "StrongPassword!123",
      confirmPassword: "StrongPassword!123",
    });
    expect(valid.success).toBe(true);

    const weak = registerFormSchema.safeParse({
      displayName: "Tariq Ahmed",
      email: "tariq@example.com",
      password: "password123",
      confirmPassword: "password123",
    });
    expect(weak.success).toBe(false);

    const mismatch = registerFormSchema.safeParse({
      displayName: "Tariq Ahmed",
      email: "tariq@example.com",
      password: "StrongPassword!123",
      confirmPassword: "DifferentPassword!123",
    });
    expect(mismatch.success).toBe(false);

    expect(evaluatePasswordStrength("StrongPassword!123").score).toBe(4);
    expect(evaluatePasswordStrength("short").score).toBe(1);
  });

  it("rejects client-supplied privileged fields in sessionExchangeSchema (mass assignment protection)", () => {
    const malicious = sessionExchangeSchema.safeParse({
      idToken: "a".repeat(64),
      role: "admin",
      membershipTier: "gold",
      accountStatus: "active",
    });
    expect(malicious.success).toBe(false);
  });
});

describe("Firebase token claims & error sanitization", () => {
  it("enforces expected Firebase project audience, issuer, and recent auth_time", () => {
    process.env.FIREBASE_ADMIN_PROJECT_ID = "soulmate-dev-proj";
    resetServerEnvCache();

    const nowSec = Math.floor(Date.now() / 1000);
    const validToken = {
      aud: "soulmate-dev-proj",
      iss: "https://securetoken.google.com/soulmate-dev-proj",
      uid: "fb_uid_123",
      sub: "fb_uid_123",
      auth_time: nowSec - 30,
      exp: nowSec + 3600,
      iat: nowSec - 30,
      firebase: { identities: {}, sign_in_provider: "password" },
    } as DecodedIdToken;

    expect(() =>
      assertVerifiedTokenClaims(validToken, { requireRecentAuth: true })
    ).not.toThrow();

    // Wrong project audience
    expect(() =>
      assertVerifiedTokenClaims({ ...validToken, aud: "wrong-firebase-project" } as DecodedIdToken)
    ).toThrow(/audience/i);

    // Untrusted issuer
    expect(() =>
      assertVerifiedTokenClaims({
        ...validToken,
        iss: "https://evil.example.com/soulmate-dev-proj",
      } as DecodedIdToken)
    ).toThrow(/issuer/i);

    // Stale auth_time (>5m) when minting a session cookie
    expect(() =>
      assertVerifiedTokenClaims({ ...validToken, auth_time: nowSec - 600 } as DecodedIdToken, {
        requireRecentAuth: true,
      })
    ).toThrow(/recent authentication/i);
  });

  it("maps login failures uniformly to prevent account enumeration", () => {
    const notFound = mapFirebaseAuthError({ code: "auth/user-not-found" });
    const wrongPass = mapFirebaseAuthError({ code: "auth/wrong-password" });
    const invalidCred = mapFirebaseAuthError({ code: "auth/invalid-credential" });

    expect(notFound.message).toBe(wrongPass.message);
    expect(wrongPass.message).toBe(invalidCred.message);
    expect(mapFirebaseAuthError({ code: "auth/session-cookie-revoked" }).code).toBe(
      "SESSION_REVOKED"
    );
  });
});

describe("Session cookie security & DTO serialization", () => {
  it("enforces HttpOnly, SameSite=Lax, Path=/, host-only, and Secure in HTTPS production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://soulmate.example.com");
    vi.stubEnv("AUTH_SESSION_MAX_AGE_SECONDS", "432000");
    resetServerEnvCache();

    const prodOpts = buildSessionCookieOptions();
    expect(prodOpts).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 432_000,
    });

    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    resetServerEnvCache();
    expect(buildSessionCookieOptions().secure).toBe(false);
  });

  it("strips internal columns and legacy identifiers in toUserProfileDto", () => {
    const dto = toUserProfileDto(makeUserRow());
    expect(dto.email).toBe("member@example.com");
    expect(dto.lastLoginAt).toBe("2026-12-01T12:00:00.000Z");
    expect("statusReason" in dto).toBe(false);
    expect("deletedReason" in dto).toBe(false);
    expect("legacyMongoId" in dto).toBe(false);
    expect("firebaseUid" in dto).toBe(false);
  });
});

describe("CSRF, Origin, Body Size, and Open Redirect protections", () => {
  it("validates matching same-origin headers and double-submit CSRF tokens", () => {
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
    resetServerEnvCache();

    const token = generateCsrfToken();
    const validReq = new NextRequest("http://localhost:3000/api/auth/session", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        host: "localhost:3000",
        [CSRF_HEADER_NAME]: token,
        cookie: `${CSRF_COOKIE_NAME}=${token}`,
        "content-length": "512",
      },
    });

    expect(() => assertValidOrigin(validReq)).not.toThrow();
    expect(() => assertValidCsrf(validReq)).not.toThrow();
    expect(() => assertRequestBodyLimit(validReq, 16_384)).not.toThrow();

    // Cross-origin rejected
    const crossOriginReq = new NextRequest("http://localhost:3000/api/auth/session", {
      method: "POST",
      headers: {
        origin: "https://attacker.example.com",
        host: "localhost:3000",
      },
    });
    expect(() => assertValidOrigin(crossOriginReq)).toThrow(/Cross-origin/i);

    // Mismatched CSRF rejected
    const badCsrfReq = new NextRequest("http://localhost:3000/api/auth/session", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        [CSRF_HEADER_NAME]: "wrong-token",
        cookie: `${CSRF_COOKIE_NAME}=${token}`,
      },
    });
    expect(() => assertValidCsrf(badCsrfReq)).toThrow(/CSRF/i);

    // Oversized body rejected
    const hugeReq = new NextRequest("http://localhost:3000/api/auth/session", {
      method: "POST",
      headers: { "content-length": "99999" },
    });
    expect(() => assertRequestBodyLimit(hugeReq, 16_384)).toThrow(/maximum allowed size/i);
  });

  it("blocks open redirect payloads and allows safe internal paths", () => {
    expect(sanitizeReturnUrl("/dashboard/settings?tab=security")).toBe(
      "/dashboard/settings?tab=security"
    );
    expect(sanitizeReturnUrl("https://evil.example.com")).toBe("/dashboard");
    expect(sanitizeReturnUrl("//evil.example.com/phish")).toBe("/dashboard");
    expect(sanitizeReturnUrl("/\\evil.example.com")).toBe("/dashboard");
    expect(sanitizeReturnUrl("javascript:alert(1)")).toBe("/dashboard");
    expect(sanitizeReturnUrl("/login?returnUrl=/dashboard")).toBe("/dashboard");
  });
});

describe("RBAC permissions, ownership, account state, and rate limiting", () => {
  it("separates commercial membership from administrative roles and enforces ownership", () => {
    expect(roleHasPermission("user", "admin:access_dashboard")).toBe(false);
    expect(roleHasPermission("moderator", "admin:access_dashboard")).toBe(false);
    expect(roleHasPermission("admin", "admin:access_dashboard")).toBe(true);

    const standardGoldMember = makeUserRow({ role: "user", membershipTier: "gold" });
    expect(roleHasPermission(standardGoldMember.role, "admin:manage_users")).toBe(false);

    const owner = makeUserRow({ id: "11111111-1111-4111-8111-111111111111", role: "user" });
    const other = makeUserRow({ id: "22222222-2222-4222-8222-222222222222", role: "user" });
    const admin = makeUserRow({ id: "33333333-3333-4333-8333-333333333333", role: "admin" });

    expect(() => assertOwnership(owner, owner.id)).not.toThrow();
    expect(() => assertOwnership(other, owner.id)).toThrow(/access/i);
    expect(() => assertOwnership(admin, owner.id, { allowAdminOverride: true })).not.toThrow();
  });

  it("rejects suspended, banned, and soft-deleted accounts", () => {
    expect(() => assertActiveAccount(makeUserRow())).not.toThrow();
    expect(() => assertActiveAccount(makeUserRow({ accountStatus: "suspended" }))).toThrow(
      /restricted/i
    );
    expect(() => assertActiveAccount(makeUserRow({ accountStatus: "banned" }))).toThrow(
      /restricted/i
    );
    expect(() => assertActiveAccount(makeUserRow({ deletedAt: new Date() }))).toThrow(
      /deactivated/i
    );
  });

  it("enforces emergency rate-limit thresholds cleanly", async () => {
    const key = "test-ip-rate-limit";
    for (let i = 0; i < 5; i += 1) {
      const allowed = await checkRateLimit("auth:logout-all", key, {
        forceEmergencyThrottle: true,
      });
      expect(allowed.allowed).toBe(true);
    }

    const blocked = await checkRateLimit("auth:logout-all", key, {
      forceEmergencyThrottle: true,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.mode).toBe("emergency_fallback");
  });
});
