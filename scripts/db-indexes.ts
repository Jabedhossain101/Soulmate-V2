import { loadCliEnvironment } from "./lib/load-env";
import {
  connectToDatabase,
  disconnectDatabase,
  isDatabaseConfigured,
} from "@/lib/database/mongoose";
import { ALL_REGISTERED_MODELS } from "@/server/models";

interface MongoErrorWithCode {
  code?: number;
  codeName?: string;
}

export async function initializeAllIndexes(): Promise<
  Array<{ collection: string; indexCount: number }>
> {
  const results: Array<{ collection: string; indexCount: number }> = [];
  for (const entry of ALL_REGISTERED_MODELS) {
    await entry.createIndexes();
    try {
      const listed = await entry.listIndexes();
      results.push({
        collection: entry.collectionName,
        indexCount: listed.length,
      });
    } catch (error: unknown) {
      const err = (typeof error === "object" && error !== null ? error : {}) as MongoErrorWithCode;
      if (err.code === 26 || err.codeName === "NamespaceNotFound") {
        results.push({
          collection: entry.collectionName,
          indexCount: 1, // Default _id index created on first document insert
        });
      } else {
        throw error;
      }
    }
  }
  return results;
}

async function main(): Promise<void> {
  loadCliEnvironment();

  if (!isDatabaseConfigured()) {
    process.stderr.write("Error: MONGODB_URI is not configured in .env.local.\n");
    process.exitCode = 1;
    return;
  }

  try {
    const conn = await connectToDatabase();
    const results = await initializeAllIndexes();
    process.stdout.write(
      JSON.stringify(
        {
          status: "indexes_verified",
          dbName: conn.connection.name,
          collections: results,
        },
        null,
        2
      ) + "\n"
    );
  } finally {
    await disconnectDatabase();
  }
}

const isDirectExecution = process.argv[1]?.endsWith("db-indexes.ts");
if (isDirectExecution) {
  void main();
}
