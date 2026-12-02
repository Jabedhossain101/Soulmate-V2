import { z } from "zod";
import { BIODATA_TYPES, DIVISIONS, PRIVACY_SETTINGS } from "@/types/common";

export const uuidSchema = z
  .string()
  .trim()
  .uuid("Must be a valid UUID")
  .transform((val) => val.toLowerCase());

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Please enter a valid email address");

export const divisionSchema = z.enum(DIVISIONS);
export const biodataTypeSchema = z.enum(BIODATA_TYPES);
export const privacySettingSchema = z.enum(PRIVACY_SETTINGS);

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
