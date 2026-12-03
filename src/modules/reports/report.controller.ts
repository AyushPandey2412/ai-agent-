import type { FastifyReply, FastifyRequest } from "fastify";
import { parseWithSchema } from "../../shared/validation.js";
import { exportInvoicesQuerySchema } from "./report.schema.js";
import type { ReportService } from "./report.service.js";

export class ReportController {
  private readonly service: ReportService;

  constructor(service: ReportService) {
    this.service = service;
  }

  exportInvoicesCsv = async (request: FastifyRequest, reply: FastifyReply) => {
    const query = parseWithSchema(exportInvoicesQuerySchema, request.query);
    const csv = await this.service.exportInvoicesCsv(
      request.tenant!.organizationId,
      request.authUser!.userId,
      query,
    );

    return reply
      .header("content-type", "text/csv; charset=utf-8")
      .header("content-disposition", 'attachment; filename="invoices.csv"')
      .send(csv);
  };
}
