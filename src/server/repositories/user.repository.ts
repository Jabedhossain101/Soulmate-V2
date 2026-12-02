import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/database/client";
import { mapDatabaseError } from "@/lib/database/errors";
import type { DbExecutor } from "@/lib/database/transactions";
import { parseUuid } from "@/lib/security/validation";
import { users, type UserRow } from "@/server/db/schema/users";
import type { CreateUserRecordInput, UpdateUserProfileInput } from "@/schemas/user.schema";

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

  async findByFirebaseUid(firebaseUid: string, executor?: DbExecutor): Promise<UserRow | null> {
    const db = executor ?? getDb();
    const [row] = await db
      .select()
      .from(users)
      .where(and(eq(users.firebaseUid, firebaseUid.trim()), isNull(users.deletedAt)))
      .limit(1);
    return row ?? null;
  },

  async createUser(input: CreateUserRecordInput, executor?: DbExecutor): Promise<UserRow> {
    const db = executor ?? getDb();
    try {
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
};
