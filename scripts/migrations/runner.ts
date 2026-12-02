import mongoose from "mongoose";
import { assertMigrationTargetAllowed } from "@/lib/database/guard";
import { ServiceUnavailableError } from "@/lib/security/errors";
import { BiodataModel } from "@/server/models/biodata.model";
import { ContactRequestModel } from "@/server/models/contact-request.model";
import { CounterModel } from "@/server/models/counter.model";
import { FavouriteModel } from "@/server/models/favourite.model";
import { PremiumRequestModel } from "@/server/models/premium-request.model";
import { SuccessStoryModel } from "@/server/models/success-story.model";
import { UserModel } from "@/server/models/user.model";
import { transformLegacyDataset } from "./transformers";
import type {
  CollectionMigrationStats,
  LegacyDataset,
  MigrationCheckpoint,
  MigrationReport,
} from "./types";

export const MIGRATION_VERSION = "2026.11.28-phase3-v1";
const DEFAULT_BATCH_SIZE = 100;

export interface RunMigrationOptions {
  dryRun?: boolean;
  allowExecute?: boolean;
  dataset: LegacyDataset;
  sourceMode: "fixtures" | "mongodb";
  targetUri?: string;
  targetDbName?: string;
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

async function upsertInBatches<T extends { _id: mongoose.Types.ObjectId }>(
  docs: T[],
  batchSize: number,
  upsertFn: (doc: T) => Promise<void>
): Promise<number> {
  let processed = 0;
  for (let i = 0; i < docs.length; i += batchSize) {
    const batch = docs.slice(i, i + batchSize);
    for (const doc of batch) {
      await upsertFn(doc);
      processed += 1;
    }
  }
  return processed;
}

export async function runLegacyMigration(
  options: RunMigrationOptions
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
      targetDbName: options.targetDbName ?? "dry-run-no-target-write",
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
      conflicts: transformed.conflicts,
      orphans: transformed.orphans,
      errors: transformed.errors,
      checkpoints: [],
    };
  }

  if (!options.allowExecute) {
    throw new ServiceUnavailableError(
      "Migration execution blocked: explicit MIGRATION_ALLOW_EXECUTE=true approval is required."
    );
  }

  if (!options.targetUri) {
    throw new ServiceUnavailableError("Target MONGODB_URI is required for migration execution.");
  }

  const { resolvedDbName } = assertMigrationTargetAllowed({
    uri: options.targetUri,
    dbName: options.targetDbName,
  });

  if (mongoose.connection.readyState !== 1) {
    await mongoose.connect(options.targetUri, {
      dbName: resolvedDbName,
      autoIndex: false,
      bufferCommands: false,
    });
  }

  const usersWritten = await upsertInBatches(transformed.users, batchSize, async (doc) => {
    await UserModel.updateOne(
      { _id: doc._id },
      { $setOnInsert: doc },
      { upsert: true }
    );
  });
  checkpoints.push({
    migrationVersion: MIGRATION_VERSION,
    collection: "users",
    processedCount: usersWritten,
    completedAt: new Date().toISOString(),
  });

  const biodatasWritten = await upsertInBatches(transformed.biodatas, batchSize, async (doc) => {
    await BiodataModel.updateOne(
      { _id: doc._id },
      { $setOnInsert: doc },
      { upsert: true }
    );
  });
  checkpoints.push({
    migrationVersion: MIGRATION_VERSION,
    collection: "biodatas",
    processedCount: biodatasWritten,
    completedAt: new Date().toISOString(),
  });

  if (transformed.maxBiodataId > 0) {
    await CounterModel.updateOne(
      { _id: "biodataId" },
      { $max: { seq: transformed.maxBiodataId } },
      { upsert: true }
    );
  }

  const favouritesWritten = await upsertInBatches(
    transformed.favourites,
    batchSize,
    async (doc) => {
      await FavouriteModel.updateOne(
        { _id: doc._id },
        { $setOnInsert: doc },
        { upsert: true }
      );
    }
  );
  checkpoints.push({
    migrationVersion: MIGRATION_VERSION,
    collection: "favourites",
    processedCount: favouritesWritten,
    completedAt: new Date().toISOString(),
  });

  const contactsWritten = await upsertInBatches(
    transformed.contactRequests,
    batchSize,
    async (doc) => {
      await ContactRequestModel.updateOne(
        { _id: doc._id },
        { $setOnInsert: doc },
        { upsert: true }
      );
    }
  );
  checkpoints.push({
    migrationVersion: MIGRATION_VERSION,
    collection: "contactRequests",
    processedCount: contactsWritten,
    completedAt: new Date().toISOString(),
  });

  const premiumWritten = await upsertInBatches(
    transformed.premiumRequests,
    batchSize,
    async (doc) => {
      await PremiumRequestModel.updateOne(
        { _id: doc._id },
        { $setOnInsert: doc },
        { upsert: true }
      );
    }
  );
  checkpoints.push({
    migrationVersion: MIGRATION_VERSION,
    collection: "premiumRequests",
    processedCount: premiumWritten,
    completedAt: new Date().toISOString(),
  });

  const storiesWritten = await upsertInBatches(
    transformed.successStories,
    batchSize,
    async (doc) => {
      await SuccessStoryModel.updateOne(
        { _id: doc._id },
        { $setOnInsert: doc },
        { upsert: true }
      );
    }
  );
  checkpoints.push({
    migrationVersion: MIGRATION_VERSION,
    collection: "successStories",
    processedCount: storiesWritten,
    completedAt: new Date().toISOString(),
  });

  return {
    migrationVersion: MIGRATION_VERSION,
    mode: "execute",
    sourceMode: options.sourceMode,
    targetDbName: resolvedDbName,
    startedAt,
    finishedAt: new Date().toISOString(),
    maxBiodataId: transformed.maxBiodataId,
    collections: {
      users: makeStats(options.dataset.users.length, transformed.users.length, usersWritten),
      biodatas: makeStats(
        options.dataset.biodatas.length,
        transformed.biodatas.length,
        biodatasWritten
      ),
      favourites: makeStats(
        options.dataset.favourites.length,
        transformed.favourites.length,
        favouritesWritten
      ),
      contactRequests: makeStats(
        options.dataset.contactRequests.length,
        transformed.contactRequests.length,
        contactsWritten
      ),
      premiumRequests: makeStats(
        options.dataset.premiumRequests.length,
        transformed.premiumRequests.length,
        premiumWritten
      ),
      successStories: makeStats(
        options.dataset.successStories.length,
        transformed.successStories.length,
        storiesWritten
      ),
    },
    conflicts: transformed.conflicts,
    orphans: transformed.orphans,
    errors: transformed.errors,
    checkpoints,
  };
}
