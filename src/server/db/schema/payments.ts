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
import { biodatas } from "./biodatas";
import {
  membershipTierEnum,
  paymentProviderEnum,
  paymentPurposeEnum,
  paymentStatusEnum,
  premiumRequestStatusEnum,
} from "./enums";
import { users } from "./users";

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    purpose: paymentPurposeEnum("purpose").notNull(),
    planCode: membershipTierEnum("plan_code"),
    targetBiodataId: uuid("target_biodata_id").references(() => biodatas.id, {
      onDelete: "set null",
    }),
    provider: paymentProviderEnum("provider").notNull().default("stripe"),
    providerPaymentIntentId: varchar("provider_payment_intent_id", { length: 128 }),
    providerCheckoutSessionId: varchar("provider_checkout_session_id", { length: 128 }),
    providerEventId: varchar("provider_event_id", { length: 128 }),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    status: paymentStatusEnum("status").notNull().default("pending"),
    refundedAmountMinor: bigint("refunded_amount_minor", { mode: "number" })
      .notNull()
      .default(0),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    legacyPaymentMethodId: varchar("legacy_payment_method_id", { length: 128 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check("chk_payments_amount_non_neg", sql`${table.amountMinor} >= 0`),
    check(
      "chk_payments_refund_bounds",
      sql`${table.refundedAmountMinor} >= 0 AND ${table.refundedAmountMinor} <= ${table.amountMinor}`
    ),
    check("chk_payments_currency_iso", sql`char_length(${table.currency}) = 3`),
    uniqueIndex("uniq_payments_intent_id")
      .on(table.providerPaymentIntentId)
      .where(sql`${table.providerPaymentIntentId} IS NOT NULL`),
    uniqueIndex("uniq_payments_checkout_session_id")
      .on(table.providerCheckoutSessionId)
      .where(sql`${table.providerCheckoutSessionId} IS NOT NULL`),
    uniqueIndex("uniq_payments_webhook_event_id")
      .on(table.providerEventId)
      .where(sql`${table.providerEventId} IS NOT NULL`),
    index("idx_payments_user_history").on(table.userId, table.createdAt),
    index("idx_payments_status_reporting").on(table.status, table.createdAt),
  ]
);

export const premiumRequests = pgTable(
  "premium_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    biodataId: uuid("biodata_id")
      .notNull()
      .references(() => biodatas.id, { onDelete: "cascade" }),
    requestedTier: membershipTierEnum("requested_tier").notNull().default("premium"),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    status: premiumRequestStatusEnum("status").notNull().default("pending"),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewNote: varchar("review_note", { length: 500 }),
    legacyMongoId: varchar("legacy_mongo_id", { length: 24 }).unique(),
    legacyMigrated: boolean("legacy_migrated").notNull().default(false),
    legacyApplicantEmail: varchar("legacy_applicant_email", { length: 254 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      "chk_premium_req_tier_paid",
      sql`${table.requestedTier} IN ('premium', 'gold')`
    ),
    uniqueIndex("uniq_premium_req_pending_user")
      .on(table.userId)
      .where(sql`${table.status} = 'pending'`),
    index("idx_premium_req_queue").on(table.status, table.createdAt),
  ]
);

export type PaymentRow = typeof payments.$inferSelect;
export type NewPaymentRow = typeof payments.$inferInsert;
export type PremiumRequestRow = typeof premiumRequests.$inferSelect;
export type NewPremiumRequestRow = typeof premiumRequests.$inferInsert;
