import type { FastifyRequest } from "fastify";
import { parseWithSchema } from "../../shared/validation.js";
import {
  approveReviewBodySchema,
  listReviewsQuerySchema,
  rejectReviewBodySchema,
  reviewIdParamsSchema,
} from "./review.schema.js";
import type { ReviewService } from "./review.service.js";

export class ReviewController {
  private readonly service: ReviewService;

  constructor(service: ReviewService) {
    this.service = service;
  }

  list = async (request: FastifyRequest) => {
    const query = parseWithSchema(listReviewsQuerySchema, request.query);
    return this.service.list(request.tenant!.organizationId, query);
  };

  approve = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(reviewIdParamsSchema, request.params);
    const body = parseWithSchema(approveReviewBodySchema, request.body);
    return this.service.approve(
      request.tenant!.organizationId,
      request.authUser!.userId,
      id,
      body?.note,
    );
  };

  reject = async (request: FastifyRequest) => {
    const { id } = parseWithSchema(reviewIdParamsSchema, request.params);
    const body = parseWithSchema(rejectReviewBodySchema, request.body);
    return this.service.reject(
      request.tenant!.organizationId,
      request.authUser!.userId,
      id,
      body.reason,
    );
  };
}
