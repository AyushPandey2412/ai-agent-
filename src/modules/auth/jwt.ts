import jwt from "jsonwebtoken";
import { unauthorizedError } from "../../shared/errors.js";

export interface AccessTokenPayload {
  userId: string;
  email: string;
}

export function signAccessToken(
  payload: AccessTokenPayload,
  secret: string,
): string {
  return jwt.sign(payload, secret, {
    expiresIn: "12h",
    subject: payload.userId,
  });
}

export function verifyAccessToken(
  token: string,
  secret: string,
): AccessTokenPayload {
  try {
    const decoded = jwt.verify(token, secret) as jwt.JwtPayload;
    if (
      typeof decoded.userId !== "string" ||
      typeof decoded.email !== "string"
    ) {
      throw unauthorizedError("Invalid access token payload");
    }
    return {
      userId: decoded.userId,
      email: decoded.email,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AppError") {
      throw err;
    }
    throw unauthorizedError("Invalid or expired access token");
  }
}
