# Soulmate 2.0 — Database Security Controls

---

## 1. Least-Privilege MongoDB Atlas Credentials

Create separate database users per environment in MongoDB Atlas:

| Environment | Database | Recommended Atlas Role | Usage |
|---|---|---|---|
| **Local Dev / Staging** | `soulmate_v2_dev` | `readWrite` on `soulmate_v2_dev` ONLY | Next.js dev server, `db:seed`, `db:indexes` |
| **Migration Source** | `metrimonyDB` | `read` on `metrimonyDB` ONLY | Migration CLI (`MIGRATION_SOURCE_MONGODB_URI`) only |
| **Production App** | `soulmate_v2_prod` | `readWrite` on `soulmate_v2_prod` ONLY | Production Vercel deployment (Phase 12) |

Never reuse a cluster-wide `atlasAdmin` user in `.env.local` or Vercel environment variables.

---

## 2. Database Isolation Beyond `NODE_ENV`

`src/lib/database/guard.ts` enforces strict database allowlisting:
- **Legacy `metrimonyDB` Block:** Rejected unconditionally in ALL runtimes (`development`, `test`, `production`) if present in either `MONGODB_URI` path or `MONGODB_DB_NAME`.
- **Environment-to-DB Binding:**
  - `soulmate_v2_prod` is rejected unless `NODE_ENV === "production"`.
  - `soulmate_v2_dev` is rejected when `NODE_ENV === "production"`.
  - `soulmate_v2_test*` is rejected unless `NODE_ENV === "test"`.
- **Seed Protection (`assertSeedableDatabaseTarget`):** Refuses both `metrimonyDB` and `soulmate_v2_prod`.
- **URI-to-DB Consistency Check:** Rejects mismatched `MONGODB_DB_NAME` vs. URI path segment.

---

## 3. Query & Operator Injection Protection

- `assertNoMongoOperators()` (`src/lib/database/query-utils.ts`) recursively rejects keys starting with `$` or containing `.` in query/mutation objects.
- `escapeRegex()` sanitizes search strings before `RegExp` construction.
- `parseObjectId()` validates 24-hex ObjectIds prior to query execution.
- `parseSortSpec()` restricts sorting to an explicit per-collection allowlist.
- `BiodataModel` marks `privateContact` and `internalModerationNote` as `select: false` and strips them in `toJSON`, paired with `PUBLIC_BIODATA_EXCLUSION` in `biodataRepository`.

---

## 4. Audit Logging & Safe Error Handling

- `AuditLogModel` (`auditLogs`) is append-oriented (`timestamps: { createdAt: true, updatedAt: false }`). In production, true immutability should be complemented with Atlas user permissions restricting `delete`/`update` on `auditLogs`.
- `auditLogRepository.append()` runs `redactSensitiveData()` on `before`/`after` snapshots before persistence.
- `mapDatabaseError()` maps `E11000` duplicate-key and validation failures to sanitized `ConflictError` / `ValidationError` without leaking raw collection names, URIs, or stack traces.
