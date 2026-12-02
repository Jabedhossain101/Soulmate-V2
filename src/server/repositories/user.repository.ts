import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/database/client";
import { mapDatabaseError } from "@/lib/database/errors";
import type { DbExecutor } from "@/lib/database/transactions";
import { parseUuid } from "@/lib/security/validation";
import { users, type UserRow } from "@/server/db/schema/users";
import type { CreateUserRecordInput, UpdateUserProfileInput } from "@/schemas/user.schema";
import type { AccountStatus, UserRole } from "@/types/common";

export interface VerifiedIdentityUpdateInput {
  email?: string;
  displayName?: string;
  photoUrl?: string | null;
  emailVerified?: boolean;
  lastLoginAt?: Date;
  lastSeenAt?: Date;
}

export const userRepository = {
  async findById(userId: string, executor?: DbExecutor): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(userId, "userId");
    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, validId), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  },

  async findByIdIncludingDeleted(userId: string, executor?: DbExecutor): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(userId, "userId");
    const [row] = await db.select().from(users).where(eq(users.id, validId)).limit(1);
    return row ?? null;
  },

  async findByEmail(email: string, executor?: DbExecutor): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const normalized = email.trim().toLowerCase();
    const [row] = await db
      .select()
      .from(users)
      .where(and(sql`lower(${users.email}) = ${normalized}`, isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  },

  async findByEmailIncludingDeleted(email: string, executor?: DbExecutor): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const normalized = email.trim().toLowerCase();
    const [row] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.email}) = ${normalized}`)
      .limit(1);
    return row ?? null;
  },

  async findByFirebaseUid(firebaseUid: string, executor?: DbExecutor): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.firebaseUid, firebaseUid.trim()), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  },

  async findByFirebaseUidIncludingDeleted(
    firebaseUid: string,
    executor?: DbExecutor
  ): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const [row] = await db
      .select()
      .from(users)
      .where(eq(users.firebaseUid, firebaseUid.trim()))
      .limit(1);
    return row ?? null;
  },

  async createUser(input: CreateUserRecordInput, executor?: DbExecutor): Promise<UserRow> {
    const db = executor ?? getDb();
    try {
      const now = new Date();
      const [created] = await db
        .insert(users)
        .values({
          firebaseUid: input.firebaseUid.trim(),
          email: input.email.trim().toLowerCase(),
          displayName: input.displayName.trim(),
          photoUrl: input.photoUrl ?? null,
          emailVerified: input.emailVerified,
          role: "user",
          accountStatus: "active",
          membershipTier: "free",
          lastLoginAt: now,
          lastSeenAt: now,
        })
        .returning();
      if (!created) {
        throw new Error("User insert returned empty result");
      }
      return created;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  /**
   * Synchronizes ONLY verified external identity fields while unconditionally
   * preserving server-managed fields (`role`, `accountStatus`, `membershipTier`,
   * `verificationStatus`, `deletedAt`, `createdAt`).
   */
  async updateVerifiedIdentityFields(
    userId: string,
    input: VerifiedIdentityUpdateInput,
    executor?: DbExecutor
  ): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(userId, "userId");

    const updates: Partial<
      Pick<
        UserRow,
        "email" | "displayName" | "photoUrl" | "emailVerified" | "lastLoginAt" | "lastSeenAt" | "updatedAt"
      >
    > = {
      updatedAt: new Date(),
    };

    if (input.email !== undefined) {
      updates.email = input.email.trim().toLowerCase();
    }
    if (input.displayName !== undefined) {
      updates.displayName = input.displayName.trim();
    }
    if (input.photoUrl !== undefined) {
      updates.photoUrl = input.photoUrl;
    }
    if (input.emailVerified !== undefined) {
      updates.emailVerified = input.emailVerified;
    }
    if (input.lastLoginAt !== undefined) {
      updates.lastLoginAt = input.lastLoginAt;
    }
    if (input.lastSeenAt !== undefined) {
      updates.lastSeenAt = input.lastSeenAt;
    }

    try {
      const [updated] = await db
        .update(users)
        .set(updates)
        .where(and(eq(users.id, validId), isNull(users.deletedAt)))
        .returning();
      return updated ?? null;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  /**
   * Links a Firebase UID exclusively to a legacy-migrated record that currently
   * has `firebase_uid IS NULL`. Never overwrites an existing Firebase UID.
   */
  async linkFirebaseUidToLegacyUser(
    userId: string,
    firebaseUid: string,
    input: VerifiedIdentityUpdateInput,
    executor?: DbExecutor
  ): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(userId, "userId");
    const now = new Date();

    try {
      const [updated] = await db
        .update(users)
        .set({
          firebaseUid: firebaseUid.trim(),
          emailVerified: input.emailVerified ?? true,
          ...(input.displayName ? { displayName: input.displayName.trim() } : {}),
          ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl } : {}),
          lastLoginAt: input.lastLoginAt ?? now,
          lastSeenAt: input.lastSeenAt ?? now,
          updatedAt: now,
        })
        .where(
          and(
            eq(users.id, validId),
            isNull(users.firebaseUid),
            eq(users.legacyMigrated, true),
            isNull(users.deletedAt)
          )
        )
        .returning();
      return updated ?? null;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async updateOwnProfile(
    userId: string,
    input: UpdateUserProfileInput,
    executor?: DbExecutor
  ): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(userId, "userId");

    const updates: Partial<Pick<UserRow, "displayName" | "photoUrl" | "updatedAt">> = {
      updatedAt: new Date(),
    };
    if (input.displayName !== undefined) {
      updates.displayName = input.displayName.trim();
    }
    if (input.photoUrl !== undefined) {
      updates.photoUrl = input.photoUrl;
    }

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(
        and(
          eq(users.id, validId),
          isNull(users.deletedAt),
          eq(users.accountStatus, "active")
        )
      )
      .returning();

    return updated ?? null;
  },

  /**
   * Controlled administrative role update — only invoked by operator CLI or
   * verified admin service within an audited transaction.
   */
  async updateRole(userId: string, role: UserRole, executor?: DbExecutor): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(userId, "userId");
    const [updated] = await db
      .update(users)
      .set({ role, updatedAt: new Date() })
      .where(and(eq(users.id, validId), isNull(users.deletedAt)))
      .returning();
    return updated ?? null;
  },

  async updateAccountStatus(
    userId: string,
    accountStatus: AccountStatus,
    statusReason: string | null,
    executor?: DbExecutor
  ): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(userId, "userId");
    const [updated] = await db
      .update(users)
      .set({ accountStatus, statusReason, updatedAt: new Date() })
      .where(and(eq(users.id, validId), isNull(users.deletedAt)))
      .returning();
    return updated ?? null;
  },

  async softDeleteUser(
    userId: string,
    deletedReason: string | null,
    executor?: DbExecutor
  ): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(userId, "userId");
    const now = new Date();
    const [updated] = await db
      .update(users)
      .set({
        deletedAt: now,
        deletedReason,
        updatedAt: now,
      })
      .where(and(eq(users.id, validId), isNull(users.deletedAt)))
      .returning();
    return updated ?? null;
  },
};
