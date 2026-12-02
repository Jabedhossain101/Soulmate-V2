import "server-only";
import { Schema, type Types } from "mongoose";
import { CONTACT_REQUEST_STATUSES, type ContactRequestStatus } from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IContactRequest {
  _id: Types.ObjectId;
  requesterUserId: Types.ObjectId;
  targetBiodataId: Types.ObjectId;
  targetUserId: Types.ObjectId;
  paymentId: Types.ObjectId | null;
  amountMinor: number;
  currency: string;
  status: ContactRequestStatus;
  reviewedByUserId: Types.ObjectId | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
  legacyMigrated: boolean;
  legacyRequesterEmail: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const contactRequestSchema = new Schema<IContactRequest>(
  {
    requesterUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetBiodataId: { type: Schema.Types.ObjectId, ref: "Biodata", required: true },
    targetUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", default: null },
    amountMinor: { type: Number, required: true, min: 0, default: 0 },
    currency: { type: String, required: true, uppercase: true, trim: true, default: "USD" },
    status: {
      type: String,
      enum: CONTACT_REQUEST_STATUSES,
      required: true,
      default: "pending",
    },
    reviewedByUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, maxlength: 500, default: null },
    legacyMigrated: { type: Boolean, required: true, default: false },
    legacyRequesterEmail: { type: String, lowercase: true, trim: true, default: null },
  },
  {
    collection: "contactRequests",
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

contactRequestSchema.pre("validate", async function () {
  if (
    this.requesterUserId &&
    this.targetUserId &&
    this.requesterUserId.equals(this.targetUserId)
  ) {
    throw new Error("Users cannot request contact details for their own biodata.");
  }
});

contactRequestSchema.index(
  { requesterUserId: 1, targetBiodataId: 1 },
  { name: "idx_contact_req_requester_target" }
);
contactRequestSchema.index(
  { status: 1, createdAt: -1 },
  { name: "idx_contact_req_status_queue" }
);
contactRequestSchema.index(
  { requesterUserId: 1, createdAt: -1 },
  { name: "idx_contact_req_user_history" }
);

export const ContactRequestModel = getOrCreateModel<IContactRequest>(
  "ContactRequest",
  contactRequestSchema
);
