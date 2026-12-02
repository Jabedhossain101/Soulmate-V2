import "server-only";
import { Schema, type Types } from "mongoose";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IBlock {
  _id: Types.ObjectId;
  blockerUserId: Types.ObjectId;
  blockedUserId: Types.ObjectId;
  reason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const blockSchema = new Schema<IBlock>(
  {
    blockerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    blockedUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reason: { type: String, trim: true, maxlength: 300, default: null },
  },
  {
    collection: "blocks",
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

blockSchema.pre("validate", async function () {
  if (
    this.blockerUserId &&
    this.blockedUserId &&
    this.blockerUserId.equals(this.blockedUserId)
  ) {
    throw new Error("Users cannot block themselves.");
  }
});

blockSchema.index(
  { blockerUserId: 1, blockedUserId: 1 },
  { unique: true, name: "uniq_block_pair" }
);
blockSchema.index({ blockedUserId: 1 }, { name: "idx_block_target" });

export const BlockModel = getOrCreateModel<IBlock>("Block", blockSchema);
