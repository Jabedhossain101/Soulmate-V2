import "server-only";
import { Schema, type Types } from "mongoose";
import { INTEREST_STATUSES, type InterestStatus } from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IInterest {
  _id: Types.ObjectId;
  senderUserId: Types.ObjectId;
  receiverUserId: Types.ObjectId;
  senderBiodataId: Types.ObjectId;
  receiverBiodataId: Types.ObjectId;
  message: string | null;
  status: InterestStatus;
  respondedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const interestSchema = new Schema<IInterest>(
  {
    senderUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    receiverUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    senderBiodataId: { type: Schema.Types.ObjectId, ref: "Biodata", required: true },
    receiverBiodataId: { type: Schema.Types.ObjectId, ref: "Biodata", required: true },
    message: { type: String, trim: true, maxlength: 500, default: null },
    status: {
      type: String,
      enum: INTEREST_STATUSES,
      required: true,
      default: "pending",
    },
    respondedAt: { type: Date, default: null },
  },
  {
    collection: "interests",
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

interestSchema.pre("validate", async function () {
  if (this.senderUserId && this.receiverUserId && this.senderUserId.equals(this.receiverUserId)) {
    throw new Error("Self-referencing interest request is not allowed.");
  }
});

interestSchema.index(
  { senderUserId: 1, receiverUserId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "pending" },
    name: "uniq_interest_pending_pair",
  }
);
interestSchema.index(
  { receiverUserId: 1, status: 1, createdAt: -1 },
  { name: "idx_interest_receiver_inbox" }
);
interestSchema.index(
  { senderUserId: 1, status: 1, createdAt: -1 },
  { name: "idx_interest_sender_outbox" }
);

export const InterestModel = getOrCreateModel<IInterest>("Interest", interestSchema);
