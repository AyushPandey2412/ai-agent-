import { z } from "zod";

export const createVendorSchema = z.object({
  name: z.string().trim().min(1, "Vendor name is required").max(255),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .length(15, "GSTIN must be 15 characters")
    .optional(),
  address: z.string().trim().max(1000).optional(),
});

export const listVendorsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const vendorIdParamsSchema = z.object({
  id: z.string().uuid(),
});
