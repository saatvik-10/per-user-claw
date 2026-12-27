import { z } from "zod";

export const instanceIdSchema = z.string().uuid();

export const messageRequestSchema = z.object({
  message: z
    .string()
    .min(1)
    .max(12_000)
    .refine((value) => value.trim().length > 0),
  conversationId: z
    .string()
    .regex(/^[\w-]{1,128}$/)
    .optional(),
});

export const gateRequestSchema = z.object({
  actionType: z.string().min(1).max(80),
  approved: z.boolean().optional(),
});
