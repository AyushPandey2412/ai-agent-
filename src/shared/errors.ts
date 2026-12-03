export interface FieldError {
  field: string;
  message: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly fieldErrors?: FieldError[];

  constructor(
    statusCode: number,
    code: string,
    message: string,
    fieldErrors?: FieldError[],
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export function unauthorizedError(message = "Authentication required"): AppError {
  return new AppError(401, "UNAUTHORIZED", message);
}

export function forbiddenError(message = "Access denied"): AppError {
  return new AppError(403, "FORBIDDEN", message);
}

export function notFoundError(message = "Resource not found"): AppError {
  return new AppError(404, "NOT_FOUND", message);
}

export function conflictError(message: string): AppError {
  return new AppError(409, "CONFLICT", message);
}

export function validationError(
  message: string,
  fieldErrors?: FieldError[],
): AppError {
  return new AppError(422, "VALIDATION_ERROR", message, fieldErrors);
}
