import type { FastifyReply, FastifyRequest } from "fastify";
import { parseWithSchema } from "../../shared/validation.js";
import {
  reconciliationIdParamsSchema,
  startReconciliationBodySchema,
} from "./reconciliation.schema.js";
import type { ReconciliationService } from "./reconciliation.service.js";

export class ReconciliationController {
  private readonly service: ReconciliationService;

  constructor(service: ReconciliationService) {
    this.service = service;
  }

  startRun = async (request: FastifyRequest, reply: FastifyReply) => {
    const body = parseWithSchema(startReconciliationBodySchema, request.body);
    const result = await this.service.startRun(
      request.tenant!.organizationId,
      body?.bank_import_id,
    );
    return reply.status(202).send(result);
  };

  getRunById = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(reconciliationIdParamsSchema, request.params);
    const run = await this.service.getRunById(
      request.tenant!.organizationId,
      id,
    );
    return { reconciliation_run: run };
  };

  confirmMatch = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(reconciliationIdParamsSchema, request.params);
    return this.service.confirmMatch(
      request.tenant!.organizationId,
      request.authUser!.userId,
      id,
    );
  };

  rejectMatch = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(reconciliationIdParamsSchema, request.params);
    return this.service.rejectMatch(
      request.tenant!.organizationId,
      request.authUser!.userId,
      id,
    );
  };
}
