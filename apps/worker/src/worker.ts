import { Worker, type ConnectionOptions } from "bullmq";
import { Redis } from "ioredis";
import { loadEnv } from "../../../src/config/env.js";
import { initDatabaseModels } from "../../../src/database/associations.js";
import { createSequelize } from "../../../src/database/sequelize.js";
import {
  MockEmbeddingAdapter,
  OpenAiEmbeddingAdapter,
} from "../../../src/integrations/llm/embedding.adapter.js";
import { MockLlmExtractionAdapter } from "../../../src/integrations/llm/mock-llm.adapter.js";
import { OpenAiExtractionAdapter } from "../../../src/integrations/llm/openai-llm.adapter.js";
import { LocalOcrAdapter } from "../../../src/integrations/ocr/local-ocr.adapter.js";
import { LocalStorageAdapter } from "../../../src/integrations/storage/local-storage.adapter.js";
import { RagIndexingService } from "../../../src/modules/chat/rag-indexing.service.js";
import { ExtractionService } from "../../../src/modules/extraction/extraction.service.js";
import { ReconciliationService } from "../../../src/modules/reconciliation/reconciliation.service.js";
import { InvoicePersistenceService } from "../../../src/modules/validation/invoice-persistence.service.js";
import { WebhookDeliveryService } from "../../../src/modules/webhooks/webhook-delivery.service.js";
import { processDocumentJob } from "./processors/document-processing.processor.js";
import {
  RAG_INDEXING_QUEUE,
  type RagIndexingJobPayload,
} from "./queues/rag-indexing.queue.js";
import {
  RECONCILIATION_QUEUE,
  type ReconciliationJobPayload,
} from "./queues/reconciliation.queue.js";
import {
  DEFAULT_WEBHOOK_MAX_ATTEMPTS,
  WEBHOOK_DELIVERY_QUEUE,
  type WebhookDeliveryJobPayload,
} from "./queues/webhook-delivery.queue.js";
import {
  computeJitteredBackoffMs,
  DEFAULT_MAX_JOB_ATTEMPTS,
  DOCUMENT_PROCESSING_QUEUE,
  type DocumentProcessingJobPayload,
} from "./queues/document-processing.queue.js";

async function startWorker(): Promise<void> {
  const env = loadEnv();

  const sequelize = createSequelize(env.DATABASE_URL);
  initDatabaseModels(sequelize);
  await sequelize.authenticate();

  const redisConnection = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
  });

  const storage = new LocalStorageAdapter(env.LOCAL_STORAGE_DIR);
  const ocr = new LocalOcrAdapter();
  const llm =
    env.LLM_PROVIDER === "openai"
      ? new OpenAiExtractionAdapter({
          apiKey: env.LLM_API_KEY,
          model: env.LLM_MODEL,
          timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
        })
      : new MockLlmExtractionAdapter();

  const extractionService = new ExtractionService({ storage, ocr, llm });
  const persistenceService = new InvoicePersistenceService(sequelize);
  const reconciliationService = new ReconciliationService(sequelize);
  const webhookDeliveryService = new WebhookDeliveryService(env.JWT_SECRET);
  const embedder =
    env.LLM_PROVIDER === "openai"
      ? new OpenAiEmbeddingAdapter({
          apiKey: env.LLM_API_KEY,
          model: env.EMBEDDING_MODEL,
          timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
        })
      : new MockEmbeddingAdapter();
  const ragIndexingService = new RagIndexingService(sequelize, embedder);

  const worker = new Worker<DocumentProcessingJobPayload>(
    DOCUMENT_PROCESSING_QUEUE,
    async (job) => {
      return processDocumentJob({
        payload: job.data,
        attemptNumber: job.attemptsMade + 1,
        maxAttempts: job.opts.attempts ?? DEFAULT_MAX_JOB_ATTEMPTS,
        runStep: async (document) => {
          const proposal = await extractionService.extractDocument(document);
          await persistenceService.persistProposal(document, proposal);
        },
      });
    },
    {
      connection: redisConnection as unknown as ConnectionOptions,
      concurrency: 5,
      settings: {
        backoffStrategy: (attemptsMade: number) =>
          computeJitteredBackoffMs(attemptsMade),
      },
    },
  );

  worker.on("completed", (job, result) => {
    console.info(
      JSON.stringify({
        event: "job_completed",
        queue: DOCUMENT_PROCESSING_QUEUE,
        jobId: job.id,
        documentId: job.data.documentId,
        outcome: result.outcome,
      }),
    );
  });

  worker.on("failed", (job, err) => {
    console.error(
      JSON.stringify({
        event: "job_failed",
        queue: DOCUMENT_PROCESSING_QUEUE,
        jobId: job?.id,
        documentId: job?.data?.documentId,
        attemptsMade: job?.attemptsMade,
        error: err.message,
      }),
    );
  });

  const reconciliationWorker = new Worker<ReconciliationJobPayload>(
    RECONCILIATION_QUEUE,
    async (job) => {
      const candidatesCreated = await reconciliationService.executeRun(
        job.data.runId,
        job.data.organizationId,
      );
      return { runId: job.data.runId, candidatesCreated };
    },
    {
      connection: redisConnection as unknown as ConnectionOptions,
      concurrency: 2,
    },
  );

  const webhookWorker = new Worker<WebhookDeliveryJobPayload>(
    WEBHOOK_DELIVERY_QUEUE,
    async (job) => {
      return webhookDeliveryService.deliver(
        job.data.deliveryId,
        job.attemptsMade + 1,
        job.opts.attempts ?? DEFAULT_WEBHOOK_MAX_ATTEMPTS,
      );
    },
    {
      connection: redisConnection as unknown as ConnectionOptions,
      concurrency: 5,
    },
  );

  const ragIndexingWorker = new Worker<RagIndexingJobPayload>(
    RAG_INDEXING_QUEUE,
    async (job) => {
      const indexed = await ragIndexingService.indexInvoice(
        job.data.invoiceId,
        job.data.organizationId,
        job.data.version,
      );
      return { invoiceId: job.data.invoiceId, chunksIndexed: indexed };
    },
    {
      connection: redisConnection as unknown as ConnectionOptions,
      concurrency: 3,
    },
  );

  const shutdown = async (signal: string): Promise<void> => {
    console.info(JSON.stringify({ event: "worker_shutting_down", signal }));
    await Promise.allSettled([
      worker.close(),
      reconciliationWorker.close(),
      webhookWorker.close(),
      ragIndexingWorker.close(),
    ]);
    await Promise.allSettled([sequelize.close(), redisConnection.quit()]);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  console.info(
    JSON.stringify({
      event: "worker_started",
      queue: DOCUMENT_PROCESSING_QUEUE,
      concurrency: 5,
    }),
  );
}

void startWorker();
