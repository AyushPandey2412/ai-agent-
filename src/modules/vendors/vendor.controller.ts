import type { FastifyReply, FastifyRequest } from "fastify";
import { parseWithSchema } from "../../shared/validation.js";
import {
  createVendorSchema,
  listVendorsQuerySchema,
  vendorIdParamsSchema,
} from "./vendor.schema.js";
import type { VendorService } from "./vendor.service.js";

export class VendorController {
  private readonly service: VendorService;

  constructor(service: VendorService) {
    this.service = service;
  }

  create = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseWithSchema(createVendorSchema, request.body);
    const vendor = await this.service.create(
      request.tenant!.organizationId,
      input,
    );
    return reply.status(201).send({ vendor });
  };

  list = async (request: FastifyRequest) => {
    const query = parseWithSchema(listVendorsQuerySchema, request.query);
    return this.service.list(request.tenant!.organizationId, query);
  };

  getById = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(vendorIdParamsSchema, request.params);
    const vendor = await this.service.getById(
      request.tenant!.organizationId,
      id,
    );
    return { vendor };
  };
}
