import type { QueryInterface } from "sequelize";

export async function up({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.sequelize.query("CREATE EXTENSION IF NOT EXISTS vector;");

  await queryInterface.sequelize.query(`
    CREATE TABLE invoice_chunks (
      id UUID PRIMARY KEY,
      organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      chunk_text TEXT NOT NULL,
      embedding vector(1536) NOT NULL,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await queryInterface.sequelize.query(`
    CREATE INDEX idx_invoice_chunks_org_active
      ON invoice_chunks (organization_id, is_active);
  `);

  await queryInterface.sequelize.query(`
    CREATE INDEX idx_invoice_chunks_org_invoice
      ON invoice_chunks (organization_id, invoice_id);
  `);
}

export async function down({ context: queryInterface }: { context: QueryInterface }): Promise<void> {
  await queryInterface.dropTable("invoice_chunks");
}
