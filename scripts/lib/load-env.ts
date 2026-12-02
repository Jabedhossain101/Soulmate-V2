import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

export function loadCliEnvironment(): void {
  const rootDir = process.cwd();
  const envLocalPath = path.join(rootDir, ".env.local");
  const envPath = path.join(rootDir, ".env");

  if (fs.existsSync(envLocalPath)) {
    dotenv.config({ path: envLocalPath, override: false });
  }
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}
