import "server-only";
import { Schema, type Types } from "mongoose";
import {
  BIODATA_TYPES,
  DIVISIONS,
  FAMILY_VALUES,
  MARITAL_STATUSES,
  PRACTICE_LEVELS,
  type BiodataType,
  type Division,
  type FamilyValues,
  type MaritalStatus,
  type PracticeLevel,
} from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IPartnerPreference {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  preferredBiodataType: BiodataType;
  ageMin: number;
  ageMax: number;
  preferredDivisions: Division[];
  preferredMaritalStatuses: MaritalStatus[];
  preferredReligions: string[];
  preferredSects: string[];
  preferredPracticeLevels: PracticeLevel[];
  preferredFamilyValues: FamilyValues[];
  minHeightCm: number | null;
  maxHeightCm: number | null;
  preferredEducationLevels: string[];
  preferredOccupations: string[];
  createdAt: Date;
  updatedAt: Date;
}

const partnerPreferenceSchema = new Schema<IPartnerPreference>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    preferredBiodataType: {
      type: String,
      enum: BIODATA_TYPES,
      required: true,
    },
    ageMin: {
      type: Number,
      required: true,
      min: 18,
      max: 100,
    },
    ageMax: {
      type: Number,
      required: true,
      min: 18,
      max: 100,
    },
    preferredDivisions: {
      type: [String],
      enum: DIVISIONS,
      default: [],
    },
    preferredMaritalStatuses: {
      type: [String],
      enum: MARITAL_STATUSES,
      default: [],
    },
    preferredReligions: { type: [String], default: [] },
    preferredSects: { type: [String], default: [] },
    preferredPracticeLevels: {
      type: [String],
      enum: PRACTICE_LEVELS,
      default: [],
    },
    preferredFamilyValues: {
      type: [String],
      enum: FAMILY_VALUES,
      default: [],
    },
    minHeightCm: { type: Number, min: 100, max: 250, default: null },
    maxHeightCm: { type: Number, min: 100, max: 250, default: null },
    preferredEducationLevels: { type: [String], default: [] },
    preferredOccupations: { type: [String], default: [] },
  },
  {
    collection: "partnerPreferences",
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

partnerPreferenceSchema.pre("validate", async function () {
  if (this.ageMax < this.ageMin) {
    throw new Error("ageMax must be greater than or equal to ageMin.");
  }
});

partnerPreferenceSchema.index({ userId: 1 }, { unique: true, name: "uniq_pref_user_id" });

export const PartnerPreferenceModel = getOrCreateModel<IPartnerPreference>(
  "PartnerPreference",
  partnerPreferenceSchema
);
