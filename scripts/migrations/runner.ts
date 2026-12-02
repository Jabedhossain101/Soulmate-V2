import { sql } from "drizzle-orm";
import type { DatabaseEnv } from "@/config/env.server";
import { createDirectDatabaseClient, type AppDatabase } from "@/lib/database/client";
import { assertConnectedDatabaseIdentity, validateDatabaseTarget } from "@/lib/database/guard";
import { withTransaction } from "@/lib/database/transactions";
import { ServiceUnavailableError } from "@/lib/security/errors";
import {
  biodataPrivateContacts,
  biodatas,
  contactRequests,
  favourites,
  legacyIdMappings,
  premiumRequests,
  successStories,
  users,
} from "@/server/db/schema";
import { transformLegacyDataset } from "./transformers";
import type {
  CollectionMigrationStats,
  LegacyDataset,
  MigrationCheckpoint,
  MigrationReport,
} from "./types";

export const MIGRATION_VERSION = "2026.12.02-pg-v1";
const DEFAULT_BATCH_SIZE = 100;

export interface RunLegacyImportOptions {
  dryRun?: boolean;
  allowExecute?: boolean;
  dataset: LegacyDataset;
  sourceMode: "fixtures" | "mongodb";
  targetUrl?: string;
  databaseEnv?: DatabaseEnv;
  dbOverride?: AppDatabase;
  batchSize?: number;
}

function makeStats(scanned: number, valid: number, written = 0): CollectionMigrationStats {
  return {
    scanned,
    valid,
    insertedOrUpdated: written,
    skipped: scanned - valid,
  };
}

async function runInBatches<T>(
  items: T[],
  batchSize: number,
  worker: (batch: T[]) => Promise<void>
): Promise<number> {
  let count = 0;
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    await worker(batch);
    count += batch.length;
  }
  return count;
}

export async function runLegacyImportToPostgres(
  options: RunLegacyImportOptions
): Promise<MigrationReport> {
  const dryRun = options.dryRun !== false;
  const startedAt = new Date().toISOString();
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const transformed = transformLegacyDataset(options.dataset);
  const checkpoints: MigrationCheckpoint[] = [];

  if (dryRun) {
    return {
      migrationVersion: MIGRATION_VERSION,
      mode: "dry-run",
      sourceMode: options.sourceMode,
      targetDbName: "dry-run-no-target-write",
      startedAt,
      finishedAt: new Date().toISOString(),
      maxBiodataId: transformed.maxBiodataId,
      collections: {
        users: makeStats(options.dataset.users.length, transformed.users.length, 0),
        biodatas: makeStats(options.dataset.biodatas.length, transformed.biodatas.length, 0),
        favourites: makeStats(options.dataset.favourites.length, transformed.favourites.length, 0),
        contactRequests: makeStats(
          options.dataset.contactRequests.length,
          transformed.contactRequests.length,
          0
        ),
        premiumRequests: makeStats(
          options.dataset.premiumRequests.length,
          transformed.premiumRequests.length,
          0
        ),
        successStories: makeStats(
          options.dataset.successStories.length,
          transformed.successStories.length,
          0
        ),
      },
      legacyIdMappingsCount: transformed.legacyIdMappings.length,
      conflicts: transformed.conflicts,
      orphans: transformed.orphans,
      errors: transformed.errors,
      checkpoints: [],
    };
  }

  if (!options.allowExecute) {
    throw new ServiceUnavailableError(
      "Legacy import execution blocked: explicit MIGRATION_ALLOW_EXECUTE=true approval is required."
    );
  }

  if (!options.targetUrl && !options.dbOverride) {
    throw new ServiceUnavailableError("Target PostgreSQL URL is required for legacy import.");
  }

  let resolvedDbName = "override";
  let ownedPool: { end: () => Promise<void> } | null = null;
  let db: AppDatabase;

  if (options.dbOverride) {
    db = options.dbOverride;
  } else {
    const validated = validateDatabaseTarget({
      url: options.targetUrl!,
      databaseEnv: options.databaseEnv ?? "development",
      operation: "legacy_import",
    });
    resolvedDbName = validated.resolvedDbName;
    const direct = createDirectDatabaseClient(options.targetUrl!);
    db = direct.db;
    ownedPool = direct.pool;
  }

  try {
    if (!options.dbOverride) {
      const dbRes = await db.execute<{ db_name: string }>(sql`SELECT current_database() AS db_name`);
      const actualDb = dbRes.rows[0]?.db_name ?? "";
      assertConnectedDatabaseIdentity(actualDb, resolvedDbName);
    }

    const counts = await withTransaction(
      async (tx) => {
        const usersWritten = await runInBatches(transformed.users, batchSize, async (batch) => {
          if (batch.length === 0) return;
          await tx
            .insert(users)
            .values(
              batch.map((u) => ({
                id: u.id,
                firebaseUid: u.firebaseUid,
                email: u.email,
                displayName: u.displayName,
                photoUrl: u.photoUrl,
                role: u.role,
                membershipTier: u.membershipTier,
                legacyMongoId: u.legacyMongoId,
                legacyMigrated: true,
              }))
            )
            .onConflictDoNothing();
        });
        checkpoints.push({
          migrationVersion: MIGRATION_VERSION,
          collection: "users",
          processedCount: usersWritten,
          completedAt: new Date().toISOString(),
        });

        const biodatasWritten = await runInBatches(
          transformed.biodatas,
          batchSize,
          async (batch) => {
            if (batch.length === 0) return;
            await tx
              .insert(biodatas)
              .values(
                batch.map((b) => ({
                  id: b.id,
                  biodataId: b.biodataId,
                  userId: b.userId,
                  biodataType: b.biodataType,
                  fullName: b.fullName,
                  dob: b.dob,
                  age: b.age,
                  heightDisplay: b.heightDisplay,
                  weightDisplay: b.weightDisplay,
                  maritalStatus: b.maritalStatus,
                  sect: b.sect,
                  practiceLevel: b.practiceLevel,
                  educationLevel: b.educationLevel,
                  occupation: b.occupation,
                  incomeRange: b.incomeRange,
                  fathersName: b.fathersName,
                  mothersName: b.mothersName,
                  familyType: b.familyType,
                  familyValues: b.familyValues,
                  permanentDivision: b.permanentDivision,
                  presentDivision: b.presentDivision,
                  complexion: b.complexion,
                  diet: b.diet,
                  profileImageUrl: b.profileImageUrl,
                  expectedPartnerAgeMin: b.expectedPartnerAgeMin,
                  expectedPartnerAgeMax: b.expectedPartnerAgeMax,
                  expectedPartnerHeight: b.expectedPartnerHeight,
                  expectedPartnerWeight: b.expectedPartnerWeight,
                  privacySetting: b.privacySetting,
                  isPremium: b.isPremium,
                  legacyMongoId: b.legacyMongoId,
                  legacyMigrated: true,
                }))
              )
              .onConflictDoNothing();

            await tx
              .insert(biodataPrivateContacts)
              .values(
                batch.map((b) => ({
                  biodataId: b.id,
                  contactEmail: b.privateContact.contactEmail,
                  mobileNumber: b.privateContact.mobileNumber,
                }))
              )
              .onConflictDoNothing();
          }
        );
        checkpoints.push({
          migrationVersion: MIGRATION_VERSION,
          collection: "biodatas",
          processedCount: biodatasWritten,
          completedAt: new Date().toISOString(),
        });

        if (transformed.maxBiodataId > 0) {
          await tx.execute(
            sql`SELECT setval(pg_get_serial_sequence('biodatas', 'biodata_id'), GREATEST((SELECT COALESCE(MAX(biodata_id), 1) FROM biodatas), ${transformed.maxBiodataId}), true)`
          );
        }

        const favsWritten = await runInBatches(transformed.favourites, batchSize, async (batch) => {
          if (batch.length === 0) return;
          await tx
            .insert(favourites)
            .values(
              batch.map((f) => ({
                id: f.id,
                userId: f.userId,
                targetBiodataId: f.targetBiodataId,
                targetUserId: f.targetUserId,
                legacyMongoId: f.legacyMongoId,
                legacyMigrated: true,
              }))
            )
            .onConflictDoNothing();
        });
        checkpoints.push({
          migrationVersion: MIGRATION_VERSION,
          collection: "favourites",
          processedCount: favsWritten,
          completedAt: new Date().toISOString(),
        });

        const contactsWritten = await runInBatches(
          transformed.contactRequests,
          batchSize,
          async (batch) => {
            if (batch.length === 0) return;
            await tx
              .insert(contactRequests)
              .values(
                batch.map((c) => ({
                  id: c.id,
                  requesterUserId: c.requesterUserId,
                  targetBiodataId: c.targetBiodataId,
                  targetUserId: c.targetUserId,
                  amountMinor: c.amountMinor,
                  currency: c.currency,
                  status: c.status,
                  legacyMongoId: c.legacyMongoId,
                  legacyMigrated: true,
                  legacyRequesterEmail: c.legacyRequesterEmail,
                }))
              )
              .onConflictDoNothing();
          }
        );
        checkpoints.push({
          migrationVersion: MIGRATION_VERSION,
          collection: "contactRequests",
          processedCount: contactsWritten,
          completedAt: new Date().toISOString(),
        });

        const premWritten = await runInBatches(
          transformed.premiumRequests,
          batchSize,
          async (batch) => {
            if (batch.length === 0) return;
            await tx
              .insert(premiumRequests)
              .values(
                batch.map((p) => ({
                  id: p.id,
                  userId: p.userId,
                  biodataId: p.biodataId,
                  requestedTier: p.requestedTier,
                  status: p.status,
                  legacyMongoId: p.legacyMongoId,
                  legacyMigrated: true,
                  legacyApplicantEmail: p.legacyApplicantEmail,
                }))
              )
              .onConflictDoNothing();
          }
        );
        checkpoints.push({
          migrationVersion: MIGRATION_VERSION,
          collection: "premiumRequests",
          processedCount: premWritten,
          completedAt: new Date().toISOString(),
        });

        const storiesWritten = await runInBatches(
          transformed.successStories,
          batchSize,
          async (batch) => {
            if (batch.length === 0) return;
            await tx
              .insert(successStories)
              .values(
                batch.map((s) => ({
                  id: s.id,
                  submittedByUserId: null,
                  selfBiodataId: s.selfBiodataId,
                  partnerBiodataId: s.partnerBiodataId,
                  coupleImageUrl: s.coupleImageUrl,
                  review: s.review,
                  marriageDate: s.marriageDate,
                  rating: s.rating,
                  moderationStatus: s.moderationStatus,
                  isFeatured: s.isFeatured,
                  legacyMongoId: s.legacyMongoId,
                  legacyMigrated: true,
                }))
              )
              .onConflictDoNothing();
          }
        );
        checkpoints.push({
          migrationVersion: MIGRATION_VERSION,
          collection: "successStories",
          processedCount: storiesWritten,
          completedAt: new Date().toISOString(),
        });

        await runInBatches(transformed.legacyIdMappings, batchSize, async (batch) => {
          if (batch.length === 0) return;
          await tx.insert(legacyIdMappings).values(batch).onConflictDoNothing();
        });

        return {
          usersWritten,
          biodatasWritten,
          favsWritten,
          contactsWritten,
          premWritten,
          storiesWritten,
        };
      },
      { db }
    );

    return {
      migrationVersion: MIGRATION_VERSION,
      mode: "execute",
      sourceMode: options.sourceMode,
      targetDbName: resolvedDbName,
      startedAt,
      finishedAt: new Date().toISOString(),
      maxBiodataId: transformed.maxBiodataId,
      collections: {
        users: makeStats(options.dataset.users.length, transformed.users.length, counts.usersWritten),
        biodatas: makeStats(
          options.dataset.biodatas.length,
          transformed.biodatas.length,
          counts.biodatasWritten
        ),
        favourites: makeStats(
          options.dataset.favourites.length,
          transformed.favourites.length,
          counts.favsWritten
        ),
        contactRequests: makeStats(
          options.dataset.contactRequests.length,
          transformed.contactRequests.length,
          counts.contactsWritten
        ),
        premiumRequests: makeStats(
          options.dataset.premiumRequests.length,
          transformed.premiumRequests.length,
          counts.premWritten
        ),
        successStories: makeStats(
          options.dataset.successStories.length,
          transformed.successStories.length,
          counts.storiesWritten
        ),
      },
      legacyIdMappingsCount: transformed.legacyIdMappings.length,
      conflicts: transformed.conflicts,
      orphans: transformed.orphans,
      errors: transformed.errors,
      checkpoints,
    };
  } finally {
    if (ownedPool) {
      await ownedPool.end();
    }
  }
}
