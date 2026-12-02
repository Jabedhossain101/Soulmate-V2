# Soulmate 2.0 — Database Migration & Legacy Import Plan

This document covers **both** migration workflows in Soulmate 2.0:
1. **Schema Migrations (PostgreSQL / Drizzle Kit)** — versioned SQL DDL changes applied via `npm run db:migrate`.
2. **Legacy Data Import (MongoDB `metrimonyDB` -> PostgreSQL)** — one-time, idempotent, deterministic-UUID data migration via `npm run db:import:dry` and `npm run db:import`.

---

## 1. PostgreSQL Schema Migration Workflow (Drizzle Kit)

- **Migration Directory:** `soulmate-v2/drizzle/` (`0000_flaky_shape.sql` + `meta/_journal.json`).
- **Migration Runner:** `scripts/db-migrate.ts` using Drizzle's official `migrate()` function against `DATABASE_URL_UNPOOLED` (direct Neon connection) after validating database identity via `src/lib/database/guard.ts`.
- **Tracking Table:** Drizzle records applied migration hashes inside PostgreSQL (`drizzle.__drizzle_migrations`), guaranteeing idempotent repeated execution.
- **Rules:**
  - Never execute migrations automatically on Next.js app startup or inside API Route Handlers.
  - Always generate (`npm run db:generate`), review the generated `.sql` file, test on a Neon branch, and commit `drizzle/` alongside schema edits.
  - Never use `drizzle-kit push` against staging or production.

---

## 2. Legacy MongoDB (`metrimonyDB`) -> PostgreSQL Import Architecture

### Source Collections Audited in `legacy-server/index.js`
1. `users` -> `users`
2. `biodatas` -> `biodatas` + `biodata_private_contacts`
3. `favourites` -> `favourites`
4. `contactRequests` -> `contact_requests` (+ `payments` when payment method/amount exists)
5. `premiumRequests` -> `premium_requests`
6. `successStories` -> `success_stories`

*(Legacy `metrimonyDB` remains strictly read-only and untouched during import.)*

### Deterministic UUIDv5 Mapping & Idempotency
- `scripts/migrations/deterministic-uuid.ts` derives stable RFC 4122 UUIDv5 identifiers from `(legacyCollection, legacyObjectId)` using a fixed project namespace UUID.
- Every imported record is logged in `legacy_id_mappings (legacy_collection, legacy_object_id, target_table, target_uuid)` with `ON CONFLICT DO NOTHING`.
- Every target table (`users`, `biodatas`, `favourites`, `contact_requests`, `premium_requests`, `success_stories`) stores `legacy_mongo_id UNIQUE` and `legacy_migrated = true` so re-running the importer produces **zero duplicates**.
- After importing `biodatas`, the runner executes `SELECT setval(pg_get_serial_sequence('biodatas', 'biodata_id'), COALESCE((SELECT MAX(biodata_id) FROM biodatas), 1), true)` so new Soulmate 2.0 biodatas never collide with preserved legacy `biodataId` integers.

### Known Legacy Anomalies Handled Safely (`scripts/migrations/transformers.ts`)
| Legacy Anomaly | Transformation Strategy |
|---|---|
| `Chattagram` division spelling | Normalized to canonical `Chattogram` |
| Missing `age` on wizard biodatas | Derived deterministically from `dob` (validated `>= 18 && <= 100`; quarantined if invalid) |
| Inconsistent `role` / `isPremium` flags | Reconciled to normalized `users.role` (`user`/`admin`) + `users.membership_tier` (`free`/`premium`) |
| `email` vs `userEmail` in `contactRequests` | Coalesced cleanly and linked to `users.id` via normalized lowercase email |
| Duplicate emails or conflicting `firebaseUid` | **Never auto-merged:** flagged as `uidConflicts` / `skipped` in migration report for manual review |
| Orphan child records (missing parent user/biodata) | Quarantined cleanly into `orphans` report rather than crashing FK inserts |
| Private PII embedded in legacy `biodatas` | Split cleanly into `biodata_private_contacts` (1:1 FK) |

---

## 3. Execution Guardrails & Commands

1. **Synthetic Fixture Dry Run (zero DB writes, verified in CI/dev):**
   ```bash
   npm run db:import:dry -- --fixtures
   ```
2. **Real Legacy Read-Only Dry Run (Staging/Phase 12):**
   - Set `LEGACY_MONGODB_URI` (read-only user on a **cloned** staging snapshot of `metrimonyDB`) and `LEGACY_MONGODB_DB_NAME=metrimonyDB`.
   - Run `npm run db:import:dry` and inspect JSON counts, `uidConflicts`, and `orphans`.
3. **Controlled Execute Mode:**
   - Requires **both** CLI flag `--execute` AND explicit environment gate `MIGRATION_ALLOW_EXECUTE=true`.
   - Refuses to run against legacy DB as target or without verified PostgreSQL target identity.
   - Re-run twice on staging to verify idempotency (second run inserts 0 new rows and preserves exact row counts).
