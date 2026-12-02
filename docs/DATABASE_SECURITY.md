# Soulmate 2.0 — PostgreSQL Database Security Architecture

---

## 1. Environment & Target Isolation (`src/lib/database/guard.ts`)

1. **Explicit `DATABASE_ENV` Guard:** Database target safety never relies solely on `NODE_ENV`. Every connection validates `DATABASE_ENV` (`development | test | staging | production`) against the parsed PostgreSQL database name.
2. **Legacy & Production Protection:**
   - Legacy database name `metrimonyDB` is unconditionally rejected across all environments.
   - Production database names (`*prod*`, `soulmate_v2_prod`) are blocked in `development`, `test`, and `npm run db:seed`.
   - `assertConnectedDatabaseIdentity()` executes `SELECT current_database()` to verify the live PostgreSQL server matches the validated target.
3. **Mandatory TLS in Transit:** Remote PostgreSQL hosts (including Neon) must specify `sslmode=require` (or stricter `verify-ca` / `verify-full`). Non-TLS remote connections are rejected by `guard.ts`.

---

## 2. Physical PII Isolation & Privacy Enforcement

- **Database-Level Table Split:** Private contact details (`contact_email`, `mobile_number`, `residential_address`, `guardian_contact`, `internal_moderation_note`) reside exclusively in `biodata_private_contacts`, separate from public-facing `biodatas`.
- **Zero-Join Public Queries:** Public discovery queries (`biodataRepository.searchPublic`) read strictly from `biodatas` and never join `biodata_private_contacts`.
- **Policy-Gated Serialization:** `serializeBiodata()` (`src/server/services/biodata-serializer.ts`) delegates access checks to `canViewPrivateContact()` (`src/server/policies/biodata-privacy.policy.ts`). Private contacts are stripped (`privateContact: null, contactUnlocked: false`) unless the viewer is the owner, an admin, or holds a verified approved contact request / eligible membership entitlement.

---

## 3. SQL Injection & Input Safety

- **100% Parameterized Drizzle Queries:** All repository queries use Drizzle's parameterized builders (`eq`, `and`, `or`, `gte`, `lte`, `ilike`, `inArray`, tagged `sql`). No raw string interpolation of user input is permitted.
- **LIKE Wildcard Escaping:** `escapeLikePattern()` escapes `%`, `_`, and `\` before `ILIKE` filtering.
- **Strict Boundary Validation:** Zod schemas (`src/schemas/*`) + `parseUuid()` reject malformed UUIDs, operator-like filter keys (`assertSafeFilterInput`), and oversized page limits (`limit <= 50`) before hitting PostgreSQL.

---

## 4. Safe Error Handling & Secret Redaction

- **SQLSTATE Mapping (`src/lib/database/errors.ts`):** Raw PostgreSQL errors (table names, constraint internals, stack traces, hostnames) are never returned to clients. Known SQLSTATE codes (`23505`, `23503`, `23514`, `22P02`, `40001`, `40P01`) map to sanitized `AppError` responses with generic messages.
- **Structured Log Redaction (`src/lib/security/logger.ts`):** Automatically redacts `postgres://`, `postgresql://`, `mongodb://`, `mongodb+srv://`, passwords, tokens, API keys, and private keys before logging.
- **Server-Only Boundaries:** `src/config/env.server.ts`, `src/lib/database/*`, and `src/server/*` enforce `import "server-only"` so database credentials can never be bundled into client JavaScript.

---

## 5. Production Role & Least-Privilege Strategy (Phase 12)

- **Runtime App Role (`DATABASE_URL`):** Grant only `SELECT, INSERT, UPDATE, DELETE` on `public` tables and `USAGE, SELECT` on sequences — no `CREATE`, `DROP`, `ALTER`, or `SUPERUSER` privileges.
- **Migration Role (`DATABASE_URL_UNPOOLED`):** Used exclusively by CI/CD `npm run db:migrate` to apply reviewed `drizzle/*.sql` DDL changes.
- **Legacy Source Role (`LEGACY_MONGODB_URI`):** Strictly read-only (`read` role) on an isolated snapshot of `metrimonyDB`, used solely by the one-time CLI importer.
