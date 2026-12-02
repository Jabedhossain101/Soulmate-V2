import "server-only";
import { Schema, type Types } from "mongoose";
import {
  ACCOUNT_STATUSES,
  MEMBERSHIP_TIERS,
  USER_ROLES,
  VERIFICATION_STATUSES,
  type AccountStatus,
  type MembershipTier,
  type UserRole,
  type VerificationStatus,
} from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IUser {
  _id: Types.ObjectId;
  firebaseUid?: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  role: UserRole;
  accountStatus: AccountStatus;
  emailVerified: boolean;
  verificationStatus: VerificationStatus;
  membershipTier: MembershipTier;
  membershipExpiresAt: Date | null;
  lastSeenAt: Date | null;
  deletedAt: Date | null;
  legacyMigrated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    firebaseUid: {
      type: String,
      trim: true,
      maxlength: 128,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    photoUrl: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
      default: "user",
    },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      required: true,
      default: "active",
    },
    emailVerified: {
      type: Boolean,
      required: true,
      default: false,
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      required: true,
      default: "unverified",
    },
    membershipTier: {
      type: String,
      enum: MEMBERSHIP_TIERS,
      required: true,
      default: "free",
    },
    membershipExpiresAt: {
      type: Date,
      default: null,
    },
    lastSeenAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    legacyMigrated: {
      type: Boolean,
      required: true,
      default: false,
    },
  },
  {
    collection: "users",
    timestamps: true,
    autoIndex: false,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ email: 1 }, { unique: true, name: "uniq_user_email" });
userSchema.index(
  { firebaseUid: 1 },
  {
    unique: true,
    partialFilterExpression: { firebaseUid: { $type: "string" } },
    name: "uniq_user_firebase_uid",
  }
);
userSchema.index({ role: 1, accountStatus: 1 }, { name: "idx_user_role_status" });
userSchema.index(
  { membershipTier: 1, membershipExpiresAt: 1 },
  { name: "idx_user_membership_expiry" }
);

export const UserModel = getOrCreateModel<IUser>("User", userSchema);
