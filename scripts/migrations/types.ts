import type { Types } from "mongoose";
import type {
  BiodataType,
  ContactRequestStatus,
  Division,
  FamilyType,
  FamilyValues,
  MaritalStatus,
  MembershipTier,
  PracticeLevel,
  PremiumRequestStatus,
  PrivacySetting,
  UserRole,
} from "@/types/common";

export interface LegacyUserDoc {
  _id: string | Types.ObjectId;
  uid?: string;
  name?: string;
  email?: string;
  photoURL?: string;
  role?: string;
  isPremium?: boolean;
}

export interface LegacyBiodataDoc {
  _id: string | Types.ObjectId;
  biodataId?: number | string;
  biodataType?: string;
  name?: string;
  profileImage?: string;
  dob?: string;
  age?: number | string;
  height?: string;
  weight?: string;
  occupation?: string;
  race?: string;
  fathersName?: string;
  mothersName?: string;
  permanentDivision?: string;
  presentDivision?: string;
  expectedPartnerAge?: number | string;
  expectedPartnerHeight?: string;
  expectedPartnerWeight?: string;
  contactEmail?: string;
  mobileNumber?: string;
  isPremium?: boolean;
  premiumStatus?: string;
  sect?: string;
  practiceLevel?: string;
  maritalStatus?: string;
  privacySetting?: string;
  educationLevel?: string;
  incomeRange?: string;
  familyType?: string;
  familyValues?: string;
  diet?: string;
}

export interface LegacyFavouriteDoc {
  _id: string | Types.ObjectId;
  userEmail?: string;
  biodataId?: string | number;
  name?: string;
  permanentDivision?: string;
  occupation?: string;
}

export interface LegacyContactRequestDoc {
  _id: string | Types.ObjectId;
  biodataId?: string | number;
  email?: string;
  userEmail?: string;
  name?: string;
  mobile?: string;
  paymentMethodId?: string;
  price?: number | string;
  status?: string;
  requestedAt?: string | Date;
}

export interface LegacyPremiumRequestDoc {
  _id: string | Types.ObjectId;
  biodataId?: string | number;
  name?: string;
  email?: string;
  status?: string;
  createdAt?: string | Date;
}

export interface LegacySuccessStoryDoc {
  _id: string | Types.ObjectId;
  selfBiodataId?: string | number;
  partnerBiodataId?: string | number;
  image?: string;
  review?: string;
  marriageDate?: string | Date;
  reviewStar?: number | string;
  createdAt?: string | Date;
}

export interface LegacyDataset {
  users: LegacyUserDoc[];
  biodatas: LegacyBiodataDoc[];
  favourites: LegacyFavouriteDoc[];
  contactRequests: LegacyContactRequestDoc[];
  premiumRequests: LegacyPremiumRequestDoc[];
  successStories: LegacySuccessStoryDoc[];
}

export interface MigrationConflict {
  collection: string;
  legacyId: string;
  reason: string;
}

export interface MigrationOrphan {
  collection: string;
  legacyId: string;
  missingReference: string;
}

export interface MigrationErrorItem {
  collection: string;
  legacyId: string;
  reason: string;
}

export interface CollectionMigrationStats {
  scanned: number;
  valid: number;
  insertedOrUpdated: number;
  skipped: number;
}

export interface MigrationCheckpoint {
  migrationVersion: string;
  collection: string;
  processedCount: number;
  completedAt: string;
}

export interface MigrationReport {
  migrationVersion: string;
  mode: "dry-run" | "execute";
  sourceMode: "fixtures" | "mongodb";
  targetDbName: string;
  startedAt: string;
  finishedAt: string;
  maxBiodataId: number;
  collections: Record<keyof LegacyDataset, CollectionMigrationStats>;
  conflicts: MigrationConflict[];
  orphans: MigrationOrphan[];
  errors: MigrationErrorItem[];
  checkpoints: MigrationCheckpoint[];
}

export interface TransformedUser {
  _id: Types.ObjectId;
  firebaseUid?: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  role: UserRole;
  membershipTier: MembershipTier;
  legacyMigrated: true;
}

export interface TransformedBiodata {
  _id: Types.ObjectId;
  biodataId: number;
  userId: Types.ObjectId;
  biodataType: BiodataType;
  fullName: string;
  dob: Date;
  age: number;
  heightDisplay: string | null;
  weightDisplay: string | null;
  maritalStatus: MaritalStatus | null;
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
  profileImageUrl: string | null;
  expectedPartnerAgeMin: number | null;
  expectedPartnerAgeMax: number | null;
  expectedPartnerHeight: string | null;
  expectedPartnerWeight: string | null;
  privacySetting: PrivacySetting;
  isPremium: boolean;
  privateContact: {
    contactEmail: string;
    mobileNumber: string;
  };
  legacyMigrated: true;
}

export interface TransformedFavourite {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  targetBiodataId: Types.ObjectId;
  targetUserId: Types.ObjectId;
  legacyMigrated: true;
}

export interface TransformedContactRequest {
  _id: Types.ObjectId;
  requesterUserId: Types.ObjectId;
  targetBiodataId: Types.ObjectId;
  targetUserId: Types.ObjectId;
  amountMinor: number;
  currency: string;
  status: ContactRequestStatus;
  legacyMigrated: true;
  legacyRequesterEmail: string;
}

export interface TransformedPremiumRequest {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  biodataId: Types.ObjectId;
  requestedTier: "premium";
  status: PremiumRequestStatus;
  legacyMigrated: true;
  legacyApplicantEmail: string;
}

export interface TransformedSuccessStory {
  _id: Types.ObjectId;
  submittedByUserId: null;
  selfBiodataId: string;
  partnerBiodataId: string;
  coupleImageUrl: string;
  review: string;
  marriageDate: Date | null;
  rating: number;
  moderationStatus: "approved";
  isFeatured: boolean;
  legacyMigrated: true;
}
