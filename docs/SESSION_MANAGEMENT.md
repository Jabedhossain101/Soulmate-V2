# Soulmate 2.0 — Session Management Specification

**Implementation:** `src/server/auth/session.ts`, `src/app/api/auth/session/route.ts`, `src/app/api/auth/logout-all/route.ts`, `src/lib/firebase/client.ts`

---

## 1. Coherent Single-Session Architecture

- **Firebase Client Persistence:** Configured to **`inMemoryPersistence`** (`src/lib/firebase/client.ts`). Firebase client SDK tokens exist only in RAM during active sign-in, email verification, or password recovery and are **never** written to `localStorage` or `IndexedDB`.
- **Authoritative Server Session:** `POST /api/auth/session` verifies the freshly issued Firebase ID token (`auth_time <= 5 minutes`, `checkRevoked = true`, matching `aud`/`iss`), syncs the user into PostgreSQL, and mints a signed Firebase Admin session cookie (`__session`).
- **No Competing Custom JWTs:** Soulmate 2.0 does not issue custom JWTs or store tokens in client stores.

---

## 2. Session Cookie Attributes (`__session`)

| Attribute | Value | Security Rationale |
|---|---|---|
| `Name` | `__session` | Standard Vercel/Firebase cookie name |
| `HttpOnly` | `true` | Inaccessible to browser JavaScript (mitigates XSS token theft) |
| `Secure` | `true` in production HTTPS (`false` on local `http://localhost:3000`) | Encrypted transport on deployed environments |
| `SameSite` | `lax` | Protects against cross-site state changes while preserving top-level OAuth/navigation flows |
| `Path` | `/` | Scoped to application root |
| `Domain` | Omitted (host-only) | Prevents unnecessary subdomain cookie sharing |
| `Max-Age` | `AUTH_SESSION_MAX_AGE_SECONDS` (default `432000`s = **5 days**, bounded `300..1209600`s) | Privacy-conscious lifetime within Firebase Admin limits |

---

## 3. Verification, Caching & Revocation Rules

- **Request-Time Verification:** `getSessionContext()` calls `verifyFirebaseSessionCookie(cookie, true)` (`checkRevoked = true`) and loads the authoritative PostgreSQL `users` row on every protected request.
- **No Shared Private Caching:** All private auth APIs (`/api/auth/me`, `/api/auth/session`, `/api/auth/csrf`, `/api/auth/logout-all`, `/api/admin/access-check`) emit `Cache-Control: no-store, private, max-age=0` and `Vary: Cookie`. Protected Server Components execute behind `<Suspense>` boundaries (`cacheComponents: true` compliant) without caching private session state.
- **Suspended / Deleted Enforcement:** Even if a Firebase cookie has not expired yet, any `suspended`, `banned`, or soft-deleted PostgreSQL user is immediately blocked (`403` / redirect to `/account-status`) and their `__session` cookie is cleared.
- **Single-Device Logout (`DELETE /api/auth/session`):** Clears `__session` on the current browser, signs out in-memory Firebase client state, broadcasts `LOGOUT` across tabs via `BroadcastChannel`, calls `queryClient.clear()`, and logs `auth.logout`. Other devices remain signed in.
- **Logout All Devices (`POST /api/auth/logout-all`):** Calls `adminAuth.revokeRefreshTokens(firebaseUid)`, logs `auth.sessions_revoked_all`, clears `__session`, and broadcasts `LOGOUT`. Every previously issued session cookie across all devices fails `verifySessionCookie(..., true)` immediately.
