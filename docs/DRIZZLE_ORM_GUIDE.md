# Soulmate 2.0 — Drizzle ORM Engineering Guide

This guide defines the mandatory conventions for authoring PostgreSQL schemas, queries, transactions, and migrations with Drizzle ORM in `soulmate-v2/`.

---

## 1. Core Files & Boundaries

| File / Directory | Purpose |
|---|---|
| `drizzle.config.ts` | Drizzle Kit CLI configuration (`schema: "./src/server/db/schema/index.ts"`, `out: "./drizzle"`, `dialect: "postgresql"`) |
| `src/server/db/schema/` | Modular PostgreSQL table, enum, constraint, index, and relation definitions |
| `src/lib/database/client.ts` | Singleton Neon Pool (`DATABASE_URL`) + direct client factory (`DATABASE_URL_UNPOOLED`) |
| `src/lib/database/transactions.ts` | `withTransaction(fn, options)` interactive transaction wrapper with opt-in retry for `40001`/`40P01` |
| `src/lib/database/errors.ts` | `mapPostgresError(err)` translating PostgreSQL SQLSTATE codes into typed `AppError` |
| `src/server/repositories/` | Domain data-access functions using explicit column projections and parameterized Drizzle builders |

> **Boundary Rule:** Every file in `src/lib/database/*` and `src/server/repositories/*` starts with `import "server-only"`. Client components and `src/schemas/*` must never import Drizzle or database modules.

---

## 2. Schema Authoring Rules

1. **Primary Keys:** Use `uuid("id").defaultRandom().primaryKey()` for all entity tables (or explicit composite primary keys for join/ledger tables such as `conversation_participants`, `message_deletions`, `legacy_id_mappings`).
2. **Naming Conventions:** Use `snake_case` for SQL table/column/index/constraint names and `camelCase` for TypeScript Drizzle properties.
3. **Timestamps:** Always use `timestamp("...", { withTimezone: true, mode: "date" })` (`TIMESTAMPTZ`) with `.defaultNow().notNull()` for `created_at`/`updated_at`.
4. **Native Enums:** Declare shared PostgreSQL enums in `src/server/db/schema/enums.ts` so invalid states are rejected at the database boundary as well as by Zod.
5. **Database Constraints:** Define `uniqueIndex`, `index`, `check`, and `.references(..., { onDelete: ... })` directly in the table callback so Drizzle Kit emits deterministic SQL migrations.
6. **Monetary Amounts:** Store amounts as integer minor units (`bigint({ mode: "number" })`) + 3-letter ISO `currency` (`varchar(3)`), never floating point.

---

## 3. Query & Transaction Patterns

### Parameterized Queries Only
Always use Drizzle operators (`eq`, `and`, `or`, `gte`, `lte`, `ilike`, `lt`, `inArray`, `sql\`...\``) so user input is bound as PostgreSQL parameters (`$1`, `$2`, ...). For `ILIKE` search filters, always sanitize wildcards via `escapeLikePattern()` from `src/lib/database/query-utils.ts`.

### Explicit Projections for Public Biodata
Never run `SELECT *` with a join to `biodata_private_contacts` for public listing queries. Public search (`biodataRepository.searchPublic`) selects strictly from `biodatas` and maps through `serializeBiodata(..., { viewerRole, isOwner, hasApprovedContactRequest })`.

### Interactive Transactions
Use `withTransaction()` whenever a business operation mutates multiple tables (e.g., creating a `biodatas` row + `biodata_private_contacts` row, or accepting an `interests` row + inserting `matches` + creating `conversations` + `conversation_participants`):

```ts
import { withTransaction } from "@/lib/database/transactions";

const result = await withTransaction(
  async (tx) => {
    // All queries inside use `tx`, never the root `db` singleton
    const [created] = await tx.insert(biodatas).values(values).returning();
    await tx.insert(biodataPrivateContacts).values({ biodataId: created.id, ...contact });
    return created;
  },
  { retryOnSerializationError: true },
);
```

### Error Handling
Catch raw driver errors at repository or service boundaries via `mapPostgresError(error)`:
- `23505` (`unique_violation`) -> `409 Conflict` (`CONFLICT`)
- `23503` (`foreign_key_violation`) -> `400 Bad Request` (`INVALID_REFERENCE`)
- `23514` (`check_violation`) -> `400 Bad Request` (`CONSTRAINT_VIOLATION`)
- `22P02` (`invalid_text_representation`, e.g., malformed UUID) -> `400 Bad Request` (`INVALID_INPUT`)
- `40001` / `40P01` (serialization / deadlock) -> retried by `withTransaction` when opted in, otherwise mapped to `409 Conflict`

---

## 4. Migration Workflow

1. Edit table definitions under `src/server/db/schema/`.
2. Generate a versioned SQL migration:
   ```bash
   npm run db:generate
   ```
3. Inspect the generated file in `drizzle/XXXX_*.sql` for unintended drops or lock-heavy alterations.
4. Apply against development/staging using the direct unpooled connection:
   ```bash
   npm run db:migrate
   ```
5. Commit both the schema TypeScript changes and the `drizzle/` folder (`*.sql` + `meta/*`) together.

> **Never** run `drizzle-kit push` against staging or production databases; always use committed, reviewed SQL migrations (`db:migrate`).
