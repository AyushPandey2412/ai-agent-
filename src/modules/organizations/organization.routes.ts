import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import type { Sequelize } from "sequelize";
import { z } from "zod";
import { OrganizationMember } from "../../database/models/organization-member.model.js";
import { Organization } from "../../database/models/organization.model.js";
import { parseWithSchema } from "../../shared/validation.js";

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, "Organization name is required").max(255),
});

export async function registerOrganizationRoutes(
  app: FastifyInstance,
  sequelize: Sequelize,
  requireAuth: preHandlerHookHandler,
): Promise<void> {
  app.post(
    "/v1/organizations",
    { preHandler: [requireAuth] },
    async (request, reply) => {
      const { name } = parseWithSchema(createOrganizationSchema, request.body);
      const userId = request.authUser!.userId;

      const result = await sequelize.transaction(async (transaction) => {
        const organization = await Organization.create(
          { name },
          { transaction },
        );
        const membership = await OrganizationMember.create(
          {
            organizationId: organization.id,
            userId,
            role: "owner",
          },
          { transaction },
        );
        return { organization, membership };
      });

      return reply.status(201).send({
        organization: {
          id: result.organization.id,
          name: result.organization.name,
          role: result.membership.role,
          createdAt: result.organization.createdAt,
        },
      });
    },
  );

  app.get(
    "/v1/organizations",
    { preHandler: [requireAuth] },
    async (request) => {
      const userId = request.authUser!.userId;
      const memberships = await OrganizationMember.findAll({
        where: { userId },
        include: [{ model: Organization, as: "organization" }],
      });

      return {
        organizations: memberships.map((m) => {
          const org = m.get("organization") as Organization | undefined;
          return {
            id: m.organizationId,
            name: org?.name ?? null,
            role: m.role,
            joinedAt: m.createdAt,
          };
        }),
      };
    },
  );
}
