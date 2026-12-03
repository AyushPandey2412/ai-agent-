import type { Sequelize } from "sequelize";
import { OrganizationMember } from "../../database/models/organization-member.model.js";
import { Organization } from "../../database/models/organization.model.js";
import type {
  CreateOrganizationInput,
  OrganizationSummary,
} from "./organization.types.js";

export class OrganizationService {
  private readonly sequelize: Sequelize;

  constructor(sequelize: Sequelize) {
    this.sequelize = sequelize;
  }

  async create(
    userId: string,
    input: CreateOrganizationInput,
  ): Promise<OrganizationSummary> {
    return this.sequelize.transaction(async (transaction) => {
      const organization = await Organization.create(
        { name: input.name },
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

      return {
        id: organization.id,
        name: organization.name,
        role: membership.role,
        createdAt: organization.createdAt,
      };
    });
  }

  async listForUser(userId: string): Promise<OrganizationSummary[]> {
    const memberships = await OrganizationMember.findAll({
      where: { userId },
      include: [{ model: Organization, as: "organization" }],
    });

    return memberships.map((m) => {
      const org = m.get("organization") as Organization | undefined;
      return {
        id: m.organizationId,
        name: org?.name ?? null,
        role: m.role,
        joinedAt: m.createdAt,
      };
    });
  }
}
