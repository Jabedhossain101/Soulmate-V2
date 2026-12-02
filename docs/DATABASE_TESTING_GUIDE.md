# Soulmate 2.0 — Database Testing Guide

---

## 1. Test Tiers

| Tier | Command | Backing Engine | Purpose |
|---|---|---|---|
| **Unit Tests** | `npm run test` | In-process (no DB) | Isolation guardrails, operator-injection detection, Zod adult/strict validation, privacy policies, migration transformers, dry-run safety |
| **DB Integration Tests** | `npm run test:integration` | Ephemeral `mongodb-memory-server` (`soulmate_v2_test_integration`) | Real MongoDB index creation, `E11000` unique enforcement, partial indexes, self-ref validation, `select: false` PII stripping, cursor pagination, seed & migration idempotency |
| **Live Dev DB Check** | `npm run db:check` | Configured `soulmate_v2_dev` (`.env.local`) | Verifies live Atlas credentials, DB isolation guard, and ping |
| **Migration Dry-Run (Fixtures)** | `npm run db:migrate:dry -- --fixtures` | Synthetic fixtures (zero DB writes) | Verifies transformation counts, conflict/orphan detection, and JSON report |
| **E2E Smoke Tests** | `npm run test:e2e` | Next.js server + Playwright | Verifies `/api/health` readiness & app shell |

---

## 2. Safety Rules for Testing

1. **Never point integration tests at `metrimonyDB`, `soulmate_v2_dev`, or `soulmate_v2_prod`.** `tests/integration/database.integration.test.ts` cleans collections between tests and therefore runs strictly against an ephemeral local `MongoMemoryServer` named `soulmate_v2_test_integration`.
2. **Explain Plan Verification:** Once `soulmate_v2_dev` is configured with `MONGODB_URI`, run `npm run db:indexes`, `npm run db:seed`, and verify hot directory/inbox queries use `IXSCAN` (not `COLLSCAN`) via MongoDB Atlas Profiler or `.explain("executionStats")`.
