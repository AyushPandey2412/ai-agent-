import { z } from "zod";

export const listInvoicesQuerySchema = z.object({
  status: z.string().trim().min(1).max(50).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const invoiceIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export const patchInvoiceSchema = z
  .object({
    invoice_number: z.string().trim().min(1).max(100).optional(),
    invoice_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    currency: z.string().trim().toUpperCase().length(3).optional(),
    subtotal_minor: z.number().int().min(0).optional(),
    cgst_minor: z.number().int().min(0).optional(),
    sgst_minor: z.number().int().min(0).optional(),
    igst_minor: z.number().int().min(0).optional(),
    total_minor: z.number().int().min(0).optional(),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();
