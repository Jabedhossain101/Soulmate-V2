import type {
  BiodataPrivateContactRow,
  BiodataRow,
} from "@/server/db/schema/biodatas";
import {
  canViewPrivateContact,
  canViewUnblurredPhoto,
  type BiodataAccessContext,
} from "@/server/policies/biodata-privacy.policy";
import type { FullBiodataDto, PublicBiodataDto } from "@/types/database-contracts";

export function toPublicBiodataDto(
  row: BiodataRow,
  ctx: BiodataAccessContext
): PublicBiodataDto {
  const target = {
    userId: row.userId,
    publicationStatus: row.publicationStatus,
    privacySetting: row.privacySetting,
    deletedAt: row.deletedAt,
  };

  const unblurred = canViewUnblurredPhoto(target, ctx);

  return {
    id: row.id,
    biodataId: row.biodataId,
    userId: row.userId,
    biodataType: row.biodataType,
    fullName: row.fullName,
    age: row.age,
    heightCm: row.heightCm,
    heightDisplay: row.heightDisplay,
    weightKg: row.weightKg,
    weightDisplay: row.weightDisplay,
    maritalStatus: row.maritalStatus,
    religion: row.religion,
    sect: row.sect,
    practiceLevel: row.practiceLevel,
    educationLevel: row.educationLevel,
    occupation: row.occupation,
    incomeRange: row.incomeRange,
    fathersName: row.fathersName,
    mothersName: row.mothersName,
    familyType: row.familyType,
    familyValues: row.familyValues,
    permanentDivision: row.permanentDivision,
    presentDivision: row.presentDivision,
    complexion: row.complexion,
    diet: row.diet,
    aboutMe: row.aboutMe,
    profileImageUrl: unblurred ? row.profileImageUrl : null,
    isPhotoBlurred: !unblurred && Boolean(row.profileImageUrl),
    expectedPartnerAgeMin: row.expectedPartnerAgeMin,
    expectedPartnerAgeMax: row.expectedPartnerAgeMax,
    expectedPartnerHeight: row.expectedPartnerHeight,
    expectedPartnerWeight: row.expectedPartnerWeight,
    privacySetting: row.privacySetting,
    publicationStatus: row.publicationStatus,
    verificationStatus: row.verificationStatus,
    isPremium: row.isPremium,
    completionScore: row.completionScore,
    viewsCount: row.viewsCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toAuthorizedBiodataDto(
  row: BiodataRow,
  privateContact: BiodataPrivateContactRow | null,
  ctx: BiodataAccessContext
): FullBiodataDto {
  const publicDto = toPublicBiodataDto(row, ctx);
  const contactUnlocked = canViewPrivateContact(
    {
      userId: row.userId,
      publicationStatus: row.publicationStatus,
      privacySetting: row.privacySetting,
      deletedAt: row.deletedAt,
    },
    ctx
  );

  if (!contactUnlocked || !privateContact) {
    return {
      ...publicDto,
      contactUnlocked: false,
      privateContact: null,
    };
  }

  return {
    ...publicDto,
    contactUnlocked: true,
    privateContact: {
      contactEmail: privateContact.contactEmail,
      mobileNumber: privateContact.mobileNumber,
      residentialAddress: privateContact.residentialAddress,
      guardianContact: privateContact.guardianContact,
    },
  };
}
