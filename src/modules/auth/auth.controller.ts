import type { FastifyReply, FastifyRequest } from "fastify";
import { parseWithSchema } from "../../shared/validation.js";
import { authCredentialsSchema } from "./auth.schema.js";
import type { AuthService } from "./auth.service.js";

export class AuthController {
  private readonly service: AuthService;

  constructor(service: AuthService) {
    this.service = service;
  }

  register = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseWithSchema(authCredentialsSchema, request.body);
    const result = await this.service.register(input);
    return reply.status(201).send(result);
  };

  login = async (request: FastifyRequest, reply: FastifyReply) => {
    const input = parseWithSchema(authCredentialsSchema, request.body);
    const result = await this.service.login(input);
    return reply.status(200).send(result);
  };
}
