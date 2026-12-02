import { z } from "zod";
import { MEMBERSHIP_TIERS, PAYMENT_PURPOSES } from "@/types/common";
import { objectIdSchema } from "@/schemas/common";

export const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO 4217 code");

export const createPaymentRecordSchema = z
  .object({
    purpose: z.enum(PAYMENT_PURPOSES),
    planCode: z.enum(MEMBERSHIP_TIERS).optional(),
    targetBiodataId: objectIdSchema.optional(),
    amountMinor: z.number().int().min(0),
    currency: currencySchema.default("USD"),
  })
  .strict();

export const createPremiumRequestSchema = z
  .object({
    requestedTier: z.enum(["premium", "gold"]).default("premium"),
  })
  .strict();

export type CreatePaymentRecordInput = z.infer<typeof createPaymentRecordSchema>;
export type CreatePremiumRequestInput = z.infer<typeof createPremiumRequestSchema>;
