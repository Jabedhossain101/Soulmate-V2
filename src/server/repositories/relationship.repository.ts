import "server-only";
import { and, eq, or } from "drizzle-orm";
import { getDb } from "@/lib/database/client";
import { mapDatabaseError } from "@/lib/database/errors";
import { buildCanonicalPair } from "@/lib/database/query-utils";
import type { DbExecutor } from "@/lib/database/transactions";
import { NotFoundError } from "@/lib/security/errors";
import { parseUuid } from "@/lib/security/validation";
import {
  blocks,
  contactRequests,
  favourites,
  interests,
  matches,
  type BlockRow,
  type ContactRequestRow,
  type FavouriteRow,
  type InterestRow,
  type MatchRow,
} from "@/server/db/schema/relationships";
import {
  assertContactRequestTransition,
  assertInterestTransition,
} from "@/server/services/relationship-transitions";
import type { ContactRequestStatus, InterestStatus } from "@/types/common";

export const relationshipRepository = {
  async addFavourite(
    params: {
      userId: string;
      targetBiodataId: string;
      targetUserId: string;
    },
    executor?: DbExecutor
  ): Promise<FavouriteRow> {
    const db = executor ?? getDb();
    try {
      const [created] = await db
        .insert(favourites)
        .values({
          userId: parseUuid(params.userId, "userId"),
          targetBiodataId: parseUuid(params.targetBiodataId, "targetBiodataId"),
          targetUserId: parseUuid(params.targetUserId, "targetUserId"),
        })
        .returning();
      if (!created) {
        throw new Error("Favourite insert returned empty result");
      }
      return created;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async removeFavourite(
    userId: string,
    favouriteId: string,
    executor?: DbExecutor
  ): Promise<boolean> {
    const db = executor ?? getDb();
    const deleted = await db
      .delete(favourites)
      .where(
        and(
          eq(favourites.id, parseUuid(favouriteId, "favouriteId")),
          eq(favourites.userId, parseUuid(userId, "userId"))
        )
      )
      .returning({ id: favourites.id });
    return deleted.length > 0;
  },

  async createInterest(
    params: {
      senderUserId: string;
      receiverUserId: string;
      senderBiodataId: string;
      receiverBiodataId: string;
      message?: string;
    },
    executor?: DbExecutor
  ): Promise<InterestRow> {
    const db = executor ?? getDb();
    try {
      const [created] = await db
        .insert(interests)
        .values({
          senderUserId: parseUuid(params.senderUserId, "senderUserId"),
          receiverUserId: parseUuid(params.receiverUserId, "receiverUserId"),
          senderBiodataId: parseUuid(params.senderBiodataId, "senderBiodataId"),
          receiverBiodataId: parseUuid(params.receiverBiodataId, "receiverBiodataId"),
          message: params.message ?? null,
          status: "pending",
        })
        .returning();
      if (!created) {
        throw new Error("Interest insert returned empty result");
      }
      return created;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async transitionInterestStatus(
    params: {
      interestId: string;
      nextStatus: Exclude<InterestStatus, "pending">;
    },
    executor?: DbExecutor
  ): Promise<InterestRow> {
    const db = executor ?? getDb();
    const validId = parseUuid(params.interestId, "interestId");

    const [existing] = await db
      .select()
      .from(interests)
      .where(eq(interests.id, validId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Interest request not found");
    }

    assertInterestTransition(existing.status, params.nextStatus);

    const [updated] = await db
      .update(interests)
      .set({
        status: params.nextStatus,
        respondedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(interests.id, validId))
      .returning();

    if (!updated) {
      throw new NotFoundError("Interest request not found");
    }
    return updated;
  },

  async createOrGetMutualMatch(
    params: {
      userAId: string;
      userBId: string;
      interestId: string;
    },
    executor?: DbExecutor
  ): Promise<MatchRow> {
    const db = executor ?? getDb();
    const canonical = buildCanonicalPair(params.userAId, params.userBId);
    const interestId = parseUuid(params.interestId, "interestId");

    try {
      await db
        .insert(matches)
        .values({
          pairKey: canonical.pairKey,
          userAId: canonical.userAId,
          userBId: canonical.userBId,
          interestId,
          status: "active",
        })
        .onConflictDoNothing({ target: matches.pairKey });

      const [existing] = await db
        .select()
        .from(matches)
        .where(eq(matches.pairKey, canonical.pairKey))
        .limit(1);

      if (!existing) {
        throw new Error("Match retrieval after upsert returned empty result");
      }
      return existing;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async blockUser(
    blockerUserId: string,
    blockedUserId: string,
    reason?: string,
    executor?: DbExecutor
  ): Promise<BlockRow> {
    const db = executor ?? getDb();
    try {
      const [created] = await db
        .insert(blocks)
        .values({
          blockerUserId: parseUuid(blockerUserId, "blockerUserId"),
          blockedUserId: parseUuid(blockedUserId, "blockedUserId"),
          reason: reason ?? null,
        })
        .returning();
      if (!created) {
        throw new Error("Block insert returned empty result");
      }
      return created;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async isBlockedBetween(
    userAId: string,
    userBId: string,
    executor?: DbExecutor
  ): Promise<boolean> {
    const db = executor ?? getDb();
    const a = parseUuid(userAId, "userAId");
    const b = parseUuid(userBId, "userBId");
    const rows = await db
      .select({ id: blocks.id })
      .from(blocks)
      .where(
        or(
          and(eq(blocks.blockerUserId, a), eq(blocks.blockedUserId, b)),
          and(eq(blocks.blockerUserId, b), eq(blocks.blockedUserId, a))
        )
      )
      .limit(1);
    return rows.length > 0;
  },

  async listBlockedPeerIds(userId: string, executor?: DbExecutor): Promise<string[]> {
    const db = executor ?? getDb();
    const validId = parseUuid(userId, "userId");
    const rows = await db
      .select({
        blockerUserId: blocks.blockerUserId,
        blockedUserId: blocks.blockedUserId,
      })
      .from(blocks)
      .where(or(eq(blocks.blockerUserId, validId), eq(blocks.blockedUserId, validId)));

    const peers = new Set<string>();
    for (const row of rows) {
      peers.add(row.blockerUserId === validId ? row.blockedUserId : row.blockerUserId);
    }
    return Array.from(peers);
  },

  async transitionContactRequestStatus(
    params: {
      requestId: string;
      nextStatus: Exclude<ContactRequestStatus, "pending">;
      reviewerUserId?: string;
      reviewNote?: string;
    },
    executor?: DbExecutor
  ): Promise<ContactRequestRow> {
    const db = executor ?? getDb();
    const validId = parseUuid(params.requestId, "requestId");
    const [existing] = await db
      .select()
      .from(contactRequests)
      .where(eq(contactRequests.id, validId))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Contact request not found");
    }

    assertContactRequestTransition(existing.status, params.nextStatus);

    const [updated] = await db
      .update(contactRequests)
      .set({
        status: params.nextStatus,
        reviewedAt: new Date(),
        reviewedByUserId: params.reviewerUserId
          ? parseUuid(params.reviewerUserId, "reviewerUserId")
          : existing.reviewedByUserId,
        reviewNote: params.reviewNote ?? existing.reviewNote,
        updatedAt: new Date(),
      })
      .where(eq(contactRequests.id, validId))
      .returning();

    if (!updated) {
      throw new NotFoundError("Contact request not found");
    }
    return updated;
  },
};
