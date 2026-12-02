export const USER_ROLES = ["user", "moderator", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const MEMBERSHIP_TIERS = ["free", "premium", "gold"] as const;
export type MembershipTier = (typeof MEMBERSHIP_TIERS)[number];

export const ACCOUNT_STATUSES = ["active", "suspended", "banned"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const VERIFICATION_STATUSES = ["unverified", "pending", "verified", "rejected"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const PUBLICATION_STATUSES = ["draft", "published", "hidden", "rejected"] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const BIODATA_TYPES = ["male", "female"] as const;
export type BiodataType = (typeof BIODATA_TYPES)[number];

export const MARITAL_STATUSES = ["single", "divorced", "widowed"] as const;
export type MaritalStatus = (typeof MARITAL_STATUSES)[number];

export const PRACTICE_LEVELS = ["practicing", "moderately", "not_practicing"] as const;
export type PracticeLevel = (typeof PRACTICE_LEVELS)[number];

export const FAMILY_TYPES = ["nuclear", "joint"] as const;
export type FamilyType = (typeof FAMILY_TYPES)[number];

export const FAMILY_VALUES = ["traditional", "moderate", "liberal"] as const;
export type FamilyValues = (typeof FAMILY_VALUES)[number];

export const DIVISIONS = [
  "Dhaka",
  "Chattogram",
  "Sylhet",
  "Rajshahi",
  "Khulna",
  "Barisal",
  "Rangpur",
  "Mymensingh",
] as const;
export type Division = (typeof DIVISIONS)[number];

export const PRIVACY_SETTINGS = ["public", "accepted_only", "blurred"] as const;
export type PrivacySetting = (typeof PRIVACY_SETTINGS)[number];

export const INTEREST_STATUSES = ["pending", "accepted", "declined", "cancelled"] as const;
export type InterestStatus = (typeof INTEREST_STATUSES)[number];

export const MATCH_STATUSES = ["active", "unmatched"] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const CONTACT_REQUEST_STATUSES = [
  "pending",
  "approved",
  "rejected",
  "cancelled",
] as const;
export type ContactRequestStatus = (typeof CONTACT_REQUEST_STATUSES)[number];

export const CONVERSATION_STATUSES = ["active", "archived", "blocked"] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

export const MESSAGE_TYPES = ["text", "system"] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

export const NOTIFICATION_TYPES = [
  "interest_received",
  "interest_accepted",
  "match_created",
  "message_received",
  "contact_request_approved",
  "contact_request_rejected",
  "premium_approved",
  "premium_rejected",
  "verification_approved",
  "verification_rejected",
  "system",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const PAYMENT_PURPOSES = ["contact_request", "membership"] as const;
export type PaymentPurpose = (typeof PAYMENT_PURPOSES)[number];

export const PAYMENT_STATUSES = [
  "pending",
  "succeeded",
  "failed",
  "refunded",
  "cancelled",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PREMIUM_REQUEST_STATUSES = ["pending", "approved", "rejected"] as const;
export type PremiumRequestStatus = (typeof PREMIUM_REQUEST_STATUSES)[number];

export const STORY_MODERATION_STATUSES = ["pending", "approved", "rejected"] as const;
export type StoryModerationStatus = (typeof STORY_MODERATION_STATUSES)[number];
