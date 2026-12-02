import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  contactRequestStatusEnum,
  interestStatusEnum,
  matchStatusEnum,
} from "./enums";
import { biodatas } from "./biodatas";
import { payments } from "./payments";
import { users } from "./users";

export const favourites = pgTable(
  "favourites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetBiodataId: uuid("target_biodata_id")
      .notNull()
      .references(() => biodatas.id, { onDelete: "cascade" }),
    targetUserId: uuid("target_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    legacyMongoId: varchar("legacy_mongo_id", { length: 24 }).unique(),
    legacyMigrated: boolean("legacy_migrated").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_favourites_no_self", sql`${table.userId} <> ${table.targetUserId}`),
    uniqueIndex("uniq_favourites_user_biodata").on(table.userId, table.targetBiodataId),
    index("idx_favourites_user_recent").on(table.userId, table.createdAt),
  ]
);

export const interests = pgTable(
  "interests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    senderUserId: uuid("sender_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    receiverUserId: uuid("receiver_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    senderBiodataId: uuid("sender_biodata_id")
      .notNull()
      .references(() => biodatas.id, { onDelete: "cascade" }),
    receiverBiodataId: uuid("receiver_biodata_id")
      .notNull()
      .references(() => biodatas.id, { onDelete: "cascade" }),
    message: varchar("message", { length: 500 }),
    status: interestStatusEnum("status").notNull().default("pending"),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_interests_no_self", sql`${table.senderUserId} <> ${table.receiverUserId}`),
    uniqueIndex("uniq_interests_pending_pair")
      .on(table.senderUserId, table.receiverUserId)
      .where(sql`${table.status} = 'pending'`),
    index("idx_interests_receiver_inbox").on(table.receiverUserId, table.status, table.createdAt),
    index("idx_interests_sender_outbox").on(table.senderUserId, table.status, table.createdAt),
  ]
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    pairKey: varchar("pair_key", { length: 80 }).notNull().unique(),
    userAId: uuid("user_a_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    userBId: uuid("user_b_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    interestId: uuid("interest_id")
      .notNull()
      .references(() => interests.id, { onDelete: "restrict" }),
    status: matchStatusEnum("status").notNull().default("active"),
    matchedAt: timestamp("matched_at", { withTimezone: true }).notNull().defaultNow(),
    unmatchedAt: timestamp("unmatched_at", { withTimezone: true }),
    unmatchedByUserId: uuid("unmatched_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_matches_canonical_order", sql`${table.userAId} < ${table.userBId}`),
    uniqueIndex("uniq_matches_user_pair").on(table.userAId, table.userBId),
    index("idx_matches_user_a").on(table.userAId, table.status, table.matchedAt),
    index("idx_matches_user_b").on(table.userBId, table.status, table.matchedAt),
  ]
);

export const contactRequests = pgTable(
  "contact_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    requesterUserId: uuid("requester_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetBiodataId: uuid("target_biodata_id")
      .notNull()
      .references(() => biodatas.id, { onDelete: "cascade" }),
    targetUserId: uuid("target_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull().default(0),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    status: contactRequestStatusEnum("status").notNull().default("pending"),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }),
    legacyMongoId: varchar("legacy_mongo_id", { length: 24 }).unique(),
    legacyMigrated: boolean("legacy_migrated").notNull().default(false),
    legacyRequesterEmail: varchar("legacy_requester_email", { length: 254 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_contact_req_no_self", sql`${table.requesterUserId} <> ${table.targetUserId}`),
    check("chk_contact_req_amount_non_neg", sql`${table.amountMinor} >= 0`),
    index("idx_contact_req_requester_target").on(table.requesterUserId, table.targetBiodataId),
    index("idx_contact_req_status_queue").on(table.status, table.createdAt),
    index("idx_contact_req_user_history").on(table.requesterUserId, table.createdAt),
  ]
);

export const blocks = pgTable(
  "blocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    blockerUserId: uuid("blocker_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedUserId: uuid("blocked_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 300 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_blocks_no_self", sql`${table.blockerUserId} <> ${table.blockedUserId}`),
    uniqueIndex("uniq_blocks_pair").on(table.blockerUserId, table.blockedUserId),
    index("idx_blocks_target").on(table.blockedUserId),
  ]
);

export const profileViews = pgTable(
  "profile_views",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    viewerUserId: uuid("viewer_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetBiodataId: uuid("target_biodata_id")
      .notNull()
      .references(() => biodatas.id, { onDelete: "cascade" }),
    targetUserId: uuid("target_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_profile_views_target_recent").on(table.targetBiodataId, table.viewedAt),
    index("idx_profile_views_dedup").on(
      table.viewerUserId,
      table.targetBiodataId,
      table.viewedAt
    ),
  ]
);

export type FavouriteRow = typeof favourites.$inferSelect;
export type InterestRow = typeof interests.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;
export type ContactRequestRow = typeof contactRequests.$inferSelect;
export type BlockRow = typeof blocks.$inferSelect;
export type ProfileViewRow = typeof profileViews.$inferSelect;
