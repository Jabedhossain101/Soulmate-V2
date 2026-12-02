import { count, sql } from "drizzle-orm";
import { loadCliEnvironment } from "./lib/load-env";
import { createDirectDatabaseClient, type AppDatabase } from "@/lib/database/client";
import { getDatabaseRuntimeConfig } from "@/lib/database/config";
import { assertConnectedDatabaseIdentity, validateDatabaseTarget } from "@/lib/database/guard";
import { buildCanonicalPair } from "@/lib/database/query-utils";
import { withTransaction } from "@/lib/database/transactions";
import {
  biodataPrivateContacts,
  biodatas,
  conversationParticipants,
  conversations,
  favourites,
  interests,
  matches,
  messages,
  notifications,
  partnerPreferences,
  successStories,
  users,
} from "@/server/db/schema";

export interface SeedSummary {
  dbName: string;
  users: number;
  biodatas: number;
  privateContacts: number;
  partnerPreferences: number;
  favourites: number;
  interests: number;
  matches: number;
  conversations: number;
  messages: number;
  notifications: number;
  successStories: number;
}

const SEED_UUIDS = {
  userMale: "11111111-1111-4111-8111-111111111101",
  userFemale: "11111111-1111-4111-8111-111111111102",
  userAdmin: "11111111-1111-4111-8111-111111111103",
  biodataMale: "22222222-2222-4222-8222-222222222201",
  biodataFemale: "22222222-2222-4222-8222-222222222202",
  preferenceMale: "33333333-3333-4333-8333-333333333301",
  favourite: "44444444-4444-4444-8444-444444444401",
  interest: "55555555-5555-4555-8555-555555555501",
  match: "66666666-6666-4666-8666-666666666601",
  conversation: "77777777-7777-4777-8777-777777777701",
  message1: "88888888-8888-4888-8888-888888888801",
  notification1: "99999999-9999-4999-8999-999999999901",
  story1: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01",
} as const;

export async function seedDevelopmentDatabase(
  db: AppDatabase,
  expectedDbName: string
): Promise<SeedSummary> {
  const identity = await db.execute<{ db_name: string }>(sql`SELECT current_database() AS db_name`);
  const actualDb = identity.rows[0]?.db_name ?? "";
  assertConnectedDatabaseIdentity(actualDb, expectedDbName);

  const canonical = buildCanonicalPair(SEED_UUIDS.userMale, SEED_UUIDS.userFemale);

  await withTransaction(
    async (tx) => {
      await tx
        .insert(users)
        .values([
          {
            id: SEED_UUIDS.userMale,
            firebaseUid: "seed-firebase-male-001",
            email: "demo.groom@soulmate.example.invalid",
            displayName: "Zayd Rahman (Demo)",
            role: "user",
            accountStatus: "active",
            emailVerified: true,
            verificationStatus: "verified",
            membershipTier: "premium",
          },
          {
            id: SEED_UUIDS.userFemale,
            firebaseUid: "seed-firebase-female-002",
            email: "demo.bride@soulmate.example.invalid",
            displayName: "Maryam Karim (Demo)",
            role: "user",
            accountStatus: "active",
            emailVerified: true,
            verificationStatus: "verified",
            membershipTier: "free",
          },
          {
            id: SEED_UUIDS.userAdmin,
            firebaseUid: "seed-firebase-admin-003",
            email: "demo.admin@soulmate.example.invalid",
            displayName: "Portal Admin (Demo)",
            role: "admin",
            accountStatus: "active",
            emailVerified: true,
            verificationStatus: "verified",
            membershipTier: "gold",
          },
        ])
        .onConflictDoNothing();

      await tx
        .insert(biodatas)
        .values([
          {
            id: SEED_UUIDS.biodataMale,
            biodataId: 1001,
            userId: SEED_UUIDS.userMale,
            biodataType: "male",
            fullName: "Zayd Rahman (Demo)",
            dob: new Date("1995-03-15T00:00:00.000Z"),
            age: 31,
            heightCm: 175,
            heightDisplay: "5'9\"",
            weightKg: 72,
            weightDisplay: "72kg",
            maritalStatus: "single",
            religion: "Islam",
            sect: "Sunni",
            practiceLevel: "practicing",
            educationLevel: "MSc in Computer Engineering",
            occupation: "Principal Engineer",
            permanentDivision: "Dhaka",
            presentDivision: "Dhaka",
            expectedPartnerAgeMin: 24,
            expectedPartnerAgeMax: 30,
            privacySetting: "public",
            publicationStatus: "published",
            verificationStatus: "verified",
            isPremium: true,
            completionScore: 95,
          },
          {
            id: SEED_UUIDS.biodataFemale,
            biodataId: 1002,
            userId: SEED_UUIDS.userFemale,
            biodataType: "female",
            fullName: "Maryam Karim (Demo)",
            dob: new Date("1998-07-22T00:00:00.000Z"),
            age: 28,
            heightCm: 163,
            heightDisplay: "5'4\"",
            weightKg: 56,
            weightDisplay: "56kg",
            maritalStatus: "single",
            religion: "Islam",
            sect: "Sunni",
            practiceLevel: "practicing",
            educationLevel: "MBBS",
            occupation: "Resident Physician",
            permanentDivision: "Chattogram",
            presentDivision: "Dhaka",
            expectedPartnerAgeMin: 27,
            expectedPartnerAgeMax: 34,
            privacySetting: "blurred",
            publicationStatus: "published",
            verificationStatus: "verified",
            isPremium: false,
            completionScore: 92,
          },
        ])
        .onConflictDoNothing();

      await tx.execute(
        sql`SELECT setval(pg_get_serial_sequence('biodatas', 'biodata_id'), GREATEST((SELECT COALESCE(MAX(biodata_id), 1) FROM biodatas), 1002), true)`
      );

      await tx
        .insert(biodataPrivateContacts)
        .values([
          {
            biodataId: SEED_UUIDS.biodataMale,
            contactEmail: "demo.groom@soulmate.example.invalid",
            mobileNumber: "+8801700001001",
          },
          {
            biodataId: SEED_UUIDS.biodataFemale,
            contactEmail: "demo.bride@soulmate.example.invalid",
            mobileNumber: "+8801700001002",
          },
        ])
        .onConflictDoNothing();

      await tx
        .insert(partnerPreferences)
        .values({
          id: SEED_UUIDS.preferenceMale,
          userId: SEED_UUIDS.userMale,
          preferredBiodataType: "female",
          ageMin: 24,
          ageMax: 30,
          preferredDivisions: ["Dhaka", "Chattogram"],
          preferredMaritalStatuses: ["single"],
        })
        .onConflictDoNothing();

      await tx
        .insert(favourites)
        .values({
          id: SEED_UUIDS.favourite,
          userId: SEED_UUIDS.userMale,
          targetBiodataId: SEED_UUIDS.biodataFemale,
          targetUserId: SEED_UUIDS.userFemale,
        })
        .onConflictDoNothing();

      await tx
        .insert(interests)
        .values({
          id: SEED_UUIDS.interest,
          senderUserId: SEED_UUIDS.userMale,
          receiverUserId: SEED_UUIDS.userFemale,
          senderBiodataId: SEED_UUIDS.biodataMale,
          receiverBiodataId: SEED_UUIDS.biodataFemale,
          message: "Synthetic demo interest request.",
          status: "accepted",
          respondedAt: new Date("2026-05-01T10:00:00.000Z"),
        })
        .onConflictDoNothing();

      await tx
        .insert(matches)
        .values({
          id: SEED_UUIDS.match,
          pairKey: canonical.pairKey,
          userAId: canonical.userAId,
          userBId: canonical.userBId,
          interestId: SEED_UUIDS.interest,
          status: "active",
        })
        .onConflictDoNothing();

      await tx
        .insert(conversations)
        .values({
          id: SEED_UUIDS.conversation,
          pairKey: canonical.pairKey,
          matchId: SEED_UUIDS.match,
          type: "direct",
          status: "active",
          lastMessageId: SEED_UUIDS.message1,
          lastMessagePreview: "Assalamu Alaikum! Pleased to connect (synthetic demo).",
          lastMessageSenderId: SEED_UUIDS.userMale,
        })
        .onConflictDoNothing();

      await tx
        .insert(conversationParticipants)
        .values([
          { conversationId: SEED_UUIDS.conversation, userId: canonical.userAId },
          { conversationId: SEED_UUIDS.conversation, userId: canonical.userBId },
        ])
        .onConflictDoNothing();

      await tx
        .insert(messages)
        .values({
          id: SEED_UUIDS.message1,
          conversationId: SEED_UUIDS.conversation,
          senderUserId: SEED_UUIDS.userMale,
          content: "Assalamu Alaikum! Pleased to connect (synthetic demo).",
          messageType: "text",
          idempotencyKey: "seed-demo-message-001",
        })
        .onConflictDoNothing();

      await tx
        .insert(notifications)
        .values({
          id: SEED_UUIDS.notification1,
          recipientUserId: SEED_UUIDS.userMale,
          actorUserId: SEED_UUIDS.userFemale,
          type: "match_created",
          title: "New Mutual Match (Demo)",
          body: "You matched with Maryam Karim (Demo).",
          resourceType: "match",
          resourceId: SEED_UUIDS.match,
          isRead: false,
        })
        .onConflictDoNothing();

      await tx
        .insert(successStories)
        .values({
          id: SEED_UUIDS.story1,
          submittedByUserId: SEED_UUIDS.userMale,
          selfBiodataId: "1001",
          partnerBiodataId: "1002",
          coupleImageUrl: "https://example.invalid/demo/couple.jpg",
          review: "Synthetic demo success story for development UI testing.",
          marriageDate: new Date("2026-05-01T00:00:00.000Z"),
          rating: 5,
          moderationStatus: "approved",
          isFeatured: true,
        })
        .onConflictDoNothing();
    },
    { db }
  );

  const [
    uCount,
    bCount,
    pcCount,
    ppCount,
    fCount,
    iCount,
    mCount,
    cCount,
    msgCount,
    nCount,
    sCount,
  ] = await Promise.all([
    db.select({ total: count() }).from(users),
    db.select({ total: count() }).from(biodatas),
    db.select({ total: count() }).from(biodataPrivateContacts),
    db.select({ total: count() }).from(partnerPreferences),
    db.select({ total: count() }).from(favourites),
    db.select({ total: count() }).from(interests),
    db.select({ total: count() }).from(matches),
    db.select({ total: count() }).from(conversations),
    db.select({ total: count() }).from(messages),
    db.select({ total: count() }).from(notifications),
    db.select({ total: count() }).from(successStories),
  ]);

  return {
    dbName: actualDb,
    users: uCount[0]?.total ?? 0,
    biodatas: bCount[0]?.total ?? 0,
    privateContacts: pcCount[0]?.total ?? 0,
    partnerPreferences: ppCount[0]?.total ?? 0,
    favourites: fCount[0]?.total ?? 0,
    interests: iCount[0]?.total ?? 0,
    matches: mCount[0]?.total ?? 0,
    conversations: cCount[0]?.total ?? 0,
    messages: msgCount[0]?.total ?? 0,
    notifications: nCount[0]?.total ?? 0,
    successStories: sCount[0]?.total ?? 0,
  };
}

async function main(): Promise<void> {
  loadCliEnvironment();
  const cfg = getDatabaseRuntimeConfig();
  const targetUrl = cfg.directUrl;

  if (!targetUrl) {
    process.stderr.write("Error: DATABASE_URL_UNPOOLED (or DATABASE_URL) is not configured.\n");
    process.exitCode = 1;
    return;
  }

  const { resolvedDbName } = validateDatabaseTarget({
    url: targetUrl,
    databaseEnv: cfg.databaseEnv,
    operation: "seed",
  });

  const { pool, db } = createDirectDatabaseClient(targetUrl);
  try {
    const summary = await seedDevelopmentDatabase(db, resolvedDbName);
    process.stdout.write(JSON.stringify({ status: "seeded", summary }, null, 2) + "\n");
  } finally {
    await pool.end();
  }
}

const isDirectExecution = process.argv[1]?.endsWith("db-seed.ts");
if (isDirectExecution) {
  void main();
}
