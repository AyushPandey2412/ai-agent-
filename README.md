# LedgerAI — AI Invoice Processing & Financial Reconciliation Backend

LedgerAI is a multi-tenant backend that accepts invoice documents and bank statements, extracts structured financial data, validates it with deterministic rules, routes uncertain cases to human review, reconciles invoices against bank transactions, exports auditable reports, delivers signed webhooks, and answers questions over validated records using tenant-scoped RAG.

> **Core Principle:** Use AI for extraction and explanations, **never** as the authority for financial calculations or compliance decisions.

---

## Architecture

```text
Client (LedgerAI web app / curl / Postman)
   │
   ▼ HTTPS
Fastify API (apps/api)
   ├── Auth & Tenant Isolation (JWT + organization_members)
   ├── Uploads (magic-byte check + SHA-256 + private StorageAdapter) -> 202 Accepted
   ├── Reviews, Corrections & Audit Logs
   ├── Bank CSV Import (decimal-safe minor units + dedup_key)
   ├── Reports (CSV export with formula-injection protection)
   ├── Webhooks (AES-256-GCM secrets + HMAC-SHA256 + replay window)
   └── RAG Chat (SQL aggregation + pgvector cosine retrieval)
   │
   ├──► PostgreSQL + pgvector (Source of truth)
   ├──► Private Object Store (./.data/uploads in local dev)
   └──► Redis + BullMQ
           │
           ▼
Worker Process (apps/worker)
   ├── document-processing: OCR -> LLM (untrusted text tags) -> Strict Zod -> Deterministic Rules
   ├── reconciliation:      Explainable scoring (amount, ref, vendor, date)
   ├── webhook-delivery:    Signed HTTP delivery with exponential backoff
   └── rag-indexing:        Versioned chunking + embedding (retires old chunks)
```

---

## Document Processing Lifecycle

```text
RECEIVED ─► STORED ─► QUEUED ─► EXTRACTING_TEXT ─► STRUCTURING ─► VALIDATING
                                                                     ├──► READY_FOR_RECONCILIATION
                                                                     ├──► NEEDS_REVIEW (ReviewTask created)
                                                                     └──► FAILED (retryable / terminal)
```

Document processing status is tracked separately from invoice validation/review status.

---

## Quick Start

### 1. Prerequisites
- Node.js 22+
- npm 10+
- Docker & Docker Compose

### 2. Setup & Run
```bash
npm install
cp .env.example .env
docker compose up -d
npm run db:migrate
npm run db:seed
```

Start the API, Worker, and web app in separate terminals:
```bash
npm run dev:api
npm run dev:worker
npm run dev:web
```

The web app runs at `http://localhost:3001`. Copy `apps/web/.env.example` to
`apps/web/.env.local` if the API is not running at its default
`http://localhost:3000` URL. Sign in with an account you registered or the
local demo credentials below. In development, choose **Open sample UI preview**
on the sign-in page to browse with sample records without an API account.
Preview mode is read-only and is not available in production.

The workspace includes invoice and document operations, bank CSV imports,
reconciliation review, filtered invoice exports, cited LedgerAI Q&A, vendor
management, and webhook endpoint/delivery history. Live data requires a signed-in
account; the local preview uses clearly labeled sample records.

Verify API health:
```bash
curl http://localhost:3000/health
```

### Demo Credentials (Local/Dev Only)
- **Email:** `demo@ledgerai.local`
- **Password:** `DemoPass123!`

---

## Environment Variables

See [.env.example](.env.example):
- `NODE_ENV`, `PORT`, `API_BASE_URL`
- `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET` (min 32 chars)
- `STORAGE_PROVIDER`, `LOCAL_STORAGE_DIR`, `MAX_UPLOAD_BYTES`
- `OCR_PROVIDER` (`local`), `LLM_PROVIDER` (`mock` or `openai`), `LLM_API_KEY`, `LLM_MODEL`, `EMBEDDING_MODEL`, `AI_REQUEST_TIMEOUT_MS`

---

## Key API Endpoints

| Method + Path | Purpose |
|---|---|
| `GET /health` | Database & Redis connectivity check |
| `POST /v1/auth/register` / `login` | User registration and JWT login |
| `POST /v1/organizations` / `GET` | Create/list organizations |
| `POST /v1/vendors` / `GET` | Tenant-scoped vendor management |
| `POST /v1/documents` | Upload PDF/JPEG/PNG (`202 Accepted`) |
| `GET /v1/documents` / `:id` | List/inspect document status |
| `GET /v1/invoices` / `:id` | List/inspect invoices & line items |
| `PATCH /v1/invoices/:id` | Correct invoice fields with audit trail |
| `GET /v1/reviews` | List pending/resolved review tasks |
| `POST /v1/reviews/:id/approve` / `reject` | Idempotent approval/rejection |
| `POST /v1/bank-imports` / `GET :id` | Validated CSV import with row errors |
| `POST /v1/reconciliations` / `GET :id` | Start/inspect reconciliation run (`202`) |
| `POST /v1/reconciliation-matches/:id/confirm` / `reject` | Confirm (with over-allocation guard) or reject |
| `GET /v1/reports/invoices.csv` | Filtered CSV export |
| `POST /v1/webhooks/endpoints` / `GET` | Manage signed webhook endpoints |
| `GET /v1/webhooks/deliveries` | Inspect webhook delivery history |
| `POST /v1/chat/ask` | Tenant-isolated RAG Q&A with citations |

---

## Testing & AI Evaluation

```bash
npm run typecheck
npm run typecheck:web
npm run build
npm run build:web
npm test
npm run eval:extraction
```

---

## Known Limitations
- **Local OCR fallback:** Searchable PDFs are extracted with `pdf-parse`; scanned image OCR uses a pluggable fallback hook until a cloud/Tesseract OCR adapter is configured.
- **GST compliance:** GSTIN check-digit validation and CGST/SGST vs. IGST arithmetic checks are accounting aids, not statutory GST filing or legal compliance guarantees.
- **Demo/local storage:** `LocalStorageAdapter` stores files on local disk; swap in an S3/GCS adapter implementing `StorageAdapter` for multi-node production deployments.
