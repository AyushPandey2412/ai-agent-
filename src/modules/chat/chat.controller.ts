import type { FastifyRequest } from "fastify";
import { parseWithSchema } from "../../shared/validation.js";
import { askQuestionSchema } from "./chat.schema.js";
import type { RagQueryService } from "./rag-query.service.js";

export class ChatController {
  private readonly service: RagQueryService;

  constructor(service: RagQueryService) {
    this.service = service;
  }

  ask = async (request: FastifyRequest) => {
    const { question } = parseWithSchema(askQuestionSchema, request.body);
    return this.service.ask(request.tenant!.organizationId, question);
  };
}
