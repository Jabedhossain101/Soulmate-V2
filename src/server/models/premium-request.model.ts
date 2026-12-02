import "server-only";
import { Schema, type Types } from "mongoose";
import { PREMIUM_REQUEST_STATUSES, type PremiumRequestStatus } from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IPremiumRequest {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  biodataId: Types.ObjectId;
  requestedTier: "premium" | "gold";
  paymentId: Types.ObjectId | null;
  status: PremiumRequestStatus;
  reviewedByUserId: Types.ObjectId | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  legacyMigrated: boolean;
  legacyApplicantEmail: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const premiumRequestSchema = new Schema<IPremiumRequest>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    biodataId: { type: Schema.Types.ObjectId, ref: "Biodata", required: true },
    requestedTier: {
      type: String,
      enum: ["premium", "gold"],
      required: true,
      default: "premium",
    },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", default: null },
    status: {
      type: String,
      enum: PREMIUM_REQUEST_STATUSES,
      required: true,
      default: "pending",
    },
    reviewedByUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, maxlength: 500, default: null },
    legacyMigrated: { type: Boolean, required: true, default: false },
    legacyApplicantEmail: { type: String, lowercase: true, trim: true, default: null },
  },
  {
    collection: "premiumRequests",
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

premiumRequestSchema.index(
  { userId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "pending" },
    name: "uniq_premium_req_pending_user",
  }
);
premiumRequestSchema.index({ status: 1, createdAt: -1 }, { name: "idx_premium_req_queue" });

export const PremiumRequestModel = getOrCreateModel<IPremiumRequest>(
  "PremiumRequest",
  premiumRequestSchema
);
