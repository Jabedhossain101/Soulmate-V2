# Soulmate 2.0 — PostgreSQL & Drizzle Database Testing Guide

---

## 1. Test Pyramid & Commands

| Layer | Command | Target / Environment | What It Verifies |
|---|---|---|---|
| **Unit Tests** | `npm run test` | Vitest (`jsdom`), no external DB | Env validation, DB isolation guard (`guard.ts`), SQLSTATE error mapper (`errors.ts`), API response wrapper, Zod schemas, deterministic UUIDv5 & legacy migration transformers |
| **PostgreSQL Integration Tests** | `npm run test:integration` | Vitest (`node`, `vitest.integration.config.ts`) against real PostgreSQL (`soulmate_v2_test`) | Real Drizzle SQL migrations, unique/FK/CHECK/partial unique constraints, concurrent match deduplication, interactive transaction rollback, physical PII isolation + serializer privacy, idempotent seed & legacy import |
| **Migration Dry-Run CLI** | `npm run db:import:dry -- --fixtures` | Synthetic in-memory legacy fixtures (0 DB writes) | End-to-end deterministic mapping, UID conflict detection, orphan quarantine, summary reporting |
| **Playwright E2E** | `npm run test:e2e` | Live Next.js app + live Neon `neondb` | `/api/health` returning `200`, `readiness: "ready"`, live PostgreSQL `SELECT 1` status, and landing page smoke checks |

---

## 2. Integration Test Isolation (`tests/integration/database.integration.test.ts`)

**Critical Safety Rule:** Integration tests **never** execute destructive `TRUNCATE` statements against the development database (`neondb`).

How isolation works automatically:
1. If `TEST_DATABASE_URL` is set, the test runner validates it through `guard.ts` (`DATABASE_ENV=test`) and connects to that dedicated test database.
2. Otherwise, it derives a sibling `soulmate_v2_test` database URL from `DATABASE_URL_UNPOOLED`, checks `pg_database`, creates `soulmate_v2_test` if absent, and applies committed Drizzle migrations (`drizzle/`) cleanly.
3. Between test cases, tables in `soulmate_v2_test` are truncated via `TRUNCATE ... RESTART IDENTITY CASCADE` — leaving `neondb` completely untouched.

---

## 3. Verified Integration Test Coverage

1. **Constraints & Concurrency:**
   - Case-insensitive email uniqueness (`uniq_users_lower_email`) and `firebase_uid` uniqueness (`23505` -> `CONFLICT`).
   - Foreign key enforcement (`23503` -> `INVALID_REFERENCE`).
   - `CHECK` constraint enforcement (`age < 18`, self-favouriting, self-blocking, invalid payment refund bounds -> `23514` -> `CONSTRAINT_VIOLATION`).
   - Partial unique index on pending interests (`uniq_interests_pending_pair`) allowing re-send after decline.
   - Concurrent `createMatchFromInterest` calls resolving cleanly to a single canonical `matches` row (`user_a_id < user_b_id`).
2. **Interactive Transaction Rollback:**
   - Confirms that throwing inside `withTransaction()` rolls back earlier inserts atomically.
3. **Physical PII Segregation & Privacy Serializer:**
   - Confirms `biodataRepository.searchPublic()` never exposes `biodata_private_contacts`.
   - Confirms `serializeBiodata()` masks private contacts for strangers and unlocks them for owners, admins, and approved contact request holders.
4. **Seed & Legacy Import Idempotency:**
   - Runs `seedDevelopmentDatabase()` twice -> identical counts, zero duplicates.
   - Runs `runLegacyImport()` twice against fixture data -> identical counts, preserved `legacy_id_mappings`, exact `biodatas_biodata_id_seq` resync, and accurate `uidConflicts`/`orphans` reporting.
