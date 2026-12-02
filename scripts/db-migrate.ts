import { MongoClient } from "mongodb";
import { loadCliEnvironment } from "./lib/load-env";
import { getServerEnv } from "@/config/env.server";
import { disconnectDatabase } from "@/lib/database/mongoose";
import { SYNTHETIC_LEGACY_FIXTURES } from "./migrations/fixtures";
import { runLegacyMigration } from "./migrations/runner";
import type {
  LegacyBiodataDoc,
  LegacyContactRequestDoc,
  LegacyDataset,
  LegacyFavouriteDoc,
  LegacyPremiumRequestDoc,
  LegacySuccessStoryDoc,
  LegacyUserDoc,
} from "./migrations/types";

async function readSourceDatabase(uri: string, dbName: string): Promise<LegacyDataset> {
  const client = new MongoClient(uri, {
    readPreference: "secondaryPreferred",
    serverSelectionTimeoutMS: 5_000,
  });

  try {
    await client.connect();
    const db = client.db(dbName);
    const [users, biodatas, favourites, contactRequests, premiumRequests, successStories] =
      await Promise.all([
        db.collection<LegacyUserDoc>("users").find({}).toArray(),
        db.collection<LegacyBiodataDoc>("biodatas").find({}).toArray(),
        db.collection<LegacyFavouriteDoc>("favourites").find({}).toArray(),
        db.collection<LegacyContactRequestDoc>("contactRequests").find({}).toArray(),
        db.collection<LegacyPremiumRequestDoc>("premiumRequests").find({}).toArray(),
        db.collection<LegacySuccessStoryDoc>("successStories").find({}).toArray(),
      ]);

    return { users, biodatas, favourites, contactRequests, premiumRequests, successStories };
  } finally {
    await client.close();
  }
}

async function main(): Promise<void> {
  loadCliEnvironment();

  const args = process.argv.slice(2);
  const executeFlag = args.includes("--execute");
  const dryRun = !executeFlag || args.includes("--dry-run");
  const useFixtures = args.includes("--fixtures");
  const env = getServerEnv();

  let dataset: LegacyDataset;
  let sourceMode: "fixtures" | "mongodb";

  if (useFixtures) {
    dataset = SYNTHETIC_LEGACY_FIXTURES;
    sourceMode = "fixtures";
  } else {
    if (!env.MIGRATION_SOURCE_MONGODB_URI) {
      process.stderr.write(
        "Error: MIGRATION_SOURCE_MONGODB_URI is required unless --fixtures is specified.\n"
      );
      process.exitCode = 1;
      return;
    }
    const sourceDbName = env.MIGRATION_SOURCE_DB_NAME ?? "metrimonyDB";
    dataset = await readSourceDatabase(env.MIGRATION_SOURCE_MONGODB_URI, sourceDbName);
    sourceMode = "mongodb";
  }

  try {
    const report = await runLegacyMigration({
      dryRun,
      allowExecute: env.MIGRATION_ALLOW_EXECUTE === "true",
      dataset,
      sourceMode,
      targetUri: env.MONGODB_URI,
      targetDbName: env.MONGODB_DB_NAME,
    });
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } finally {
    await disconnectDatabase();
  }
}

void main();
