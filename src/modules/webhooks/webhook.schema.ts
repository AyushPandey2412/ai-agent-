import { z } from "zod";

export const createWebhookEndpointSchema = z.object({
  url: z
    .string()
    .trim()
    .url("Valid URL is required")
    .refine(
      (val) => val.startsWith("https://") || val.startsWith("http://"),
      "URL must use http or https",
    ),
});

export const listDeliveriesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});
