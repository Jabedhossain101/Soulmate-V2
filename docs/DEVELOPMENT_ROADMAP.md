# Soulmate 2.0 — 12-Phase Production Development Roadmap

Each phase below specifies concrete implementation tasks, dependencies, acceptance criteria, test requirements, risks, and rollback procedures. Updated to reflect the completed Phase 3 PostgreSQL (Neon Serverless) + Drizzle ORM architecture.

---

## Phase 1: Legacy Project Audit *(Completed)*
- **Tasks:** Audited `legacy-client` & `legacy-server`; documented security vulnerabilities, broken/mocked features, database collections, routes, APIs, target architecture, design system, and roadmap inside `soulmate-v2/docs/`.
- **Status:** Completed and approved.

---

## Phase 2: Project Foundation & Tooling *(Completed)*
- **Tasks:** Configured Next.js 16.4.6 App Router, React 19.3.0, strict TypeScript (`noUncheckedIndexedAccess`, `noImplicitAny`), Tailwind CSS v4, shadcn/ui, Zod 4, React Hook Form, TanStack Query, Zustand, ESLint, Prettier, Vitest, Playwright, standardized API contracts (`apiSuccess`/`apiError`, `AppError`), structured redacting logger, and `GET /api/health`.
- **Status:** Completed and verified.

---

## Phase 3: Database Architecture, Data Modeling & Safe Migration *(Completed — Revised to PostgreSQL + Drizzle ORM)*
- **Tasks:**
  1. Replaced MongoDB/Mongoose runtime completely with **PostgreSQL (Neon Serverless)** and **Drizzle ORM** (`drizzle-orm`, `@neondatabase/serverless`, `ws`, `drizzle-kit`).
  2. Built connection singleton (`src/lib/database/client.ts`), environment-aware DB isolation guard (`src/lib/database/guard.ts`), PostgreSQL SQLSTATE error mapper (`src/lib/database/errors.ts`), transactional retry helper (`src/lib/database/transactions.ts`), and live `SELECT 1` health check (`GET /api/health`).
  3. Authored 20 normalized relational tables, 25 native PostgreSQL enums, 43 foreign keys, CHECK constraints, partial unique indexes, and 38 explicit indexes (`src/server/db/schema/*`), with physical PII separation (`biodata_private_contacts`) and PostgreSQL `IDENTITY` sequence for `biodatas.biodata_id`.
  4. Generated and applied versioned Drizzle SQL migration (`drizzle/0000_flaky_shape.sql`) against live Neon development database (`neondb`), plus idempotent development seed (`scripts/db-seed.ts`).
  5. Built safe, idempotent, deterministic-UUID legacy MongoDB -> PostgreSQL import framework (`scripts/db-import-legacy.ts` + `scripts/migrations/*`) with dry-run default and synthetic fixture validation.
- **Dependencies:** Phase 2; Neon development database (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `DATABASE_ENV=development`).
- **Acceptance Criteria:** `lint`, `typecheck`, unit tests, real PostgreSQL integration tests (against isolated `soulmate_v2_test` DB), `db:check`, `db:migrate`, `db:seed`, `db:import:dry -- --fixtures`, `build`, and Playwright E2E pass.
- **Rollback:** Pre-migration Git checkpoint (`8e919cc`) + Neon PITR / branch restore + additive SQL migration rollback runbook (`docs/DATABASE_BACKUP_ROLLBACK.md`).

---

## Phase 4: Authentication & Authorization *(Next — Awaiting Approval)*
- **Tasks:**
  1. Implement `src/server/auth/firebase-admin.ts` and `src/lib/firebase/client.ts`.
  2. Build `POST /api/auth/session`, `DELETE /api/auth/session`, and `GET /api/auth/me` with automatic Firebase UID linking/upserting into PostgreSQL `users` (handling legacy email-only users safely).
  3. Build `requireAuth()`, `requireAdmin()`, and `getOptionalSession()` helpers plus Next.js proxy route protection for `/dashboard/*` and `/admin/*`.
  4. Build `(auth)/login`, `(auth)/register`, and `(auth)/forgot-password` pages with React Hook Form + Zod.
- **Dependencies:** Phase 3 approval; Firebase project web & Admin SDK credentials.
- **Acceptance Criteria:** Existing Firebase users (email/password & Google) can log in, receive HTTP-only `__session` cookie, refresh protected pages without premature redirects, and get blocked (`401`/`403`) on unauthorized API calls.
- **Tests:** Integration tests for session creation, revocation, `401` unauthenticated, `403` non-admin on admin routes, suspended user rejection.
- **Rollback:** Disable session cookie routes / revert Phase 4 commits; legacy Firebase Auth remains untouched.

---

## Phase 5: Premium UI/UX & Design System
- **Tasks:**
  1. Finalize design tokens in `src/app/globals.css` (warm ivory `#FAF8F5`, deep burgundy `#7F1D3A`, antique gold `#B4833E`, charcoal `#1C1917`).
  2. Build reusable shell layouts: `(public)` Navbar/Footer, `(dashboard)` Sidebar/Header, `(admin)` Sidebar/Header.
  3. Build public landing page (`/`), `/about`, `/contact` (wired to `POST /api/support/contact`), `/membership`, `not-found.tsx`, `error.tsx`.
  4. Replace all hardcoded home sections (`PremiumMembers`, `SuccessCounter`, `SuccessStories`) with real server-rendered PostgreSQL data via Drizzle repositories.
- **Dependencies:** Phase 4.
- **Acceptance Criteria:** Responsive across 375px–1440px, WCAG AA contrast, zero hardcoded mock profiles/counters on Home, working keyboard navigation & ARIA labels.
- **Tests:** Playwright responsive & accessibility smoke tests on public pages.
- **Rollback:** Revert UI layout commits; APIs and schema unaffected.

---

## Phase 6: Core Feature Migration (Biodatas, Favourites, Contact Requests, Stories)
- **Tasks:**
  1. Implement Cloudinary signed upload (`POST /api/uploads/signature`) and blurred-image URL transformer.
  2. Build Biodata APIs (`GET /api/biodatas` with server-side filters/pagination/physical PII isolation, `GET /api/biodatas/[id]` with `canViewPrivateContact()` policy, `POST /api/biodatas`, `GET/PATCH /api/biodatas/me`).
  3. Migrate 4-step Biodata Creation Wizard (`/dashboard/biodata/create`), View Biodata (`/dashboard/biodata`), Edit Biodata (`/dashboard/biodata/edit`) — fixing `_id` bug, `age` derivation, and `Chattogram` spelling.
  4. Build `/biodatas` directory & `/biodatas/[id]` detail page with real working Favourites toggle (`POST/GET/DELETE /api/favourites`) and `/dashboard/favourites`.
  5. Restore orphaned Contact Requests page (`/dashboard/contact-requests`) and Success Stories submission (`/dashboard/success-story`) preserving `marriageDate` & `rating`.
  6. Build real DB-backed `/dashboard` overview (replacing all mock stats).
- **Dependencies:** Phase 5; Cloudinary credentials.
- **Acceptance Criteria:** Every legacy functional feature verified end-to-end against real PostgreSQL; zero PII leaked in public API responses; editing biodata works cleanly.
- **Tests:** Integration tests for PII isolation, IDOR protection, search/filter/pagination, biodata create/update, favourites CRUD.

---

## Phase 7: Advanced Matchmaking, Verification, Blocking & Privacy
- **Tasks:**
  1. Build Partner Preferences (`/dashboard/settings`, `GET/PATCH /api/preferences`) and weighted Compatibility Scoring engine (`matching.service.ts`).
  2. Implement Interest / Match workflow (`POST/GET /api/interests`, `PATCH /api/interests/[id]`, transactional `matches` + `conversations` creation) + `/dashboard/connections`.
  3. Implement Profile Verification tables (`profile_verifications` migration) and submission (`/dashboard/verification`, `POST/GET /api/verifications`).
  4. Implement User Blocking (`POST/GET/DELETE /api/blocks`) & Abuse Reporting (`reports` migration, `POST /api/reports`), enforcing bidirectional invisibility across search, profile view, matches, and chat.
  5. Enforce server-side photo privacy (`public`, `accepted_only`, `blurred`).
- **Dependencies:** Phase 6.
- **Acceptance Criteria:** Compatibility score reflects real `partner_preferences`; mutual matches unlock messaging; blocked users are completely invisible to each other.

---

## Phase 8: Real-Time Communication & Notifications (Ably)
- **Tasks:**
  1. Implement `POST /api/ably/token` with strict per-user capability scoping.
  2. Implement messaging APIs (`GET/POST /api/messages/[conversationId]`, `PATCH /api/messages/[conversationId]/read`) verifying `conversation_participants` membership & non-blocked status, with keyset cursor pagination.
  3. Build `/dashboard/messages` with responsive split pane, real-time message delivery, typing indicators, online presence, and read receipts.
  4. Build real-time Notification Center (`GET /api/notifications`, `PATCH /api/notifications/read`, Navbar bell & `/dashboard/notifications`).
- **Dependencies:** Phase 7; Ably API key.
- **Acceptance Criteria:** Two browsers exchange messages in <500ms, show live typing/online/read states, persist history in PostgreSQL, and work seamlessly on mobile viewports.

---

## Phase 9: Payments & Membership (Stripe)
- **Tasks:**
  1. Define authoritative server-side pricing (`src/server/config/plans.ts`) and planned `membership_plans` / `subscriptions` migrations for Contact Unlock & Membership Tiers (Free, Premium, Gold).
  2. Implement `POST /api/payments/checkout` (Stripe Checkout Session) and `POST /api/webhooks/stripe` (signature-verified, idempotent transactional fulfillment).
  3. Build `/checkout/contact/[biodataId]`, `/checkout/membership/[plan]`, success/cancel pages, and membership history in `/dashboard/profile`.
  4. Wire contact-unlock and membership entitlements directly into `canViewPrivateContact()` and admin revenue analytics.
- **Dependencies:** Phase 6; Stripe test/live keys & webhook secret.
- **Acceptance Criteria:** Payment succeeds only after verified Stripe webhook; client cannot tamper with price/status; duplicate webhooks are idempotent; revenue matches `payments` ledger.

---

## Phase 10: Advanced Admin Dashboard & Moderation
- **Tasks:**
  1. Build `/admin` overview & `/admin/analytics` backed by `GET /api/admin/analytics` using PostgreSQL aggregate queries (gender/membership breakdown, revenue time-series, conversion metrics).
  2. Build `/admin/users` (paginated server search, role management, membership overrides, suspend/ban).
  3. Build `/admin/premium/requests`, `/admin/premium/approved` (fixing legacy `undefined` revoke bug), and `/admin/contact-requests` (showing verified Stripe payment status).
  4. Build `/admin/verifications`, `/admin/reports`, `/admin/success-stories` (moderation), and `/admin/audit-logs`.
- **Dependencies:** Phases 7, 8, 9.
- **Acceptance Criteria:** Every admin action requires `role === 'admin'`, updates PostgreSQL atomically inside `withTransaction()`, and writes an immutable `audit_logs` row.

---

## Phase 11: Security & Performance Hardening
- **Tasks:**
  1. Enable Upstash Redis rate limiting across all API groups.
  2. Configure strict CSP, HSTS, `X-Frame-Options`, `Permissions-Policy`, and CORS/Origin checks.
  3. Audit all hot PostgreSQL queries with `EXPLAIN (ANALYZE, BUFFERS)` to verify index usage (zero unintended sequential scans on large tables).
  4. Optimize Core Web Vitals (LCP, CLS, INP), Next.js caching/revalidation, bundle size analysis, and `npm audit`.
- **Dependencies:** Phase 10; Upstash Redis credentials.
- **Acceptance Criteria:** All items in `SECURITY_PLAN.md` pass; Lighthouse Performance & Accessibility >= 90 on key pages; zero high/critical production vulnerabilities.

---

## Phase 12: End-to-End Testing, Staging Cutover & Production Deployment
- **Tasks:**
  1. Complete Playwright E2E suite covering registration, login, biodata creation/edit, search/filter, favourites, interest/mutual match, real-time chat, Stripe checkout, and admin approval.
  2. Execute full staging rehearsal: create Neon staging branch -> apply Drizzle migrations -> run `npm run db:import -- --execute` from read-only legacy `metrimonyDB` snapshot -> verify row counts, `legacy_id_mappings`, and existing user logins -> run full E2E suite.
  3. Production cutover: maintenance window -> snapshot legacy MongoDB + Neon production branch -> run `db:migrate` + `db:import -- --execute` -> verify reconciliation checks -> deploy `soulmate-v2` to Vercel Production -> configure live Stripe webhook -> verify smoke checks.
  4. Monitor error rates, Neon query latency, webhook delivery, and Ably connections for 48 hours post-launch.
- **Dependencies:** Phase 11; production credentials, Neon production branch, & DNS/Vercel access.
- **Rollback:** Repoint production domain to legacy deployment (Firebase Hosting + legacy Express/MongoDB remains completely untouched during import) and restore Neon branch via PITR if needed.
