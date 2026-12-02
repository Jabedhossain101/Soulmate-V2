import type { IBiodata } from "@/server/models/biodata.model";
import {
  canViewPrivateContact,
  canViewUnblurredPhoto,
  type BiodataAccessContext,
} from "@/server/policies/biodata-privacy.policy";
import type { FullBiodataDto, PublicBiodataDto } from "@/types/database-contracts";

export function toPublicBiodataDto(
  doc: IBiodata,
  ctx: BiodataAccessContext
): PublicBiodataDto {
  const target = {
    userId: doc.userId.toString(),
    publicationStatus: doc.publicationStatus,
    privacySetting: doc.privacySetting,
    deletedAt: doc.deletedAt,
  };

  const unblurred = canViewUnblurredPhoto(target, ctx);

  return {
    id: doc._id.toString(),
    biodataId: doc.biodataId,
    userId: doc.userId.toString(),
    biodataType: doc.biodataType,
    fullName: doc.fullName,
    age: doc.age,
    heightCm: doc.heightCm,
    heightDisplay: doc.heightDisplay,
    weightKg: doc.weightKg,
    weightDisplay: doc.weightDisplay,
    maritalStatus: doc.maritalStatus,
    religion: doc.religion,
    sect: doc.sect,
    practiceLevel: doc.practiceLevel,
    educationLevel: doc.educationLevel,
    occupation: doc.occupation,
    incomeRange: doc.incomeRange,
    fathersName: doc.fathersName,
    mothersName: doc.mothersName,
    familyType: doc.familyType,
    familyValues: doc.familyValues,
    permanentDivision: doc.permanentDivision,
    presentDivision: doc.presentDivision,
    complexion: doc.complexion,
    diet: doc.diet,
    aboutMe: doc.aboutMe,
    profileImageUrl: unblurred ? doc.profileImageUrl : null,
    isPhotoBlurred: !unblurred && Boolean(doc.profileImageUrl),
    expectedPartnerAgeMin: doc.expectedPartnerAgeMin,
    expectedPartnerAgeMax: doc.expectedPartnerAgeMax,
    expectedPartnerHeight: doc.expectedPartnerHeight,
    expectedPartnerWeight: doc.expectedPartnerWeight,
    privacySetting: doc.privacySetting,
    publicationStatus: doc.publicationStatus,
    verificationStatus: doc.verificationStatus,
    isPremium: doc.isPremium,
    completionScore: doc.completionScore,
    viewsCount: doc.viewsCount,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export function toAuthorizedBiodataDto(
  doc: IBiodata,
  ctx: BiodataAccessContext
): FullBiodataDto {
  const publicDto = toPublicBiodataDto(doc, ctx);
  const contactUnlocked = canViewPrivateContact(
    {
      userId: doc.userId.toString(),
      publicationStatus: doc.publicationStatus,
      privacySetting: doc.privacySetting,
      deletedAt: doc.deletedAt,
    },
    ctx
  );

  if (!contactUnlocked || !doc.privateContact) {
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
      contactEmail: doc.privateContact.contactEmail ?? null,
      mobileNumber: doc.privateContact.mobileNumber ?? null,
      residentialAddress: doc.privateContact.residentialAddress ?? null,
      guardianContact: doc.privateContact.guardianContact ?? null,
    },
  };
}
