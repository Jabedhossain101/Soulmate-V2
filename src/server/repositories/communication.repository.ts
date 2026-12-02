import "server-only";
import { Types } from "mongoose";
import { connectToDatabase, mapDatabaseError } from "@/lib/database/mongoose";
import { buildCanonicalPairKey } from "@/lib/database/query-utils";
import { parseObjectId } from "@/lib/security/validation";
import { ConversationModel, type IConversation } from "@/server/models/conversation.model";
import { MessageModel, type IMessage } from "@/server/models/message.model";
import { NotificationModel, type INotification } from "@/server/models/notification.model";
import type { CursorPaginatedResult } from "@/types/database-contracts";
import type { MessageType } from "@/types/common";

export const communicationRepository = {
  async getOrCreateDirectConversation(params: {
    userAId: string;
    userBId: string;
    matchId: string;
  }): Promise<IConversation> {
    await connectToDatabase();
    const pairKey = buildCanonicalPairKey(params.userAId, params.userBId);
    const [sortedA, sortedB] = pairKey.split(":");

    const conversation = await ConversationModel.findOneAndUpdate(
      { pairKey },
      {
        $setOnInsert: {
          pairKey,
          participants: [new Types.ObjectId(sortedA), new Types.ObjectId(sortedB)],
          matchId: new Types.ObjectId(parseObjectId(params.matchId, "matchId")),
          type: "direct",
          status: "active",
          lastActivityAt: new Date(),
        },
      },
      {
        upsert: true,
        returnDocument: "after",
        setDefaultsOnInsert: true,
      }
    ).lean<IConversation>();

    if (!conversation) {
      throw new Error("Conversation upsert returned empty result");
    }
    return conversation;
  },

  async createMessageIdempotent(params: {
    conversationId: string;
    senderUserId: string;
    content: string;
    messageType?: MessageType;
    idempotencyKey?: string;
  }): Promise<IMessage> {
    await connectToDatabase();
    const convObjId = new Types.ObjectId(
      parseObjectId(params.conversationId, "conversationId")
    );
    const senderObjId = new Types.ObjectId(parseObjectId(params.senderUserId, "senderUserId"));

    if (params.idempotencyKey) {
      const existing = await MessageModel.findOne({
        conversationId: convObjId,
        idempotencyKey: params.idempotencyKey,
      }).lean<IMessage>();
      if (existing) {
        return existing;
      }
    }

    try {
      const [created] = await MessageModel.create([
        {
          conversationId: convObjId,
          senderUserId: senderObjId,
          content: params.content.trim(),
          messageType: params.messageType ?? "text",
          ...(params.idempotencyKey ? { idempotencyKey: params.idempotencyKey } : {}),
        },
      ]);

      if (!created) {
        throw new Error("Message creation returned empty result");
      }

      await ConversationModel.updateOne(
        { _id: convObjId },
        {
          $set: {
            lastMessageId: created._id,
            lastMessagePreview: created.content.slice(0, 160),
            lastMessageSenderId: senderObjId,
            lastActivityAt: created.createdAt,
          },
        }
      );

      return created.toObject() as IMessage;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async listMessagesCursor(params: {
    conversationId: string;
    cursor?: string;
    limit?: number;
  }): Promise<CursorPaginatedResult<IMessage>> {
    await connectToDatabase();
    const convObjId = new Types.ObjectId(
      parseObjectId(params.conversationId, "conversationId")
    );
    const safeLimit = Math.min(Math.max(params.limit ?? 30, 1), 100);

    const filter: Record<string, unknown> = { conversationId: convObjId };
    if (params.cursor) {
      const cursorObjId = new Types.ObjectId(parseObjectId(params.cursor, "cursor"));
      filter._id = { $lt: cursorObjId };
    }

    const rows = await MessageModel.find(filter)
      .sort({ _id: -1 })
      .limit(safeLimit + 1)
      .lean<IMessage[]>();

    const hasMore = rows.length > safeLimit;
    const items = hasMore ? rows.slice(0, safeLimit) : rows;
    const lastItem = items[items.length - 1];

    return {
      items,
      hasMore,
      nextCursor: hasMore && lastItem ? lastItem._id.toString() : null,
    };
  },

  async countUnreadNotifications(recipientUserId: string): Promise<number> {
    await connectToDatabase();
    const validId = parseObjectId(recipientUserId, "recipientUserId");
    return NotificationModel.countDocuments({
      recipientUserId: validId,
      isRead: false,
    });
  },

  async listRecentNotifications(
    recipientUserId: string,
    limit = 20
  ): Promise<INotification[]> {
    await connectToDatabase();
    const validId = parseObjectId(recipientUserId, "recipientUserId");
    return NotificationModel.find({ recipientUserId: validId })
      .sort({ createdAt: -1 })
      .limit(Math.min(Math.max(limit, 1), 50))
      .lean<INotification[]>();
  },
};
