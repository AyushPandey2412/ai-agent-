import type { FastifyInstance } from "fastify";
import type { Sequelize } from "sequelize";
import {
  MockEmbeddingAdapter,
  type EmbeddingAdapter,
} from "../../../../../src/integrations/llm/embedding.adapter.js";
import type { StorageAdapter } from "../../../../../src/integrations/storage/storage.interface.js";
import { AuthController } from "../../../../../src/modules/auth/auth.controller.js";
import { AuthService } from "../../../../../src/modules/auth/auth.service.js";
import { BankImportController } from "../../../../../src/modules/bank-transactions/bank-import.controller.js";
import { BankImportService } from "../../../../../src/modules/bank-transactions/bank-import.service.js";
import { ChatController } from "../../../../../src/modules/chat/chat.controller.js";
import { RagQueryService } from "../../../../../src/modules/chat/rag-query.service.js";
import { DocumentController } from "../../../../../src/modules/documents/document.controller.js";
import { DocumentService } from "../../../../../src/modules/documents/document.service.js";
import { InvoiceController } from "../../../../../src/modules/invoices/invoice.controller.js";
import { InvoiceService } from "../../../../../src/modules/invoices/invoice.service.js";
import { OrganizationController } from "../../../../../src/modules/organizations/organization.controller.js";
import { OrganizationService } from "../../../../../src/modules/organizations/organization.service.js";
import { ReconciliationController } from "../../../../../src/modules/reconciliation/reconciliation.controller.js";
import { ReconciliationService } from "../../../../../src/modules/reconciliation/reconciliation.service.js";
import { ReportController } from "../../../../../src/modules/reports/report.controller.js";
import { ReportService } from "../../../../../src/modules/reports/report.service.js";
import { ReviewController } from "../../../../../src/modules/reviews/review.controller.js";
import { ReviewService } from "../../../../../src/modules/reviews/review.service.js";
import { VendorController } from "../../../../../src/modules/vendors/vendor.controller.js";
import { VendorService } from "../../../../../src/modules/vendors/vendor.service.js";
import { WebhookController } from "../../../../../src/modules/webhooks/webhook.controller.js";
import { WebhookService } from "../../../../../src/modules/webhooks/webhook.service.js";
import type { DocumentProcessingEnqueuer } from "../../../../worker/src/queues/document-processing.queue.js";
import type { ReconciliationEnqueuer } from "../../../../worker/src/queues/reconciliation.queue.js";
import { createRequireAuth, requireTenant } from "../../plugins/auth.js";
import { authRoutes } from "./auth.routes.js";
import { bankImportRoutes } from "./bank-imports.routes.js";
import { chatRoutes } from "./chat.routes.js";
import { documentRoutes } from "./documents.routes.js";
import { invoiceRoutes } from "./invoices.routes.js";
import { organizationRoutes } from "./organizations.routes.js";
import { reconciliationRoutes } from "./reconciliation.routes.js";
import { reportRoutes } from "./reports.routes.js";
import { reviewRoutes } from "./reviews.routes.js";
import { vendorRoutes } from "./vendors.routes.js";
import { webhookRoutes } from "./webhooks.routes.js";

export interface V1RoutesOptions {
  sequelize: Sequelize;
  jwtSecret: string;
  maxUploadBytes: number;
  storage?: StorageAdapter;
  enqueuer?: DocumentProcessingEnqueuer;
  reconciliationEnqueuer?: ReconciliationEnqueuer;
  embeddingAdapter?: EmbeddingAdapter;
}

/**
 * Registers all v1 API routes under the `/v1` prefix.
 */
export async function registerV1Routes(
  app: FastifyInstance,
  options: V1RoutesOptions,
): Promise<void> {
  const requireAuth = createRequireAuth(options.jwtSecret);

  const authController = new AuthController(new AuthService(options.jwtSecret));
  const orgController = new OrganizationController(
    new OrganizationService(options.sequelize),
  );
  const vendorController = new VendorController(new VendorService());
  const invoiceController = new InvoiceController(
    new InvoiceService(options.sequelize),
  );
  const reviewController = new ReviewController(
    new ReviewService(options.sequelize),
  );
  const bankImportController = new BankImportController(
    new BankImportService(options.sequelize, options.maxUploadBytes),
  );
  const reconciliationController = new ReconciliationController(
    new ReconciliationService(options.sequelize, options.reconciliationEnqueuer),
  );
  const reportController = new ReportController(new ReportService());
  const webhookController = new WebhookController(
    new WebhookService(options.jwtSecret),
  );
  const chatController = new ChatController(
    new RagQueryService(
      options.sequelize,
      options.embeddingAdapter ?? new MockEmbeddingAdapter(),
    ),
  );

  await authRoutes(app, authController);
  await organizationRoutes(app, orgController, requireAuth);
  await vendorRoutes(app, vendorController, requireAuth, requireTenant);
  await invoiceRoutes(app, invoiceController, requireAuth, requireTenant);
  await reviewRoutes(app, reviewController, requireAuth, requireTenant);
  await bankImportRoutes(app, bankImportController, requireAuth, requireTenant);
  await reconciliationRoutes(
    app,
    reconciliationController,
    requireAuth,
    requireTenant,
  );
  await reportRoutes(app, reportController, requireAuth, requireTenant);
  await webhookRoutes(app, webhookController, requireAuth, requireTenant);
  await chatRoutes(app, chatController, requireAuth, requireTenant);

  if (options.storage) {
    const documentController = new DocumentController(
      new DocumentService({
        storage: options.storage,
        maxUploadBytes: options.maxUploadBytes,
        enqueuer: options.enqueuer,
      }),
    );
    await documentRoutes(app, documentController, requireAuth, requireTenant);
  }
}
