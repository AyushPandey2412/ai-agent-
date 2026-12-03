import { z } from "zod";

export const listReviewsQuerySchema = z.object({
  status: z
    .enum(["PENDING_REVIEW", "IN_REVIEW", "APPROVED", "REJECTED"])
    .optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const reviewIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const approveReviewBodySchema = z
  .object({
    note: z.string().trim().max(500).optional(),
  })
  .optional()
  .default({});

export const rejectReviewBodySchema = z.object({
  reason: z.string().trim().min(3, "Rejection reason is required").max(500),
});
