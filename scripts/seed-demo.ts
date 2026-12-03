import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadEnv } from "../src/config/env.js";
import { initDatabaseModels } from "../src/database/associations.js";
import { BankImport } from "../src/database/models/bank-import.model.js";
import { BankTransaction } from "../src/database/models/bank-transaction.model.js";
import { InvoiceItem } from "../src/database/models/invoice-item.model.js";
import { Invoice } from "../src/database/models/invoice.model.js";
import { OrganizationMember } from "../src/database/models/organization-member.model.js";
import { Organization } from "../src/database/models/organization.model.js";
import { ReviewTask } from "../src/database/models/review-task.model.js";
import { User } from "../src/database/models/user.model.js";
import { Vendor } from "../src/database/models/vendor.model.js";
import { createSequelize } from "../src/database/sequelize.js";
import { hashPassword } from "../src/modules/auth/password.js";
import { parseBankCsv } from "../src/modules/bank-transactions/csv-parser.js";
import { computeSha256 } from "../src/modules/documents/file-validator.js";

async function seedDemo(): Promise<void> {
  const env = loadEnv();
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo credentials in production");
  }

  const sequelize = createSequelize(env.DATABASE_URL);
  initDatabaseModels(sequelize);

  try {
    await sequelize.authenticate();

    const demoEmail = "demo@ledgerai.local";
    let user = await User.findOne({ where: { email: demoEmail } });
    if (!user) {
      user = await User.create({
        email: demoEmail,
        passwordHash: await hashPassword("DemoPass123!"),
      });
    }

    const [org] = await Organization.findOrCreate({
      where: { name: "LedgerAI Demo Corp" },
      defaults: { name: "LedgerAI Demo Corp" },
    });

    await OrganizationMember.findOrCreate({
      where: { organizationId: org.id, userId: user.id },
      defaults: { organizationId: org.id, userId: user.id, role: "owner" },
    });

    const [vendorAbc] = await Vendor.findOrCreate({
      where: { organizationId: org.id, normalizedName: "ABC TECHNOLOGIES PVT LTD" },
      defaults: {
        organizationId: org.id,
        normalizedName: "ABC TECHNOLOGIES PVT LTD",
        gstin: "27ABCDE1234F1Z0",
      },
    });

    const [inv1, inv1Created] = await Invoice.findOrCreate({
      where: { organizationId: org.id, invoiceNumber: "INV-1001" },
      defaults: {
        organizationId: org.id,
        vendorId: vendorAbc.id,
        invoiceNumber: "INV-1001",
        invoiceDate: "2026-11-20",
        dueDate: "2026-12-20",
        currency: "INR",
        subtotalMinor: 5000000,
        cgstMinor: 450000,
        sgstMinor: 450000,
        igstMinor: 0,
        totalMinor: 5900000,
        status: "VALIDATED",
        confidence: "0.940",
      },
    });

    if (inv1Created) {
      await InvoiceItem.create({
        invoiceId: inv1.id,
        description: "Laptop Workstation",
        quantity: "1",
        unitPriceMinor: 5000000,
        taxableMinor: 5000000,
        taxRate: "18",
        taxMinor: 900000,
        lineTotalMinor: 5900000,
      });
    }

    const [invReview, invReviewCreated] = await Invoice.findOrCreate({
      where: { organizationId: org.id, invoiceNumber: "INV-REVIEW-1" },
      defaults: {
        organizationId: org.id,
        vendorId: vendorAbc.id,
        invoiceNumber: "INV-REVIEW-1",
        invoiceDate: "2026-11-22",
        currency: "INR",
        subtotalMinor: 1000000,
        cgstMinor: 90000,
        sgstMinor: 90000,
        igstMinor: 0,
        totalMinor: 1200000, // Deliberate arithmetic mismatch
        status: "NEEDS_REVIEW",
        confidence: "0.720",
      },
    });

    if (invReviewCreated) {
      await ReviewTask.create({
        organizationId: org.id,
        invoiceId: invReview.id,
        reasonCodes: ["GRAND_TOTAL_MISMATCH", "LOW_CONFIDENCE_OR_MISSING_FIELDS"],
        status: "PENDING_REVIEW",
      });
    }

    const csvPath = path.resolve("tests/fixtures/demo-bank-statement.csv");
    const csvBuffer = await readFile(csvPath);
    const checksum = computeSha256(csvBuffer);

    const existingImport = await BankImport.findOne({
      where: { organizationId: org.id, checksum },
    });

    if (!existingImport) {
      const parsed = parseBankCsv(csvBuffer.toString("utf8"));
      const bankImport = await BankImport.create({
        organizationId: org.id,
        filename: "demo-bank-statement.csv",
        checksum,
        status: "COMPLETED",
        totalRows: parsed.totalRows,
        importedCount: parsed.validRows.length,
        skippedCount: 0,
        invalidCount: parsed.rowErrors.length,
        rowErrors: parsed.rowErrors,
        importedBy: user.id,
      });

      const seen = new Set<string>();
      for (const row of parsed.validRows) {
        if (seen.has(row.dedupKey)) continue;
        seen.add(row.dedupKey);
        await BankTransaction.findOrCreate({
          where: { organizationId: org.id, dedupKey: row.dedupKey },
          defaults: {
            organizationId: org.id,
            bankImportId: bankImport.id,
            rowNumber: row.rowNumber,
            externalReference: row.externalReference,
            dedupKey: row.dedupKey,
            transactionDate: row.transactionDate,
            amountMinor: row.amountMinor,
            currency: row.currency,
            description: row.description,
            counterparty: row.counterparty,
            counterpartyNormalized: row.counterpartyNormalized,
          },
        });
      }
    }

    console.info(
      JSON.stringify({
        event: "demo_seed_completed",
        organizationId: org.id,
        demoEmail,
      }),
    );
  } finally {
    await sequelize.close();
  }
}

seedDemo().catch((err) => {
  console.error("Demo seed failed:", err);
  process.exit(1);
});
