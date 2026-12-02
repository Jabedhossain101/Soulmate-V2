# Soulmate 2.0 — Authentication Security Controls

This document details every authentication and authorization security control implemented in `soulmate-v2/`.

---

## 1. Threat Mitigation Matrix

| Threat | Mitigation Implemented |
|---|---|
| **CSRF & Cross-Origin Writes** | `assertValidOrigin()` checks `Origin`/`Referer` against `NEXT_PUBLIC_APP_URL` + request host; `assertValidCsrf()` enforces constant-time (`timingSafeEqual`) double-submit validation between `HttpOnly` `soulmate_csrf` cookie and `x-csrf-token` header on all state-mutating auth routes (`POST /api/auth/session`, `DELETE /api/auth/session`, `POST /api/auth/logout-all`). |
| **XSS Token Theft & Session Fixation** | Firebase client uses `inMemoryPersistence` (zero `localStorage` tokens); server session uses `HttpOnly`, `SameSite=Lax`, host-only, `Secure` (HTTPS) `__session` cookie minted only from freshly authenticated ID tokens (`auth_time <= 5 min`). |
| **Revoked & Expired Sessions** | `verifyFirebaseSessionCookie(cookie, true)` checks revocation status on every request; `POST /api/auth/logout-all` calls `revokeRefreshTokens(uid)`. |
| **Account Enumeration** | `mapFirebaseAuthError()` returns identical messages for `auth/user-not-found`, `auth/wrong-password`, and `auth/invalid-credential`; `/forgot-password` returns a generic confirmation message regardless of whether the email exists. |
| **Open Redirects** | `sanitizeReturnUrl()` (`src/lib/security/redirect.ts`) rejects external hosts, `//`, `/\`, `javascript:`, control characters, and `/login` loops. |
| **Privilege Escalation & Mass Assignment** | `sessionExchangeSchema` uses `.strict()`, accepting only `idToken` and optional `displayName`; server unconditionally assigns `role: "user"`, `membershipTier: "free"`, `accountStatus: "active"` on creation and preserves existing roles on sync. |
| **Identity Merging / Pre-Hijacking** | `syncVerifiedUserToPostgres()` never merges two Firebase UIDs sharing an email (rejects with `409 Conflict` + `auth.identity_conflict` audit log) and requires `emailVerified === true` before linking legacy `firebase_uid IS NULL` records. |
| **Wrong Firebase Project / Forged Tokens** | `assertVerifiedTokenClaims()` verifies `aud` and `iss` against expected project ID (`FIREBASE_ADMIN_PROJECT_ID`). |
| **SQL Injection** | 100% parameterized Drizzle ORM queries; zero untrusted SQL string interpolation. |
| **Cross-User Cache Contamination** | All private auth routes return `Cache-Control: no-store, private, max-age=0` and `Vary: Cookie`; client clears TanStack Query cache (`queryClient.clear()`) on login, logout, and cross-tab `BroadcastChannel` logout events. |
| **Oversized Payloads** | `assertRequestBodyLimit(request, 16_384)` rejects oversized auth requests. |

---

## 2. Rate Limiting Architecture (Provider vs. Application)

1. **Provider-Side (Firebase Authentication):** Firebase enforces built-in anti-abuse throttling on email/password sign-in, password reset, and verification email delivery (`auth/too-many-requests`).
2. **Application-Side Distributed (`src/lib/security/rate-limit.ts`):**
   - Uses **Upstash Redis (`@upstash/ratelimit` + `@upstash/redis`)** sliding-window counters when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured:
     - `auth:session`: 10 requests / 60s
     - `auth:csrf`: 30 requests / 60s
     - `auth:logout`: 20 requests / 60s
     - `auth:logout-all`: 5 requests / 5m
   - **Fallback Disclosure:** When Upstash credentials are omitted in local `development`/`test`, requests run in `unconfigured_dev_bypass` mode. If Upstash is missing or unreachable in `production`, the server logs an explicit error/warning and applies a conservative process-local emergency throttle — which is **explicitly documented as a non-distributed emergency fallback**, not a substitute for configuring Upstash Redis in production.

---

## 3. Security Headers (`next.config.ts`)

All Phase 2 security headers (`Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control`) are preserved, with `Cross-Origin-Opener-Policy: same-origin-allow-popups` added specifically to support Firebase Google OAuth popups without weakening global isolation.

---

## 4. Audit Logging (`audit_logs`)

Auth security events recorded via `auditLogRepository.append()` (with automatic secret redaction; zero passwords, tokens, cookies, reset codes, or private keys stored):
- `auth.session_created`
- `auth.logout`
- `auth.sessions_revoked_all`
- `auth.identity_conflict`
- `auth.legacy_identity_linked`
- `auth.suspended_account_blocked`
- `auth.deleted_account_blocked`
- `auth.admin_role_provisioned`

*(Note: `audit_logs` is append-oriented at the application layer; database-level immutability requires restricting `UPDATE`/`DELETE` privileges on the production PostgreSQL runtime role in Phase 12.)*
