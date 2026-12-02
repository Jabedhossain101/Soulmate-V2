import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  biodataTypeEnum,
  divisionEnum,
  familyTypeEnum,
  familyValuesEnum,
  maritalStatusEnum,
  practiceLevelEnum,
  privacySettingEnum,
  publicationStatusEnum,
  verificationStatusEnum,
} from "./enums";
import { users } from "./users";

export const biodatas = pgTable(
  "biodatas",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    biodataId: integer("biodata_id").generatedByDefaultAsIdentity().notNull().unique(),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    biodataType: biodataTypeEnum("biodata_type").notNull(),
    fullName: varchar("full_name", { length: 120 }).notNull(),
    dob: date("dob", { mode: "date" }).notNull(),
    age: integer("age").notNull(),
    heightCm: integer("height_cm"),
    heightDisplay: varchar("height_display", { length: 20 }),
    weightKg: real("weight_kg"),
    weightDisplay: varchar("weight_display", { length: 20 }),
    maritalStatus: maritalStatusEnum("marital_status"),
    religion: varchar("religion", { length: 60 }),
    sect: varchar("sect", { length: 60 }),
    practiceLevel: practiceLevelEnum("practice_level"),
    educationLevel: varchar("education_level", { length: 150 }),
    occupation: varchar("occupation", { length: 120 }),
    incomeRange: varchar("income_range", { length: 60 }),
    fathersName: varchar("fathers_name", { length: 120 }),
    mothersName: varchar("mothers_name", { length: 120 }),
    familyType: familyTypeEnum("family_type"),
    familyValues: familyValuesEnum("family_values"),
    permanentDivision: divisionEnum("permanent_division").notNull(),
    presentDivision: divisionEnum("present_division").notNull(),
    complexion: varchar("complexion", { length: 50 }),
    diet: varchar("diet", { length: 80 }),
    aboutMe: text("about_me"),
    profileImageUrl: varchar("profile_image_url", { length: 500 }),
    galleryImageUrls: jsonb("gallery_image_urls").$type<string[]>().notNull().default([]),
    expectedPartnerAgeMin: integer("expected_partner_age_min"),
    expectedPartnerAgeMax: integer("expected_partner_age_max"),
    expectedPartnerHeight: varchar("expected_partner_height", { length: 30 }),
    expectedPartnerWeight: varchar("expected_partner_weight", { length: 30 }),
    privacySetting: privacySettingEnum("privacy_setting").notNull().default("public"),
    publicationStatus: publicationStatusEnum("publication_status").notNull().default("published"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("unverified"),
    isPremium: boolean("is_premium").notNull().default(false),
    completionScore: integer("completion_score").notNull().default(0),
    viewsCount: integer("views_count").notNull().default(0),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legacyMongoId: varchar("legacy_mongo_id", { length: 24 }).unique(),
    legacyMigrated: boolean("legacy_migrated").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_biodatas_adult_age", sql`${table.age} >= 18 AND ${table.age} <= 100`),
    check(
      "chk_biodatas_expected_partner_age",
      sql`(${table.expectedPartnerAgeMin} IS NULL OR (${table.expectedPartnerAgeMin} >= 18 AND ${table.expectedPartnerAgeMin} <= 100)) AND (${table.expectedPartnerAgeMax} IS NULL OR (${table.expectedPartnerAgeMax} >= 18 AND ${table.expectedPartnerAgeMax} <= 100)) AND (${table.expectedPartnerAgeMin} IS NULL OR ${table.expectedPartnerAgeMax} IS NULL OR ${table.expectedPartnerAgeMax} >= ${table.expectedPartnerAgeMin})`
    ),
    check("chk_biodatas_completion_score", sql`${table.completionScore} >= 0 AND ${table.completionScore} <= 100`),
    check("chk_biodatas_views_non_negative", sql`${table.viewsCount} >= 0`),
    index("idx_biodatas_discovery").on(
      table.publicationStatus,
      table.deletedAt,
      table.biodataType,
      table.age,
      table.permanentDivision
    ),
    index("idx_biodatas_premium_age").on(table.publicationStatus, table.isPremium, table.age),
  ]
);

/**
 * Physically segregated private contact table so public queries against `biodatas`
 * cannot accidentally project phone numbers, emails, addresses, or moderation notes.
 */
export const biodataPrivateContacts = pgTable(
  "biodata_private_contacts",
  {
    biodataId: uuid("biodata_id")
      .primaryKey()
      .references(() => biodatas.id, { onDelete: "cascade" }),
    contactEmail: varchar("contact_email", { length: 254 }).notNull(),
    mobileNumber: varchar("mobile_number", { length: 24 }).notNull(),
    residentialAddress: varchar("residential_address", { length: 300 }),
    guardianContact: varchar("guardian_contact", { length: 150 }),
    internalModerationNote: text("internal_moderation_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_private_contacts_email").on(table.contactEmail)]
);

export type BiodataRow = typeof biodatas.$inferSelect;
export type NewBiodataRow = typeof biodatas.$inferInsert;
export type BiodataPrivateContactRow = typeof biodataPrivateContacts.$inferSelect;
export type NewBiodataPrivateContactRow = typeof biodataPrivateContacts.$inferInsert;
