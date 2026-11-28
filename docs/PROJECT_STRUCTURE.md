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
├── docs/                        # Phase 1 & Phase 2 architecture, security, and guides
├── scripts/                     # Migration & maintenance scripts (Phase 3+)
├── tests/
│   ├── setup.ts                 # Testing Library / Vitest setup
│   ├── unit/                    # Fast isolated unit tests
│   └── e2e/                     # Playwright end-to-end specs
└── src/
    ├── app/                     # Next.js App Router pages, layouts, and Route Handlers
    │   ├── api/health/route.ts  # Node.js runtime health endpoint
    │   ├── globals.css          # Design system tokens & Tailwind v4 theme
    │   ├── layout.tsx           # Root layout (Fonts, Skip link, AppProviders)
    │   ├── page.tsx             # Foundation landing shell
    │   ├── loading.tsx          # Global loading boundary
    │   ├── error.tsx            # Global error boundary
    │   └── not-found.tsx        # Branded 404 page
    ├── components/
    │   ├── ui/                  # shadcn/ui primitives (Button, Input, Label, Dialog, Skeleton, FormField)
    │   ├── shared/              # Reusable state components (EmptyState, ErrorState, LoadingSpinner)
    │   ├── providers/           # Client providers (TanStack Query, Sonner Toaster)
    │   └── layouts/             # Shared Public, Dashboard, and Admin shells (Phase 5+)
    ├── features/                # Feature-sliced UI & client hooks (Phases 4–10)
    │   ├── auth/
    │   ├── biodata/
    │   ├── matchmaking/
    │   ├── favourites/
    │   ├── messaging/
    │   ├── notifications/
    │   ├── payments/
    │   └── admin/
    ├── server/                  # Server-only domain backend (Phases 3–10)
    │   ├── models/              # Mongoose schemas & models
    │   ├── repositories/        # Data-access queries
    │   ├── services/            # Business logic & orchestration
    │   └── policies/            # Authorization & privacy rules
    ├── lib/
    │   ├── database/            # Serverless-safe Mongoose connection manager
    │   ├── security/            # AppError, sanitization, validation, structured logger, API wrapper
    │   ├── firebase/            # Firebase client & admin integrations (Phase 4)
    │   ├── realtime/            # Ably real-time client/server utilities (Phase 8)
    │   ├── api-client.ts        # Typed browser fetch wrapper
    │   └── utils.ts             # `cn()` className utility
    ├── config/
    │   ├── env.ts               # Public Zod environment parser
    │   ├── env.server.ts        # Server-only Zod environment parser (`server-only`)
    │   └── site.ts              # Brand metadata constants
    ├── schemas/                 # Shared Zod validation schemas (client + server)
    ├── types/                   # Shared TypeScript contracts (`api.ts`, `common.ts`)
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
