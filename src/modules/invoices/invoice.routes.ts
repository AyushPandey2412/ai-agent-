import type { FastifyInstance, preHandlerHookHandler } from "fastify";
import { z } from "zod";
import { InvoiceItem } from "../../database/models/invoice-item.model.js";
import { Invoice } from "../../database/models/invoice.model.js";
import { Vendor } from "../../database/models/vendor.model.js";
import { notFoundError } from "../../shared/errors.js";
import { parseWithSchema } from "../../shared/validation.js";

const listInvoicesQuerySchema = z.object({
  status: z.string().trim().min(1).max(50).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const invoiceIdParamsSchema = z.object({
  id: z.string().uuid(),
});

export async function registerInvoiceRoutes(
  app: FastifyInstance,
  requireAuth: preHandlerHookHandler,
  requireTenant: preHandlerHookHandler,
): Promise<void> {
  app.get(
    "/v1/invoices",
    { preHandler: [requireAuth, requireTenant] },
    async (request) => {
      const { status, limit, offset } = parseWithSchema(
        listInvoicesQuerySchema,
        request.query,
      );
      const organizationId = request.tenant!.organizationId;

      const where: Record<string, unknown> = { organizationId };
      if (status) {
        where.status = status;
      }

      const { rows, count } = await Invoice.findAndCountAll({
        where,
        order: [["createdAt", "DESC"]],
        limit,
        offset,
      });

      return {
        invoices: rows,
        pagination: { total: count, limit, offset },
      };
    },
  );

  app.get(
    "/v1/invoices/:id",
    { preHandler: [requireAuth, requireTenant] },
    async (request) => {
      const { id } = parseWithSchema(invoiceIdParamsSchema, request.params);
      const organizationId = request.tenant!.organizationId;

      const invoice = await Invoice.findOne({
        where: { id, organizationId },
        include: [
          { model: InvoiceItem, as: "items" },
          { model: Vendor, as: "vendor" },
        ],
      });

      if (!invoice) {
        throw notFoundError("Invoice not found");
      }

      return { invoice };
    },
  );
}
