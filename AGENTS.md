<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project Persistence & Architecture Rules (Soulmate 2.0)

- **Primary Database:** PostgreSQL (Neon Serverless) with **Drizzle ORM** (`src/server/db/schema/`, `src/lib/database/`, `drizzle/`).
- **No MongoDB/Mongoose Runtime:** Never import `mongoose` or `mongodb` anywhere inside `src/`. The `mongodb` devDependency is strictly isolated to the optional legacy one-time import CLI (`scripts/db-import-legacy.ts`).
- **Database Isolation:** All DB access enforces `DATABASE_ENV` + explicit database name validation via `src/lib/database/guard.ts` and `assertConnectedDatabaseIdentity()`. Never target `metrimonyDB` or production databases from dev/test scripts.
- **Privacy Segregation:** Biodata private contacts live physically separated in `biodata_private_contacts` and are only returned via `serializeBiodata()` when `canViewPrivateContact()` authorizes access.
- **Migrations & Schema Changes:** Always modify `src/server/db/schema/*`, generate SQL migrations with `npm run db:generate`, review `drizzle/*.sql`, and apply with `npm run db:migrate`. Never run `drizzle-kit push` against production.
