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
  _id: string | { toString(): string };
  uid?: string;
  name?: string;
  email?: string;
  photoURL?: string;
  role?: string;
  isPremium?: boolean;
}

export interface LegacyBiodataDoc {
  _id: string | { toString(): string };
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
  _id: string | { toString(): string };
  userEmail?: string;
  biodataId?: string | number;
}

export interface LegacyContactRequestDoc {
  _id: string | { toString(): string };
  biodataId?: string | number;
  email?: string;
  userEmail?: string;
  price?: number | string;
  status?: string;
}

export interface LegacyPremiumRequestDoc {
  _id: string | { toString(): string };
  biodataId?: string | number;
  name?: string;
  email?: string;
  status?: string;
}

export interface LegacySuccessStoryDoc {
  _id: string | { toString(): string };
  selfBiodataId?: string | number;
  partnerBiodataId?: string | number;
  image?: string;
  review?: string;
  marriageDate?: string | Date;
  reviewStar?: number | string;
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
  legacyIdMappingsCount: number;
  conflicts: MigrationConflict[];
  orphans: MigrationOrphan[];
  errors: MigrationErrorItem[];
  checkpoints: MigrationCheckpoint[];
}

export interface LegacyIdMappingInput {
  legacyCollection: string;
  legacyObjectId: string;
  targetTable: string;
  targetUuid: string;
}

export interface TransformedUserPg {
  id: string;
  legacyMongoId: string;
  firebaseUid: string | null;
  email: string;
  displayName: string;
  photoUrl: string | null;
  role: UserRole;
  membershipTier: MembershipTier;
  legacyMigrated: true;
}

export interface TransformedBiodataPg {
  id: string;
  legacyMongoId: string;
  biodataId: number;
  userId: string;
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

export interface TransformedFavouritePg {
  id: string;
  legacyMongoId: string;
  userId: string;
  targetBiodataId: string;
  targetUserId: string;
  legacyMigrated: true;
}

export interface TransformedContactRequestPg {
  id: string;
  legacyMongoId: string;
  requesterUserId: string;
  targetBiodataId: string;
  targetUserId: string;
  amountMinor: number;
  currency: string;
  status: ContactRequestStatus;
  legacyMigrated: true;
  legacyRequesterEmail: string;
}

export interface TransformedPremiumRequestPg {
  id: string;
  legacyMongoId: string;
  userId: string;
  biodataId: string;
  requestedTier: "premium";
  status: PremiumRequestStatus;
  legacyMigrated: true;
  legacyApplicantEmail: string;
}

export interface TransformedSuccessStoryPg {
  id: string;
  legacyMongoId: string;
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
