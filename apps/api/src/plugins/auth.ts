import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  OrganizationMember,
  type OrganizationRole,
} from "../../../../src/database/models/organization-member.model.js";
import { verifyAccessToken } from "../../../../src/modules/auth/jwt.js";
import { forbiddenError, unauthorizedError } from "../../../../src/shared/errors.js";

export interface AuthenticatedUser {
  userId: string;
  email: string;
}

export interface TenantContext {
  organizationId: string;
  role: OrganizationRole;
}

declare module "fastify" {
  interface FastifyRequest {
    authUser?: AuthenticatedUser;
    tenant?: TenantContext;
  }
}

const uuidSchema = z.string().uuid();

/**
 * Verifies the Bearer JWT and attaches `request.authUser`.
 */
export function createRequireAuth(jwtSecret: string) {
  return async function requireAuth(request: FastifyRequest): Promise<void> {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw unauthorizedError("Missing or invalid Authorization header");
    }

    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) {
      throw unauthorizedError("Missing access token");
    }

    request.authUser = verifyAccessToken(token, jwtSecret);
  };
}

/**
 * Resolves organization membership from `x-organization-id` (or single membership).
 * Never trusts an arbitrary organization_id from the request body.
 */
export async function requireTenant(request: FastifyRequest): Promise<void> {
  if (!request.authUser) {
    throw unauthorizedError();
  }

  const rawOrgHeader = request.headers["x-organization-id"];
  const orgIdHeader = Array.isArray(rawOrgHeader)
    ? rawOrgHeader[0]
    : rawOrgHeader;

  if (orgIdHeader) {
    const parsedOrgId = uuidSchema.safeParse(orgIdHeader);
    if (!parsedOrgId.success) {
      throw forbiddenError("Invalid organization identifier");
    }

    const membership = await OrganizationMember.findOne({
      where: {
        userId: request.authUser.userId,
        organizationId: parsedOrgId.data,
      },
    });

    if (!membership) {
      throw forbiddenError("You do not have access to this organization");
    }

    request.tenant = {
      organizationId: membership.organizationId,
      role: membership.role,
    };
    return;
  }

  const memberships = await OrganizationMember.findAll({
    where: { userId: request.authUser.userId },
    limit: 2,
  });

  if (memberships.length === 0) {
    throw forbiddenError("User does not belong to any organization");
  }
  if (memberships.length > 1) {
    throw forbiddenError(
      "Multiple organizations found; specify x-organization-id header",
    );
  }

  const [onlyMembership] = memberships;
  request.tenant = {
    organizationId: onlyMembership.organizationId,
    role: onlyMembership.role,
  };
}
