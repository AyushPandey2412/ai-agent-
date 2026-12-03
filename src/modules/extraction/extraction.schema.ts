import { z } from "zod";

const decimalStringSchema = z
  .string()
  .regex(/^-?\d+(\.\d+)?$/, "Must be a decimal-safe numeric string");

const isoDateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD");

export const extractedLineItemSchema = z
  .object({
    description: z.string().min(1),
    quantity: decimalStringSchema,
    unit_price_minor: z.number().int(),
    taxable_amount_minor: z.number().int(),
    tax_rate_percent: decimalStringSchema,
  })
  .strict();

export const extractedInvoiceSchema = z
  .object({
    vendor_name: z.string().min(1).nullable(),
    vendor_gstin: z.string().min(1).nullable(),
    invoice_number: z.string().min(1).nullable(),
    invoice_date: isoDateStringSchema.nullable(),
    due_date: isoDateStringSchema.nullable().optional().default(null),
    currency: z.string().length(3).nullable(),
    items: z.array(extractedLineItemSchema),
    subtotal_minor: z.number().int().nullable(),
    cgst_minor: z.number().int().nullable(),
    sgst_minor: z.number().int().nullable(),
    igst_minor: z.number().int().nullable(),
    total_minor: z.number().int().nullable(),
    source_evidence: z.record(z.string(), z.string()),
    missing_fields: z.array(z.string()),
    confidence: z.number().min(0).max(1),
  })
  .strict();

export type ExtractedInvoiceProposal = z.infer<typeof extractedInvoiceSchema>;

/**
 * Parses raw LLM JSON text and validates it against the strict extraction schema.
 */
export function parseAndValidateExtraction(
  rawJsonText: string,
): ExtractedInvoiceProposal {
  const parsedJson: unknown = JSON.parse(rawJsonText);
  return extractedInvoiceSchema.parse(parsedJson);
}
