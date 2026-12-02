import { sql } from "drizzle-orm";
import { check, integer, jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import type { Division, FamilyValues, MaritalStatus, PracticeLevel } from "@/types/common";
import { biodataTypeEnum } from "./enums";
import { users } from "./users";

export const partnerPreferences = pgTable(
  "partner_preferences",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    preferredBiodataType: biodataTypeEnum("preferred_biodata_type").notNull(),
    ageMin: integer("age_min").notNull(),
    ageMax: integer("age_max").notNull(),
    preferredDivisions: jsonb("preferred_divisions").$type<Division[]>().notNull().default([]),
    preferredMaritalStatuses: jsonb("preferred_marital_statuses")
      .$type<MaritalStatus[]>()
      .notNull()
      .default([]),
    preferredReligions: jsonb("preferred_religions").$type<string[]>().notNull().default([]),
    preferredSects: jsonb("preferred_sects").$type<string[]>().notNull().default([]),
    preferredPracticeLevels: jsonb("preferred_practice_levels")
      .$type<PracticeLevel[]>()
      .notNull()
      .default([]),
    preferredFamilyValues: jsonb("preferred_family_values")
      .$type<FamilyValues[]>()
      .notNull()
      .default([]),
    minHeightCm: integer("min_height_cm"),
    maxHeightCm: integer("max_height_cm"),
    preferredEducationLevels: jsonb("preferred_education_levels")
      .$type<string[]>()
      .notNull()
      .default([]),
    preferredOccupations: jsonb("preferred_occupations").$type<string[]>().notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chk_partner_pref_age_range",
      sql`${table.ageMin} >= 18 AND ${table.ageMax} <= 100 AND ${table.ageMax} >= ${table.ageMin}`
    ),
  ]
);

export type PartnerPreferenceRow = typeof partnerPreferences.$inferSelect;
export type NewPartnerPreferenceRow = typeof partnerPreferences.$inferInsert;
