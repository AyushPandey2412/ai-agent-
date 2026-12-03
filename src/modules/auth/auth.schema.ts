import { z } from "zod";

export const authCredentialsSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(255),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});
