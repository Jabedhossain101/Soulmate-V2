# Soulmate 2.0 — PostgreSQL Backup, Recovery & Rollback Runbook

---

## 1. Neon Backup & Point-in-Time Recovery (PITR)

Neon Serverless PostgreSQL stores data in copy-on-write storage pages with continuous WAL history:
- **Instant Branching for Pre-Migration Snapshots:** Before applying any staging or production Drizzle migration or running `npm run db:import -- --execute`, create a named Neon branch snapshot (e.g., `pre-migration-YYYYMMDD-HHMM`) from the target branch.
- **Point-in-Time Restore (PITR):** Neon allows restoring a branch to any exact timestamp or LSN within the project's retention window without overwriting history.
- **Logical Backups (`pg_dump`):** Before Phase 12 production cutover, also capture an encrypted logical dump (`pg_dump --format=custom --no-owner`) into secure off-platform storage for compliance archival.

---

## 2. Schema Migration Rollback Strategy

1. **Additive-First Rule:** Structure production Drizzle migrations as additive changes (`CREATE TABLE`, `ADD COLUMN ... NULL`, `CREATE INDEX CONCURRENTLY` where needed) before removing deprecated columns in a follow-up release.
2. **Pre-Deploy Verification:** Every `drizzle/XXXX_*.sql` file is tested on an ephemeral Neon branch before merging to `main`.
3. **If a Migration Fails Mid-Deploy:**
   - Drizzle executes each migration statement deterministically against `DATABASE_URL_UNPOOLED`.
   - Do **not** deploy the new Next.js build until `npm run db:migrate` exits `0`.
   - If a schema regression is discovered post-deploy:
     - **Option A (Preferred — Forward Fix):** Author and apply a corrective forward Drizzle migration while keeping application compatibility.
     - **Option B (Emergency — Branch Restore):** Restore the Neon branch to the pre-migration PITR timestamp/branch snapshot and re-alias Vercel to the prior stable deployment.

---

## 3. Legacy Cutover & Refactor Rollback Safety

- **Legacy Isolation:** `legacy-client/`, `legacy-server/`, and legacy MongoDB `metrimonyDB` are never modified during development, staging rehearsal, or import execution.
- **Zero-Data-Loss Cutover Fallback:** During Phase 12 production cutover, if any unexpected issue occurs in `soulmate-v2`, traffic can be routed back to the legacy deployment immediately while Neon preserves the full audit trail (`legacy_id_mappings`, `audit_logs`).
- **Pre-PostgreSQL Code Checkpoint:** The superseded Phase 3 MongoDB/Mongoose implementation remains preserved in Git commit `8e919cc` (`Backup Phase 3 before PostgreSQL migration`) for audit reference.
