import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { storyModerationStatusEnum } from "./enums";
import { users } from "./users";

export const successStories = pgTable(
  "success_stories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    submittedByUserId: uuid("submitted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    selfBiodataId: varchar("self_biodata_id", { length: 64 }).notNull(),
    partnerBiodataId: varchar("partner_biodata_id", { length: 64 }).notNull(),
    coupleImageUrl: varchar("couple_image_url", { length: 500 }).notNull(),
    review: text("review").notNull(),
    marriageDate: date("marriage_date", { mode: "date" }),
    rating: integer("rating").notNull().default(5),
    moderationStatus: storyModerationStatusEnum("moderation_status")
      .notNull()
      .default("pending"),
    isFeatured: boolean("is_featured").notNull().default(false),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    legacyMongoId: varchar("legacy_mongo_id", { length: 24 }).unique(),
    legacyMigrated: boolean("legacy_migrated").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_success_story_rating", sql`${table.rating} >= 1 AND ${table.rating} <= 5`),
    index("idx_success_stories_feed").on(
      table.moderationStatus,
      table.isFeatured,
      table.createdAt
    ),
  ]
);

export type SuccessStoryRow = typeof successStories.$inferSelect;
export type NewSuccessStoryRow = typeof successStories.$inferInsert;
