import type { FastifyReply, FastifyRequest } from "fastify";
import { parseWithSchema } from "../../shared/validation.js";
import { createOrganizationSchema } from "./organization.schema.js";
import type { OrganizationService } from "./organization.service.js";

export class OrganizationController {
  private readonly service: OrganizationService;

  constructor(service: OrganizationService) {
    this.service = service;
  }

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseWithSchema(createOrganizationSchema, request.body);
    const organization = await this.service.create(
      request.authUser!.userId,
      input,
    );
    return reply.status(201).send({ organization });
  };

  list = async (request: FastifyRequest) => {
    const organizations = await this.service.listForUser(
      request.authUser!.userId,
    );
    return { organizations };
  };
}
