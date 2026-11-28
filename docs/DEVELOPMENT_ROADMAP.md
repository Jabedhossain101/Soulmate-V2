# Soulmate 2.0 — 12-Phase Production Development Roadmap

Each phase below specifies concrete implementation tasks, dependencies, acceptance criteria, test requirements, risks, and rollback procedures.

---

## Phase 1: Legacy Project Audit *(Current Phase — Complete Upon Approval)*
- **Tasks:** Audit `legacy-client` & `legacy-server`; document security vulnerabilities, broken/mocked features, database collections, routes, APIs, target architecture, design system, and roadmap inside `soulmate-v2/docs/`.
- **Dependencies:** Access to `legacy-client/`, `legacy-server/`, and `soulmate-v2/`.
- **Acceptance Criteria:** All 9 documents exist in `soulmate-v2/docs/`, grounded in verified source code; zero modifications to legacy repos.
- **Tests:** Manual verification of all 9 files and cross-checks against `legacy-server/index.js` & `legacy-client/src/Router/Router.jsx`.
- **Risks:** Undocumented production DB fields not visible in source code (mitigated in Phase 3 by running read-only schema inspection against a staging DB clone).
- **Rollback:** N/A (documentation only).

---

## Phase 2: Project Foundation & Tooling
- **Tasks:**
  1. Verify & install compatible dependencies in `soulmate-v2/`: `mongoose`, `firebase`, `firebase-admin`, `zod`, `react-hook-form`, `@hookform/resolvers`, `@tanstack/react-query`, `zustand`, `framer-motion`, `lucide-react`, `sonner`, `stripe`, `@stripe/stripe-js`, `@stripe/react-stripe-js`, `ably`, `cloudinary`, `@upstash/redis`, `@upstash/ratelimit`, `recharts`, `vitest`, `@testing-library/react`, `playwright`.
  2. Initialize `shadcn/ui` for Tailwind v4 + React 19; configure `Playfair Display` & `Plus Jakarta Sans`/`Inter` via `next/font/google`.
  3. Tighten `tsconfig.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`); configure ESLint rules forbidding `any` and `@ts-ignore`.
  4. Create `src/server/config/env.ts` (Zod env validation), `.env.example`, `src/server/http/api-response.ts`, `src/server/http/error-handler.ts`, and `GET /api/health`.
  5. Configure `next.config.ts` (legacy route redirects, Cloudinary image domains, security headers) and GitHub Actions CI workflow (typecheck, lint, unit tests, build).
- **Dependencies:** Phase 1 approval; environment variable checklist confirmed.
- **Acceptance Criteria:** `npm run lint`, `npx tsc --noEmit`, `npm run build`, and `GET /api/health` pass with zero errors.
- **Tests:** Vitest smoke test for `env.ts` & `api-response.ts`; CI pipeline green.
- **Risks:** React 19 / Next.js 16 / Zod v4 peer dependency mismatches (mitigate by verifying versions before install).
- **Rollback:** Revert `package.json`, `package-lock.json`, and config commits via git.

---

## Phase 3: Database Architecture & Zero-Data-Loss Migration
- **Tasks:**
  1. Implement serverless-safe Mongoose singleton (`src/server/db/connect.ts`).
  2. Author all 18 strictly typed Mongoose schemas & indexes (`src/server/db/models/*`).
  3. Build atomic counter utility (`getNextSequence('biodataId')`).
  4. Write idempotent migration scripts (`scripts/migrations/01..06*.ts`) with `--dry-run` mode.
  5. Test migration scripts against a staging clone of `metrimonyDB` (never production).
- **Dependencies:** Phase 2; staging MongoDB Atlas URI.
- **Acceptance Criteria:** All 18 models compile in strict TS; dry-run & staging migration succeed with 100% record preservation and zero duplicate-key errors.
- **Tests:** Integration tests using `mongodb-memory-server` verifying schema validation, unique indexes, and idempotency of migration scripts (running twice produces identical state).
- **Risks:** Unexpected malformed documents in legacy DB (e.g., invalid date strings or missing emails). Mitigate with defensive parsing and quarantine logging in migration scripts.
- **Rollback:** Scripts are strictly additive; revert to pre-migration Atlas snapshot on staging.

---

## Phase 4: Authentication & Authorization
- **Tasks:**
  1. Implement `src/server/auth/firebase-admin.ts` and `src/lib/firebase/client.ts`.
  2. Build `POST /api/auth/session`, `DELETE /api/auth/session`, and `GET /api/auth/me` with automatic Firebase UID backfilling and Google OAuth user upsert.
  3. Build `requireAuth()`, `requireAdmin()`, and `getOptionalSession()` helpers plus Next.js proxy route protection for `/dashboard/*` and `/admin/*`.
  4. Build `(auth)/login`, `(auth)/register`, and `(auth)/forgot-password` pages with React Hook Form + Zod.
- **Dependencies:** Phase 3; Firebase project web & Admin SDK credentials.
- **Acceptance Criteria:** Existing Firebase users (email/password & Google) can log in, receive HTTP-only `__session` cookie, refresh protected pages without premature redirects, and get blocked (`401`/`403`) on unauthorized API calls.
- **Tests:** Integration tests for session creation, revocation, `401` unauthenticated, `403` non-admin on admin routes, suspended user rejection.
- **Risks:** Firebase private key formatting issues on Vercel; mitigate with newline normalization in `firebase-admin.ts`.
- **Rollback:** Disable session cookie routes / revert Phase 4 commits; legacy Firebase Auth remains untouched.

---

## Phase 5: Premium UI/UX & Design System
- **Tasks:**
  1. Implement design tokens in `src/app/globals.css` (warm ivory `#FAF8F5`, deep burgundy `#7F1D3A`, antique gold `#B4833E`, charcoal `#1C1917`).
  2. Build reusable shell layouts: `(public)` Navbar/Footer, `(dashboard)` Sidebar/Header, `(admin)` Sidebar/Header.
  3. Build public landing page (`/`), `/about`, `/contact` (wired to `POST /api/support/contact`), `/membership`, `not-found.tsx`, `error.tsx`.
  4. Replace all hardcoded home sections (`PremiumMembers`, `SuccessCounter`, `SuccessStories`) with real server-rendered MongoDB data.
- **Dependencies:** Phase 4.
- **Acceptance Criteria:** Responsive across 375px–1440px, WCAG AA contrast, zero hardcoded mock profiles/counters on Home, working keyboard navigation & ARIA labels.
- **Tests:** Playwright responsive & accessibility (`axe`) smoke tests on public pages.
- **Risks:** Over-animation or layout shifts; mitigate by adhering to `DESIGN_SYSTEM_PLAN.md` and `next/image` sizing.
- **Rollback:** Revert UI layout commits; APIs unaffected.

---

## Phase 6: Core Feature Migration (Biodatas, Favourites, Contact Requests, Stories)
- **Tasks:**
  1. Implement Cloudinary signed upload (`POST /api/uploads/signature`) and blurred-image URL transformer.
  2. Build Biodata APIs (`GET /api/biodatas` with server-side filters/pagination/PII-stripping, `GET /api/biodatas/[id]` with contact authorization policy, `POST /api/biodatas`, `GET/PATCH /api/biodatas/me`).
  3. Migrate 4-step Biodata Creation Wizard (`/dashboard/biodata/create`), View Biodata (`/dashboard/biodata`), Edit Biodata (`/dashboard/biodata/edit`) — fixing `_id` bug, `age` derivation, and `Chattogram` spelling.
  4. Build `/biodatas` directory & `/biodatas/[id]` detail page with real working Favourites toggle (`POST/GET/DELETE /api/favourites`) and `/dashboard/favourites`.
  5. Restore orphaned Contact Requests page (`/dashboard/contact-requests`) and Success Stories submission (`/dashboard/success-story`) preserving `marriageDate` & `rating`.
  6. Build real DB-backed `/dashboard` overview (replacing all mock stats).
- **Dependencies:** Phase 5; Cloudinary credentials.
- **Acceptance Criteria:** Every legacy functional feature verified end-to-end against real MongoDB; zero PII leaked in public API responses; editing biodata works cleanly.
- **Tests:** Integration tests for PII stripping, IDOR protection, search/filter/pagination, biodata create/update, favourites CRUD.
- **Risks:** Legacy biodata records with missing optional fields breaking UI; mitigate with safe defaults in DTO serializer.
- **Rollback:** Feature-flag or revert route handlers per domain.

---

## Phase 7: Advanced Matchmaking, Verification, Blocking & Privacy
- **Tasks:**
  1. Build Partner Preferences (`/dashboard/settings`, `GET/PATCH /api/preferences`) and weighted Compatibility Scoring engine (`matching.service.ts`).
  2. Implement Interest / Connection workflow (`POST/GET /api/connections`, `PATCH /api/connections/[id]`) + `/dashboard/connections` (Received, Sent, Mutual Matches).
  3. Implement Profile Verification submission (`/dashboard/verification`, `POST/GET /api/verifications`).
  4. Implement User Blocking (`POST/GET/DELETE /api/blocks`) & Abuse Reporting (`POST /api/reports`), enforcing bidirectional invisibility across search, profile view, connections, and chat.
  5. Enforce server-side photo privacy (`public`, `accepted_only`, `blurred`).
- **Dependencies:** Phase 6.
- **Acceptance Criteria:** Compatibility score reflects real preferences (zero fake hex math); mutual connections unlock messaging; blocked users are completely invisible to each other.
- **Tests:** Unit tests for compatibility scoring edge cases; integration tests for block enforcement and connection state transitions.
- **Risks:** Performance cost of scoring large candidate sets; mitigate with MongoDB pre-filtering + paginated scoring + Redis caching.
- **Rollback:** Disable matching/verification routes without affecting core biodata browsing.

---

## Phase 8: Real-Time Communication & Notifications (Ably)
- **Tasks:**
  1. Implement `POST /api/ably/token` with strict per-user capability scoping.
  2. Implement messaging APIs (`GET/POST /api/messages/[connectionId]`, `PATCH /api/messages/[connectionId]/read`) verifying mutual connection & non-blocked status.
  3. Build `/dashboard/messages` with responsive mobile+desktop split pane, real-time message delivery, typing indicators, online presence, and read receipts.
  4. Build real-time Notification Center (`GET /api/notifications`, `PATCH /api/notifications/read`, Navbar bell & `/dashboard/notifications`) triggered by interests, approvals, messages, and verifications.
- **Dependencies:** Phase 7; Ably API key.
- **Acceptance Criteria:** Two browsers exchange messages in <500ms, show live typing/online/read states, persist history in MongoDB, and work seamlessly on mobile viewports.
- **Tests:** Integration tests for unauthorized conversation access (`403`) and blocked-user message rejection; Playwright 2-context real-time chat E2E test.
- **Risks:** Ably connection drops or duplicate optimistic messages; mitigate with client message deduplication by `_id` and automatic reconnect sync.
- **Rollback:** Fall back to HTTP polling via TanStack Query if Ably is degraded.

---

## Phase 9: Payments & Membership (Stripe)
- **Tasks:**
  1. Define authoritative server-side pricing (`src/server/config/plans.ts`) for Contact Unlock & Membership Tiers (Free, Premium, Gold).
  2. Implement `POST /api/payments/checkout` (Stripe Checkout Session) and `POST /api/webhooks/stripe` (signature-verified, idempotent fulfillment).
  3. Build `/checkout/contact/[biodataId]`, `/checkout/membership/[plan]`, success/cancel pages, and membership status/history in `/dashboard/profile`.
  4. Wire contact-unlock and membership entitlements directly into `canViewPrivateContact()` and admin revenue analytics.
- **Dependencies:** Phase 6; Stripe test/live keys & webhook secret.
- **Acceptance Criteria:** Payment succeeds only after verified Stripe webhook; client cannot tamper with price/status; duplicate webhooks are idempotent; revenue matches `payments` ledger.
- **Tests:** Stripe CLI webhook replay tests; integration tests for invalid signatures, duplicate events, and entitlement activation.
- **Risks:** Webhook delivery delay after redirect; mitigate with polling/revalidation on `/checkout/success` until webhook completes.
- **Rollback:** Pause checkout creation via feature flag while keeping existing entitlements active.

---

## Phase 10: Advanced Admin Dashboard & Moderation
- **Tasks:**
  1. Build `/admin` overview & `/admin/analytics` backed by `GET /api/admin/analytics` (accurate gender/membership breakdown, revenue time-series, conversion metrics).
  2. Build `/admin/users` (paginated server search, role management, membership overrides, suspend/ban).
  3. Build `/admin/premium/requests`, `/admin/premium/approved` (fixing legacy `undefined` revoke bug), and `/admin/contact-requests` (showing verified Stripe payment status).
  4. Build `/admin/verifications`, `/admin/reports`, `/admin/success-stories` (moderation), and `/admin/audit-logs`.
- **Dependencies:** Phases 7, 8, 9.
- **Acceptance Criteria:** Every admin action requires `role === 'admin'`, updates data atomically, and writes an immutable `auditLogs` entry.
- **Tests:** Integration tests for every admin endpoint (RBAC + audit log creation); Playwright E2E for admin approval flows.
- **Risks:** Accidental admin self-lockout; mitigate by blocking self-demotion/self-ban on the server.
- **Rollback:** Revert admin UI/route changes independently of member-facing routes.

---

## Phase 11: Security & Performance Hardening
- **Tasks:**
  1. Enable Upstash Redis rate limiting across all API groups.
  2. Configure strict CSP, HSTS, `X-Frame-Options`, `Permissions-Policy`, and CORS/Origin checks.
  3. Audit all MongoDB queries with `.explain('executionStats')` to verify index usage (zero collection scans on hot paths).
  4. Optimize Core Web Vitals (LCP, CLS, INP), Next.js caching/revalidation, bundle size analysis, and `npm audit`.
- **Dependencies:** Phase 10; Upstash Redis credentials.
- **Acceptance Criteria:** All items in `SECURITY_PLAN.md` Section 6 pass; Lighthouse Performance & Accessibility >= 90 on key pages; zero high/critical `npm audit` issues.
- **Tests:** Automated security test suite (IDOR, RBAC, PII leak, rate limit 429, webhook signature); Lighthouse CI run.
- **Risks:** Overly strict CSP blocking Stripe/Firebase/Cloudinary/Ably; mitigate by testing every external integration in staging with CSP enabled.
- **Rollback:** Relax specific CSP directive or rate-limit threshold via config/env without code rollback.

---

## Phase 12: End-to-End Testing, Staging Cutover & Production Deployment
- **Tasks:**
  1. Complete Playwright E2E suite covering registration, login, biodata creation/edit, search/filter, favourites, interest/mutual match, real-time chat, Stripe checkout, and admin approval.
  2. Execute full staging rehearsal: clone prod DB -> run migration scripts -> verify all existing user logins & biodatas -> run E2E suite.
  3. Production cutover: maintenance window -> Atlas snapshot -> run idempotent migration scripts -> deploy `soulmate-v2` to Vercel Production -> configure live Stripe webhook -> verify smoke checks.
  4. Monitor error rates, latency, webhook delivery, and Ably connections for 48 hours post-launch.
- **Dependencies:** Phase 11; production credentials & DNS/Vercel access.
- **Acceptance Criteria:** 100% E2E pass rate on staging; zero data loss verified by post-migration row/integrity report; production smoke tests green.
- **Tests:** Full Vitest + Playwright suite + post-deploy production smoke checklist.
- **Risks:** Cutover downtime or DNS propagation lag; mitigate with additive migration (backward-compatible with legacy) and instant Vercel alias rollback.
- **Rollback:** Repoint production domain to legacy deployment (Firebase Hosting + legacy Vercel Express) and, if needed, restore pre-cutover MongoDB Atlas snapshot.
