import { randomUUID } from "node:crypto";
import { UniqueConstraintError } from "sequelize";
import { DocumentJob } from "../../database/models/document-job.model.js";
import { Document } from "../../database/models/document.model.js";
import {
  AppError,
  conflictError,
  notFoundError,
  validationError,
} from "../../shared/errors.js";
import type {
  DocumentServiceConfig,
  ListDocumentsQuery,
  UploadDocumentInput,
} from "./document.types.js";
import {
  computeSha256,
  detectSupportedFileType,
  sanitizeOriginalFilename,
} from "./file-validator.js";

export class DocumentService {
  private readonly config: DocumentServiceConfig;

  constructor(config: DocumentServiceConfig) {
    this.config = config;
  }

  async upload(
    organizationId: string,
    uploadedBy: string,
    input: UploadDocumentInput,
  ) {
    if (input.truncated || input.buffer.length > this.config.maxUploadBytes) {
      throw new AppError(
        413,
        "FILE_TOO_LARGE",
        `File exceeds maximum allowed size of ${this.config.maxUploadBytes} bytes`,
      );
    }

    if (input.buffer.length === 0) {
      throw validationError("Uploaded file is empty");
    }

    const detected = detectSupportedFileType(input.buffer);
    const checksum = computeSha256(input.buffer);

    const existing = await Document.findOne({
      where: { organizationId, checksum },
    });
    if (existing) {
      throw conflictError(
        `Duplicate document: identical file already uploaded (${existing.id})`,
      );
    }

    const storageKey = `${organizationId}/${randomUUID()}.${detected.extension}`;
    await this.config.storage.putObject({
      key: storageKey,
      data: input.buffer,
      contentType: detected.mimeType,
    });

    try {
      const doc = await Document.create({
        organizationId,
        uploadedBy,
        originalFilename: sanitizeOriginalFilename(input.filename),
        storageKey,
        mimeType: detected.mimeType,
        fileSize: input.buffer.length,
        checksum,
        status: "STORED",
      });

      if (this.config.enqueuer) {
        await DocumentJob.create({
          documentId: doc.id,
          jobType: "DOCUMENT_PROCESSING",
          status: "PENDING",
          attemptCount: 0,
        });
        await this.config.enqueuer.enqueue({
          documentId: doc.id,
          organizationId,
        });
        await doc.update({ status: "QUEUED" });
      }

      return {
        document_id: doc.id,
        status: doc.status,
        checksum: doc.checksum,
        mime_type: doc.mimeType,
        file_size: Number(doc.fileSize),
      };
    } catch (err) {
      await this.config.storage.deleteObject(storageKey).catch(() => {});
      if (err instanceof UniqueConstraintError) {
        throw conflictError("Duplicate document: identical file already uploaded");
      }
      throw err;
    }
  }

  async list(organizationId: string, query: ListDocumentsQuery) {
    const where: Record<string, unknown> = { organizationId };
    if (query.status) {
      where.status = query.status;
    }

    const { rows, count } = await Document.findAndCountAll({
      where,
      order: [["createdAt", "DESC"]],
      limit: query.limit,
      offset: query.offset,
    });

    return {
      documents: rows,
      pagination: { total: count, limit: query.limit, offset: query.offset },
    };
  }

  async getById(organizationId: string, id: string) {
    const doc = await Document.findOne({
      where: { id, organizationId },
    });

    if (!doc) {
      throw notFoundError("Document not found");
    }

    return doc;
  }
}
