import type { FastifyReply, FastifyRequest } from "fastify";
import { validationError } from "../../shared/errors.js";
import { parseWithSchema } from "../../shared/validation.js";
import { bankImportIdParamsSchema } from "./bank-import.schema.js";
import type { BankImportService } from "./bank-import.service.js";

export class BankImportController {
  private readonly service: BankImportService;

  constructor(service: BankImportService) {
    this.service = service;
  }

  importCsv = async (request: FastifyRequest, reply: FastifyReply) => {
    const file = await request.file();
    if (!file) {
      throw validationError("A bank CSV file is required");
    }

    const buffer = await file.toBuffer();
    const result = await this.service.importCsv(
      request.tenant!.organizationId,
      request.authUser!.userId,
      {
        filename: file.filename,
        buffer,
        truncated: file.file.truncated,
      },
    );

    return reply.status(201).send(result);
  };

  getById = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(bankImportIdParamsSchema, request.params);
    const bankImport = await this.service.getById(
      request.tenant!.organizationId,
      id,
    );
    return { bank_import: bankImport };
  };
}
