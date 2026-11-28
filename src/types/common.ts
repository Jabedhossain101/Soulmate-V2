export const USER_ROLES = ["user", "moderator", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const MEMBERSHIP_TIERS = ["free", "premium", "gold"] as const;
export type MembershipTier = (typeof MEMBERSHIP_TIERS)[number];

export const ACCOUNT_STATUSES = ["active", "suspended", "banned"] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const BIODATA_TYPES = ["male", "female"] as const;
export type BiodataType = (typeof BIODATA_TYPES)[number];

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
