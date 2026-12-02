import { config as loadDotEnv } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { desc, eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { resetServerEnvCache } from "@/config/env.server";
import { closeDatabasePool, createDirectDatabaseClient } from "@/lib/database/client";
import { withTransaction } from "@/lib/database/transactions";
import {
  getFirebaseAdminAuth,
  resetFirebaseAdminCacheForTests,
  verifyFirebaseSessionCookie,
} from "@/lib/firebase/admin";
import { ConflictError, ForbiddenError } from "@/lib/security/errors";
import { auditLogs } from "@/server/db/schema/audit-logs";
import { users } from "@/server/db/schema/users";
import { userRepository } from "@/server/repositories/user.repository";
import {
  establishSessionFromIdToken,
  revokeAllUserSessions,
} from "@/server/auth/session";
import { syncVerifiedUserToPostgres } from "@/server/services/user-sync.service";

loadDotEnv({ path: path.resolve(process.cwd(), ".env.local") });

const ISOLATED_TEST_DB_NAME = "soulmate_v2_test";

function deriveIsolatedTestUrls(): { adminUrl: string; testUrl: string } | null {
  if (process.env.TEST_DATABASE_URL) {
    return {
      adminUrl: process.env.DATABASE_URL_UNPOOLED ?? process.env.TEST_DATABASE_URL,
      testUrl: process.env.TEST_DATABASE_URL,
    };
  }

  const baseDirect = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!baseDirect) {
    return null;
  }

  const parsed = new URL(baseDirect);
  const testParsed = new URL(baseDirect);
  testParsed.pathname = `/${ISOLATED_TEST_DB_NAME}`;
  return { adminUrl: parsed.toString(), testUrl: testParsed.toString() };
}

const originalEnv = { ...process.env };
const urls = deriveIsolatedTestUrls();
const shouldRun = Boolean(urls);
const emulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;

async function truncateAuthTables(testUrl: string): Promise<void> {
  const { db, pool } = createDirectDatabaseClient(testUrl);
  try {
    await db.execute(sql.raw(`TRUNCATE TABLE "audit_logs", "users" RESTART IDENTITY CASCADE`));
  } finally {
    await pool.end();
  }
}

describe.skipIf(!shouldRun)("Phase 4 Auth PostgreSQL & Drizzle real integration tests", () => {
  beforeAll(async () => {
    if (!urls) return;

    const adminClient = createDirectDatabaseClient(urls.adminUrl);
    try {
      const exists = await adminClient.db.execute<{ datname: string }>(
        sql`SELECT datname FROM pg_database WHERE datname = ${ISOLATED_TEST_DB_NAME}`
      );
      if (exists.rows.length === 0) {
        await adminClient.db.execute(sql.raw(`CREATE DATABASE "${ISOLATED_TEST_DB_NAME}"`));
      }
    } finally {
      await adminClient.pool.end();
    }

    const migrationClient = createDirectDatabaseClient(urls.testUrl);
    try {
      await migrate(migrationClient.db, {
        migrationsFolder: path.resolve(process.cwd(), "drizzle"),
      });
    } finally {
      await migrationClient.pool.end();
    }

    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("DATABASE_ENV", "test");
    vi.stubEnv("DATABASE_URL", urls.testUrl);
    vi.stubEnv("DATABASE_URL_UNPOOLED", urls.testUrl);
    resetServerEnvCache();
    await closeDatabasePool();
  }, 120_000);

  beforeEach(async () => {
    if (!urls) return;
    await truncateAuthTables(urls.testUrl);
  }, 30_000);

  afterAll(async () => {
    await closeDatabasePool();
    resetFirebaseAdminCacheForTests();
    vi.unstubAllEnvs();
    process.env = { ...originalEnv };
    resetServerEnvCache();
  });

  it("synchronizes new Firebase users with standard role, preserves admin/membership fields on repeat login, and prevents concurrent duplicate creation", async () => {
    // Concurrent first login for the same Firebase UID
    const [first, second] = await Promise.all([
      syncVerifiedUserToPostgres({
        firebaseUid: "fb_sync_concurrent_1",
        email: "Amina.Khan@Example.COM",
        emailVerified: false,
        displayName: "Amina Khan",
        signInProvider: "password",
      }),
      syncVerifiedUserToPostgres({
        firebaseUid: "fb_sync_concurrent_1",
        email: "amina.khan@example.com",
        emailVerified: false,
        displayName: "Amina Khan",
        signInProvider: "password",
      }),
    ]);

    expect(first.user.id).toBe(second.user.id);
    expect(first.user.email).toBe("amina.khan@example.com");
    expect(first.user.role).toBe("user");
    expect(first.user.membershipTier).toBe("free");
    expect(first.user.accountStatus).toBe("active");
    expect(first.user.lastLoginAt).toBeInstanceOf(Date);

    // Promote user via repository and verify repeat sync NEVER overwrites role or membershipTier
    const { db, pool } = createDirectDatabaseClient(urls!.testUrl);
    try {
      await db
        .update(users)
        .set({ role: "admin", membershipTier: "gold", verificationStatus: "verified" })
        .where(eq(users.id, first.user.id));

      const repeat = await syncVerifiedUserToPostgres({
        firebaseUid: "fb_sync_concurrent_1",
        email: "amina.khan@example.com",
        emailVerified: true,
        displayName: "Ignored Overwrite Name",
        signInProvider: "password",
      });

      expect(repeat.outcome).toBe("updated");
      expect(repeat.user.role).toBe("admin");
      expect(repeat.user.membershipTier).toBe("gold");
      expect(repeat.user.verificationStatus).toBe("verified");
      expect(repeat.user.emailVerified).toBe(true);
      expect(repeat.user.createdAt.getTime()).toBe(first.user.createdAt.getTime());
    } finally {
      await pool.end();
    }
  });

  it("rejects email collisions belonging to a different Firebase UID without merging and logs an identity conflict audit event", async () => {
    const original = await syncVerifiedUserToPostgres({
      firebaseUid: "fb_uid_owner_A",
      email: "shared@example.com",
      emailVerified: true,
      displayName: "Owner A",
    });

    await expect(
      syncVerifiedUserToPostgres(
        {
          firebaseUid: "fb_uid_attacker_B",
          email: "SHARED@example.com",
          emailVerified: true,
          displayName: "Attacker B",
          signInProvider: "google.com",
        },
        { auditContext: { requestId: "req-conflict-1" } }
      )
    ).rejects.toThrow(ConflictError);

    // Verify original record is untouched (never merged!)
    const persisted = await userRepository.findById(original.user.id);
    expect(persisted?.firebaseUid).toBe("fb_uid_owner_A");

    // Verify audit log recorded the conflict cleanly
    const { db, pool } = createDirectDatabaseClient(urls!.testUrl);
    try {
      const logs = await db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.action, "auth.identity_conflict"))
        .orderBy(desc(auditLogs.createdAt));
      expect(logs.length).toBeGreaterThanOrEqual(1);
      expect(logs[0]?.resourceId).toBe(original.user.id);
    } finally {
      await pool.end();
    }
  });

  it("blocks suspended, banned, and soft-deleted accounts and rolls back failed transactions cleanly", async () => {
    const created = await syncVerifiedUserToPostgres({
      firebaseUid: "fb_uid_lifecycle",
      email: "lifecycle@example.com",
      emailVerified: true,
      displayName: "Lifecycle User",
    });

    await userRepository.updateAccountStatus(created.user.id, "suspended", "Policy review");
    await expect(
      syncVerifiedUserToPostgres({
        firebaseUid: "fb_uid_lifecycle",
        email: "lifecycle@example.com",
        emailVerified: true,
      })
    ).rejects.toThrow(ForbiddenError);

    // Reactivate then soft delete -> must still be blocked
    await userRepository.updateAccountStatus(created.user.id, "active", null);
    await userRepository.softDeleteUser(created.user.id, "User requested deletion");
    await expect(
      syncVerifiedUserToPostgres({
        firebaseUid: "fb_uid_lifecycle",
        email: "lifecycle@example.com",
        emailVerified: true,
      })
    ).rejects.toThrow(ForbiddenError);

    // Transaction rollback test (withTransaction rolls back and sanitizes raw error)
    await expect(
      withTransaction(async (tx) => {
        await userRepository.createUser(
          {
            firebaseUid: "fb_uid_rollback",
            email: "rollback@example.com",
            displayName: "Rollback Test",
            emailVerified: false,
          },
          tx
        );
        throw new Error("Simulated downstream failure");
      })
    ).rejects.toThrow("Database operation failed.");

    const rolledBack = await userRepository.findByFirebaseUidIncludingDeleted("fb_uid_rollback");
    expect(rolledBack).toBeNull();
  });

  it("supports verified-only legacy user linking while preserving legacy membership tier", async () => {
    const { db, pool } = createDirectDatabaseClient(urls!.testUrl);
    let legacyId: string;
    try {
      const [inserted] = await db
        .insert(users)
        .values({
          firebaseUid: null,
          email: "legacy.member@example.com",
          displayName: "Legacy Member",
          role: "user",
          membershipTier: "premium",
          legacyMongoId: "65f999999999999999999999",
          legacyMigrated: true,
        })
        .returning();
      legacyId = inserted!.id;
    } finally {
      await pool.end();
    }

    // Unverified token must NOT link a legacy email account
    await expect(
      syncVerifiedUserToPostgres({
        firebaseUid: "fb_uid_legacy_new",
        email: "legacy.member@example.com",
        emailVerified: false,
      })
    ).rejects.toThrow(ForbiddenError);

    // Verified token links safely and preserves legacy membershipTier
    const linked = await syncVerifiedUserToPostgres({
      firebaseUid: "fb_uid_legacy_new",
      email: "legacy.member@example.com",
      emailVerified: true,
    });
    expect(linked.outcome).toBe("legacy_linked");
    expect(linked.user.id).toBe(legacyId);
    expect(linked.user.firebaseUid).toBe("fb_uid_legacy_new");
    expect(linked.user.membershipTier).toBe("premium");
  });

  it.skipIf(!emulatorHost)(
    "executes full Firebase Auth Emulator ID token -> HttpOnly session cookie -> PostgreSQL sync -> session revocation flow",
    async () => {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = emulatorHost;
      process.env.FIREBASE_ADMIN_PROJECT_ID =
        process.env.FIREBASE_ADMIN_PROJECT_ID ?? "demo-soulmate-v2";
      resetServerEnvCache();
      resetFirebaseAdminCacheForTests();

      const email = `emulator.${Date.now()}@example.com`;
      const password = "StrongPassword!123";

      // Create user via Firebase Auth Emulator REST endpoint (same endpoint Web SDK calls)
      const signUpResp = await fetch(
        `http://${emulatorHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
        }
      );
      expect(signUpResp.ok).toBe(true);
      const signUpData = (await signUpResp.json()) as { idToken: string; localId: string };
      expect(signUpData.idToken).toBeTruthy();

      // Establish server session (verifies ID token with Firebase Admin + syncs to PostgreSQL + mints session cookie)
      const sessionResult = await establishSessionFromIdToken({
        idToken: signUpData.idToken,
        fallbackDisplayName: "Emulator Member",
        auditContext: { requestId: "req-emu-1" },
      });

      expect(sessionResult.outcome).toBe("created");
      expect(sessionResult.user.firebaseUid).toBe(signUpData.localId);
      expect(sessionResult.user.role).toBe("user");

      // Verify minted session cookie succeeds with revocation check
      const decodedSession = await verifyFirebaseSessionCookie(sessionResult.sessionCookie, true);
      expect(decodedSession.uid).toBe(signUpData.localId);

      // Revoke all sessions -> cookie must now fail checkRevoked=true verification
      await revokeAllUserSessions(sessionResult.user, { requestId: "req-emu-revoke" });
      await expect(
        verifyFirebaseSessionCookie(sessionResult.sessionCookie, true)
      ).rejects.toThrow();

      // Clean up emulator user
      await getFirebaseAdminAuth().deleteUser(signUpData.localId);
    },
    30_000
  );
});
