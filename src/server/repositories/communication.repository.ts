import "server-only";
import { and, count, desc, eq, lt, or } from "drizzle-orm";
import { getDb, type AppDatabase } from "@/lib/database/client";
import {
  buildCanonicalPair,
  decodeMessageCursor,
  encodeMessageCursor,
} from "@/lib/database/query-utils";
import { withTransaction, type DbExecutor } from "@/lib/database/transactions";
import { parseUuid } from "@/lib/security/validation";
import {
  conversationParticipants,
  conversations,
  type ConversationRow,
} from "@/server/db/schema/conversations";
import { messages, type MessageRow } from "@/server/db/schema/messages";
import { notifications, type NotificationRow } from "@/server/db/schema/notifications";
import type { MessageType } from "@/types/common";
import type { CursorPaginatedResult } from "@/types/database-contracts";

export const communicationRepository = {
  async getOrCreateDirectConversation(
    params: {
      userAId: string;
      userBId: string;
      matchId: string;
    },
    dbOverride?: AppDatabase
  ): Promise<ConversationRow> {
    const canonical = buildCanonicalPair(params.userAId, params.userBId);
    const matchId = parseUuid(params.matchId, "matchId");

    return withTransaction(
      async (tx) => {
        await tx
          .insert(conversations)
          .values({
            pairKey: canonical.pairKey,
            matchId,
            type: "direct",
            status: "active",
          })
          .onConflictDoNothing({ target: conversations.pairKey });

        const [conv] = await tx
          .select()
          .from(conversations)
          .where(eq(conversations.pairKey, canonical.pairKey))
          .limit(1);

        if (!conv) {
          throw new Error("Conversation lookup after upsert returned empty result");
        }

        await tx
          .insert(conversationParticipants)
          .values([
            { conversationId: conv.id, userId: canonical.userAId },
            { conversationId: conv.id, userId: canonical.userBId },
          ])
          .onConflictDoNothing();

        return conv;
      },
      { db: dbOverride }
    );
  },

  async createMessageIdempotent(
    params: {
      conversationId: string;
      senderUserId: string;
      content: string;
      messageType?: MessageType;
      idempotencyKey?: string;
    },
    dbOverride?: AppDatabase
  ): Promise<MessageRow> {
    const conversationId = parseUuid(params.conversationId, "conversationId");
    const senderUserId = parseUuid(params.senderUserId, "senderUserId");
    const trimmedContent = params.content.trim();

    return withTransaction(
      async (tx) => {
        if (params.idempotencyKey) {
          const [existing] = await tx
            .select()
            .from(messages)
            .where(
              and(
                eq(messages.conversationId, conversationId),
                eq(messages.idempotencyKey, params.idempotencyKey)
              )
            )
            .limit(1);
          if (existing) {
            return existing;
          }
        }

        const [created] = await tx
          .insert(messages)
          .values({
            conversationId,
            senderUserId,
            content: trimmedContent,
            messageType: params.messageType ?? "text",
            idempotencyKey: params.idempotencyKey ?? null,
          })
          .returning();

        if (!created) {
          throw new Error("Message insert returned empty result");
        }

        await tx
          .update(conversations)
          .set({
            lastMessageId: created.id,
            lastMessagePreview: created.content.slice(0, 160),
            lastMessageSenderId: senderUserId,
            lastActivityAt: created.createdAt,
            updatedAt: new Date(),
          })
          .where(eq(conversations.id, conversationId));

        return created;
      },
      { db: dbOverride }
    );
  },

  async listMessagesCursor(
    params: {
      conversationId: string;
      cursor?: string;
      limit?: number;
    },
    executor?: DbExecutor
  ): Promise<CursorPaginatedResult<MessageRow>> {
    const db = executor ?? getDb();
    const conversationId = parseUuid(params.conversationId, "conversationId");
    const safeLimit = Math.min(Math.max(params.limit ?? 30, 1), 100);

    const conditions = [eq(messages.conversationId, conversationId)];

    if (params.cursor) {
      const decoded = decodeMessageCursor(params.cursor);
      const cursorCondition = or(
        lt(messages.createdAt, decoded.createdAt),
        and(eq(messages.createdAt, decoded.createdAt), lt(messages.id, decoded.id))
      );
      if (cursorCondition) {
        conditions.push(cursorCondition);
      }
    }

    const rows = await db
      .select()
      .from(messages)
      .where(and(...conditions))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(safeLimit + 1);

    const hasMore = rows.length > safeLimit;
    const items = hasMore ? rows.slice(0, safeLimit) : rows;
    const last = items[items.length - 1];

    return {
      items,
      hasMore,
      nextCursor: hasMore && last ? encodeMessageCursor(last.createdAt, last.id) : null,
    };
  },

  async countUnreadNotifications(
    recipientUserId: string,
    executor?: DbExecutor
  ): Promise<number> {
    const db = executor ?? getDb();
    const validId = parseUuid(recipientUserId, "recipientUserId");
    const [row] = await db
      .select({ total: count() })
      .from(notifications)
      .where(and(eq(notifications.recipientUserId, validId), eq(notifications.isRead, false)));
    return row?.total ?? 0;
  },

  async listRecentNotifications(
    recipientUserId: string,
    limit = 20,
    executor?: DbExecutor
  ): Promise<NotificationRow[]> {
    const db = executor ?? getDb();
    const validId = parseUuid(recipientUserId, "recipientUserId");
    return db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientUserId, validId))
      .orderBy(desc(notifications.createdAt))
      .limit(Math.min(Math.max(limit, 1), 50));
  },
};
