# Soulmate 2.0 — Database Backup, Cutover & Rollback Runbook

---

## 1. Backup & Recovery Policy

- **MongoDB Atlas Continuous Cloud Backups & Point-in-Time Recovery (PITR):** Enable on production cluster prior to Phase 12 launch with daily snapshots and 7–35 day PITR window.
- **Pre-Migration Snapshot:** Mandatory on-demand Atlas snapshot of both `metrimonyDB` (source) and `soulmate_v2_prod` (target) immediately before executing `npm run db:migrate`.
- **Legacy Preservation Guarantee:** Legacy `metrimonyDB` is accessed with a **read-only** MongoDB user during migration and is never altered, renamed, or dropped.

---

## 2. Safe Migration & Cutover Sequence (Phase 12)

1. Place legacy application in brief read-only maintenance notice.
2. Take fresh MongoDB Atlas snapshots of `metrimonyDB` and `soulmate_v2_prod`.
3. Run `npm run db:migrate:dry` against production read-only source and review `conflicts`, `orphans`, and `errors` counts.
4. Resolve any reported UID/email conflicts before proceeding.
5. Set `MIGRATION_ALLOW_EXECUTE=true` temporarily in a secure local/CI operator session and run `npm run db:migrate -- --execute`.
6. Run `npm run db:indexes` on `soulmate_v2_prod` and verify index counts match `DATABASE_INDEX_STRATEGY.md`.
7. Verify record reconciliation counts (`scanned === valid + skipped`) and test `/api/health`.
8. Unset `MIGRATION_ALLOW_EXECUTE` immediately (`MIGRATION_ALLOW_EXECUTE=false`).

---

## 3. Rollback Procedures

- **Scenario A — Migration Script Error Mid-Run:**
  - `db:migrate` uses idempotent `$setOnInsert` upserts by `_id` and never touches `metrimonyDB`. Fix the data issue and re-run, or restore `soulmate_v2_prod` to the pre-migration snapshot.
- **Scenario B — Post-Cutover Application Regression:**
  - Because `metrimonyDB` remains 100% untouched, repoint production DNS/Vercel alias back to the legacy deployment immediately with zero legacy data loss.
- **Scenario C — Accidental Bad Schema/Index Change:**
  - Never auto-drop indexes in app startup. Drop only the specific problematic new index manually in Atlas Shell / Compass after verification.
