import "./lib/load-env";
import { sql } from "drizzle-orm";
import { getServerEnv } from "@/config/env.server";
import { createDirectDatabaseClient } from "@/lib/database/client";
import {
  assertConnectedDatabaseIdentity,
  validateDatabaseTarget,
} from "@/lib/database/guard";
import { getFirebaseAdminAuth, getFirebaseAdminStatus } from "@/lib/firebase/admin";
import { auditLogRepository } from "@/server/repositories/audit-log.repository";
import { userRepository } from "@/server/repositories/user.repository";
import { USER_ROLES, type UserRole } from "@/types/common";

interface CliArgs {
  firebaseUid: string | null;
  role: UserRole;
  reason: string | null;
  confirmDatabase: string | null;
  confirmProduction: boolean;
  skipFirebaseVerification: boolean;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    firebaseUid: null,
    role: "admin",
    reason: null,
    confirmDatabase: null,
    confirmProduction: false,
    skipFirebaseVerification: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const next = argv[i + 1];

    if (token === "--firebase-uid" && next) {
      args.firebaseUid = next.trim();
      i += 1;
    } else if (token === "--role" && next) {
      if (!(USER_ROLES as readonly string[]).includes(next)) {
        throw new Error(`Invalid --role "${next}". Allowed: ${USER_ROLES.join(", ")}`);
      }
      args.role = next as UserRole;
      i += 1;
    } else if (token === "--reason" && next) {
      args.reason = next.trim();
      i += 1;
    } else if (token === "--confirm-database" && next) {
      args.confirmDatabase = next.trim();
      i += 1;
    } else if (token === "--confirm-production") {
      args.confirmProduction = true;
    } else if (token === "--skip-firebase-check") {
      args.skipFirebaseVerification = true;
    }
  }

  return args;
}

async function main(): Promise<void> {
  const env = getServerEnv();
  const args = parseArgs(process.argv.slice(2));

  if (env.AUTH_ADMIN_PROVISION_ALLOW !== "true") {
    throw new Error(
      "Admin provisioning is disabled by default. Set AUTH_ADMIN_PROVISION_ALLOW=true explicitly in the operator shell to execute."
    );
  }

  if (!args.firebaseUid || args.firebaseUid.length < 4) {
    throw new Error(
      "Missing required --firebase-uid <uid>. Email-only admin promotion is strictly prohibited."
    );
  }

  if (!args.reason || args.reason.length < 8) {
    throw new Error("Missing required --reason \"<audit reason (min 8 chars)>\".");
  }

  const connectionUrl = env.DATABASE_URL_UNPOOLED ?? env.DATABASE_URL;
  if (!connectionUrl) {
    throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL must be configured.");
  }

  const { resolvedDbName } = validateDatabaseTarget({
    url: connectionUrl,
    databaseEnv: env.DATABASE_ENV,
    operation: "runtime",
  });

  if (env.DATABASE_ENV === "production" || env.NODE_ENV === "production") {
    if (!args.confirmProduction || args.confirmDatabase !== resolvedDbName) {
      throw new Error(
        `Refusing production role provisioning without explicit --confirm-production AND --confirm-database ${resolvedDbName}.`
      );
    }
  }

  if (args.confirmDatabase && args.confirmDatabase !== resolvedDbName) {
    throw new Error(
      `Database confirmation mismatch: expected "${resolvedDbName}", received "${args.confirmDatabase}".`
    );
  }

  // Verify Firebase identity exists in the configured Firebase project unless explicitly bypassed in dev DB testing
  const firebaseStatus = getFirebaseAdminStatus();
  if (!args.skipFirebaseVerification) {
    if (!firebaseStatus.configured) {
      throw new Error(
        "Firebase Admin SDK is not configured. Configure Firebase Admin credentials or Auth Emulator to verify the target Firebase UID."
      );
    }

    const fbUser = await getFirebaseAdminAuth().getUser(args.firebaseUid);
    if (fbUser.disabled) {
      throw new Error("Cannot provision administrative role for a disabled Firebase user.");
    }
  } else if (env.DATABASE_ENV === "production") {
    throw new Error("--skip-firebase-check is strictly forbidden in production.");
  }

  const { db, pool } = createDirectDatabaseClient(connectionUrl);
  try {
    const dbIdentity = await db.execute<{ current_database: string }>(
      sql`SELECT current_database()`
    );
    const connectedName = dbIdentity.rows[0]?.current_database ?? "";
    assertConnectedDatabaseIdentity(connectedName, resolvedDbName);

    const outcome = await db.transaction(async (tx) => {
      const targetUser = await userRepository.findByFirebaseUidIncludingDeleted(
        args.firebaseUid!,
        tx
      );
      if (!targetUser) {
        throw new Error(
          `No PostgreSQL user found for firebase_uid "${args.firebaseUid}". The user must register and sync via Firebase first.`
        );
      }

      if (targetUser.deletedAt || targetUser.accountStatus !== "active") {
        throw new Error(
          `Cannot change role for non-active account (status=${targetUser.accountStatus}).`
        );
      }

      const previousRole = targetUser.role;
      const updated = await userRepository.updateRole(targetUser.id, args.role, tx);
      if (!updated) {
        throw new Error("Role update did not return an updated user record.");
      }

      await auditLogRepository.append(
        {
          actorUserId: null,
          actorRole: "system",
          action: "auth.admin_role_provisioned",
          resourceType: "user",
          resourceId: updated.id,
          before: { role: previousRole },
          after: {
            role: updated.role,
            reason: args.reason,
            databaseEnv: env.DATABASE_ENV,
            dbName: resolvedDbName,
          },
        },
        tx
      );

      return {
        userId: updated.id,
        previousRole,
        newRole: updated.role,
        databaseEnv: env.DATABASE_ENV,
        dbName: resolvedDbName,
      };
    });

    process.stdout.write(`${JSON.stringify({ status: "provisioned", ...outcome })}\n`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(JSON.stringify({ status: "failed", error: message }));
  process.exit(1);
});
