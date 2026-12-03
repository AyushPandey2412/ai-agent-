import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import { z } from "zod";
import { Vendor } from "../../database/models/vendor.model.js";
import { notFoundError } from "../../shared/errors.js";
import { parseWithSchema } from "../../shared/validation.js";

const createVendorSchema = z.object({
  name: z.string().trim().min(1, "Vendor name is required").max(255),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .length(15, "GSTIN must be 15 characters")
    .optional(),
  address: z.string().trim().max(1000).optional(),
});

const listVendorsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const vendorIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export function normalizeVendorName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toUpperCase();
}

export async function registerVendorRoutes(
  app: FastifyInstance,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  app.post(
    "/v1/vendors",
    { preHandler: [requireAuth, requireTenant] },
    async (request, reply) => {
      const body = parseWithSchema(createVendorSchema, request.body);
      const organizationId = request.tenant!.organizationId;

      const vendor = await Vendor.create({
        organizationId,
        normalizedName: normalizeVendorName(body.name),
        gstin: body.gstin ?? null,
        address: body.address ?? null,
      });

      return reply.status(201).send({ vendor });
    },
  );

  app.get(
    "/v1/vendors",
    { preHandler: [requireAuth, requireTenant] },
    async (request) => {
      const { limit, offset } = parseWithSchema(
        listVendorsQuerySchema,
        request.query,
      );
      const organizationId = request.tenant!.organizationId;

      const { rows, count } = await Vendor.findAndCountAll({
        where: { organizationId },
        order: [["createdAt", "DESC"]],
        limit,
        offset,
      });

      return {
        vendors: rows,
        pagination: { total: count, limit, offset },
      };
    },
  );

  app.get(
    "/v1/vendors/:id",
    { preHandler: [requireAuth, requireTenant] },
    async (request) => {
      const { id } = parseWithSchema(vendorIdParamsSchema, request.params);
      const organizationId = request.tenant!.organizationId;

      const vendor = await Vendor.findOne({
        where: { id, organizationId },
      });

      if (!vendor) {
        throw notFoundError("Vendor not found");
      }

      return { vendor };
    },
  );
}
