import { User } from "../../database/models/user.model.js";
import { conflictError, unauthorizedError } from "../../shared/errors.js";
import type { AuthCredentialsInput, AuthResponse } from "./auth.types.js";
import { signAccessToken } from "./jwt.js";
import { hashPassword, verifyPassword } from "./password.js";

export class AuthService {
  private readonly jwtSecret: string;

  constructor(jwtSecret: string) {
    this.jwtSecret = jwtSecret;
  }

  async register(input: AuthCredentialsInput): Promise<AuthResponse> {
    const normalizedEmail = input.email.toLowerCase();
    const existing = await User.findOne({ where: { email: normalizedEmail } });
    if (existing) {
      throw conflictError("An account with this email already exists");
    }

    const passwordHash = await hashPassword(input.password);
    const user = await User.create({
      email: normalizedEmail,
      passwordHash,
    });

    const accessToken = signAccessToken(
      { userId: user.id, email: user.email },
      this.jwtSecret,
    );

    return {
      user: {
        id: user.id,
        email: user.email,
        createdAt: user.createdAt,
      },
      accessToken,
    };
  }

  async login(input: AuthCredentialsInput): Promise<AuthResponse> {
    const normalizedEmail = input.email.toLowerCase();
    const user = await User.findOne({ where: { email: normalizedEmail } });
    if (!user) {
      throw unauthorizedError("Invalid email or password");
    }

    const isValid = await verifyPassword(input.password, user.passwordHash);
    if (!isValid) {
      throw unauthorizedError("Invalid email or password");
    }

    const accessToken = signAccessToken(
      { userId: user.id, email: user.email },
      this.jwtSecret,
    );

    return {
      user: {
        id: user.id,
        email: user.email,
      },
      accessToken,
    };
  }
}
