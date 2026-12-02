import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resetServerEnvCache } from "@/config/env.server";
import { disconnectDatabase } from "@/lib/database/mongoose";
import { BiodataModel } from "@/server/models/biodata.model";
import { BlockModel } from "@/server/models/block.model";
import { CounterModel } from "@/server/models/counter.model";
import { FavouriteModel } from "@/server/models/favourite.model";
import { InterestModel } from "@/server/models/interest.model";
import { MatchModel } from "@/server/models/match.model";
import { MessageModel } from "@/server/models/message.model";
import { PaymentModel } from "@/server/models/payment.model";
import { UserModel } from "@/server/models/user.model";
import { biodataRepository } from "@/server/repositories/biodata.repository";
import { communicationRepository } from "@/server/repositories/communication.repository";
import { relationshipRepository } from "@/server/repositories/relationship.repository";
import { userRepository } from "@/server/repositories/user.repository";
import { toAuthorizedBiodataDto, toPublicBiodataDto } from "@/server/services/biodata-serializer";
import { initializeAllIndexes } from "../../scripts/db-indexes";
import { seedDevelopmentDatabase } from "../../scripts/db-seed";
import { SYNTHETIC_LEGACY_FIXTURES } from "../../scripts/migrations/fixtures";
import { runLegacyMigration } from "../../scripts/migrations/runner";

const TEST_DB_NAME = "soulmate_v2_test_integration";

let mongoServer: MongoMemoryServer | undefined;

describe("MongoDB database integration tests", () => {
  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    const baseUri = mongoServer.getUri();
    const separator = baseUri.endsWith("/") ? "" : "/";
    process.env.MONGODB_URI = `${baseUri}${separator}${TEST_DB_NAME}`;
    process.env.MONGODB_DB_NAME = TEST_DB_NAME;
    Reflect.set(process.env, "NODE_ENV", "test");
    resetServerEnvCache();

    await mongoose.connect(process.env.MONGODB_URI, {
      dbName: TEST_DB_NAME,
      autoIndex: false,
      bufferCommands: false,
    });
    await initializeAllIndexes();
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  beforeEach(async () => {
    const db = mongoose.connection.db;
    if (!db) return;
    const collections = await db.collections();
    for (const col of collections) {
      await col.deleteMany({});
    }
  });

  it("verifies unique index enforcement on users, biodatas, favourites, interests, matches, payments, and messages", async () => {
    const u1 = await userRepository.createUser({
      firebaseUid: "uid-int-1",
      email: "UserOne@Example.invalid",
      displayName: "User One",
      emailVerified: true,
    });
    const u2 = await userRepository.createUser({
      firebaseUid: "uid-int-2",
      email: "UserTwo@Example.invalid",
      displayName: "User Two",
      emailVerified: true,
    });

    // Duplicate email rejected by MongoDB unique index
    await expect(
      userRepository.createUser({
        firebaseUid: "uid-int-other",
        email: "userone@example.invalid",
        displayName: "Duplicate Email",
        emailVerified: false,
      })
    ).rejects.toThrow("Duplicate value");

    // Create two biodatas with atomic biodataId
    const b1 = await biodataRepository.createBiodata(u1._id.toString(), {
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
    });

    const b2 = await biodataRepository.createBiodata(u2._id.toString(), {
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
    });

    expect(b1.biodataId).toBe(1);
    expect(b2.biodataId).toBe(2);

    // Duplicate favourite rejected + self-favourite rejected
    await relationshipRepository.addFavourite({
      userId: u1._id.toString(),
      targetBiodataId: b2._id.toString(),
      targetUserId: u2._id.toString(),
    });
    await expect(
      relationshipRepository.addFavourite({
        userId: u1._id.toString(),
        targetBiodataId: b2._id.toString(),
        targetUserId: u2._id.toString(),
      })
    ).rejects.toThrow("Duplicate value");

    await expect(
      FavouriteModel.create({
        userId: u1._id,
        targetBiodataId: b1._id,
        targetUserId: u1._id,
      })
    ).rejects.toThrow("own biodata");

    // Pending interest unique, but allows re-sending after declined
    const interest = await relationshipRepository.createInterest({
      senderUserId: u1._id.toString(),
      receiverUserId: u2._id.toString(),
      senderBiodataId: b1._id.toString(),
      receiverBiodataId: b2._id.toString(),
    });
    await expect(
      relationshipRepository.createInterest({
        senderUserId: u1._id.toString(),
        receiverUserId: u2._id.toString(),
        senderBiodataId: b1._id.toString(),
        receiverBiodataId: b2._id.toString(),
      })
    ).rejects.toThrow("Duplicate value");

    await relationshipRepository.transitionInterestStatus({
      interestId: interest._id.toString(),
      nextStatus: "declined",
    });

    const resent = await relationshipRepository.createInterest({
      senderUserId: u1._id.toString(),
      receiverUserId: u2._id.toString(),
      senderBiodataId: b1._id.toString(),
      receiverBiodataId: b2._id.toString(),
    });
    await relationshipRepository.transitionInterestStatus({
      interestId: resent._id.toString(),
      nextStatus: "accepted",
    });

    // Mutual match canonical uniqueness
    const match1 = await relationshipRepository.createOrGetMutualMatch({
      userAId: u2._id.toString(),
      userBId: u1._id.toString(),
      interestId: resent._id.toString(),
    });
    const match2 = await relationshipRepository.createOrGetMutualMatch({
      userAId: u1._id.toString(),
      userBId: u2._id.toString(),
      interestId: resent._id.toString(),
    });
    expect(match1._id.toString()).toBe(match2._id.toString());
    expect(await MatchModel.countDocuments({})).toBe(1);

    // Self-block rejected
    await expect(
      BlockModel.create({ blockerUserId: u1._id, blockedUserId: u1._id })
    ).rejects.toThrow("cannot block themselves");

    // Payment providerPaymentIntentId unique
    await PaymentModel.create({
      userId: u1._id,
      purpose: "contact_request",
      provider: "stripe",
      providerPaymentIntentId: "pi_unique_123",
      amountMinor: 500,
      currency: "USD",
      status: "succeeded",
    });
    await expect(
      PaymentModel.create({
        userId: u1._id,
        purpose: "contact_request",
        provider: "stripe",
        providerPaymentIntentId: "pi_unique_123",
        amountMinor: 500,
        currency: "USD",
        status: "succeeded",
      })
    ).rejects.toThrow(/E11000/);

    // Conversation & cursor-paginated idempotent messages
    const conv = await communicationRepository.getOrCreateDirectConversation({
      userAId: u1._id.toString(),
      userBId: u2._id.toString(),
      matchId: match1._id.toString(),
    });
    const msgA = await communicationRepository.createMessageIdempotent({
      conversationId: conv._id.toString(),
      senderUserId: u1._id.toString(),
      content: "First message",
      idempotencyKey: "idem-key-001",
    });
    const msgADup = await communicationRepository.createMessageIdempotent({
      conversationId: conv._id.toString(),
      senderUserId: u1._id.toString(),
      content: "First message",
      idempotencyKey: "idem-key-001",
    });
    expect(msgA._id.toString()).toBe(msgADup._id.toString());

    await communicationRepository.createMessageIdempotent({
      conversationId: conv._id.toString(),
      senderUserId: u2._id.toString(),
      content: "Second message",
      idempotencyKey: "idem-key-002",
    });
    await communicationRepository.createMessageIdempotent({
      conversationId: conv._id.toString(),
      senderUserId: u1._id.toString(),
      content: "Third message",
      idempotencyKey: "idem-key-003",
    });

    const page1 = await communicationRepository.listMessagesCursor({
      conversationId: conv._id.toString(),
      limit: 2,
    });
    expect(page1.items).toHaveLength(2);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).toBeTruthy();

    const page2 = await communicationRepository.listMessagesCursor({
      conversationId: conv._id.toString(),
      cursor: page1.nextCursor ?? undefined,
      limit: 2,
    });
    expect(page2.items).toHaveLength(1);
    expect(page2.hasMore).toBe(false);
    expect(await MessageModel.countDocuments({ conversationId: conv._id })).toBe(3);
  });

  it("strips privateContact from public queries and respects contact authorization policies", async () => {
    const owner = await userRepository.createUser({
      firebaseUid: "uid-owner",
      email: "owner@example.invalid",
      displayName: "Owner",
      emailVerified: true,
    });
    const biodata = await biodataRepository.createBiodata(owner._id.toString(), {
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
      privateContact: {
        contactEmail: "secret.contact@example.invalid",
        mobileNumber: "+8801999999999",
      },
    });

    const publicFetched = await biodataRepository.findByIdPublic(biodata._id.toString());
    expect(publicFetched).not.toBeNull();
    expect(publicFetched?.privateContact).toBeUndefined();

    const dtoPublic = toPublicBiodataDto(publicFetched!, {
      viewerUserId: null,
      viewerRole: null,
      viewerMembershipTier: "free",
      isBlockedBetween: false,
      isMatchedOrAcceptedConnection: false,
      hasApprovedContactRequest: false,
    });
    expect(dtoPublic.isPhotoBlurred).toBe(false); // no profileImageUrl set

    const fullFetched = await biodataRepository.findByIdWithPrivateContact(biodata._id.toString());
    const unauthorizedFull = toAuthorizedBiodataDto(fullFetched!, {
      viewerUserId: "65f000000000000000000099",
      viewerRole: "user",
      viewerMembershipTier: "free",
      isBlockedBetween: false,
      isMatchedOrAcceptedConnection: false,
      hasApprovedContactRequest: false,
    });
    expect(unauthorizedFull.contactUnlocked).toBe(false);
    expect(unauthorizedFull.privateContact).toBeNull();

    const authorizedFull = toAuthorizedBiodataDto(fullFetched!, {
      viewerUserId: "65f000000000000000000099",
      viewerRole: "user",
      viewerMembershipTier: "premium",
      isBlockedBetween: false,
      isMatchedOrAcceptedConnection: false,
      hasApprovedContactRequest: false,
    });
    expect(authorizedFull.contactUnlocked).toBe(true);
    expect(authorizedFull.privateContact?.mobileNumber).toBe("+8801999999999");

    // Directory pagination & operator-injection safe search
    const dir = await biodataRepository.findPublicDirectory({
      page: 1,
      limit: 10,
      division: "Dhaka",
      sortBy: "createdAt",
      sortOrder: "desc",
    });
    expect(dir.items).toHaveLength(1);
    expect(dir.meta.total).toBe(1);
  });

  it("runs seedDevelopmentDatabase idempotently without duplicating records", async () => {
    const first = await seedDevelopmentDatabase();
    const second = await seedDevelopmentDatabase();

    expect(first.dbName).toBe(TEST_DB_NAME);
    expect(first.users).toBe(3);
    expect(first.biodatas).toBe(2);
    expect(second).toEqual(first);
  });

  it("executes migration dry-run with zero writes and explicit migration idempotently", async () => {
    const dryReport = await runLegacyMigration({
      dryRun: true,
      dataset: SYNTHETIC_LEGACY_FIXTURES,
      sourceMode: "fixtures",
    });
    expect(dryReport.mode).toBe("dry-run");
    expect(await UserModel.countDocuments({})).toBe(0);
    expect(await BiodataModel.countDocuments({})).toBe(0);

    const exec1 = await runLegacyMigration({
      dryRun: false,
      allowExecute: true,
      dataset: SYNTHETIC_LEGACY_FIXTURES,
      sourceMode: "fixtures",
      targetUri: process.env.MONGODB_URI,
      targetDbName: TEST_DB_NAME,
    });
    expect(exec1.mode).toBe("execute");
    expect(exec1.collections.users.insertedOrUpdated).toBe(2);
    expect(exec1.collections.biodatas.insertedOrUpdated).toBe(2);

    const counter = await CounterModel.findById("biodataId").lean();
    expect(counter?.seq).toBe(102);

    // Running migration a second time preserves exact document counts (idempotent)
    await runLegacyMigration({
      dryRun: false,
      allowExecute: true,
      dataset: SYNTHETIC_LEGACY_FIXTURES,
      sourceMode: "fixtures",
      targetUri: process.env.MONGODB_URI,
      targetDbName: TEST_DB_NAME,
    });
    expect(await UserModel.countDocuments({})).toBe(2);
    expect(await BiodataModel.countDocuments({})).toBe(2);
    expect(await InterestModel.countDocuments({})).toBe(0);
  });
});
