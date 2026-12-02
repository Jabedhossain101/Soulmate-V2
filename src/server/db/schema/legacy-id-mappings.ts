import { index, pgTable, primaryKey, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const legacyIdMappings = pgTable(
  "legacy_id_mappings",
  {
    legacyCollection: varchar("legacy_collection", { length: 64 }).notNull(),
    legacyObjectId: varchar("legacy_object_id", { length: 24 }).notNull(),
    targetTable: varchar("target_table", { length: 64 }).notNull(),
    targetUuid: uuid("target_uuid").notNull(),
    migratedAt: timestamp("migrated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.legacyCollection, table.legacyObjectId],
      name: "pk_legacy_id_mappings",
    }),
    index("idx_legacy_id_mappings_target").on(table.targetTable, table.targetUuid),
  ]
);

export type LegacyIdMappingRow = typeof legacyIdMappings.$inferSelect;
