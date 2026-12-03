import { z } from "zod";

export const startReconciliationBodySchema = z
  .object({
    bank_import_id: z.string().uuid().optional(),
  })
  .optional()
  .default({});

export const reconciliationIdParamsSchema = z.object({
  id: z.string().uuid(),
});
