import { Op, type Sequelize } from "sequelize";
import type { ReconciliationEnqueuer } from "../../../apps/worker/src/queues/reconciliation.queue.js";
import { AuditLog } from "../../database/models/audit-log.model.js";
import { BankImport } from "../../database/models/bank-import.model.js";
import { BankTransaction } from "../../database/models/bank-transaction.model.js";
import { Invoice } from "../../database/models/invoice.model.js";
import { ReconciliationMatch } from "../../database/models/reconciliation-match.model.js";
import { ReconciliationRun } from "../../database/models/reconciliation-run.model.js";
import { Vendor } from "../../database/models/vendor.model.js";
import { conflictError, notFoundError } from "../../shared/errors.js";
import { scoreReconciliationCandidate } from "./reconciliation-scorer.js";

export class ReconciliationService {
  private readonly sequelize: Sequelize;
  private readonly enqueuer?: ReconciliationEnqueuer;

  constructor(sequelize: Sequelize, enqueuer?: ReconciliationEnqueuer) {
    this.sequelize = sequelize;
    this.enqueuer = enqueuer;
  }

  async startRun(organizationId: string, bankImportId?: string) {
    if (bankImportId) {
      const bankImport = await BankImport.findOne({
        where: { id: bankImportId, organizationId },
      });
      if (!bankImport) {
        throw notFoundError("Bank import not found");
      }
    }

    const run = await ReconciliationRun.create({
      organizationId,
      bankImportId: bankImportId ?? null,
      status: "QUEUED",
    });

    if (this.enqueuer) {
      await this.enqueuer.enqueue({
        runId: run.id,
        organizationId,
      });
    }

    return {
      run_id: run.id,
      status: run.status,
    };
  }

  async getRunById(organizationId: string, id: string) {
    const run = await ReconciliationRun.findOne({
      where: { id, organizationId },
      include: [{ model: ReconciliationMatch, as: "matches" }],
    });
    if (!run) {
      throw notFoundError("Reconciliation run not found");
    }
    return run;
  }

  async confirmMatch(organizationId: string, actorId: string, id: string) {
    return this.sequelize.transaction(async (transaction) => {
      const match = await ReconciliationMatch.findOne({
        where: { id, organizationId },
        transaction,
      });

      if (!match) {
        throw notFoundError("Reconciliation match not found");
      }
      if (match.status === "CONFIRMED") {
        return { match, idempotent: true };
      }
      if (match.status === "REJECTED") {
        throw conflictError("Cannot confirm a match that was already rejected");
      }

      const matchAmount = Number(match.allocatedMinor);

      const txn = await BankTransaction.findOne({
        where: { id: match.bankTransactionId, organizationId },
        transaction,
      });
      if (!txn) {
        throw notFoundError("Associated bank transaction not found");
      }

      const txnConfirmed = await ReconciliationMatch.findAll({
        where: {
          organizationId,
          bankTransactionId: txn.id,
          status: "CONFIRMED",
        },
        attributes: ["allocatedMinor"],
        transaction,
      });
      const txnAllocatedSoFar = txnConfirmed.reduce(
        (sum, m) => sum + Number(m.allocatedMinor),
        0,
      );
      if (txnAllocatedSoFar + matchAmount > Number(txn.amountMinor)) {
        throw conflictError(
          "Confirming this match would exceed the bank transaction available amount",
        );
      }

      const invoice = await Invoice.findOne({
        where: { id: match.invoiceId, organizationId },
        transaction,
      });
      if (!invoice) {
        throw notFoundError("Associated invoice not found");
      }

      const invConfirmed = await ReconciliationMatch.findAll({
        where: {
          organizationId,
          invoiceId: invoice.id,
          status: "CONFIRMED",
        },
        attributes: ["allocatedMinor"],
        transaction,
      });
      const invAllocatedSoFar = invConfirmed.reduce(
        (sum, m) => sum + Number(m.allocatedMinor),
        0,
      );
      if (invAllocatedSoFar + matchAmount > Number(invoice.totalMinor)) {
        throw conflictError(
          "Confirming this match would exceed the invoice total amount",
        );
      }

      await match.update(
        {
          status: "CONFIRMED",
          reviewedBy: actorId,
          reviewedAt: new Date(),
        },
        { transaction },
      );

      await AuditLog.create(
        {
          organizationId,
          actorId,
          entityType: "reconciliation_match",
          entityId: match.id,
          action: "RECONCILIATION_CONFIRMED",
          beforeJson: { status: "SUGGESTED" },
          afterJson: {
            status: "CONFIRMED",
            allocatedMinor: matchAmount,
          },
        },
        { transaction },
      );

      return { match, idempotent: false };
    });
  }

  async rejectMatch(organizationId: string, actorId: string, id: string) {
    return this.sequelize.transaction(async (transaction) => {
      const match = await ReconciliationMatch.findOne({
        where: { id, organizationId },
        transaction,
      });

      if (!match) {
        throw notFoundError("Reconciliation match not found");
      }
      if (match.status === "REJECTED") {
        return { match, idempotent: true };
      }
      if (match.status === "CONFIRMED") {
        throw conflictError("Cannot reject a match that was already confirmed");
      }

      await match.update(
        {
          status: "REJECTED",
          reviewedBy: actorId,
          reviewedAt: new Date(),
        },
        { transaction },
      );

      await AuditLog.create(
        {
          organizationId,
          actorId,
          entityType: "reconciliation_match",
          entityId: match.id,
          action: "RECONCILIATION_REJECTED",
          beforeJson: { status: "SUGGESTED" },
          afterJson: { status: "REJECTED" },
        },
        { transaction },
      );

      return { match, idempotent: false };
    });
  }

  async executeRun(runId: string, organizationId: string): Promise<number> {
    const run = await ReconciliationRun.findOne({
      where: { id: runId, organizationId },
    });
    if (!run) {
      throw new Error(`ReconciliationRun ${runId} not found`);
    }
    if (run.status === "COMPLETED") {
      return run.candidatesCreated;
    }

    await run.update({ status: "RUNNING", startedAt: new Date() });

    try {
      const invoices = await Invoice.findAll({
        where: { organizationId, status: "VALIDATED" },
        include: [{ model: Vendor, as: "vendor" }],
      });

      const txnWhere: Record<string, unknown> = {
        organizationId,
        amountMinor: { [Op.gt]: 0 },
      };
      if (run.bankImportId) {
        txnWhere.bankImportId = run.bankImportId;
      }

      const transactions = await BankTransaction.findAll({ where: txnWhere });

      const confirmedMatches = await ReconciliationMatch.findAll({
        where: { organizationId, status: "CONFIRMED" },
        attributes: ["invoiceId", "bankTransactionId", "allocatedMinor"],
      });

      const confirmedByInvoice = new Map<string, number>();
      const confirmedByTxn = new Map<string, number>();
      for (const m of confirmedMatches) {
        const amt = Number(m.allocatedMinor);
        confirmedByInvoice.set(
          m.invoiceId,
          (confirmedByInvoice.get(m.invoiceId) ?? 0) + amt,
        );
        confirmedByTxn.set(
          m.bankTransactionId,
          (confirmedByTxn.get(m.bankTransactionId) ?? 0) + amt,
        );
      }

      let candidatesCreated = 0;

      await this.sequelize.transaction(async (transaction) => {
        for (const inv of invoices) {
          const remainingMinor =
            Number(inv.totalMinor) - (confirmedByInvoice.get(inv.id) ?? 0);
          if (remainingMinor <= 0) continue;

          const vendor = inv.get("vendor") as Vendor | undefined;

          for (const txn of transactions) {
            const availableMinor =
              Number(txn.amountMinor) - (confirmedByTxn.get(txn.id) ?? 0);
            if (availableMinor <= 0) continue;

            const candidate = scoreReconciliationCandidate(
              {
                id: inv.id,
                invoiceNumber: inv.invoiceNumber,
                invoiceDate: inv.invoiceDate,
                dueDate: inv.dueDate,
                currency: inv.currency,
                remainingMinor,
                vendorNormalizedName: vendor?.normalizedName ?? null,
              },
              {
                id: txn.id,
                transactionDate: txn.transactionDate,
                availableMinor,
                currency: txn.currency,
                description: txn.description,
                counterpartyNormalized: txn.counterpartyNormalized,
                externalReference: txn.externalReference,
              },
            );

            if (!candidate) continue;

            const [, created] = await ReconciliationMatch.findOrCreate({
              where: {
                organizationId,
                invoiceId: candidate.invoiceId,
                bankTransactionId: candidate.bankTransactionId,
              },
              defaults: {
                organizationId,
                reconciliationRunId: run.id,
                invoiceId: candidate.invoiceId,
                bankTransactionId: candidate.bankTransactionId,
                allocatedMinor: candidate.allocatedMinor,
                score: candidate.score.toFixed(3),
                matchType: candidate.matchType,
                reasonCodes: candidate.reasonCodes,
                status: "SUGGESTED",
              },
              transaction,
            });

            if (created) {
              candidatesCreated++;
            }
          }
        }

        await run.update(
          {
            status: "COMPLETED",
            candidatesCreated,
            finishedAt: new Date(),
          },
          { transaction },
        );
      });

      return candidatesCreated;
    } catch (err) {
      await run.update({
        status: "FAILED",
        errorMessage: err instanceof Error ? err.message : "Unknown error",
        finishedAt: new Date(),
      });
      throw err;
    }
  }
}
