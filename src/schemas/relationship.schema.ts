import { z } from "zod";
import {
  BIODATA_TYPES,
  CONTACT_REQUEST_STATUSES,
  DIVISIONS,
  FAMILY_VALUES,
  INTEREST_STATUSES,
  MARITAL_STATUSES,
  PRACTICE_LEVELS,
} from "@/types/common";
import { objectIdSchema } from "@/schemas/common";

export const createFavouriteSchema = z
  .object({
    targetBiodataId: objectIdSchema,
  })
  .strict();

export const createInterestSchema = z
  .object({
    receiverBiodataId: objectIdSchema,
    message: z.string().trim().max(500).optional(),
  })
  .strict();

export const transitionInterestSchema = z
  .object({
    status: z.enum(INTEREST_STATUSES).exclude(["pending"]),
  })
  .strict();

export const createContactRequestSchema = z
  .object({
    targetBiodataId: objectIdSchema,
  })
  .strict();

export const transitionContactRequestSchema = z
  .object({
    status: z.enum(CONTACT_REQUEST_STATUSES).exclude(["pending"]),
    reviewNote: z.string().trim().max(500).optional(),
  })
  .strict();

export const createBlockSchema = z
  .object({
    blockedUserId: objectIdSchema,
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export const upsertPartnerPreferencesSchema = z
  .object({
    preferredBiodataType: z.enum(BIODATA_TYPES),
    ageMin: z.number().int().min(18).max(100),
    ageMax: z.number().int().min(18).max(100),
    preferredDivisions: z.array(z.enum(DIVISIONS)).max(8).default([]),
    preferredMaritalStatuses: z.array(z.enum(MARITAL_STATUSES)).max(3).default([]),
    preferredReligions: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
    preferredSects: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
    preferredPracticeLevels: z.array(z.enum(PRACTICE_LEVELS)).max(3).default([]),
    preferredFamilyValues: z.array(z.enum(FAMILY_VALUES)).max(3).default([]),
    minHeightCm: z.number().int().min(100).max(250).optional(),
    maxHeightCm: z.number().int().min(100).max(250).optional(),
    preferredEducationLevels: z.array(z.string().trim().min(1).max(100)).max(10).default([]),
    preferredOccupations: z.array(z.string().trim().min(1).max(100)).max(10).default([]),
  })
  .strict()
  .refine((v) => v.ageMax >= v.ageMin, {
    message: "ageMax must be greater than or equal to ageMin",
    path: ["ageMax"],
  });

export type UpsertPartnerPreferencesInput = z.infer<typeof upsertPartnerPreferencesSchema>;
