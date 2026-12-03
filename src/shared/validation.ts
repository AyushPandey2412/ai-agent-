import type { z } from "zod";
import { validationError } from "./errors.js";

/**
 * Validates input against a Zod schema and throws a standardized AppError on failure.
 */
export function parseWithSchema<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  input: unknown,
): z.infer<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw validationError(
      "Invalid request payload",
      result.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    );
  }
  return result.data;
}
