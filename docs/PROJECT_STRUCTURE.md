# Soulmate 2.0 — Project Structure & Architectural Boundaries

This document defines the modular folder architecture inside `soulmate-v2/` and the strict dependency boundaries between layers.

---

## 1. Directory Layout

```text
soulmate-v2/
├── .env.example                 # Documented environment variable template
├── .gitignore                   # Blocks secrets, build artifacts, test reports
├── .prettierrc                  # Code formatting rules
├── components.json              # shadcn/ui configuration (Tailwind v4 + Lucide)
├── eslint.config.mjs            # Strict ESLint + Next.js + TypeScript + Prettier
├── next.config.ts               # Security headers, Cloudinary images, legacy redirects
├── playwright.config.ts         # Playwright E2E configuration
├── tsconfig.json                # Strict TypeScript (`noUncheckedIndexedAccess`, `noImplicitAny`)
├── vitest.config.ts             # Vitest unit test configuration (jsdom)
├── vitest.integration.config.ts # Vitest MongoDB integration configuration (node)
├── docs/                        # Phase 1, 2 & 3 architecture, schema, security, and guides
├── scripts/                     # Controlled DB & migration CLI tools (never run on startup)
│   ├── lib/load-env.ts          # CLI .env.local loader
│   ├── migrations/              # Versioned legacy migration types, transformers, fixtures, runner
│   ├── db-check.ts              # DB connectivity & isolation verifier
│   ├── db-indexes.ts            # Controlled index creation across all 17 models
│   ├── db-seed.ts               # Development-only synthetic database seed
│   └── db-migrate.ts            # Safe migration CLI (--dry-run default, --fixtures, --execute)
├── tests/
│   ├── mocks/server-only.ts     # Vitest server-only shim
│   ├── setup.ts                 # Testing Library / Vitest setup
│   ├── unit/                    # Fast isolated unit tests
│   ├── integration/             # Real MongoDB integration tests (mongodb-memory-server)
│   └── e2e/                     # Playwright end-to-end specs
└── src/
    ├── app/                     # Next.js App Router pages, layouts, and Route Handlers
    │   ├── api/health/route.ts  # Liveness + live MongoDB readiness health endpoint
    │   ├── globals.css          # Design system tokens & Tailwind v4 theme
    │   ├── layout.tsx           # Root layout (Fonts, Skip link, AppProviders)
    │   ├── page.tsx             # Foundation landing shell
    │   ├── loading.tsx          # Global loading boundary
    │   ├── error.tsx            # Global error boundary
    │   └── not-found.tsx        # Branded 404 page
    ├── components/              # UI primitives, shared states, providers, layouts
    ├── features/                # Feature-sliced UI & client hooks (Phases 4–10)
    ├── server/
    │   ├── models/              # 17 strictly typed Mongoose models + index registry
    │   ├── repositories/        # Ownership-aware, sanitized DB repositories
    │   ├── services/            # Counters, biodata DTO serializer, state transition guards
    │   └── policies/            # Privacy & contact authorization policy functions
    ├── lib/
    │   ├── database/            # Isolation guard (`guard.ts`), Mongoose singleton, query utils
    │   ├── security/            # AppError, sanitization, validation, structured logger, API wrapper
    │   ├── firebase/            # Firebase client & admin integrations (Phase 4)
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
4. **`src/server/repositories/` & `src/server/models/` (Data Access):** Exclusively owns Mongoose queries, projections, and schema definitions.
5. **`src/schemas/` & `src/types/` (Shared Contracts):** Zero server-only imports so both forms (React Hook Form) and Route Handlers share one source of truth.
