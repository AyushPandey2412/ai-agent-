import type { FastifyReply, FastifyRequest } from "fastify";
import { validationError } from "../../shared/errors.js";
import { parseWithSchema } from "../../shared/validation.js";
import {
  documentIdParamsSchema,
  listDocumentsQuerySchema,
} from "./document.schema.js";
import type { DocumentService } from "./document.service.js";

export class DocumentController {
  private readonly service: DocumentService;

  constructor(service: DocumentService) {
    this.service = service;
  }

  upload = async (request: FastifyRequest, reply: FastifyReply) => {
    const file = await request.file();
    if (!file) {
      throw validationError("A document file is required");
    }

    const buffer = await file.toBuffer();
    const result = await this.service.upload(
      request.tenant!.organizationId,
      request.authUser!.userId,
      {
        filename: file.filename,
        buffer,
        truncated: file.file.truncated,
      },
    );

    return reply.status(202).send(result);
  };

  list = async (request: FastifyRequest) => {
    const query = parseWithSchema(listDocumentsQuerySchema, request.query);
    return this.service.list(request.tenant!.organizationId, query);
  };

  getById = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(documentIdParamsSchema, request.params);
    const doc = await this.service.getById(request.tenant!.organizationId, id);
    return { document: doc };
  };
}
