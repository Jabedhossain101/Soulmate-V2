# Soulmate 2.0 — Environment Setup Guide

---

## 1. Local Setup

1. Copy `.env.example` to `.env.local` inside `soulmate-v2/`:
   ```bash
   cp .env.example .env.local
   ```
2. Populate only the variables needed for your current phase.
3. **Never** commit `.env.local` (it is blocked by `.gitignore`).
4. **Never** point `MONGODB_URI` to the legacy production database (`metrimonyDB`). `src/lib/database/mongoose.ts` actively blocks connections to `metrimonyDB` in non-production environments.

---

## 2. Environment Variable Reference

| Variable | Scope | Phase Required | Purpose |
|---|---|---|---|
| `NODE_ENV` | Server | Phase 2 | Runtime mode (`development` / `test` / `production`) |
| `NEXT_PUBLIC_APP_URL` | Public | Phase 2 | Canonical app URL (`http://localhost:3000` locally) |
| `LOG_LEVEL` | Server | Phase 2 | Structured log verbosity (`debug` / `info` / `warn` / `error`) |
| `MONGODB_URI` | Server | Phase 3 | Isolated dev/staging/prod MongoDB Atlas connection string |
| `MONGODB_DB_NAME` | Server | Phase 3 | Explicit MongoDB database name (e.g., `soulmate_v2_dev`) |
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
- **Phased enforcement:** Future-phase credentials are optional during Phase 2 so the foundation boots and tests cleanly without fake credentials. Any service that requires a specific key invokes `requireServerEnvKey("KEY_NAME")` at runtime.
