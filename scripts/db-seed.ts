import { Types } from "mongoose";
import { loadCliEnvironment } from "./lib/load-env";
import { getServerEnv } from "@/config/env.server";
import { assertSeedableDatabaseTarget } from "@/lib/database/guard";
import { connectToDatabase, disconnectDatabase, isDatabaseConfigured } from "@/lib/database/mongoose";
import { buildCanonicalPairKey } from "@/lib/database/query-utils";
import { BiodataModel } from "@/server/models/biodata.model";
import { ConversationModel } from "@/server/models/conversation.model";
import { CounterModel } from "@/server/models/counter.model";
import { FavouriteModel } from "@/server/models/favourite.model";
import { InterestModel } from "@/server/models/interest.model";
import { MatchModel } from "@/server/models/match.model";
import { MessageModel } from "@/server/models/message.model";
import { NotificationModel } from "@/server/models/notification.model";
import { PartnerPreferenceModel } from "@/server/models/partner-preference.model";
import { SuccessStoryModel } from "@/server/models/success-story.model";
import { UserModel } from "@/server/models/user.model";

export interface SeedSummary {
  dbName: string;
  users: number;
  biodatas: number;
  partnerPreferences: number;
  favourites: number;
  interests: number;
  matches: number;
  conversations: number;
  messages: number;
  notifications: number;
  successStories: number;
}

const SEED_IDS = {
  userMale: new Types.ObjectId("66a000000000000000000001"),
  userFemale: new Types.ObjectId("66a000000000000000000002"),
  userAdmin: new Types.ObjectId("66a000000000000000000003"),
  biodataMale: new Types.ObjectId("66b000000000000000000001"),
  biodataFemale: new Types.ObjectId("66b000000000000000000002"),
  favourite: new Types.ObjectId("66c000000000000000000001"),
  interest: new Types.ObjectId("66d000000000000000000001"),
  match: new Types.ObjectId("66e000000000000000000001"),
  conversation: new Types.ObjectId("66f000000000000000000001"),
  message1: new Types.ObjectId("670000000000000000000001"),
  notification1: new Types.ObjectId("671000000000000000000001"),
  story1: new Types.ObjectId("672000000000000000000001"),
};

export async function seedDevelopmentDatabase(): Promise<SeedSummary> {
  const env = getServerEnv();
  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required to run database seed.");
  }

  const { resolvedDbName } = assertSeedableDatabaseTarget({
    uri: env.MONGODB_URI,
    dbName: env.MONGODB_DB_NAME,
    nodeEnv: env.NODE_ENV,
  });

  await connectToDatabase();

  await UserModel.updateOne(
    { _id: SEED_IDS.userMale },
    {
      $setOnInsert: {
        _id: SEED_IDS.userMale,
        firebaseUid: "seed-firebase-male-001",
        email: "demo.groom@soulmate.example.invalid",
        displayName: "Zayd Rahman (Demo)",
        role: "user",
        accountStatus: "active",
        emailVerified: true,
        verificationStatus: "verified",
        membershipTier: "premium",
        legacyMigrated: false,
      },
    },
    { upsert: true }
  );

  await UserModel.updateOne(
    { _id: SEED_IDS.userFemale },
    {
      $setOnInsert: {
        _id: SEED_IDS.userFemale,
        firebaseUid: "seed-firebase-female-002",
        email: "demo.bride@soulmate.example.invalid",
        displayName: "Maryam Karim (Demo)",
        role: "user",
        accountStatus: "active",
        emailVerified: true,
        verificationStatus: "verified",
        membershipTier: "free",
        legacyMigrated: false,
      },
    },
    { upsert: true }
  );

  await UserModel.updateOne(
    { _id: SEED_IDS.userAdmin },
    {
      $setOnInsert: {
        _id: SEED_IDS.userAdmin,
        firebaseUid: "seed-firebase-admin-003",
        email: "demo.admin@soulmate.example.invalid",
        displayName: "Portal Admin (Demo)",
        role: "admin",
        accountStatus: "active",
        emailVerified: true,
        verificationStatus: "verified",
        membershipTier: "gold",
        legacyMigrated: false,
      },
    },
    { upsert: true }
  );

  await BiodataModel.updateOne(
    { _id: SEED_IDS.biodataMale },
    {
      $setOnInsert: {
        _id: SEED_IDS.biodataMale,
        biodataId: 1001,
        userId: SEED_IDS.userMale,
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
        privateContact: {
          contactEmail: "demo.groom@soulmate.example.invalid",
          mobileNumber: "+8801700001001",
        },
        legacyMigrated: false,
      },
    },
    { upsert: true }
  );

  await BiodataModel.updateOne(
    { _id: SEED_IDS.biodataFemale },
    {
      $setOnInsert: {
        _id: SEED_IDS.biodataFemale,
        biodataId: 1002,
        userId: SEED_IDS.userFemale,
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
        privateContact: {
          contactEmail: "demo.bride@soulmate.example.invalid",
          mobileNumber: "+8801700001002",
        },
        legacyMigrated: false,
      },
    },
    { upsert: true }
  );

  await CounterModel.updateOne(
    { _id: "biodataId" },
    { $max: { seq: 1002 } },
    { upsert: true }
  );

  await PartnerPreferenceModel.updateOne(
    { userId: SEED_IDS.userMale },
    {
      $setOnInsert: {
        userId: SEED_IDS.userMale,
        preferredBiodataType: "female",
        ageMin: 24,
        ageMax: 30,
        preferredDivisions: ["Dhaka", "Chattogram"],
        preferredMaritalStatuses: ["single"],
      },
    },
    { upsert: true }
  );

  await FavouriteModel.updateOne(
    { _id: SEED_IDS.favourite },
    {
      $setOnInsert: {
        _id: SEED_IDS.favourite,
        userId: SEED_IDS.userMale,
        targetBiodataId: SEED_IDS.biodataFemale,
        targetUserId: SEED_IDS.userFemale,
      },
    },
    { upsert: true }
  );

  await InterestModel.updateOne(
    { _id: SEED_IDS.interest },
    {
      $setOnInsert: {
        _id: SEED_IDS.interest,
        senderUserId: SEED_IDS.userMale,
        receiverUserId: SEED_IDS.userFemale,
        senderBiodataId: SEED_IDS.biodataMale,
        receiverBiodataId: SEED_IDS.biodataFemale,
        message: "Synthetic demo interest request.",
        status: "accepted",
        respondedAt: new Date(),
      },
    },
    { upsert: true }
  );

  const pairKey = buildCanonicalPairKey(
    SEED_IDS.userMale.toString(),
    SEED_IDS.userFemale.toString()
  );

  await MatchModel.updateOne(
    { _id: SEED_IDS.match },
    {
      $setOnInsert: {
        _id: SEED_IDS.match,
        pairKey,
        userIds: [SEED_IDS.userMale, SEED_IDS.userFemale],
        interestId: SEED_IDS.interest,
        status: "active",
      },
    },
    { upsert: true }
  );

  await ConversationModel.updateOne(
    { _id: SEED_IDS.conversation },
    {
      $setOnInsert: {
        _id: SEED_IDS.conversation,
        pairKey,
        participants: [SEED_IDS.userMale, SEED_IDS.userFemale],
        matchId: SEED_IDS.match,
        type: "direct",
        status: "active",
        lastMessagePreview: "Assalamu Alaikum! Pleased to connect (synthetic demo).",
        lastMessageSenderId: SEED_IDS.userMale,
      },
    },
    { upsert: true }
  );

  await MessageModel.updateOne(
    { _id: SEED_IDS.message1 },
    {
      $setOnInsert: {
        _id: SEED_IDS.message1,
        conversationId: SEED_IDS.conversation,
        senderUserId: SEED_IDS.userMale,
        content: "Assalamu Alaikum! Pleased to connect (synthetic demo).",
        messageType: "text",
        idempotencyKey: "seed-demo-message-001",
      },
    },
    { upsert: true }
  );

  await NotificationModel.updateOne(
    { _id: SEED_IDS.notification1 },
    {
      $setOnInsert: {
        _id: SEED_IDS.notification1,
        recipientUserId: SEED_IDS.userMale,
        actorUserId: SEED_IDS.userFemale,
        type: "match_created",
        title: "New Mutual Match (Demo)",
        body: "You matched with Maryam Karim (Demo).",
        resourceType: "Match",
        resourceId: SEED_IDS.match.toString(),
        isRead: false,
      },
    },
    { upsert: true }
  );

  await SuccessStoryModel.updateOne(
    { _id: SEED_IDS.story1 },
    {
      $setOnInsert: {
        _id: SEED_IDS.story1,
        submittedByUserId: SEED_IDS.userMale,
        selfBiodataId: "1001",
        partnerBiodataId: "1002",
        coupleImageUrl: "https://example.invalid/demo/couple.jpg",
        review: "Synthetic demo success story for development UI testing.",
        marriageDate: new Date("2026-05-01T00:00:00.000Z"),
        rating: 5,
        moderationStatus: "approved",
        isFeatured: true,
        legacyMigrated: false,
      },
    },
    { upsert: true }
  );

  return {
    dbName: resolvedDbName,
    users: await UserModel.countDocuments({}),
    biodatas: await BiodataModel.countDocuments({}),
    partnerPreferences: await PartnerPreferenceModel.countDocuments({}),
    favourites: await FavouriteModel.countDocuments({}),
    interests: await InterestModel.countDocuments({}),
    matches: await MatchModel.countDocuments({}),
    conversations: await ConversationModel.countDocuments({}),
    messages: await MessageModel.countDocuments({}),
    notifications: await NotificationModel.countDocuments({}),
    successStories: await SuccessStoryModel.countDocuments({}),
  };
}

async function main(): Promise<void> {
  loadCliEnvironment();

  if (!isDatabaseConfigured()) {
    process.stderr.write("Error: MONGODB_URI is not configured in .env.local.\n");
    process.exitCode = 1;
    return;
  }

  try {
    const summary = await seedDevelopmentDatabase();
    process.stdout.write(JSON.stringify({ status: "seeded", summary }, null, 2) + "\n");
  } finally {
    await disconnectDatabase();
  }
}

const isDirectExecution = process.argv[1]?.endsWith("db-seed.ts");
if (isDirectExecution) {
  void main();
}
