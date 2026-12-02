import "server-only";
import { Schema, type Types } from "mongoose";
import {
  MEMBERSHIP_TIERS,
  PAYMENT_PURPOSES,
  PAYMENT_STATUSES,
  type MembershipTier,
  type PaymentPurpose,
  type PaymentStatus,
} from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IPayment {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  purpose: PaymentPurpose;
  planCode: MembershipTier | null;
  targetBiodataId: Types.ObjectId | null;
  provider: "stripe" | "legacy";
  providerPaymentIntentId?: string;
  providerCheckoutSessionId?: string;
  providerEventId?: string;
  amountMinor: number;
  currency: string;
  status: PaymentStatus;
  refundedAmountMinor: number;
  refundedAt: Date | null;
  cancelledAt: Date | null;
  legacyPaymentMethodId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    purpose: {
      type: String,
      enum: PAYMENT_PURPOSES,
      required: true,
    },
    planCode: {
      type: String,
      enum: MEMBERSHIP_TIERS,
      default: null,
    },
    targetBiodataId: { type: Schema.Types.ObjectId, ref: "Biodata", default: null },
    provider: {
      type: String,
      enum: ["stripe", "legacy"],
      required: true,
      default: "stripe",
    },
    providerPaymentIntentId: { type: String, trim: true, maxlength: 128 },
    providerCheckoutSessionId: { type: String, trim: true, maxlength: 128 },
    providerEventId: { type: String, trim: true, maxlength: 128 },
    amountMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: (val: number) => Number.isInteger(val) && val >= 0,
        message: "amountMinor must be a non-negative integer in currency minor units.",
      },
    },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 3,
      default: "USD",
    },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      required: true,
      default: "pending",
    },
    refundedAmountMinor: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    refundedAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    legacyPaymentMethodId: { type: String, trim: true, maxlength: 128, default: null },
  },
  {
    collection: "payments",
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

paymentSchema.index(
  { providerPaymentIntentId: 1 },
  {
    unique: true,
    partialFilterExpression: { providerPaymentIntentId: { $type: "string" } },
    name: "uniq_payment_intent_id",
  }
);
paymentSchema.index(
  { providerCheckoutSessionId: 1 },
  {
    unique: true,
    partialFilterExpression: { providerCheckoutSessionId: { $type: "string" } },
    name: "uniq_payment_checkout_session_id",
  }
);
paymentSchema.index(
  { providerEventId: 1 },
  {
    unique: true,
    partialFilterExpression: { providerEventId: { $type: "string" } },
    name: "uniq_payment_webhook_event_id",
  }
);
paymentSchema.index({ userId: 1, createdAt: -1 }, { name: "idx_payment_user_history" });
paymentSchema.index({ status: 1, createdAt: -1 }, { name: "idx_payment_status_reporting" });

export const PaymentModel = getOrCreateModel<IPayment>("Payment", paymentSchema);
