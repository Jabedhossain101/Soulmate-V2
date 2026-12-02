import "server-only";
import { Schema, type Types } from "mongoose";
import { MESSAGE_TYPES, type MessageType } from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IMessage {
  _id: Types.ObjectId;
  conversationId: Types.ObjectId;
  senderUserId: Types.ObjectId;
  content: string;
  messageType: MessageType;
  idempotencyKey?: string;
  deliveredAt: Date | null;
  readAt: Date | null;
  deletedForUserIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: "Conversation", required: true },
    senderUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true, trim: true, maxlength: 2000 },
    messageType: {
      type: String,
      enum: MESSAGE_TYPES,
      required: true,
      default: "text",
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 128,
    },
    deliveredAt: { type: Date, default: null },
    readAt: { type: Date, default: null },
    deletedForUserIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      default: [],
    },
  },
  {
    collection: "messages",
    timestamps: true,
    autoIndex: false,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

messageSchema.index(
  { conversationId: 1, _id: -1 },
  { name: "idx_message_conversation_cursor" }
);
messageSchema.index(
  { conversationId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
    name: "uniq_message_idempotency",
  }
);

export const MessageModel = getOrCreateModel<IMessage>("Message", messageSchema);
