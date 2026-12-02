import { pgEnum } from "drizzle-orm/pg-core";
import {
  ACCOUNT_STATUSES,
  BIODATA_TYPES,
  CONTACT_REQUEST_STATUSES,
  CONVERSATION_STATUSES,
  DIVISIONS,
  FAMILY_TYPES,
  FAMILY_VALUES,
  INTEREST_STATUSES,
  MARITAL_STATUSES,
  MATCH_STATUSES,
  MEMBERSHIP_TIERS,
  MESSAGE_TYPES,
  NOTIFICATION_TYPES,
  PAYMENT_PURPOSES,
  PAYMENT_STATUSES,
  PRACTICE_LEVELS,
  PREMIUM_REQUEST_STATUSES,
  PRIVACY_SETTINGS,
  PUBLICATION_STATUSES,
  STORY_MODERATION_STATUSES,
  USER_ROLES,
  VERIFICATION_STATUSES,
} from "@/types/common";

export const userRoleEnum = pgEnum("user_role", USER_ROLES);
export const membershipTierEnum = pgEnum("membership_tier", MEMBERSHIP_TIERS);
export const accountStatusEnum = pgEnum("account_status", ACCOUNT_STATUSES);
export const verificationStatusEnum = pgEnum("verification_status", VERIFICATION_STATUSES);
export const publicationStatusEnum = pgEnum("publication_status", PUBLICATION_STATUSES);
export const biodataTypeEnum = pgEnum("biodata_type", BIODATA_TYPES);
export const maritalStatusEnum = pgEnum("marital_status", MARITAL_STATUSES);
export const practiceLevelEnum = pgEnum("practice_level", PRACTICE_LEVELS);
export const familyTypeEnum = pgEnum("family_type", FAMILY_TYPES);
export const familyValuesEnum = pgEnum("family_values", FAMILY_VALUES);
export const divisionEnum = pgEnum("division", DIVISIONS);
export const privacySettingEnum = pgEnum("privacy_setting", PRIVACY_SETTINGS);
export const interestStatusEnum = pgEnum("interest_status", INTEREST_STATUSES);
export const matchStatusEnum = pgEnum("match_status", MATCH_STATUSES);
export const contactRequestStatusEnum = pgEnum(
  "contact_request_status",
  CONTACT_REQUEST_STATUSES
);
export const conversationTypeEnum = pgEnum("conversation_type", ["direct"]);
export const conversationStatusEnum = pgEnum("conversation_status", CONVERSATION_STATUSES);
export const messageTypeEnum = pgEnum("message_type", MESSAGE_TYPES);
export const notificationTypeEnum = pgEnum("notification_type", NOTIFICATION_TYPES);
export const paymentPurposeEnum = pgEnum("payment_purpose", PAYMENT_PURPOSES);
export const paymentProviderEnum = pgEnum("payment_provider", ["stripe", "legacy"]);
export const paymentStatusEnum = pgEnum("payment_status", PAYMENT_STATUSES);
export const premiumRequestStatusEnum = pgEnum(
  "premium_request_status",
  PREMIUM_REQUEST_STATUSES
);
export const storyModerationStatusEnum = pgEnum(
  "story_moderation_status",
  STORY_MODERATION_STATUSES
);
export const auditActorRoleEnum = pgEnum("audit_actor_role", [...USER_ROLES, "system"]);
