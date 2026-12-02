import { MongoClient } from "mongodb";
import { loadCliEnvironment } from "./lib/load-env";
import { getServerEnv } from "@/config/env.server";
import { SYNTHETIC_LEGACY_FIXTURES } from "./migrations/fixtures";
import { runLegacyImportToPostgres } from "./migrations/runner";
import type {
  LegacyBiodataDoc,
  LegacyContactRequestDoc,
  LegacyDataset,
  LegacyFavouriteDoc,
  LegacyPremiumRequestDoc,
  LegacySuccessStoryDoc,
  LegacyUserDoc,
} from "./migrations/types";

/**
 * Isolated optional read-only MongoDB reader for legacy `metrimonyDB` import CLI.
 * The `mongodb` package is kept strictly as a devDependency and NEVER imported in `src/`.
 */
async function readLegacyMongoSource(uri: string, dbName: string): Promise<LegacyDataset> {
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
    if (!env.LEGACY_MONGODB_URI) {
      process.stderr.write(
        "Error: LEGACY_MONGODB_URI is required unless --fixtures is specified.\n"
      );
      process.exitCode = 1;
      return;
    }
    const sourceDbName = env.LEGACY_MONGODB_DB_NAME ?? "metrimonyDB";
    dataset = await readLegacyMongoSource(env.LEGACY_MONGODB_URI, sourceDbName);
    sourceMode = "mongodb";
  }

  const report = await runLegacyImportToPostgres({
    dryRun,
    allowExecute: env.MIGRATION_ALLOW_EXECUTE === "true",
    dataset,
    sourceMode,
    targetUrl: env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL,
    databaseEnv: env.DATABASE_ENV,
  });

  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
}

void main();
