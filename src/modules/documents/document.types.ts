import type { DocumentProcessingEnqueuer } from "../../../apps/worker/src/queues/document-processing.queue.js";
import type { StorageAdapter } from "../../integrations/storage/storage.interface.js";

export interface DocumentServiceConfig {
  storage: StorageAdapter;
  maxUploadBytes: number;
  enqueuer?: DocumentProcessingEnqueuer;
}

export interface ListDocumentsQuery {
  status?: string;
  limit: number;
  offset: number;
}

export interface UploadDocumentInput {
  filename: string | undefined;
  buffer: Buffer;
  truncated: boolean;
}
