import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { User } from "../../database/models/user.model.js";
import { parseWithSchema } from "../../shared/validation.js";
import { conflictError, unauthorizedError } from "../../shared/errors.js";
import { signAccessToken } from "./jwt.js";
import { hashPassword, verifyPassword } from "./password.js";

const authCredentialsSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(255),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

export async function registerAuthRoutes(
  app: FastifyInstance,
  jwtSecret: string,
): Promise<void> {
  app.post("/v1/auth/register", async (request, reply) => {
    const { email, password } = parseWithSchema(
      authCredentialsSchema,
      request.body,
    );
    const normalizedEmail = email.toLowerCase();

    const existing = await User.findOne({ where: { email: normalizedEmail } });
    if (existing) {
      throw conflictError("An account with this email already exists");
    }

    const passwordHash = await hashPassword(password);
    const user = await User.create({
      email: normalizedEmail,
      passwordHash,
    });

    const accessToken = signAccessToken(
      { userId: user.id, email: user.email },
      jwtSecret,
    );

    return reply.status(201).send({
      user: {
        id: user.id,
        email: user.email,
        createdAt: user.createdAt,
      },
      accessToken,
    });
  });

  app.post("/v1/auth/login", async (request, reply) => {
    const { email, password } = parseWithSchema(
      authCredentialsSchema,
      request.body,
    );
    const normalizedEmail = email.toLowerCase();

    const user = await User.findOne({ where: { email: normalizedEmail } });
    if (!user) {
      throw unauthorizedError("Invalid email or password");
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      throw unauthorizedError("Invalid email or password");
    }

    const accessToken = signAccessToken(
      { userId: user.id, email: user.email },
      jwtSecret,
    );

    return reply.status(200).send({
      user: {
        id: user.id,
        email: user.email,
      },
      accessToken,
    });
  });
}
