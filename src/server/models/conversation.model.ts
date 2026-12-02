import "server-only";
import { Schema, type Types } from "mongoose";
import { CONVERSATION_STATUSES, type ConversationStatus } from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IConversation {
  _id: Types.ObjectId;
  pairKey: string;
  participants: Types.ObjectId[];
  matchId: Types.ObjectId;
  type: "direct";
  status: ConversationStatus;
  lastMessageId: Types.ObjectId | null;
  lastMessagePreview: string | null;
  lastMessageSenderId: Types.ObjectId | null;
  lastActivityAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const conversationSchema = new Schema<IConversation>(
  {
    pairKey: { type: String, required: true, trim: true },
    participants: {
      type: [{ type: Schema.Types.ObjectId, ref: "User", required: true }],
      required: true,
      validate: {
        validator: (val: Types.ObjectId[]) =>
          val.length === 2 && val[0] !== undefined && val[1] !== undefined && !val[0].equals(val[1]),
        message: "Direct conversation must have exactly two distinct participants.",
      },
    },
    matchId: { type: Schema.Types.ObjectId, ref: "Match", required: true },
    type: { type: String, enum: ["direct"], required: true, default: "direct" },
    status: {
      type: String,
      enum: CONVERSATION_STATUSES,
      required: true,
      default: "active",
    },
    lastMessageId: { type: Schema.Types.ObjectId, ref: "Message", default: null },
    lastMessagePreview: { type: String, trim: true, maxlength: 160, default: null },
    lastMessageSenderId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    lastActivityAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    collection: "conversations",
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

conversationSchema.index({ pairKey: 1 }, { unique: true, name: "uniq_conversation_pair_key" });
conversationSchema.index(
  { participants: 1, status: 1, lastActivityAt: -1 },
  { name: "idx_conversation_inbox" }
);

export const ConversationModel = getOrCreateModel<IConversation>(
  "Conversation",
  conversationSchema
);
