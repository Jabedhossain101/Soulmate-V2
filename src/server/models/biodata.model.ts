import "server-only";
import { Schema, type Types } from "mongoose";
import {
  BIODATA_TYPES,
  DIVISIONS,
  FAMILY_TYPES,
  FAMILY_VALUES,
  MARITAL_STATUSES,
  PRACTICE_LEVELS,
  PRIVACY_SETTINGS,
  PUBLICATION_STATUSES,
  VERIFICATION_STATUSES,
  type BiodataType,
  type Division,
  type FamilyType,
  type FamilyValues,
  type MaritalStatus,
  type PracticeLevel,
  type PrivacySetting,
  type PublicationStatus,
  type VerificationStatus,
} from "@/types/common";
import { calculateAgeFromDob } from "@/schemas/biodata.schema";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IPrivateContact {
  contactEmail: string;
  mobileNumber: string;
  residentialAddress: string | null;
  guardianContact: string | null;
}

export interface IBiodata {
  _id: Types.ObjectId;
  biodataId: number;
  userId: Types.ObjectId;
  biodataType: BiodataType;
  fullName: string;
  dob: Date;
  age: number;
  heightCm: number | null;
  heightDisplay: string | null;
  weightKg: number | null;
  weightDisplay: string | null;
  maritalStatus: MaritalStatus | null;
  religion: string | null;
  sect: string | null;
  practiceLevel: PracticeLevel | null;
  educationLevel: string | null;
  occupation: string | null;
  incomeRange: string | null;
  fathersName: string | null;
  mothersName: string | null;
  familyType: FamilyType | null;
  familyValues: FamilyValues | null;
  permanentDivision: Division;
  presentDivision: Division;
  complexion: string | null;
  diet: string | null;
  aboutMe: string | null;
  profileImageUrl: string | null;
  galleryImageUrls: string[];
  expectedPartnerAgeMin: number | null;
  expectedPartnerAgeMax: number | null;
  expectedPartnerHeight: string | null;
  expectedPartnerWeight: string | null;
  privacySetting: PrivacySetting;
  publicationStatus: PublicationStatus;
  verificationStatus: VerificationStatus;
  isPremium: boolean;
  completionScore: number;
  viewsCount: number;
  deletedAt: Date | null;
  privateContact: IPrivateContact;
  internalModerationNote: string | null;
  legacyMigrated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const privateContactSchema = new Schema<IPrivateContact>(
  {
    contactEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      select: false,
    },
    mobileNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 24,
      select: false,
    },
    residentialAddress: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
      select: false,
    },
    guardianContact: {
      type: String,
      trim: true,
      maxlength: 150,
      default: null,
      select: false,
    },
  },
  { _id: false }
);

const biodataSchema = new Schema<IBiodata>(
  {
    biodataId: {
      type: Number,
      required: true,
      min: 1,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    biodataType: {
      type: String,
      enum: BIODATA_TYPES,
      required: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    dob: {
      type: Date,
      required: true,
    },
    age: {
      type: Number,
      required: true,
      min: 18,
      max: 100,
    },
    heightCm: { type: Number, min: 100, max: 250, default: null },
    heightDisplay: { type: String, trim: true, maxlength: 20, default: null },
    weightKg: { type: Number, min: 30, max: 250, default: null },
    weightDisplay: { type: String, trim: true, maxlength: 20, default: null },
    maritalStatus: {
      type: String,
      enum: MARITAL_STATUSES,
      default: null,
    },
    religion: { type: String, trim: true, maxlength: 60, default: null },
    sect: { type: String, trim: true, maxlength: 60, default: null },
    practiceLevel: {
      type: String,
      enum: PRACTICE_LEVELS,
      default: null,
    },
    educationLevel: { type: String, trim: true, maxlength: 150, default: null },
    occupation: { type: String, trim: true, maxlength: 120, default: null },
    incomeRange: { type: String, trim: true, maxlength: 60, default: null },
    fathersName: { type: String, trim: true, maxlength: 120, default: null },
    mothersName: { type: String, trim: true, maxlength: 120, default: null },
    familyType: {
      type: String,
      enum: FAMILY_TYPES,
      default: null,
    },
    familyValues: {
      type: String,
      enum: FAMILY_VALUES,
      default: null,
    },
    permanentDivision: {
      type: String,
      enum: DIVISIONS,
      required: true,
    },
    presentDivision: {
      type: String,
      enum: DIVISIONS,
      required: true,
    },
    complexion: { type: String, trim: true, maxlength: 50, default: null },
    diet: { type: String, trim: true, maxlength: 80, default: null },
    aboutMe: { type: String, trim: true, maxlength: 2000, default: null },
    profileImageUrl: { type: String, trim: true, maxlength: 500, default: null },
    galleryImageUrls: {
      type: [String],
      default: [],
    },
    expectedPartnerAgeMin: { type: Number, min: 18, max: 100, default: null },
    expectedPartnerAgeMax: { type: Number, min: 18, max: 100, default: null },
    expectedPartnerHeight: { type: String, trim: true, maxlength: 30, default: null },
    expectedPartnerWeight: { type: String, trim: true, maxlength: 30, default: null },
    privacySetting: {
      type: String,
      enum: PRIVACY_SETTINGS,
      required: true,
      default: "public",
    },
    publicationStatus: {
      type: String,
      enum: PUBLICATION_STATUSES,
      required: true,
      default: "published",
    },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      required: true,
      default: "unverified",
    },
    isPremium: {
      type: Boolean,
      required: true,
      default: false,
    },
    completionScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
      default: 0,
    },
    viewsCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    privateContact: {
      type: privateContactSchema,
      required: true,
      select: false,
    },
    internalModerationNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
      select: false,
    },
    legacyMigrated: {
      type: Boolean,
      required: true,
      default: false,
    },
  },
  {
    collection: "biodatas",
    timestamps: true,
    autoIndex: false,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        delete ret.privateContact;
        delete ret.internalModerationNote;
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

biodataSchema.pre("validate", async function () {
  if (this.dob instanceof Date && !Number.isNaN(this.dob.getTime())) {
    const computedAge = calculateAgeFromDob(this.dob);
    if (computedAge < 18 || computedAge > 100) {
      throw new Error("Biodata member must be an adult between 18 and 100 years old.");
    }
    this.age = computedAge;
  }
});

biodataSchema.index({ biodataId: 1 }, { unique: true, name: "uniq_biodata_id" });
biodataSchema.index({ userId: 1 }, { unique: true, name: "uniq_biodata_user_id" });
biodataSchema.index(
  {
    publicationStatus: 1,
    deletedAt: 1,
    biodataType: 1,
    age: 1,
    permanentDivision: 1,
  },
  { name: "idx_biodata_discovery" }
);
biodataSchema.index(
  { publicationStatus: 1, isPremium: 1, age: 1 },
  { name: "idx_biodata_premium_age" }
);
biodataSchema.index(
  { "privateContact.contactEmail": 1 },
  { name: "idx_biodata_private_contact_email" }
);

export const BiodataModel = getOrCreateModel<IBiodata>("Biodata", biodataSchema);
