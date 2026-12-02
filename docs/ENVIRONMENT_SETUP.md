# Soulmate 2.0 — Environment Setup Guide

---

## 1. Local Setup

1. Copy `.env.example` to `.env.local` inside `soulmate-v2/`:
   ```bash
   cp .env.example .env.local
   ```
2. Populate only the variables needed for your current phase. For Phase 3, configure `DATABASE_ENV=development`, `DATABASE_URL` (Neon pooled URL), and `DATABASE_URL_UNPOOLED` (Neon direct URL).
3. **Never** commit `.env.local` (it is blocked by `.gitignore`).
4. **Never** point `DATABASE_URL` or `DATABASE_URL_UNPOOLED` to a production database during local development or testing, and never point any runtime variable to legacy `metrimonyDB`. `src/lib/database/guard.ts` enforces strict environment-to-database identity rules independently of `NODE_ENV` alone.
5. **Never** paste real credentials into documentation, logs, tests, or git commits.

---

## 2. Environment Variable Reference

| Variable | Scope | Phase Required | Purpose |
|---|---|---|---|
| `NODE_ENV` | Server | Phase 2 | Runtime mode (`development` / `test` / `production`) |
| `NEXT_PUBLIC_APP_URL` | Public | Phase 2 | Canonical app URL (`http://localhost:3000` locally) |
| `LOG_LEVEL` | Server | Phase 2 | Structured log verbosity (`debug` / `info` / `warn` / `error`) |
| `DATABASE_ENV` | Server | Phase 3 | Explicit DB target environment (`development` / `test` / `staging` / `production`) — required alongside `NODE_ENV` |
| `DATABASE_URL` | Server | Phase 3 | Pooled Neon PostgreSQL connection string (`-pooler` endpoint, `sslmode=require`) for app runtime |
| `DATABASE_URL_UNPOOLED` | Server / CLI | Phase 3 | Direct Neon PostgreSQL connection string (non-pooler) for Drizzle migrations (`db:migrate`), `db:seed`, and DDL |
| `TEST_DATABASE_URL` | Test Only | Phase 3 | Optional dedicated PostgreSQL URL for `npm run test:integration`; if omitted, integration tests provision an isolated `soulmate_v2_test` DB |
| `LEGACY_MONGODB_URI` | CLI Only | Phase 3 / 12 | Optional read-only connection string for legacy `metrimonyDB` during `npm run db:import` (never loaded by Next.js runtime) |
| `LEGACY_MONGODB_DB_NAME` | CLI Only | Phase 3 / 12 | Legacy MongoDB source database name (`metrimonyDB`, default) |
| `MIGRATION_ALLOW_EXECUTE` | CLI Only | Phase 3 / 12 | Must be `"true"` to allow `npm run db:import -- --execute`; keep `"false"` otherwise |
| `NEXT_PUBLIC_FIREBASE_*` (6 vars) | Public | Phase 4 | Firebase Authentication Web SDK configuration |
| `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` | Public (Dev only) | Phase 4 | Optional local Firebase Auth Emulator host (`127.0.0.1:9099`; ignored in production) |
| `FIREBASE_ADMIN_PROJECT_ID` | Server | Phase 4 | Firebase Admin SDK project ID (must match `NEXT_PUBLIC_FIREBASE_PROJECT_ID`) |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | Server | Phase 4 | Firebase Admin SDK service account email |
| `FIREBASE_ADMIN_PRIVATE_KEY` | Server | Phase 4 | Firebase Admin SDK private key (newlines escaped as `\n`) |
| `FIREBASE_AUTH_EMULATOR_HOST` | Server (Dev only) | Phase 4 | Optional local Firebase Auth Emulator host (`127.0.0.1:9099`; blocked in production) |
| `AUTH_SESSION_MAX_AGE_SECONDS` | Server | Phase 4 | Session cookie lifetime in seconds (`300..1209600`, default `432000` = 5 days) |
| `AUTH_ADMIN_PROVISION_ALLOW` | CLI Only | Phase 4 | Must be `"true"` in operator shell to run `npm run auth:provision-admin`; keep `"false"` otherwise |
| `UPSTASH_REDIS_REST_URL` | Server | Phase 4 / 11 | Upstash Redis REST endpoint for distributed auth & API rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | Server | Phase 4 / 11 | Upstash Redis REST token |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Public | Phase 6 | Cloudinary cloud name for optimized image delivery |
| `CLOUDINARY_API_KEY` | Server | Phase 6 | Cloudinary signed upload API key |
| `CLOUDINARY_API_SECRET` | Server | Phase 6 | Cloudinary signed upload API secret |
| `ABLY_API_KEY` | Server | Phase 8 | Ably server key for scoped token generation & publishing |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Public | Phase 9 | Stripe.js client publishable key |
| `STRIPE_SECRET_KEY` | Server | Phase 9 | Stripe server secret key |
| `STRIPE_WEBHOOK_SECRET` | Server | Phase 9 | Stripe webhook signing secret (`whsec_...`) |

---

## 3. Validation & Redaction Architecture

- **Public config:** Validated in `src/config/env.ts` using Zod (`publicEnvSchema`).
- **Server config:** Validated in `src/config/env.server.ts` using Zod (`serverEnvSchema`) protected by `import "server-only"`.
- **Database isolation guard:** `src/lib/database/guard.ts` parses the PostgreSQL URI, enforces SSL (`sslmode=require` on remote hosts), checks `DATABASE_ENV`, rejects blocked legacy/production database names from dev/test contexts, and confirms live server identity (`SELECT current_database()`) via `assertConnectedDatabaseIdentity()`.
- **Log redaction:** `src/lib/security/logger.ts` automatically redacts `postgres://`, `postgresql://`, `mongodb://`, `mongodb+srv://`, tokens, secrets, passwords, and private keys before emitting JSON logs.
