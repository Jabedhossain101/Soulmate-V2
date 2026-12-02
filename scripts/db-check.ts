import { loadCliEnvironment } from "./lib/load-env";
import { getServerEnv } from "@/config/env.server";
import {
  connectToDatabase,
  disconnectDatabase,
  isDatabaseConfigured,
  pingDatabase,
} from "@/lib/database/mongoose";

async function main(): Promise<void> {
  loadCliEnvironment();

  if (!isDatabaseConfigured()) {
    process.stdout.write(
      JSON.stringify({
        status: "not_configured",
        message: "MONGODB_URI is not set in .env.local or process environment.",
      }) + "\n"
    );
    process.exitCode = 1;
    return;
  }

  const env = getServerEnv();
  try {
    const conn = await connectToDatabase();
    const ok = await pingDatabase();
    process.stdout.write(
      JSON.stringify({
        status: ok ? "connected" : "unreachable",
        dbName: conn.connection.name,
        nodeEnv: env.NODE_ENV,
      }) + "\n"
    );
    if (!ok) {
      process.exitCode = 1;
    }
  } catch (error: unknown) {
    process.stderr.write(
      JSON.stringify({
        status: "error",
        message: error instanceof Error ? error.message : "Database check failed",
      }) + "\n"
    );
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}

void main();
