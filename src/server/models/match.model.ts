import "server-only";
import { Schema, type Types } from "mongoose";
import { MATCH_STATUSES, type MatchStatus } from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IMatch {
  _id: Types.ObjectId;
  pairKey: string;
  userIds: Types.ObjectId[];
  interestId: Types.ObjectId;
  status: MatchStatus;
  matchedAt: Date;
  unmatchedAt: Date | null;
  unmatchedByUserId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const matchSchema = new Schema<IMatch>(
  {
    pairKey: { type: String, required: true, trim: true },
    userIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "User", required: true }],
      required: true,
      validate: {
        validator: (val: Types.ObjectId[]) =>
          val.length === 2 && val[0] !== undefined && val[1] !== undefined && !val[0].equals(val[1]),
        message: "Match must connect exactly two distinct users.",
      },
    },
    interestId: { type: Schema.Types.ObjectId, ref: "Interest", required: true },
    status: {
      type: String,
      enum: MATCH_STATUSES,
      required: true,
      default: "active",
    },
    matchedAt: { type: Date, required: true, default: () => new Date() },
    unmatchedAt: { type: Date, default: null },
    unmatchedByUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  {
    collection: "matches",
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

matchSchema.index({ pairKey: 1 }, { unique: true, name: "uniq_match_pair_key" });
matchSchema.index(
  { userIds: 1, status: 1, matchedAt: -1 },
  { name: "idx_match_participants_active" }
);

export const MatchModel = getOrCreateModel<IMatch>("Match", matchSchema);
