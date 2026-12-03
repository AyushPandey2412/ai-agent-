import type { FastifyRequest } from "fastify";
import { parseWithSchema } from "../../shared/validation.js";
import {
  invoiceIdParamsSchema,
  listInvoicesQuerySchema,
  patchInvoiceSchema,
} from "./invoice.schema.js";
import type { InvoiceService } from "./invoice.service.js";

export class InvoiceController {
  private readonly service: InvoiceService;

  constructor(service: InvoiceService) {
    this.service = service;
  }

  list = async (request: FastifyRequest) => {
    const query = parseWithSchema(listInvoicesQuerySchema, request.query);
    return this.service.list(request.tenant!.organizationId, query);
  };

  getById = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(invoiceIdParamsSchema, request.params);
    const invoice = await this.service.getById(
      request.tenant!.organizationId,
      id,
    );
    return { invoice };
  };

  patch = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(invoiceIdParamsSchema, request.params);
    const body = parseWithSchema(patchInvoiceSchema, request.body);
    const invoice = await this.service.patch(
      request.tenant!.organizationId,
      request.authUser!.userId,
      id,
      body,
    );
    return { invoice };
  };
}
