# Soulmate 2.0 — Neon Serverless PostgreSQL Setup Guide

This guide describes how to configure and operate **Neon Serverless PostgreSQL** safely across development, test, staging, and production environments for `soulmate-v2/`.

> **Security Rule:** Never paste real connection strings, passwords, or private endpoint hostnames into documentation, source code, or git commits. All examples below use placeholders.

---

## 1. Connection Types (Pooled vs Direct)

Neon exposes two connection endpoints per branch:

| Variable | Endpoint Type | Used By | Why |
|---|---|---|---|
| `DATABASE_URL` | **Pooled** (`-pooler` hostname, PgBouncer) | Next.js App Router runtime, Route Handlers, `GET /api/health` | Handles high serverless concurrency without exhausting PostgreSQL connection limits |
| `DATABASE_URL_UNPOOLED` | **Direct** (non-pooler hostname) | `npm run db:migrate`, `npm run db:seed`, `npm run db:import`, `drizzle-kit` | Required for advisory locks, DDL migrations, and direct administrative tasks |

Both URLs **must** include `sslmode=require` on remote Neon hosts (enforced by `src/lib/database/guard.ts`).

---

## 2. Environment Isolation Strategy

Use separate Neon branches (or separate databases) per environment:

| Environment | `DATABASE_ENV` | Recommended Neon Branch / DB | Allowed Destructive Ops |
|---|---|---|---|
| Local Dev | `development` | `dev` branch (`neondb` or `soulmate_v2_dev`) | Seed & schema migrations |
| Integration Tests | `test` | Dedicated `soulmate_v2_test` DB (auto-created by `test:integration` or `TEST_DATABASE_URL`) | `TRUNCATE` between test cases |
| Staging | `staging` | `staging` branch (`soulmate_v2_staging`) | Migration & import dry-run/rehearsal |
| Production | `production` | `main` / `production` branch (`soulmate_v2_prod`) | Forward migrations only; **never** seed or truncate |

`src/lib/database/guard.ts` enforces strict environment isolation:
- Requires explicit `DATABASE_ENV` (never relies on `NODE_ENV` alone).
- Unconditionally blocks legacy `metrimonyDB` and production database names from `development` and `test` contexts.
- Verifies live server identity with `SELECT current_database()` (`assertConnectedDatabaseIdentity()`).

---

## 3. Local Developer Configuration

1. Copy the template:
   ```bash
   cp .env.example .env.local
   ```
2. Set your Neon development branch values in `.env.local`:
   ```dotenv
   DATABASE_ENV=development
   DATABASE_URL="postgresql://<role>:<password>@ep-example-pooler.<region>.aws.neon.tech/neondb?sslmode=require"
   DATABASE_URL_UNPOOLED="postgresql://<role>:<password>@ep-example.<region>.aws.neon.tech/neondb?sslmode=require"
   ```
3. Verify connectivity and database guard validation:
   ```bash
   npm run db:check
   ```
4. Apply versioned Drizzle SQL migrations:
   ```bash
   npm run db:migrate
   ```
5. Seed synthetic development data (idempotent):
   ```bash
   npm run db:seed
   ```

---

## 4. Serverless Pool Tuning (`src/lib/database/client.ts`)

- Uses `@neondatabase/serverless` `Pool` with `ws` WebSocket transport configured on `neonConfig.webSocketConstructor` so `db.transaction(...)` interactive transactions work reliably in Node.js and Vercel Serverless Functions.
- Caches the singleton `Pool` and Drizzle instance on `globalThis` across Next.js HMR reloads in development to prevent connection exhaustion.
- Conservative pool bounds (`max: 5` in dev / `10` in prod, `idleTimeoutMillis: 20_000`, `connectionTimeoutMillis: 10_000`) protect Neon compute limits under burst traffic.

---

## 5. Vercel Deployment Readiness

When deploying `soulmate-v2` to Vercel (Phase 12):
- Configure `DATABASE_ENV=production`, `DATABASE_URL` (Neon prod pooled), and `DATABASE_URL_UNPOOLED` (Neon prod direct) in Vercel Environment Variables (or Neon-Vercel integration for preview branches).
- Run `npm run db:migrate` in CI/CD against the target branch before promoting a release — never trigger DDL migrations inside Next.js request handlers.
- Verify `/api/health` returns HTTP `200` with `database.status: "ready"`.
