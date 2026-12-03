import type { Sequelize } from "sequelize";
import { AuditLog } from "../../database/models/audit-log.model.js";
import { Document } from "../../database/models/document.model.js";
import { Invoice } from "../../database/models/invoice.model.js";
import { ReviewTask } from "../../database/models/review-task.model.js";
import { conflictError, notFoundError } from "../../shared/errors.js";
import type { ListReviewsQuery } from "./review.types.js";

export class ReviewService {
  private readonly sequelize: Sequelize;

  constructor(sequelize: Sequelize) {
    this.sequelize = sequelize;
  }

  async list(organizationId: string, query: ListReviewsQuery) {
    const where: Record<string, unknown> = { organizationId };
    if (query.status) {
      where.status = query.status;
    }

    const { rows, count } = await ReviewTask.findAndCountAll({
      where,
      order: [["createdAt", "DESC"]],
      limit: query.limit,
      offset: query.offset,
    });

    return {
      reviews: rows,
      pagination: { total: count, limit: query.limit, offset: query.offset },
    };
  }

  async approve(
    organizationId: string,
    actorId: string,
    id: string,
    note?: string,
  ) {
    return this.sequelize.transaction(async (transaction) => {
      const review = await ReviewTask.findOne({
        where: { id, organizationId },
        transaction,
      });

      if (!review) {
        throw notFoundError("Review task not found");
      }

      if (review.status === "APPROVED") {
        return { review, idempotent: true };
      }

      if (review.status === "REJECTED") {
        throw conflictError(
          "Cannot approve a review task that was already rejected",
        );
      }

      const beforeStatus = review.status;
      await review.update(
        {
          status: "APPROVED",
          assignedTo: actorId,
          resolutionNote: note ?? null,
          resolvedAt: new Date(),
        },
        { transaction },
      );

      await Invoice.update(
        { status: "VALIDATED" },
        { where: { id: review.invoiceId, organizationId }, transaction },
      );

      if (review.documentId) {
        await Document.update(
          { status: "READY_FOR_RECONCILIATION" },
          { where: { id: review.documentId, organizationId }, transaction },
        );
      }

      await AuditLog.create(
        {
          organizationId,
          actorId,
          entityType: "review_task",
          entityId: review.id,
          action: "REVIEW_APPROVED",
          beforeJson: { status: beforeStatus },
          afterJson: { status: "APPROVED", note: note ?? null },
        },
        { transaction },
      );

      return { review, idempotent: false };
    });
  }

  async reject(
    organizationId: string,
    actorId: string,
    id: string,
    reason: string,
  ) {
    return this.sequelize.transaction(async (transaction) => {
      const review = await ReviewTask.findOne({
        where: { id, organizationId },
        transaction,
      });

      if (!review) {
        throw notFoundError("Review task not found");
      }

      if (review.status === "REJECTED") {
        return { review, idempotent: true };
      }

      if (review.status === "APPROVED") {
        throw conflictError(
          "Cannot reject a review task that was already approved",
        );
      }

      const beforeStatus = review.status;
      await review.update(
        {
          status: "REJECTED",
          assignedTo: actorId,
          resolutionNote: reason,
          resolvedAt: new Date(),
        },
        { transaction },
      );

      await Invoice.update(
        { status: "REJECTED" },
        { where: { id: review.invoiceId, organizationId }, transaction },
      );

      await AuditLog.create(
        {
          organizationId,
          actorId,
          entityType: "review_task",
          entityId: review.id,
          action: "REVIEW_REJECTED",
          beforeJson: { status: beforeStatus },
          afterJson: { status: "REJECTED", reason },
        },
        { transaction },
      );

      return { review, idempotent: false };
    });
  }
}
