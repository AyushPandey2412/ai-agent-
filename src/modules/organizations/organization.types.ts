import type { OrganizationRole } from "../../database/models/organization-member.model.js";

export interface CreateOrganizationInput {
  name: string;
}

export interface OrganizationSummary {
  id: string;
  name: string | null;
  role: OrganizationRole;
  createdAt?: Date;
  joinedAt?: Date;
}
