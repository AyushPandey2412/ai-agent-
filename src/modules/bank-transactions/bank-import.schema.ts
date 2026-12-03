import { z } from "zod";

export const bankImportIdParamsSchema = z.object({
  id: z.string().uuid(),
});
