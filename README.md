# LedgerAI

Multi-tenant AI invoice processing and financial reconciliation backend.

> **Current status:** Phase 0 (Foundation — TypeScript, Fastify API, Zod environment validation, Docker Compose for PostgreSQL + Redis, and `/health` check).

## Prerequisites

- Node.js 22+
- npm 10+
- Docker & Docker Compose

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Create your local environment file:

```bash
cp .env.example .env
```

3. Start PostgreSQL and Redis:

```bash
docker compose up -d
```

4. Start the API in development mode:

```bash
npm run dev:api
```

5. Verify the health endpoint:

```bash
curl http://localhost:3000/health
```

## Scripts

- `npm run dev:api` — Start Fastify API with hot reload (`tsx watch`)
- `npm run typecheck` — Run TypeScript compiler checks (`tsc --noEmit`)
- `npm run build` — Compile TypeScript to `dist/`
- `npm test` — Run Vitest tests
