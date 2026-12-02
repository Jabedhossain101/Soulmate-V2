import { z } from "zod";
import { emailSchema } from "@/schemas/common";

export const updateUserProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(100).optional(),
    photoUrl: z.string().trim().url().max(500).nullable().optional(),
  })
  .strict();

export const createUserRecordSchema = z
  .object({
    firebaseUid: z.string().trim().min(1).max(128),
    email: emailSchema,
    displayName: z.string().trim().min(1).max(100),
    photoUrl: z.string().trim().url().max(500).nullable().optional(),
    emailVerified: z.boolean().default(false),
  })
  .strict();

export type UpdateUserProfileInput = z.infer<typeof updateUserProfileSchema>;
export type CreateUserRecordInput = z.infer<typeof createUserRecordSchema>;
