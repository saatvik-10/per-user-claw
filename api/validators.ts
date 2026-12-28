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
  actionType: z.string().trim().min(1),
  approved: z.boolean(),
});

export const packageInstallRequestSchema = z.object({
  package: z.string().regex(/^[a-z0-9][a-z0-9+.-]*$/, "Invalid package name"),
  approved: z.boolean(),
});
