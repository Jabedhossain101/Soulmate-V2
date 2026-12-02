import {
  DIVISIONS,
  FAMILY_TYPES,
  FAMILY_VALUES,
  MARITAL_STATUSES,
  PRACTICE_LEVELS,
  PRIVACY_SETTINGS,
  type BiodataType,
  type ContactRequestStatus,
  type Division,
  type FamilyType,
  type FamilyValues,
  type MaritalStatus,
  type MembershipTier,
  type PracticeLevel,
  type PremiumRequestStatus,
  type PrivacySetting,
  type UserRole,
} from "@/types/common";
import { calculateAgeFromDob } from "@/schemas/biodata.schema";
import { assertLegacyObjectId, deterministicUuidFromLegacyId } from "./deterministic-uuid";
import type {
  LegacyDataset,
  LegacyIdMappingInput,
  MigrationConflict,
  MigrationErrorItem,
  MigrationOrphan,
  TransformedBiodataPg,
  TransformedContactRequestPg,
  TransformedFavouritePg,
  TransformedPremiumRequestPg,
  TransformedSuccessStoryPg,
  TransformedUserPg,
} from "./types";

const OBJECT_ID_HEX = /^[a-f\d]{24}$/i;

export function normalizeDivision(raw: string | undefined): Division | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "chattagram" || cleaned === "chittagong" || cleaned === "chattogram") {
    return "Chattogram";
  }
  const matched = DIVISIONS.find((div) => div.toLowerCase() === cleaned);
  return matched ?? null;
}

function normalizeEmail(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed.includes("@") || trimmed.length > 254) return null;
  return trimmed;
}

function parseOptionalEnum<T extends string>(
  raw: string | undefined,
  allowed: readonly T[]
): T | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  const match = allowed.find((item) => item.toLowerCase() === cleaned);
  return match ?? null;
}

function parsePositiveNumber(raw: number | string | undefined): number | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const parsed = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.floor(parsed);
}

export interface TransformedDatasetPgResult {
  users: TransformedUserPg[];
  biodatas: TransformedBiodataPg[];
  favourites: TransformedFavouritePg[];
  contactRequests: TransformedContactRequestPg[];
  premiumRequests: TransformedPremiumRequestPg[];
  successStories: TransformedSuccessStoryPg[];
  legacyIdMappings: LegacyIdMappingInput[];
  maxBiodataId: number;
  conflicts: MigrationConflict[];
  orphans: MigrationOrphan[];
  errors: MigrationErrorItem[];
}

export function transformLegacyDataset(dataset: LegacyDataset): TransformedDatasetPgResult {
  const conflicts: MigrationConflict[] = [];
  const orphans: MigrationOrphan[] = [];
  const errors: MigrationErrorItem[] = [];
  const legacyIdMappings: LegacyIdMappingInput[] = [];

  const users: TransformedUserPg[] = [];
  const emailToUser = new Map<string, TransformedUserPg>();
  const seenUids = new Map<string, string>();
  const premiumEmailsFromBiodata = new Set<string>();

  for (const bio of dataset.biodatas) {
    const email = normalizeEmail(bio.contactEmail);
    if (email && bio.isPremium === true) {
      premiumEmailsFromBiodata.add(email);
    }
  }

  for (const raw of dataset.users) {
    const rawIdStr = String(raw._id);
    let legacyId: string;
    try {
      legacyId = assertLegacyObjectId(rawIdStr);
    } catch {
      errors.push({ collection: "users", legacyId: rawIdStr, reason: "Invalid ObjectId" });
      continue;
    }

    const email = normalizeEmail(raw.email);
    if (!email) {
      errors.push({ collection: "users", legacyId, reason: "Missing or invalid email" });
      continue;
    }

    const uid = raw.uid?.trim() || null;
    const existingByEmail = emailToUser.get(email);
    if (existingByEmail) {
      const reason =
        uid && existingByEmail.firebaseUid && uid !== existingByEmail.firebaseUid
          ? `Conflicting Firebase UIDs for email ${email} (never auto-merged)`
          : `Duplicate user email ${email}`;
      conflicts.push({ collection: "users", legacyId, reason });
      continue;
    }

    if (uid) {
      const previousOwnerId = seenUids.get(uid);
      if (previousOwnerId) {
        conflicts.push({
          collection: "users",
          legacyId,
          reason: `Duplicate Firebase UID ${uid} (already owned by ${previousOwnerId})`,
        });
        continue;
      }
      seenUids.set(uid, legacyId);
    }

    const rawRole = raw.role?.trim().toLowerCase();
    const role: UserRole =
      rawRole === "admin" ? "admin" : rawRole === "moderator" ? "moderator" : "user";
    const isLegacyPremium =
      rawRole === "premium" || raw.isPremium === true || premiumEmailsFromBiodata.has(email);
    const membershipTier: MembershipTier = isLegacyPremium ? "premium" : "free";

    const id = deterministicUuidFromLegacyId("users", legacyId);
    const transformed: TransformedUserPg = {
      id,
      legacyMongoId: legacyId,
      firebaseUid: uid,
      email,
      displayName: raw.name?.trim() || email.split("@")[0] || "Member",
      photoUrl: raw.photoURL?.trim() || null,
      role,
      membershipTier,
      legacyMigrated: true,
    };

    users.push(transformed);
    emailToUser.set(email, transformed);
    legacyIdMappings.push({
      legacyCollection: "users",
      legacyObjectId: legacyId,
      targetTable: "users",
      targetUuid: id,
    });
  }

  const biodatas: TransformedBiodataPg[] = [];
  const biodataByLegacyObjectId = new Map<string, TransformedBiodataPg>();
  const biodataByLegacyNumId = new Map<number, TransformedBiodataPg>();
  const seenBiodataNums = new Set<number>();
  const seenBiodataOwners = new Set<string>();
  let maxBiodataId = 0;

  for (const raw of dataset.biodatas) {
    const rawIdStr = String(raw._id);
    let legacyId: string;
    try {
      legacyId = assertLegacyObjectId(rawIdStr);
    } catch {
      errors.push({ collection: "biodatas", legacyId: rawIdStr, reason: "Invalid ObjectId" });
      continue;
    }

    const contactEmail = normalizeEmail(raw.contactEmail);
    if (!contactEmail) {
      errors.push({ collection: "biodatas", legacyId, reason: "Missing contactEmail" });
      continue;
    }

    const owner = emailToUser.get(contactEmail);
    if (!owner) {
      orphans.push({
        collection: "biodatas",
        legacyId,
        missingReference: `No matching user for contactEmail ${contactEmail}`,
      });
      continue;
    }

    if (seenBiodataOwners.has(owner.id)) {
      conflicts.push({
        collection: "biodatas",
        legacyId,
        reason: `Multiple biodatas reference owner ${contactEmail}`,
      });
      continue;
    }

    const numId = parsePositiveNumber(raw.biodataId);
    if (!numId) {
      errors.push({ collection: "biodatas", legacyId, reason: "Missing or invalid numeric biodataId" });
      continue;
    }

    if (seenBiodataNums.has(numId)) {
      conflicts.push({
        collection: "biodatas",
        legacyId,
        reason: `Duplicate legacy biodataId ${numId}`,
      });
      continue;
    }

    const biodataType: BiodataType | null =
      raw.biodataType?.trim().toLowerCase() === "male"
        ? "male"
        : raw.biodataType?.trim().toLowerCase() === "female"
          ? "female"
          : null;
    if (!biodataType) {
      errors.push({ collection: "biodatas", legacyId, reason: "Invalid biodataType" });
      continue;
    }

    const permDiv = normalizeDivision(raw.permanentDivision);
    const presDiv = normalizeDivision(raw.presentDivision);
    if (!permDiv || !presDiv) {
      errors.push({ collection: "biodatas", legacyId, reason: "Invalid division value" });
      continue;
    }

    const parsedDob = raw.dob ? new Date(raw.dob) : null;
    if (!parsedDob || Number.isNaN(parsedDob.getTime())) {
      errors.push({ collection: "biodatas", legacyId, reason: "Missing or invalid dob" });
      continue;
    }

    const computedAge = calculateAgeFromDob(parsedDob);
    if (computedAge < 18 || computedAge > 100) {
      conflicts.push({
        collection: "biodatas",
        legacyId,
        reason: `Age ${computedAge} out of adult eligibility bounds [18..100]`,
      });
      continue;
    }

    const expectedAge = parsePositiveNumber(raw.expectedPartnerAge);
    const clampedExpectedAge =
      expectedAge !== null ? Math.min(100, Math.max(18, expectedAge)) : null;

    const id = deterministicUuidFromLegacyId("biodatas", legacyId);
    const transformed: TransformedBiodataPg = {
      id,
      legacyMongoId: legacyId,
      biodataId: numId,
      userId: owner.id,
      biodataType,
      fullName: raw.name?.trim() || owner.displayName,
      dob: parsedDob,
      age: computedAge,
      heightDisplay: raw.height?.trim() || null,
      weightDisplay: raw.weight?.trim() || null,
      maritalStatus: parseOptionalEnum<MaritalStatus>(raw.maritalStatus, MARITAL_STATUSES),
      sect: raw.sect?.trim() || null,
      practiceLevel: parseOptionalEnum<PracticeLevel>(raw.practiceLevel, PRACTICE_LEVELS),
      educationLevel: raw.educationLevel?.trim() || null,
      occupation: raw.occupation?.trim() || null,
      incomeRange: raw.incomeRange?.trim() || null,
      fathersName: raw.fathersName?.trim() || null,
      mothersName: raw.mothersName?.trim() || null,
      familyType: parseOptionalEnum<FamilyType>(raw.familyType, FAMILY_TYPES),
      familyValues: parseOptionalEnum<FamilyValues>(raw.familyValues, FAMILY_VALUES),
      permanentDivision: permDiv,
      presentDivision: presDiv,
      complexion: raw.race?.trim() || null,
      diet: raw.diet?.trim() || null,
      profileImageUrl: raw.profileImage?.trim() || null,
      expectedPartnerAgeMin: clampedExpectedAge,
      expectedPartnerAgeMax: clampedExpectedAge,
      expectedPartnerHeight: raw.expectedPartnerHeight?.trim() || null,
      expectedPartnerWeight: raw.expectedPartnerWeight?.trim() || null,
      privacySetting:
        parseOptionalEnum<PrivacySetting>(raw.privacySetting, PRIVACY_SETTINGS) ?? "public",
      isPremium: Boolean(raw.isPremium || owner.membershipTier !== "free"),
      privateContact: {
        contactEmail,
        mobileNumber: raw.mobileNumber?.trim() || "0000000000",
      },
      legacyMigrated: true,
    };

    seenBiodataNums.add(numId);
    seenBiodataOwners.add(owner.id);
    if (numId > maxBiodataId) maxBiodataId = numId;

    biodatas.push(transformed);
    biodataByLegacyObjectId.set(legacyId, transformed);
    biodataByLegacyNumId.set(numId, transformed);
    legacyIdMappings.push({
      legacyCollection: "biodatas",
      legacyObjectId: legacyId,
      targetTable: "biodatas",
      targetUuid: id,
    });
  }

  function resolveBiodataRef(rawRef: string | number | undefined): TransformedBiodataPg | null {
    if (rawRef === undefined || rawRef === null) return null;
    if (typeof rawRef === "number") {
      return biodataByLegacyNumId.get(rawRef) ?? null;
    }
    const trimmed = rawRef.trim().toLowerCase();
    if (OBJECT_ID_HEX.test(trimmed)) {
      return biodataByLegacyObjectId.get(trimmed) ?? null;
    }
    const asNum = Number(trimmed);
    if (Number.isInteger(asNum) && asNum > 0) {
      return biodataByLegacyNumId.get(asNum) ?? null;
    }
    return null;
  }

  const favourites: TransformedFavouritePg[] = [];
  const seenFavPairs = new Set<string>();
  for (const raw of dataset.favourites) {
    const rawIdStr = String(raw._id);
    let legacyId: string;
    try {
      legacyId = assertLegacyObjectId(rawIdStr);
    } catch {
      errors.push({ collection: "favourites", legacyId: rawIdStr, reason: "Invalid ObjectId" });
      continue;
    }

    const userEmail = normalizeEmail(raw.userEmail);
    const user = userEmail ? emailToUser.get(userEmail) : undefined;
    if (!user) {
      orphans.push({
        collection: "favourites",
        legacyId,
        missingReference: `No user for userEmail ${raw.userEmail ?? "missing"}`,
      });
      continue;
    }

    const targetBio = resolveBiodataRef(raw.biodataId);
    if (!targetBio) {
      orphans.push({
        collection: "favourites",
        legacyId,
        missingReference: `No biodata for biodataId ${String(raw.biodataId ?? "missing")}`,
      });
      continue;
    }

    if (user.id === targetBio.userId) {
      conflicts.push({
        collection: "favourites",
        legacyId,
        reason: "Self-referencing favourite rejected",
      });
      continue;
    }

    const pairKey = `${user.id}:${targetBio.id}`;
    if (seenFavPairs.has(pairKey)) {
      conflicts.push({ collection: "favourites", legacyId, reason: "Duplicate favourite pair" });
      continue;
    }
    seenFavPairs.add(pairKey);

    const id = deterministicUuidFromLegacyId("favourites", legacyId);
    favourites.push({
      id,
      legacyMongoId: legacyId,
      userId: user.id,
      targetBiodataId: targetBio.id,
      targetUserId: targetBio.userId,
      legacyMigrated: true,
    });
    legacyIdMappings.push({
      legacyCollection: "favourites",
      legacyObjectId: legacyId,
      targetTable: "favourites",
      targetUuid: id,
    });
  }

  const contactRequests: TransformedContactRequestPg[] = [];
  for (const raw of dataset.contactRequests) {
    const rawIdStr = String(raw._id);
    let legacyId: string;
    try {
      legacyId = assertLegacyObjectId(rawIdStr);
    } catch {
      errors.push({
        collection: "contactRequests",
        legacyId: rawIdStr,
        reason: "Invalid ObjectId",
      });
      continue;
    }

    const reqEmail = normalizeEmail(raw.userEmail ?? raw.email);
    const requester = reqEmail ? emailToUser.get(reqEmail) : undefined;
    if (!requester || !reqEmail) {
      orphans.push({
        collection: "contactRequests",
        legacyId,
        missingReference: `No user for requester email ${raw.userEmail ?? raw.email ?? "missing"}`,
      });
      continue;
    }

    const targetBio = resolveBiodataRef(raw.biodataId);
    if (!targetBio) {
      orphans.push({
        collection: "contactRequests",
        legacyId,
        missingReference: `No biodata for biodataId ${String(raw.biodataId ?? "missing")}`,
      });
      continue;
    }

    if (requester.id === targetBio.userId) {
      conflicts.push({
        collection: "contactRequests",
        legacyId,
        reason: "Self-referencing contact request rejected",
      });
      continue;
    }

    const rawPrice = parsePositiveNumber(raw.price);
    const amountMinor = rawPrice !== null ? rawPrice * 100 : 0;
    const status: ContactRequestStatus =
      raw.status?.trim().toLowerCase() === "approved" ? "approved" : "pending";

    const id = deterministicUuidFromLegacyId("contactRequests", legacyId);
    contactRequests.push({
      id,
      legacyMongoId: legacyId,
      requesterUserId: requester.id,
      targetBiodataId: targetBio.id,
      targetUserId: targetBio.userId,
      amountMinor,
      currency: "USD",
      status,
      legacyMigrated: true,
      legacyRequesterEmail: reqEmail,
    });
    legacyIdMappings.push({
      legacyCollection: "contactRequests",
      legacyObjectId: legacyId,
      targetTable: "contact_requests",
      targetUuid: id,
    });
  }

  const premiumRequests: TransformedPremiumRequestPg[] = [];
  const seenPendingPremUsers = new Set<string>();
  for (const raw of dataset.premiumRequests) {
    const rawIdStr = String(raw._id);
    let legacyId: string;
    try {
      legacyId = assertLegacyObjectId(rawIdStr);
    } catch {
      errors.push({
        collection: "premiumRequests",
        legacyId: rawIdStr,
        reason: "Invalid ObjectId",
      });
      continue;
    }

    const email = normalizeEmail(raw.email);
    const user = email ? emailToUser.get(email) : undefined;
    if (!user || !email) {
      orphans.push({
        collection: "premiumRequests",
        legacyId,
        missingReference: `No user for email ${raw.email ?? "missing"}`,
      });
      continue;
    }

    const targetBio = resolveBiodataRef(raw.biodataId);
    if (!targetBio) {
      orphans.push({
        collection: "premiumRequests",
        legacyId,
        missingReference: `No biodata for biodataId ${String(raw.biodataId ?? "missing")}`,
      });
      continue;
    }

    const status: PremiumRequestStatus =
      raw.status?.trim().toLowerCase() === "approved"
        ? "approved"
        : raw.status?.trim().toLowerCase() === "rejected"
          ? "rejected"
          : "pending";

    if (status === "pending") {
      if (seenPendingPremUsers.has(user.id)) {
        conflicts.push({
          collection: "premiumRequests",
          legacyId,
          reason: `Duplicate pending premium request for ${email}`,
        });
        continue;
      }
      seenPendingPremUsers.add(user.id);
    }

    const id = deterministicUuidFromLegacyId("premiumRequests", legacyId);
    premiumRequests.push({
      id,
      legacyMongoId: legacyId,
      userId: user.id,
      biodataId: targetBio.id,
      requestedTier: "premium",
      status,
      legacyMigrated: true,
      legacyApplicantEmail: email,
    });
    legacyIdMappings.push({
      legacyCollection: "premiumRequests",
      legacyObjectId: legacyId,
      targetTable: "premium_requests",
      targetUuid: id,
    });
  }

  const successStories: TransformedSuccessStoryPg[] = [];
  for (const raw of dataset.successStories) {
    const rawIdStr = String(raw._id);
    let legacyId: string;
    try {
      legacyId = assertLegacyObjectId(rawIdStr);
    } catch {
      errors.push({
        collection: "successStories",
        legacyId: rawIdStr,
        reason: "Invalid ObjectId",
      });
      continue;
    }

    if (!raw.selfBiodataId || !raw.partnerBiodataId || !raw.image || !raw.review) {
      errors.push({
        collection: "successStories",
        legacyId,
        reason: "Missing required story fields",
      });
      continue;
    }

    const parsedDate = raw.marriageDate ? new Date(raw.marriageDate) : null;
    const validMarriageDate =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;
    const rawRating = parsePositiveNumber(raw.reviewStar);
    const rating = rawRating !== null ? Math.min(5, Math.max(1, rawRating)) : 5;

    const id = deterministicUuidFromLegacyId("successStories", legacyId);
    successStories.push({
      id,
      legacyMongoId: legacyId,
      submittedByUserId: null,
      selfBiodataId: String(raw.selfBiodataId).trim(),
      partnerBiodataId: String(raw.partnerBiodataId).trim(),
      coupleImageUrl: raw.image.trim(),
      review: raw.review.trim(),
      marriageDate: validMarriageDate,
      rating,
      moderationStatus: "approved",
      isFeatured: false,
      legacyMigrated: true,
    });
    legacyIdMappings.push({
      legacyCollection: "successStories",
      legacyObjectId: legacyId,
      targetTable: "success_stories",
      targetUuid: id,
    });
  }

  return {
    users,
    biodatas,
    favourites,
    contactRequests,
    premiumRequests,
    successStories,
    legacyIdMappings,
    maxBiodataId,
    conflicts,
    orphans,
    errors,
  };
}
