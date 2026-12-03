# LedgerAI — Setup, API Keys & Remaining Checklist

This guide covers everything you need to run LedgerAI locally, configure optional API keys, test the full end-to-end workflow with `curl`, and see what is done vs. what remains for production.

---

## 1. What Is Already Done (Phases 0–10)

All 11 phases of the blueprint are implemented and verified (`npm test`: 17 test files, 69 tests passing):
- **API & Auth (`apps/api`):** Fastify REST API with versioned routes under `/v1`, JWT auth (`scrypt`), and strict multi-tenant isolation (`organization_id`).
- **Database (`src/database`):** 9 Umzug migrations (`users`, `organizations`, `organization_members`, `vendors`, `documents`, `document_jobs`, `document_extractions`, `invoices`, `invoice_items`, `review_tasks`, `audit_logs`, `bank_imports`, `bank_transactions`, `reconciliation_runs`, `reconciliation_matches`, `webhook_endpoints`, `webhook_deliveries`, `invoice_chunks` with `pgvector`).
- **Workers (`apps/worker`):** BullMQ workers for `document-processing`, `reconciliation`, `webhook-delivery`, and `rag-indexing`.
- **Financial Safety:** Integer minor-unit (paise) arithmetic, deterministic validation rules, GSTIN Mod-36 check-digit validation, idempotent human review, over-allocation guards, CSV formula-injection escaping, and HMAC-SHA256 signed webhooks.
- **Scripts & Docker:** `Dockerfile`, `docker-compose.yml`, `scripts/seed-demo.ts`, `scripts/evaluate-extraction.ts`, and 20 synthetic invoice + bank CSV fixtures.

---

## 2. What Is Remaining (Local Setup & Optional Upgrades)

### A. Required Local Setup (Before Running)
1. **Create `.env` from `.env.example`:**
   ```bash
   cp .env.example .env
   ```
2. **Set `JWT_SECRET` in `.env`:**
   Must be at least 32 characters. Generate a strong local secret with:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. **Start PostgreSQL (`pgvector`) & Redis:**
   ```bash
   docker compose up -d
   ```
4. **Run database migrations & seed demo data:**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
5. **Start API and Worker in two terminals:**
   ```bash
   npm run dev:api
   npm run dev:worker
   ```

### B. API Keys & External Providers (Optional for Local, Required for Real AI)
By default, `.env.example` uses `LLM_PROVIDER=mock` and `OCR_PROVIDER=local` so everything works **without** any paid API keys.

| Variable | Default | When to Change & Where to Get It |
|---|---|---|
| `LLM_PROVIDER` | `mock` | Change to `openai` when you want real LLM extraction & embeddings. |
| `LLM_API_KEY` | *(empty)* | Required if `LLM_PROVIDER=openai`. Create a key at `https://platform.openai.com/api-keys`. |
| `LLM_MODEL` | `gpt-4o-mini` | Any OpenAI JSON-mode chat model (e.g., `gpt-4o-mini`, `gpt-4o`). |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Must output 1536 dimensions to match `invoice_chunks.embedding vector(1536)`. |
| `OCR_PROVIDER` | `local` | `local` uses `pdf-parse` for searchable PDFs. For scanned images/PDFs, plug a vendor (Tesseract, AWS Textract, or Google Document AI) into `src/integrations/ocr/`. |
| `STORAGE_PROVIDER` | `local` | Stores files in `./.data/uploads`. For multi-node production, implement an S3/GCS adapter behind `StorageAdapter` in `src/integrations/storage/`. |

### C. Optional Production / Portfolio Upgrades
- **Live DB/Redis integration tests:** Add a test suite that runs against Docker Postgres + Redis (the current 69 tests mock DB/Redis).
- **Scanned-image OCR:** Wire Tesseract or a cloud OCR adapter into `LocalOcrAdapter`'s fallback hook.
- **Frontend (optional):** The blueprint intentionally excludes a frontend (`curl` / Postman only), though a React/Vite UI can be added under `apps/web` later.
- **Security:** Rotate any GitHub Personal Access Token if it was pasted in chat/terminal.

---

## 3. End-to-End `curl` Demo Walkthrough

### 1. Health Check
```bash
curl http://localhost:3000/health
```

### 2. Login with Seeded Demo User
```bash
curl -s -X POST http://localhost:3000/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@ledgerai.local","password":"DemoPass123!"}'
```
Copy `accessToken` into `TOKEN`:
```bash
export TOKEN="<paste_accessToken>"
```

### 3. Check Demo Organization
```bash
curl -s http://localhost:3000/v1/organizations \
  -H "Authorization: Bearer $TOKEN"
```
If you belong to multiple organizations, pass `-H "x-organization-id: <ORG_ID>"`.

### 4. Upload an Invoice (`202 Accepted`)
```bash
curl -s -X POST http://localhost:3000/v1/documents \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@/path/to/sample-invoice.pdf"
```

### 5. List Invoices & Review Tasks
```bash
curl -s http://localhost:3000/v1/invoices -H "Authorization: Bearer $TOKEN"
curl -s http://localhost:3000/v1/reviews -H "Authorization: Bearer $TOKEN"
```

### 6. Approve a Review Task (Idempotent)
```bash
curl -s -X POST http://localhost:3000/v1/reviews/<REVIEW_ID>/approve \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"note":"Verified against source PDF"}'
```

### 7. Import Bank Statement CSV
```bash
curl -s -X POST http://localhost:3000/v1/bank-imports \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@tests/fixtures/demo-bank-statement.csv"
```

### 8. Run Reconciliation & Confirm a Match
```bash
curl -s -X POST http://localhost:3000/v1/reconciliations \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{}'

# Check run results:
curl -s http://localhost:3000/v1/reconciliations/<RUN_ID> \
  -H "Authorization: Bearer $TOKEN"

# Confirm a suggested match:
curl -s -X POST http://localhost:3000/v1/reconciliation-matches/<MATCH_ID>/confirm \
  -H "Authorization: Bearer $TOKEN"
```

### 9. Export Filtered CSV Report
```bash
curl -s "http://localhost:3000/v1/reports/invoices.csv?status=VALIDATED" \
  -H "Authorization: Bearer $TOKEN"
```

### 10. Ask Your Invoices (RAG Chat)
```bash
curl -s -X POST http://localhost:3000/v1/chat/ask \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"question":"What is the total amount of validated invoices?"}'
```

---

## 4. Verification & Evaluation Commands
```bash
npm run typecheck       # TypeScript check
npm run build           # Compile to dist/
npm test                # 17 test files, 69 unit tests
npm run eval:extraction # Run 20-invoice extraction evaluation
```
