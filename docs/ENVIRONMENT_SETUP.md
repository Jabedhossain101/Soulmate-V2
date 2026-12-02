# Soulmate 2.0 — Environment Setup Guide

---

## 1. Local Setup

1. Copy `.env.example` to `.env.local` inside `soulmate-v2/`:
   ```bash
   cp .env.example .env.local
   ```
2. Populate only the variables needed for your current phase.
3. **Never** commit `.env.local` (it is blocked by `.gitignore`).
4. **Never** point `MONGODB_URI` or `MONGODB_DB_NAME` to the legacy production database (`metrimonyDB`). `src/lib/database/guard.ts` unconditionally rejects `metrimonyDB` in all environments.

---

## 2. Environment Variable Reference

| Variable | Scope | Phase Required | Purpose |
|---|---|---|---|
| `NODE_ENV` | Server | Phase 2 | Runtime mode (`development` / `test` / `production`) |
| `NEXT_PUBLIC_APP_URL` | Public | Phase 2 | Canonical app URL (`http://localhost:3000` locally) |
| `LOG_LEVEL` | Server | Phase 2 | Structured log verbosity (`debug` / `info` / `warn` / `error`) |
| `MONGODB_URI` | Server | Phase 3 | Isolated `soulmate_v2_dev` / `soulmate_v2_prod` Atlas connection string (least-privilege user) |
| `MONGODB_DB_NAME` | Server | Phase 3 | Explicit target DB name (`soulmate_v2_dev` locally, `soulmate_v2_prod` in prod) |
| `MIGRATION_SOURCE_MONGODB_URI` | CLI Only | Phase 3 / 12 | Read-only connection string for legacy `metrimonyDB` (never used by Next.js runtime) |
| `MIGRATION_SOURCE_DB_NAME` | CLI Only | Phase 3 / 12 | Legacy source DB name (`metrimonyDB`) |
| `MIGRATION_ALLOW_EXECUTE` | CLI Only | Phase 3 / 12 | Must be `"true"` to allow `db:migrate -- --execute`; keep `"false"` otherwise |
| `NEXT_PUBLIC_FIREBASE_*` (6 vars) | Public | Phase 4 | Firebase Authentication Web SDK configuration |
| `FIREBASE_ADMIN_PROJECT_ID` | Server | Phase 4 | Firebase Admin SDK project ID |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | Server | Phase 4 | Firebase Admin SDK service account email |
| `FIREBASE_ADMIN_PRIVATE_KEY` | Server | Phase 4 | Firebase Admin SDK private key (newlines escaped as `\n`) |
| `INITIAL_ADMIN_EMAILS` | Server | Phase 4 | Comma-separated verified bootstrap admin emails |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Public | Phase 6 | Cloudinary cloud name for optimized image delivery |
| `CLOUDINARY_API_KEY` | Server | Phase 6 | Cloudinary signed upload API key |
| `CLOUDINARY_API_SECRET` | Server | Phase 6 | Cloudinary signed upload API secret |
| `ABLY_API_KEY` | Server | Phase 8 | Ably server key for scoped token generation & publishing |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Public | Phase 9 | Stripe.js client publishable key |
| `STRIPE_SECRET_KEY` | Server | Phase 9 | Stripe server secret key |
| `STRIPE_WEBHOOK_SECRET` | Server | Phase 9 | Stripe webhook signing secret (`whsec_...`) |
| `UPSTASH_REDIS_REST_URL` | Server | Phase 11 | Upstash Redis REST endpoint for rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | Server | Phase 11 | Upstash Redis REST token |

---

## 3. Validation Architecture

- **Public config:** Validated in `src/config/env.ts` using Zod (`publicEnvSchema`).
- **Server config:** Validated in `src/config/env.server.ts` using Zod (`serverEnvSchema`) protected by `import "server-only"`.
- **Database allowlist:** `src/lib/database/guard.ts` verifies both `MONGODB_URI` path and `MONGODB_DB_NAME` against `soulmate_v2_dev`, `soulmate_v2_prod`, and `soulmate_v2_test*` independently of `NODE_ENV` alone.
