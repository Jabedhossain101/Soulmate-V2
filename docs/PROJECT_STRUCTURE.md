# Soulmate 2.0 — Project Structure & Architectural Boundaries

This document defines the modular folder architecture inside `soulmate-v2/` and the strict dependency boundaries between layers after the PostgreSQL + Drizzle ORM migration.

---

## 1. Directory Layout

```text
soulmate-v2/
├── .env.example                 # Documented environment variable template
├── .gitignore                   # Blocks secrets, build artifacts, test reports
├── .prettierrc                  # Code formatting rules
├── components.json              # shadcn/ui configuration (Tailwind v4 + Lucide)
├── drizzle.config.ts            # Drizzle Kit configuration (schema, dialect, migrations out/)
├── drizzle/                     # Versioned SQL migrations + meta snapshots (committed to Git)
│   ├── 0000_flaky_shape.sql     # Initial 20-table PostgreSQL schema, 25 enums, 38 indexes
│   ├── 0001_silky_luke_cage.sql # Phase 4 additive users auth lifecycle columns
│   └── meta/                    # Drizzle migration journal & schema snapshot
├── firebase.json                # Local Firebase Auth Emulator config (127.0.0.1:9099)
├── eslint.config.mjs            # Strict ESLint + Next.js + TypeScript + Prettier
├── next.config.ts               # Security headers, Cloudinary images, legacy redirects
├── playwright.config.ts         # Playwright E2E configuration
├── tsconfig.json                # Strict TypeScript (`noUncheckedIndexedAccess`, `noImplicitAny`)
├── vitest.config.ts             # Vitest unit test configuration (jsdom)
├── vitest.integration.config.ts # Vitest PostgreSQL integration configuration (node)
├── docs/                        # Phase 1, 2 & 3 PostgreSQL/Drizzle architecture & guides
├── scripts/                     # Controlled DB & migration CLI tools (never run on app startup)
│   ├── lib/load-env.ts          # CLI .env.local loader
│   ├── migrations/              # Legacy MongoDB -> PostgreSQL deterministic UUID & transformers
│   ├── db-check.ts              # Live Neon connectivity & DB identity guard verifier
│   ├── db-migrate.ts            # Drizzle SQL migration runner (uses DATABASE_URL_UNPOOLED)
│   ├── db-seed.ts               # Development-only idempotent synthetic PostgreSQL seed
│   ├── db-import-legacy.ts      # Safe legacy import CLI (--dry-run default, --fixtures, --execute)
│   └── auth-provision-admin.ts  # Operator-controlled audited admin role provisioning CLI
├── tests/
│   ├── mocks/server-only.ts     # Vitest server-only shim
│   ├── setup.ts                 # Testing Library / Vitest setup
│   ├── unit/                    # Fast isolated unit tests (39 tests)
│   ├── integration/             # Real PostgreSQL + Firebase Auth Emulator integration tests
│   └── e2e/                     # Playwright end-to-end specs (health + auth flows)
└── src/
    ├── proxy.ts                 # Next.js 16 lightweight optimistic session-cookie route guard
    ├── app/                     # Next.js App Router pages, layouts, and Route Handlers
    │   ├── (auth)/              # /login, /register, /forgot-password, /reset-password, /verify-email, /account-status
    │   ├── dashboard/           # Protected member dashboard & /dashboard/settings shells
    │   ├── admin/               # Protected admin RBAC boundary shell
    │   ├── api/health/route.ts  # Liveness + live PostgreSQL readiness (`SELECT 1`) endpoint
    │   ├── api/auth/**          # /csrf, /session (POST/DELETE), /me, /logout-all
    │   ├── api/admin/access-check/route.ts # Authoritative PostgreSQL admin RBAC verification
    │   ├── globals.css          # Design system tokens & Tailwind v4 theme
    │   ├── layout.tsx           # Root layout (Fonts, Skip link, AppProviders)
    │   ├── page.tsx             # Foundation landing shell
    │   ├── loading.tsx          # Global loading boundary
    │   ├── error.tsx            # Global error boundary
    │   └── not-found.tsx        # Branded 404 page
    ├── components/              # UI primitives, auth shell/inputs, shared states, providers
    ├── features/
    │   └── auth/                # Client Firebase auth flows, BroadcastChannel sync, RHF+Zod forms
    ├── server/
    │   ├── auth/                # HttpOnly session cookies (`session.ts`) & RBAC (`rbac.ts`)
    │   ├── db/
    │   │   └── schema/          # 20 Drizzle PostgreSQL tables, 25 enums, relations & barrel export
    │   ├── repositories/        # Ownership-aware, parameterized Drizzle repositories
    │   ├── services/            # User identity sync, biodata privacy serializer, state guards
    │   └── policies/            # Privacy & contact authorization policy functions
    ├── lib/
    │   ├── database/            # Neon serverless pool client, config, guard, errors, transactions, health, query-utils
    │   ├── firebase/            # Firebase Web client (`inMemoryPersistence`), Admin SDK, error mapper
    │   ├── security/            # AppError, CSRF/Origin, Upstash rate limit, redirect sanitizer, redacting logger, API wrapper
    │   ├── realtime/            # Ably real-time client/server utilities (Phase 8)
    │   ├── api-client.ts        # Typed browser fetch wrapper
    │   └── utils.ts             # `cn()` className utility
    ├── config/                  # `env.ts`, `env.server.ts`, `site.ts`
    ├── schemas/                 # Shared Zod boundary validation schemas (client + server)
    ├── types/                   # `api.ts`, `common.ts`, `database-contracts.ts`
    ├── hooks/                   # Reusable React hooks
    └── stores/                  # Minimal Zustand UI stores (`ui-store.ts`)
```

---

## 2. Layer Separation Rules

1. **`src/app/` (Routing & Controllers):** Keep pages and Route Handlers thin. Route Handlers validate input (`src/lib/security/validation.ts`), enforce auth/policies (`src/server/policies/`), delegate to services (`src/server/services/`), and return `apiSuccess`/`apiError`.
2. **`src/features/` & `src/components/` (Presentation):** Never import from `src/server/*`, `src/lib/database/*`, or `src/config/env.server.ts`. Server-only modules enforce this at build time via `import "server-only"`.
3. **`src/server/services/` (Business Logic):** Pure orchestration of policies, repositories, and external integrations. Never depends on React or Next.js UI modules.
4. **`src/server/repositories/` & `src/server/db/schema/` (Data Access):** Exclusively owns Drizzle ORM queries, joins, transactions, projections, and PostgreSQL table definitions. No `mongoose` or `mongodb` imports exist anywhere under `src/`.
5. **`src/schemas/` & `src/types/` (Shared Contracts):** Zero server-only imports so both forms (React Hook Form) and Route Handlers share one source of truth.
6. **`scripts/` (Operational CLI Tools):** Executed explicitly via `npm run db:*` with `tsx --conditions=react-server`; never imported or executed during Next.js app boot.
