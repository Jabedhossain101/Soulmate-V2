import { z } from "zod";
import { MESSAGE_TYPES } from "@/types/common";
import { objectIdSchema } from "@/schemas/common";

export const createMessageSchema = z
  .object({
    content: z.string().trim().min(1).max(2000),
    messageType: z.enum(MESSAGE_TYPES).default("text"),
    idempotencyKey: z.string().trim().min(8).max(128).optional(),
  })
  .strict();

export const cursorMessagesQuerySchema = z
  .object({
    cursor: objectIdSchema.optional(),
    limit: z.coerce.number().int().min(1).max(100).default(30),
  })
  .strict();

export type CreateMessageInput = z.infer<typeof createMessageSchema>;
export type CursorMessagesQuery = z.infer<typeof cursorMessagesQuerySchema>;
