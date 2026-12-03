import { z } from "zod";

export const listDocumentsQuerySchema = z.object({
  status: z.string().trim().min(1).max(50).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const documentIdParamsSchema = z.object({
  id: z.string().uuid(),
});
