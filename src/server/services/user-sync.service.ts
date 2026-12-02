import "server-only";
import { extractPgErrorCode } from "@/lib/database/errors";
import { withTransaction, type DbExecutor } from "@/lib/database/transactions";
import { ConflictError, ForbiddenError, ValidationError } from "@/lib/security/errors";
import type { UserRow } from "@/server/db/schema/users";
import { auditLogRepository } from "@/server/repositories/audit-log.repository";
import { userRepository } from "@/server/repositories/user.repository";

export interface VerifiedExternalIdentity {
  firebaseUid: string;
  email: string;
  emailVerified: boolean;
  displayName?: string | null;
  photoUrl?: string | null;
  signInProvider?: string | null;
}

export interface AuthAuditContext {
  requestId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface UserSyncResult {
  user: UserRow;
  outcome: "created" | "updated" | "legacy_linked";
}

function deriveSafeDisplayName(identity: VerifiedExternalIdentity, fallbackDisplayName?: string): string {
  const candidates = [identity.displayName, fallbackDisplayName];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed && trimmed.length >= 2) {
      return trimmed.slice(0, 100);
    }
  }

  const emailPrefix = identity.email.split("@")[0]?.replace(/[^a-zA-Z0-9._ -]/g, "").trim();
  if (emailPrefix && emailPrefix.length >= 2) {
    return emailPrefix.slice(0, 100);
  }
  return "Soulmate Member";
}

function assertAccountEligibleForLogin(
  user: UserRow,
  auditContext: AuthAuditContext
): Promise<void> {
  if (user.deletedAt) {
    return auditLogRepository
      .append({
        actorUserId: user.id,
        actorRole: user.role,
        action: "auth.deleted_account_blocked",
        resourceType: "user",
        resourceId: user.id,
        requestId: auditContext.requestId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent,
      })
      .then(() => {
        throw new ForbiddenError("This account has been deactivated and cannot sign in.");
      });
  }

  if (user.accountStatus === "suspended" || user.accountStatus === "banned") {
    return auditLogRepository
      .append({
        actorUserId: user.id,
        actorRole: user.role,
        action: "auth.suspended_account_blocked",
        resourceType: "user",
        resourceId: user.id,
        requestId: auditContext.requestId,
        ipAddress: auditContext.ipAddress,
        userAgent: auditContext.userAgent,
        after: { accountStatus: user.accountStatus },
      })
      .then(() => {
        throw new ForbiddenError(
          "This account is currently restricted. Please contact support for assistance."
        );
      });
  }

  return Promise.resolve();
}

/**
 * Synchronizes a Firebase-verified identity into PostgreSQL using Firebase UID
 * as the canonical external identity.
 *
 * Guarantees:
 * - Never trusts client-provided roles, UIDs, account status, or membership tier.
 * - Preserves server-managed fields (`role`, `accountStatus`, `membershipTier`,
 *   `verificationStatus`, `createdAt`) on existing records.
 * - Never merges two distinct Firebase UIDs sharing an email; logs an audit conflict
 *   and rejects with a sanitized 409 Conflict.
 * - Handles concurrent registration races cleanly without duplicate users.
 */
export async function syncVerifiedUserToPostgres(
  identity: VerifiedExternalIdentity,
  options: {
    fallbackDisplayName?: string;
    auditContext?: AuthAuditContext;
  } = {}
): Promise<UserSyncResult> {
  const normalizedUid = identity.firebaseUid.trim();
  const normalizedEmail = identity.email.trim().toLowerCase();
  const auditContext = options.auditContext ?? {};

  if (!normalizedUid || !normalizedEmail) {
    throw new ValidationError("Verified Firebase UID and email address are required.");
  }

  // Fast path & transactional sync
  const executeSync = async (tx: DbExecutor): Promise<UserSyncResult> => {
    const now = new Date();
    const existingByUid = await userRepository.findByFirebaseUidIncludingDeleted(normalizedUid, tx);

    if (existingByUid) {
      await assertAccountEligibleForLogin(existingByUid, auditContext);

      // Check if verified email changed and whether another account already owns it
      let emailToSync: string | undefined;
      if (existingByUid.email.toLowerCase() !== normalizedEmail) {
        const emailOwner = await userRepository.findByEmailIncludingDeleted(normalizedEmail, tx);
        if (emailOwner && emailOwner.id !== existingByUid.id) {
          await auditLogRepository.append(
            {
              actorUserId: existingByUid.id,
              actorRole: existingByUid.role,
              action: "auth.identity_conflict",
              resourceType: "user",
              resourceId: existingByUid.id,
              requestId: auditContext.requestId,
              ipAddress: auditContext.ipAddress,
              userAgent: auditContext.userAgent,
              after: {
                reason: "verified_email_owned_by_different_account",
                signInProvider: identity.signInProvider ?? null,
              },
            },
            tx
          );
          throw new ConflictError(
            "An account identity conflict was detected. Please contact support to resolve access."
          );
        }
        emailToSync = normalizedEmail;
      }

      const updated = await userRepository.updateVerifiedIdentityFields(
        existingByUid.id,
        {
          ...(emailToSync ? { email: emailToSync } : {}),
          emailVerified: existingByUid.emailVerified || identity.emailVerified,
          ...(!existingByUid.photoUrl && identity.photoUrl ? { photoUrl: identity.photoUrl } : {}),
          ...(existingByUid.displayName === "Soulmate Member" && options.fallbackDisplayName
            ? { displayName: deriveSafeDisplayName(identity, options.fallbackDisplayName) }
            : {}),
          lastLoginAt: now,
          lastSeenAt: now,
        },
        tx
      );

      if (!updated) {
        throw new ForbiddenError("Account state changed during authentication. Please try again.");
      }

      return { user: updated, outcome: "updated" };
    }

    // No user with this firebaseUid yet — check normalized email before inserting
    const existingByEmail = await userRepository.findByEmailIncludingDeleted(normalizedEmail, tx);

    if (existingByEmail) {
      // Case 1: Email already belongs to a DIFFERENT Firebase UID -> NEVER merge!
      if (existingByEmail.firebaseUid && existingByEmail.firebaseUid !== normalizedUid) {
        await auditLogRepository.append(
          {
            actorUserId: null,
            actorRole: "system",
            action: "auth.identity_conflict",
            resourceType: "user",
            resourceId: existingByEmail.id,
            requestId: auditContext.requestId,
            ipAddress: auditContext.ipAddress,
            userAgent: auditContext.userAgent,
            after: {
              reason: "email_belongs_to_another_firebase_uid",
              signInProvider: identity.signInProvider ?? null,
            },
          },
          tx
        );
        throw new ConflictError(
          "An account already exists with this email using a different authentication identity. Please contact support."
        );
      }

      // Case 2: Account was soft-deleted or suspended
      await assertAccountEligibleForLogin(existingByEmail, auditContext);

      // Case 3: Legacy migrated user without firebaseUid yet — safe verified-only link
      if (!existingByEmail.firebaseUid && existingByEmail.legacyMigrated) {
        if (!identity.emailVerified) {
          throw new ForbiddenError(
            "Please verify your email address before linking your existing Soulmate account."
          );
        }

        const linked = await userRepository.linkFirebaseUidToLegacyUser(
          existingByEmail.id,
          normalizedUid,
          {
            emailVerified: true,
            photoUrl: existingByEmail.photoUrl ?? identity.photoUrl ?? null,
            lastLoginAt: now,
            lastSeenAt: now,
          },
          tx
        );

        if (!linked) {
          throw new ConflictError("Account linking could not be completed. Please try again.");
        }

        await auditLogRepository.append(
          {
            actorUserId: linked.id,
            actorRole: linked.role,
            action: "auth.legacy_identity_linked",
            resourceType: "user",
            resourceId: linked.id,
            requestId: auditContext.requestId,
            ipAddress: auditContext.ipAddress,
            userAgent: auditContext.userAgent,
            after: { signInProvider: identity.signInProvider ?? null },
          },
          tx
        );

        return { user: linked, outcome: "legacy_linked" };
      }

      // Non-legacy email record with null firebaseUid -> refuse unsafe merge
      await auditLogRepository.append(
        {
          actorUserId: null,
          actorRole: "system",
          action: "auth.identity_conflict",
          resourceType: "user",
          resourceId: existingByEmail.id,
          requestId: auditContext.requestId,
          ipAddress: auditContext.ipAddress,
          userAgent: auditContext.userAgent,
          after: { reason: "unlinked_non_legacy_email_record" },
        },
        tx
      );
      throw new ConflictError(
        "Unable to link this email address automatically. Please contact support."
      );
    }

    // Create brand-new standard user record (server unconditionally assigns role="user")
    const created = await userRepository.createUser(
      {
        firebaseUid: normalizedUid,
        email: normalizedEmail,
        displayName: deriveSafeDisplayName(identity, options.fallbackDisplayName),
        photoUrl: identity.photoUrl ?? null,
        emailVerified: identity.emailVerified,
      },
      tx
    );

    return { user: created, outcome: "created" };
  };

  try {
    return await withTransaction(executeSync, { maxRetries: 2 });
  } catch (error: unknown) {
    // Handle concurrent first-login / registration unique_violation race cleanly
    if (error instanceof ConflictError || extractPgErrorCode(error) === "23505") {
      const winnerByUid = await userRepository.findByFirebaseUidIncludingDeleted(normalizedUid);
      if (winnerByUid) {
        await assertAccountEligibleForLogin(winnerByUid, auditContext);
        const refreshed = await userRepository.updateVerifiedIdentityFields(winnerByUid.id, {
          emailVerified: winnerByUid.emailVerified || identity.emailVerified,
          lastLoginAt: new Date(),
          lastSeenAt: new Date(),
        });
        if (refreshed) {
          return { user: refreshed, outcome: "updated" };
        }
      }

      // If winner is NOT the same UID, record conflict audit outside aborted tx and reject
      const winnerByEmail = await userRepository.findByEmailIncludingDeleted(normalizedEmail);
      if (winnerByEmail && winnerByEmail.firebaseUid !== normalizedUid) {
        await auditLogRepository.append({
          actorUserId: null,
          actorRole: "system",
          action: "auth.identity_conflict",
          resourceType: "user",
          resourceId: winnerByEmail.id,
          requestId: auditContext.requestId,
          ipAddress: auditContext.ipAddress,
          userAgent: auditContext.userAgent,
          after: { reason: "concurrent_email_conflict" },
        });
      }

      throw new ConflictError(
        "An account already exists with this email using a different authentication identity. Please contact support."
      );
    }

    throw error;
  }
}
