# Soulmate 2.0 — Authentication & Authorization Architecture

**Identity Provider:** Firebase Authentication (`firebase` Web SDK + `firebase-admin` Server SDK)  
**Primary Persistence:** Neon Serverless PostgreSQL + Drizzle ORM (`users`, `audit_logs`)  
**Session Mechanism:** Single coherent **HttpOnly Firebase Admin Session Cookie** (`__session`)  
**Framework Integration:** Next.js 16 App Router (`cacheComponents: true`) + `src/proxy.ts`

---

## 1. Architectural Principles

1. **Single Coherent Token Architecture:**
   - The Firebase Web SDK client (`src/lib/firebase/client.ts`) uses **`inMemoryPersistence`** so long-lived tokens are never persisted in `localStorage` or `IndexedDB`.
   - Immediately after client authentication, the short-lived Firebase ID token is exchanged via `POST /api/auth/session` (protected by Origin validation, double-submit CSRF, and Upstash Redis rate limiting) for a server-minted **HttpOnly, SameSite=Lax, Secure (HTTPS)** `__session` cookie.
2. **PostgreSQL as Authorization Source of Truth:**
   - Firebase Authentication proves *who* the user is (`firebaseUid`, verified `email`, `email_verified`, `auth_time`, token revocation).
   - PostgreSQL (`users`) authoritatively governs *what* the user can do (`role`, `account_status`, `membership_tier`, `verification_status`, `deleted_at`).
   - Paid membership (`premium`, `gold`) is strictly a commercial entitlement and **never** grants administrative permissions.
3. **Defense-in-Depth Route & API Protection:**
   - `src/proxy.ts` performs lightweight optimistic cookie-presence redirects for `/dashboard/*`, `/admin/*`, and `/verify-email` without importing Firebase Admin or PostgreSQL.
   - Every protected Server Component (`/dashboard`, `/dashboard/settings`, `/admin`) and Route Handler (`/api/auth/me`, `/api/auth/logout-all`, `/api/admin/access-check`) independently verifies the `__session` cookie with `checkRevoked = true` and loads the authoritative PostgreSQL `users` row inside `<Suspense>` (never cached across users).
4. **Strict Server/Client Boundaries:**
   - `firebase-admin`, `src/server/auth/*`, `src/server/services/user-sync.service.ts`, and `src/lib/security/{csrf,rate-limit}.ts` all enforce `import "server-only"`.
   - Service account credentials never appear in `NEXT_PUBLIC_*` variables or client bundles.

---

## 2. Core Modules (`soulmate-v2/src/`)

| Module | Role |
|---|---|
| `src/lib/firebase/client.ts` | Lazy HMR-safe Firebase Web SDK singleton, `inMemoryPersistence`, non-prod Auth Emulator hookup, Google provider |
| `src/lib/firebase/admin.ts` | Server-only Firebase Admin singleton, private key normalization, project ID & `auth_time` claim guards, session cookie mint/verify/revoke |
| `src/lib/firebase/errors.ts` | Uniform privacy-safe Firebase error mapper (prevents account enumeration) |
| `src/server/services/user-sync.service.ts` | Transactional Firebase UID -> PostgreSQL `users` sync with conflict isolation & verified-only legacy linking |
| `src/server/auth/session.ts` | Cookie builder/setter/clearer, `toUserProfileDto()`, `getSessionContext()`, `establishSessionFromIdToken()`, `revokeAllUserSessions()` |
| `src/server/auth/rbac.ts` | `ROLE_PERMISSIONS`, `getCurrentUser()`, `requireAuth()`, `requireVerifiedEmail()`, `requireRole()`, `requirePermission()`, `assertOwnership()`, `assertActiveAccount()` |
| `src/lib/security/csrf.ts` | Origin/Referer validation, HttpOnly double-submit CSRF verification (`timingSafeEqual`), body size limits |
| `src/lib/security/rate-limit.ts` | Distributed Upstash Redis sliding-window rate limiter with documented emergency fallback |
| `src/lib/security/redirect.ts` | Open-redirect sanitizer (`sanitizeReturnUrl`) |
| `src/proxy.ts` | Next.js 16 lightweight optimistic redirect guard |
| `src/features/auth/*` | Client auth API calls, `BroadcastChannel` cross-tab logout sync, React Hook Form + Zod UI forms |
| `scripts/auth-provision-admin.ts` | Audited operator CLI (`npm run auth:provision-admin`) requiring explicit Firebase UID & DB guard |
