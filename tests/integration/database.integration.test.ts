import path from "node:path";
import { count, eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDirectDatabaseClient, type AppDatabase } from "@/lib/database/client";
import { assertConnectedDatabaseIdentity, validateDatabaseTarget } from "@/lib/database/guard";
import { withTransaction } from "@/lib/database/transactions";
import {
  biodatas,
  blocks,
  favourites,
  legacyIdMappings,
  matches,
  messages,
  payments,
  users,
} from "@/server/db/schema";
import { biodataRepository } from "@/server/repositories/biodata.repository";
import { communicationRepository } from "@/server/repositories/communication.repository";
import { relationshipRepository } from "@/server/repositories/relationship.repository";
import { userRepository } from "@/server/repositories/user.repository";
import { toAuthorizedBiodataDto, toPublicBiodataDto } from "@/server/services/biodata-serializer";
import { loadCliEnvironment } from "../../scripts/lib/load-env";
import { seedDevelopmentDatabase } from "../../scripts/db-seed";
import { SYNTHETIC_LEGACY_FIXTURES } from "../../scripts/migrations/fixtures";
import { runLegacyImportToPostgres } from "../../scripts/migrations/runner";

const ISOLATED_TEST_DB = "soulmate_v2_test";

function resolveTestDatabaseUrl(): { adminUrl: string; testUrl: string } | null {
  loadCliEnvironment();
  const explicitTestUrl = process.env.TEST_DATABASE_URL?.trim();
  const baseUnpooled = (process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL)?.trim();
  if (!baseUnpooled && !explicitTestUrl) return null;

  if (explicitTestUrl) {
    return {
      adminUrl: baseUnpooled ?? explicitTestUrl,
      testUrl: explicitTestUrl,
    };
  }

  const parsed = new URL(baseUnpooled!);
  parsed.pathname = `/${ISOLATED_TEST_DB}`;
  return {
    adminUrl: baseUnpooled!,
    testUrl: parsed.toString(),
  };
}

let testPool: { end: () => Promise<void> } | null = null;
let testDb: AppDatabase | null = null;
let resolvedTestUrl = "";

describe("PostgreSQL (Neon + Drizzle) real integration tests", () => {
  beforeAll(async () => {
    const urls = resolveTestDatabaseUrl();
    if (!urls) {
      throw new Error(
        "No PostgreSQL URL configured in .env.local (DATABASE_URL_UNPOOLED or TEST_DATABASE_URL)."
      );
    }

    const { resolvedDbName } = validateDatabaseTarget({
      url: urls.testUrl,
      databaseEnv: "test",
      operation: "destructive_test",
    });

    // Ensure isolated test database exists (never running destructive ops on dev `neondb`)
    const adminClient = createDirectDatabaseClient(urls.adminUrl);
    try {
      const exists = await adminClient.db.execute<{ datname: string }>(
        sql`SELECT datname FROM pg_database WHERE datname = ${resolvedDbName}`
      );
      if (exists.rows.length === 0) {
        await adminClient.pool.query(`CREATE DATABASE "${resolvedDbName}"`);
      }
    } finally {
      await adminClient.pool.end();
    }

    resolvedTestUrl = urls.testUrl;
    const direct = createDirectDatabaseClient(resolvedTestUrl);
    testPool = direct.pool;
    testDb = direct.db;

    const dbCheck = await testDb.execute<{ db_name: string }>(
      sql`SELECT current_database() AS db_name`
    );
    assertConnectedDatabaseIdentity(dbCheck.rows[0]?.db_name ?? "", resolvedDbName);

    await migrate(testDb, {
      migrationsFolder: path.resolve(process.cwd(), "drizzle"),
    });
  });

  afterAll(async () => {
    if (testPool) {
      await testPool.end();
    }
  });

  beforeEach(async () => {
    if (!testDb) return;
    await testDb.execute(
      sql`TRUNCATE TABLE
        legacy_id_mappings,
        audit_logs,
        success_stories,
        premium_requests,
        notifications,
        message_deletions,
        messages,
        conversation_participants,
        conversations,
        profile_views,
        blocks,
        contact_requests,
        matches,
        interests,
        favourites,
        partner_preferences,
        biodata_private_contacts,
        biodatas,
        payments,
        users
      RESTART IDENTITY CASCADE`
    );
  });

  it("enforces unique email/UID, FK constraints, CHECK constraints, partial unique indexes, and concurrent match uniqueness", async () => {
    const db = testDb!;

    const u1 = await userRepository.createUser(
      {
        firebaseUid: "pg-uid-1",
        email: "UserOne@Example.invalid",
        displayName: "User One",
        emailVerified: true,
      },
      db
    );
    const u2 = await userRepository.createUser(
      {
        firebaseUid: "pg-uid-2",
        email: "UserTwo@Example.invalid",
        displayName: "User Two",
        emailVerified: true,
      },
      db
    );

    // Case-insensitive unique email enforcement (23505)
    await expect(
      userRepository.createUser(
        {
          firebaseUid: "pg-uid-other",
          email: "USERONE@EXAMPLE.INVALID",
          displayName: "Duplicate Email",
          emailVerified: false,
        },
        db
      )
    ).rejects.toThrow("Duplicate value violates unique constraint");

    // Foreign key enforcement (23503) on invalid userId
    await expect(
      db.insert(blocks).values({
        blockerUserId: u1.id,
        blockedUserId: "99999999-9999-4999-8999-999999999999",
      })
    ).rejects.toThrow();

    // Self-block rejected by PostgreSQL CHECK constraint (23514)
    await expect(relationshipRepository.blockUser(u1.id, u1.id, "self", db)).rejects.toThrow(
      "check constraint"
    );

    // Create two biodatas with PostgreSQL identity sequence
    const { biodata: b1 } = await biodataRepository.createBiodata(
      u1.id,
      {
        biodataType: "male",
        fullName: "User One",
        dob: new Date("1994-01-15T00:00:00.000Z"),
        maritalStatus: "single",
        educationLevel: "BSc",
        occupation: "Engineer",
        fathersName: "Father One",
        mothersName: "Mother One",
        permanentDivision: "Dhaka",
        presentDivision: "Dhaka",
        expectedPartnerAgeMin: 22,
        expectedPartnerAgeMax: 30,
        privacySetting: "public",
        publicationStatus: "published",
        privateContact: {
          contactEmail: "userone@example.invalid",
          mobileNumber: "+8801711111111",
        },
      },
      db
    );

    const { biodata: b2 } = await biodataRepository.createBiodata(
      u2.id,
      {
        biodataType: "female",
        fullName: "User Two",
        dob: new Date("1997-06-20T00:00:00.000Z"),
        maritalStatus: "single",
        educationLevel: "MBBS",
        occupation: "Doctor",
        fathersName: "Father Two",
        mothersName: "Mother Two",
        permanentDivision: "Sylhet",
        presentDivision: "Dhaka",
        expectedPartnerAgeMin: 25,
        expectedPartnerAgeMax: 35,
        privacySetting: "blurred",
        publicationStatus: "published",
        privateContact: {
          contactEmail: "usertwo@example.invalid",
          mobileNumber: "+8801722222222",
        },
      },
      db
    );

    expect(b1.biodataId).toBe(1);
    expect(b2.biodataId).toBe(2);

    // Self-favourite & duplicate favourite rejected
    await expect(
      relationshipRepository.addFavourite(
        { userId: u1.id, targetBiodataId: b1.id, targetUserId: u1.id },
        db
      )
    ).rejects.toThrow("check constraint");

    await relationshipRepository.addFavourite(
      { userId: u1.id, targetBiodataId: b2.id, targetUserId: u2.id },
      db
    );
    await expect(
      relationshipRepository.addFavourite(
        { userId: u1.id, targetBiodataId: b2.id, targetUserId: u2.id },
        db
      )
    ).rejects.toThrow("Duplicate value violates unique constraint");

    // Partial unique index on pending interests + allowing re-send after declined
    const interest = await relationshipRepository.createInterest(
      {
        senderUserId: u1.id,
        receiverUserId: u2.id,
        senderBiodataId: b1.id,
        receiverBiodataId: b2.id,
      },
      db
    );
    await expect(
      relationshipRepository.createInterest(
        {
          senderUserId: u1.id,
          receiverUserId: u2.id,
          senderBiodataId: b1.id,
          receiverBiodataId: b2.id,
        },
        db
      )
    ).rejects.toThrow("Duplicate value violates unique constraint");

    await relationshipRepository.transitionInterestStatus(
      { interestId: interest.id, nextStatus: "declined" },
      db
    );

    const resent = await relationshipRepository.createInterest(
      {
        senderUserId: u1.id,
        receiverUserId: u2.id,
        senderBiodataId: b1.id,
        receiverBiodataId: b2.id,
      },
      db
    );
    await relationshipRepository.transitionInterestStatus(
      { interestId: resent.id, nextStatus: "accepted" },
      db
    );

    // Concurrent canonical match creation produces exactly 1 match row
    const [m1, m2] = await Promise.all([
      relationshipRepository.createOrGetMutualMatch(
        { userAId: u2.id, userBId: u1.id, interestId: resent.id },
        db
      ),
      relationshipRepository.createOrGetMutualMatch(
        { userAId: u1.id, userBId: u2.id, interestId: resent.id },
        db
      ),
    ]);
    expect(m1.id).toBe(m2.id);
    const [matchCount] = await db.select({ total: count() }).from(matches);
    expect(matchCount?.total).toBe(1);

    // Negative payment amount rejected by CHECK constraint
    await expect(
      db.insert(payments).values({
        userId: u1.id,
        purpose: "contact_request",
        provider: "stripe",
        amountMinor: -100,
        currency: "USD",
        status: "pending",
      })
    ).rejects.toThrow();

    // Conversation + composite cursor pagination + message idempotency
    const conv = await communicationRepository.getOrCreateDirectConversation(
      { userAId: u1.id, userBId: u2.id, matchId: m1.id },
      db
    );
    const msg1 = await communicationRepository.createMessageIdempotent(
      {
        conversationId: conv.id,
        senderUserId: u1.id,
        content: "First PG message",
        idempotencyKey: "pg-idem-001",
      },
      db
    );
    const msg1Dup = await communicationRepository.createMessageIdempotent(
      {
        conversationId: conv.id,
        senderUserId: u1.id,
        content: "First PG message",
        idempotencyKey: "pg-idem-001",
      },
      db
    );
    expect(msg1.id).toBe(msg1Dup.id);

    await communicationRepository.createMessageIdempotent(
      {
        conversationId: conv.id,
        senderUserId: u2.id,
        content: "Second PG message",
        idempotencyKey: "pg-idem-002",
      },
      db
    );
    await communicationRepository.createMessageIdempotent(
      {
        conversationId: conv.id,
        senderUserId: u1.id,
        content: "Third PG message",
        idempotencyKey: "pg-idem-003",
      },
      db
    );

    const page1 = await communicationRepository.listMessagesCursor(
      { conversationId: conv.id, limit: 2 },
      db
    );
    expect(page1.items).toHaveLength(2);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).toBeTruthy();

    const page2 = await communicationRepository.listMessagesCursor(
      { conversationId: conv.id, cursor: page1.nextCursor ?? undefined, limit: 2 },
      db
    );
    expect(page2.items).toHaveLength(1);
    expect(page2.hasMore).toBe(false);
    const [msgTotal] = await db.select({ total: count() }).from(messages);
    expect(msgTotal?.total).toBe(3);
  });

  it("rolls back interactive transactions cleanly on failure", async () => {
    const db = testDb!;
    await expect(
      withTransaction(
        async (tx) => {
          await tx.insert(users).values({
            firebaseUid: "rollback-uid",
            email: "rollback@example.invalid",
            displayName: "Should Rollback",
          });
          throw new Error("Simulated failure mid-transaction");
        },
        { db }
      )
    ).rejects.toThrow();

    const found = await db
      .select()
      .from(users)
      .where(eq(users.email, "rollback@example.invalid"));
    expect(found).toHaveLength(0);
  });

  it("isolates private contacts into biodata_private_contacts and enforces serializer privacy", async () => {
    const db = testDb!;
    const owner = await userRepository.createUser(
      {
        firebaseUid: "priv-uid-1",
        email: "owner@example.invalid",
        displayName: "Owner",
        emailVerified: true,
      },
      db
    );

    const { biodata } = await biodataRepository.createBiodata(
      owner.id,
      {
        biodataType: "female",
        fullName: "Owner Bio",
        dob: new Date("1997-01-01T00:00:00.000Z"),
        maritalStatus: "single",
        educationLevel: "BBA",
        occupation: "Analyst",
        fathersName: "Father",
        mothersName: "Mother",
        permanentDivision: "Dhaka",
        presentDivision: "Dhaka",
        expectedPartnerAgeMin: 25,
        expectedPartnerAgeMax: 32,
        privacySetting: "blurred",
        publicationStatus: "published",
        profileImageUrl: "https://example.invalid/photo.jpg",
        privateContact: {
          contactEmail: "secret.contact@example.invalid",
          mobileNumber: "+8801999999999",
        },
      },
      db
    );

    // Public query returns ONLY biodatas row (no privateContact property exists)
    const publicRow = await biodataRepository.findByIdPublic(biodata.id, db);
    expect(publicRow).not.toBeNull();
    expect("mobileNumber" in (publicRow as Record<string, unknown>)).toBe(false);

    const publicDto = toPublicBiodataDto(publicRow!, {
      viewerUserId: null,
      viewerRole: null,
      viewerMembershipTier: "free",
      isBlockedBetween: false,
      isMatchedOrAcceptedConnection: false,
      hasApprovedContactRequest: false,
    });
    expect(publicDto.profileImageUrl).toBeNull();
    expect(publicDto.isPhotoBlurred).toBe(true);

    // Authorized vs unauthorized full DTO
    const joined = await biodataRepository.findByIdWithPrivateContact(biodata.id, db);
    const denied = toAuthorizedBiodataDto(joined!.biodata, joined!.privateContact, {
      viewerUserId: "33333333-3333-4333-8333-333333333399",
      viewerRole: "user",
      viewerMembershipTier: "free",
      isBlockedBetween: false,
      isMatchedOrAcceptedConnection: false,
      hasApprovedContactRequest: false,
    });
    expect(denied.contactUnlocked).toBe(false);
    expect(denied.privateContact).toBeNull();

    const allowed = toAuthorizedBiodataDto(joined!.biodata, joined!.privateContact, {
      viewerUserId: "33333333-3333-4333-8333-333333333399",
      viewerRole: "user",
      viewerMembershipTier: "premium",
      isBlockedBetween: false,
      isMatchedOrAcceptedConnection: false,
      hasApprovedContactRequest: false,
    });
    expect(allowed.contactUnlocked).toBe(true);
    expect(allowed.privateContact?.mobileNumber).toBe("+8801999999999");

    // Directory search safely escapes SQL LIKE wildcards
    const dir = await biodataRepository.findPublicDirectory(
      {
        page: 1,
        limit: 10,
        division: "Dhaka",
        search: "Owner%",
        sortBy: "createdAt",
        sortOrder: "desc",
      },
      { executor: db }
    );
    expect(dir.items).toHaveLength(0);
  });

  it("runs PostgreSQL seed idempotently and executes legacy MongoDB-to-PostgreSQL import idempotently", async () => {
    const db = testDb!;

    const seed1 = await seedDevelopmentDatabase(db, ISOLATED_TEST_DB);
    const seed2 = await seedDevelopmentDatabase(db, ISOLATED_TEST_DB);
    expect(seed1.users).toBe(3);
    expect(seed1.biodatas).toBe(2);
    expect(seed2).toEqual(seed1);

    // Clear before legacy import verification
    await db.execute(
      sql`TRUNCATE TABLE legacy_id_mappings, success_stories, premium_requests, contact_requests, favourites, biodata_private_contacts, biodatas, users RESTART IDENTITY CASCADE`
    );

    const dry = await runLegacyImportToPostgres({
      dryRun: true,
      dataset: SYNTHETIC_LEGACY_FIXTURES,
      sourceMode: "fixtures",
    });
    expect(dry.mode).toBe("dry-run");
    expect((await db.select({ total: count() }).from(users))[0]?.total).toBe(0);

    const exec1 = await runLegacyImportToPostgres({
      dryRun: false,
      allowExecute: true,
      dataset: SYNTHETIC_LEGACY_FIXTURES,
      sourceMode: "fixtures",
      dbOverride: db,
    });
    expect(exec1.mode).toBe("execute");
    expect(exec1.collections.users.insertedOrUpdated).toBe(2);
    expect(exec1.collections.biodatas.insertedOrUpdated).toBe(2);

    // Run a second time to verify full idempotency
    await runLegacyImportToPostgres({
      dryRun: false,
      allowExecute: true,
      dataset: SYNTHETIC_LEGACY_FIXTURES,
      sourceMode: "fixtures",
      dbOverride: db,
    });
    expect((await db.select({ total: count() }).from(users))[0]?.total).toBe(2);
    expect((await db.select({ total: count() }).from(biodatas))[0]?.total).toBe(2);
    expect((await db.select({ total: count() }).from(favourites))[0]?.total).toBe(1);
    expect((await db.select({ total: count() }).from(legacyIdMappings))[0]?.total).toBe(8);
  });
});
