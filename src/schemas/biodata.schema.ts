import { z } from "zod";
import {
  BIODATA_TYPES,
  DIVISIONS,
  FAMILY_TYPES,
  FAMILY_VALUES,
  MARITAL_STATUSES,
  PRACTICE_LEVELS,
  PRIVACY_SETTINGS,
  PUBLICATION_STATUSES,
} from "@/types/common";
import { emailSchema, paginationQuerySchema } from "@/schemas/common";

export function calculateAgeFromDob(dob: Date, referenceDate = new Date()): number {
  let age = referenceDate.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getUTCDate() < dob.getUTCDate())
  ) {
    age -= 1;
  }
  return age;
}

export const adultDobSchema = z.coerce
  .date()
  .refine((date) => !Number.isNaN(date.getTime()), "Invalid date of birth")
  .refine((date) => {
    const age = calculateAgeFromDob(date);
    return age >= 18 && age <= 100;
  }, "Member must be at least 18 years old and at most 100 years old");

export const privateContactInputSchema = z
  .object({
    contactEmail: emailSchema,
    mobileNumber: z.string().trim().min(8).max(24),
    residentialAddress: z.string().trim().max(300).optional(),
    guardianContact: z.string().trim().max(150).optional(),
  })
  .strict();

const baseBiodataObjectSchema = z
  .object({
    biodataType: z.enum(BIODATA_TYPES),
    fullName: z.string().trim().min(2).max(120),
    dob: adultDobSchema,
    heightCm: z.number().int().min(100).max(250).optional(),
    heightDisplay: z.string().trim().min(1).max(20).optional(),
    weightKg: z.number().min(30).max(250).optional(),
    weightDisplay: z.string().trim().min(1).max(20).optional(),
    maritalStatus: z.enum(MARITAL_STATUSES),
    religion: z.string().trim().min(2).max(60).optional(),
    sect: z.string().trim().min(1).max(60).optional(),
    practiceLevel: z.enum(PRACTICE_LEVELS).optional(),
    educationLevel: z.string().trim().min(2).max(150),
    occupation: z.string().trim().min(2).max(120),
    incomeRange: z.string().trim().max(60).optional(),
    fathersName: z.string().trim().min(2).max(120),
    mothersName: z.string().trim().min(2).max(120),
    familyType: z.enum(FAMILY_TYPES).optional(),
    familyValues: z.enum(FAMILY_VALUES).optional(),
    permanentDivision: z.enum(DIVISIONS),
    presentDivision: z.enum(DIVISIONS),
    complexion: z.string().trim().max(50).optional(),
    diet: z.string().trim().max(80).optional(),
    aboutMe: z.string().trim().max(2000).optional(),
    profileImageUrl: z.string().trim().url().max(500).optional(),
    galleryImageUrls: z.array(z.string().trim().url().max(500)).max(6).optional(),
    expectedPartnerAgeMin: z.coerce.number().int().min(18).max(100),
    expectedPartnerAgeMax: z.coerce.number().int().min(18).max(100),
    expectedPartnerHeight: z.string().trim().min(1).max(30).optional(),
    expectedPartnerWeight: z.string().trim().min(1).max(30).optional(),
    privacySetting: z.enum(PRIVACY_SETTINGS).default("public"),
    publicationStatus: z.enum(["draft", "published"]).default("published"),
    privateContact: privateContactInputSchema,
  })
  .strict();

export const createBiodataSchema = baseBiodataObjectSchema.refine(
  (val) => val.expectedPartnerAgeMax >= val.expectedPartnerAgeMin,
  {
    message: "expectedPartnerAgeMax must be greater than or equal to expectedPartnerAgeMin",
    path: ["expectedPartnerAgeMax"],
  }
);

export const updateBiodataSchema = baseBiodataObjectSchema
  .omit({ publicationStatus: true })
  .partial()
  .extend({
    publicationStatus: z
      .enum(PUBLICATION_STATUSES)
      .extract(["draft", "published", "hidden"])
      .optional(),
  })
  .strict()
  .refine(
    (val) =>
      val.expectedPartnerAgeMin === undefined ||
      val.expectedPartnerAgeMax === undefined ||
      val.expectedPartnerAgeMax >= val.expectedPartnerAgeMin,
    {
      message: "expectedPartnerAgeMax must be greater than or equal to expectedPartnerAgeMin",
      path: ["expectedPartnerAgeMax"],
    }
  );

export const biodataDirectoryQuerySchema = paginationQuerySchema
  .extend({
    biodataType: z.enum(BIODATA_TYPES).optional(),
    minAge: z.coerce.number().int().min(18).max(100).optional(),
    maxAge: z.coerce.number().int().min(18).max(100).optional(),
    division: z.enum(DIVISIONS).optional(),
    maritalStatus: z.enum(MARITAL_STATUSES).optional(),
    sect: z.string().trim().max(60).optional(),
    search: z.string().trim().max(100).optional(),
    sortBy: z.enum(["createdAt", "age", "viewsCount"]).default("createdAt"),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  })
  .strict();

export type CreateBiodataInput = z.infer<typeof createBiodataSchema>;
export type UpdateBiodataInput = z.infer<typeof updateBiodataSchema>;
export type BiodataDirectoryQuery = z.infer<typeof biodataDirectoryQuerySchema>;
