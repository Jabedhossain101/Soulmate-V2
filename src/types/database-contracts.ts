import type {
  AccountStatus,
  BiodataType,
  Division,
  FamilyType,
  FamilyValues,
  MaritalStatus,
  MembershipTier,
  PracticeLevel,
  PrivacySetting,
  PublicationStatus,
  UserRole,
  VerificationStatus,
} from "@/types/common";
import type { PaginationMeta } from "@/types/api";

export interface UserProfileDto {
  id: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  role: UserRole;
  accountStatus: AccountStatus;
  emailVerified: boolean;
  verificationStatus: VerificationStatus;
  membershipTier: MembershipTier;
  membershipExpiresAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface PublicBiodataDto {
  id: string;
  biodataId: number;
  userId: string;
  biodataType: BiodataType;
  fullName: string;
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
  isPhotoBlurred: boolean;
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
  createdAt: string;
  updatedAt: string;
}

export interface PrivateContactDto {
  contactEmail: string | null;
  mobileNumber: string | null;
  residentialAddress: string | null;
  guardianContact: string | null;
}

export interface FullBiodataDto extends PublicBiodataDto {
  privateContact: PrivateContactDto | null;
  contactUnlocked: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface CursorPaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

// =============================================================================
// Planned Future PostgreSQL Table Contracts (To be implemented in Phases 7-10)
// =============================================================================

export interface ProfileVerificationContract {
  userId: string;
  documentType: "nid" | "passport" | "drivers_license";
  documentAssetKey: string;
  selfieAssetKey: string;
  status: VerificationStatus;
  reviewedByUserId?: string;
  reviewedAt?: Date;
  rejectionReason?: string;
}

export interface ReportContract {
  reporterUserId: string;
  reportedUserId: string;
  targetType: "biodata" | "message" | "user";
  targetId: string;
  reason: "fake_profile" | "harassment" | "inappropriate_content" | "spam" | "other";
  details?: string;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  resolvedByUserId?: string;
  resolutionNote?: string;
}

export interface MembershipPlanContract {
  code: "free" | "premium" | "gold";
  name: string;
  amountMinor: number;
  currency: string;
  billingInterval: "one_time" | "monthly" | "yearly";
  contactUnlockQuota: number;
  features: string[];
  isActive: boolean;
}

export interface SubscriptionContract {
  userId: string;
  planCode: "premium" | "gold";
  provider: "stripe";
  providerSubscriptionId: string;
  providerCustomerId: string;
  status: "active" | "past_due" | "cancelled" | "expired";
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  cancelAtPeriodEnd: boolean;
}

export interface PlatformSettingsContract {
  key: string;
  contactUnlockFeeMinor: number;
  currency: string;
  requireAdminApprovalForContact: boolean;
  requireAdminApprovalForStories: boolean;
  maintenanceMode: boolean;
}

export interface OutboxEventContract {
  eventId: string;
  eventType: string;
  aggregateType: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  deliveryStatus: "pending" | "processing" | "delivered" | "dead_letter";
  retryCount: number;
  nextRetryAt: Date;
  processedAt?: Date;
}
