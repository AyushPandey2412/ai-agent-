import { z } from "zod";

export const exportInvoicesQuerySchema = z.object({
  status: z.string().trim().min(1).max(50).optional(),
  from_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
