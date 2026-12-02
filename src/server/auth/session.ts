import "server-only";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { DecodedIdToken } from "firebase-admin/auth";
import { getServerEnv } from "@/config/env.server";
import {
  createFirebaseSessionCookie,
  revokeFirebaseUserSessions,
  verifyFirebaseIdToken,
  verifyFirebaseSessionCookie,
} from "@/lib/firebase/admin";
import { shouldUseSecureCookies } from "@/lib/security/csrf";
import { UnauthorizedError } from "@/lib/security/errors";
import type { UserRow } from "@/server/db/schema/users";
import { auditLogRepository } from "@/server/repositories/audit-log.repository";
import { userRepository } from "@/server/repositories/user.repository";
import {
  syncVerifiedUserToPostgres,
  type AuthAuditContext,
} from "@/server/services/user-sync.service";
import type { UserProfileDto } from "@/types/database-contracts";

export const SESSION_COOKIE_NAME = "__session";

export interface SessionCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge: number;
}

export function getSessionMaxAgeSeconds(): number {
  return getServerEnv().AUTH_SESSION_MAX_AGE_SECONDS;
}

export function buildSessionCookieOptions(maxAgeSeconds = getSessionMaxAgeSeconds()): SessionCookieOptions {
  return {
    httpOnly: true,
    secure: shouldUseSecureCookies(),
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function setSessionCookie(response: NextResponse, sessionCookieValue: string): void {
  response.cookies.set(SESSION_COOKIE_NAME, sessionCookieValue, buildSessionCookieOptions());
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    ...buildSessionCookieOptions(0),
    expires: new Date(0),
  });
}

/**
 * Projects a PostgreSQL `users` row into a strictly allowlisted client-safe DTO.
 * Never exposes moderation notes, deletion reasons, or legacy MongoDB identifiers.
 */
export function toUserProfileDto(row: UserRow): UserProfileDto {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    photoUrl: row.photoUrl,
    role: row.role,
    accountStatus: row.accountStatus,
    emailVerified: row.emailVerified,
    verificationStatus: row.verificationStatus,
    membershipTier: row.membershipTier,
    membershipExpiresAt: row.membershipExpiresAt ? row.membershipExpiresAt.toISOString() : null,
    lastLoginAt: row.lastLoginAt ? row.lastLoginAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export type SessionContext =
  | {
      status: "authenticated";
      user: UserRow;
      decodedToken: DecodedIdToken;
    }
  | {
      status: "unauthenticated";
      reason: "missing_cookie" | "invalid_or_revoked_cookie" | "user_not_found";
    }
  | {
      status: "suspended" | "banned" | "deleted";
      userId: string;
    };

/**
 * Verifies the incoming HttpOnly `__session` cookie against Firebase Admin SDK
 * (with revocation checking) and loads the authoritative PostgreSQL user record.
 * Never caches private session state across requests.
 */
export async function getSessionContext(): Promise<SessionContext> {
  const cookieStore = await cookies();
  const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!rawCookie) {
    return { status: "unauthenticated", reason: "missing_cookie" };
  }

  let decodedToken: DecodedIdToken;
  try {
    decodedToken = await verifyFirebaseSessionCookie(rawCookie, true);
  } catch {
    return { status: "unauthenticated", reason: "invalid_or_revoked_cookie" };
  }

  const user = await userRepository.findByFirebaseUidIncludingDeleted(decodedToken.uid);
  if (!user) {
    return { status: "unauthenticated", reason: "user_not_found" };
  }

  if (user.deletedAt) {
    return { status: "deleted", userId: user.id };
  }

  if (user.accountStatus === "suspended") {
    return { status: "suspended", userId: user.id };
  }

  if (user.accountStatus === "banned") {
    return { status: "banned", userId: user.id };
  }

  // Keep emailVerified synced if Firebase token reflects newly verified email
  if (decodedToken.email_verified && !user.emailVerified) {
    const updated = await userRepository.updateVerifiedIdentityFields(user.id, {
      emailVerified: true,
    });
    if (updated) {
      return { status: "authenticated", user: updated, decodedToken };
    }
  }

  return { status: "authenticated", user, decodedToken };
}

export interface EstablishSessionResult {
  user: UserRow;
  sessionCookie: string;
  outcome: "created" | "updated" | "legacy_linked";
}

/**
 * Exchanges a freshly issued Firebase ID token for a verified PostgreSQL user
 * record and a Firebase Admin HttpOnly session cookie.
 */
export async function establishSessionFromIdToken(params: {
  idToken: string;
  fallbackDisplayName?: string;
  auditContext?: AuthAuditContext;
}): Promise<EstablishSessionResult> {
  const decoded = await verifyFirebaseIdToken(params.idToken, {
    requireRecentAuth: true,
    checkRevoked: true,
  });

  if (!decoded.email) {
    throw new UnauthorizedError("A verified email address is required to sign in.");
  }

  const signInProvider =
    typeof decoded.firebase?.sign_in_provider === "string"
      ? decoded.firebase.sign_in_provider
      : null;

  const syncResult = await syncVerifiedUserToPostgres(
    {
      firebaseUid: decoded.uid,
      email: decoded.email,
      emailVerified: Boolean(decoded.email_verified),
      displayName: typeof decoded.name === "string" ? decoded.name : null,
      photoUrl: typeof decoded.picture === "string" ? decoded.picture : null,
      signInProvider,
    },
    {
      fallbackDisplayName: params.fallbackDisplayName,
      auditContext: params.auditContext,
    }
  );

  const expiresInMs = getSessionMaxAgeSeconds() * 1000;
  const sessionCookie = await createFirebaseSessionCookie(params.idToken, expiresInMs);

  await auditLogRepository.append({
    actorUserId: syncResult.user.id,
    actorRole: syncResult.user.role,
    action: "auth.session_created",
    resourceType: "session",
    resourceId: syncResult.user.id,
    requestId: params.auditContext?.requestId,
    ipAddress: params.auditContext?.ipAddress,
    userAgent: params.auditContext?.userAgent,
    after: {
      outcome: syncResult.outcome,
      signInProvider,
      emailVerified: syncResult.user.emailVerified,
    },
  });

  return {
    user: syncResult.user,
    sessionCookie,
    outcome: syncResult.outcome,
  };
}

/**
 * Revokes all active Firebase refresh tokens / session cookies across all devices
 * for the authenticated user and records an audit event.
 */
export async function revokeAllUserSessions(
  user: UserRow,
  auditContext?: AuthAuditContext
): Promise<void> {
  if (!user.firebaseUid) {
    throw new UnauthorizedError("Account has no linked authentication provider identity.");
  }

  await revokeFirebaseUserSessions(user.firebaseUid);

  await auditLogRepository.append({
    actorUserId: user.id,
    actorRole: user.role,
    action: "auth.sessions_revoked_all",
    resourceType: "session",
    resourceId: user.id,
    requestId: auditContext?.requestId,
    ipAddress: auditContext?.ipAddress,
    userAgent: auditContext?.userAgent,
  });
}
