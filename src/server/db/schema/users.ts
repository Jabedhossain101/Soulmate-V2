import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  accountStatusEnum,
  membershipTierEnum,
  userRoleEnum,
  verificationStatusEnum,
} from "./enums";

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    firebaseUid: varchar("firebase_uid", { length: 128 }).unique(),
    email: varchar("email", { length: 254 }).notNull().unique(),
    displayName: varchar("display_name", { length: 100 }).notNull(),
    photoUrl: varchar("photo_url", { length: 500 }),
    role: userRoleEnum("role").notNull().default("user"),
    accountStatus: accountStatusEnum("account_status").notNull().default("active"),
    emailVerified: boolean("email_verified").notNull().default(false),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("unverified"),
    membershipTier: membershipTierEnum("membership_tier").notNull().default("free"),
    membershipExpiresAt: timestamp("membership_expires_at", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    statusReason: varchar("status_reason", { length: 300 }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    deletedReason: varchar("deleted_reason", { length: 300 }),
    legacyMongoId: varchar("legacy_mongo_id", { length: 24 }).unique(),
    legacyMigrated: boolean("legacy_migrated").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("uniq_users_lower_email").on(sql`lower(${table.email})`),
    index("idx_users_role_status").on(table.role, table.accountStatus),
    index("idx_users_membership_expiry").on(table.membershipTier, table.membershipExpiresAt),
  ]
);

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
