# Soulmate 2.0 — API Architecture & Standards

---

## 1. Runtime & Wrapping

Next.js 16 with `cacheComponents: true` executes Route Handlers on the **Node.js runtime by default** (explicit `export const runtime = "nodejs"` is disallowed under `cacheComponents`).

Wrap every HTTP handler with `withApiHandler` from `@/lib/security/api-response`:

```ts
export const GET = withApiHandler(async (request, { requestId }) => {
  return apiSuccess({ status: "ok" }, { requestId });
});
```

`withApiHandler` automatically:
- Extracts or generates an `x-request-id` UUID header
- Logs structured request duration and status via `logger`
- Catches all thrown errors, sanitizes non-operational errors, and returns a consistent JSON envelope

---

## 2. Standardized Response Envelopes

### Success Response
```json
{
  "success": true,
  "data": {},
  "meta": { "page": 1, "limit": 12, "total": 48, "totalPages": 4 },
  "requestId": "550e8400-e29b-41d4-a716-446655440000"
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [{ "field": "email", "message": "Please enter a valid email address" }]
  },
  "requestId": "550e8400-e29b-41d4-a716-446655440000"
}
```

---

## 3. Centralized Error Classes (`src/lib/security/errors.ts`)

| Class | HTTP Status | Error Code |
|---|---|---|
| `ValidationError` | `400` | `VALIDATION_ERROR` |
| `UnauthorizedError` | `401` | `UNAUTHORIZED` |
| `ForbiddenError` | `403` | `FORBIDDEN` |
| `NotFoundError` | `404` | `NOT_FOUND` |
| `ConflictError` | `409` | `CONFLICT` |
| `RateLimitError` | `429` | `RATE_LIMITED` |
| `ServiceUnavailableError` | `503` | `SERVICE_UNAVAILABLE` |
| Unhandled `Error` | `500` | `INTERNAL_ERROR` (message sanitized) |

---

## 4. Input Validation (`src/lib/security/validation.ts`)

- Use `parseJsonBody(request, zodSchema)` for JSON payloads (always use `.strict()` on mutation schemas to prevent mass assignment).
- Use `parseSearchParams(request, zodSchema)` for query strings.
- Use `parseUuid(id)` before passing route params to PostgreSQL / Drizzle queries.

---

## 5. Authentication & Private API Standards (Phase 4)

All authentication and private user endpoints enforce:
- **No-Store Caching:** `Cache-Control: no-store, private, max-age=0`, `Pragma: no-cache`, and `Vary: Cookie`.
- **Origin & Double-Submit CSRF Verification:** Required on all state-mutating auth routes (`POST /api/auth/session`, `DELETE /api/auth/session`, `POST /api/auth/logout-all`) via `assertValidOrigin()` and `assertValidCsrf()`.
- **Distributed Rate Limiting:** Enforced via Upstash Redis (`enforceRateLimit()`).
- **Authoritative Server Verification:** `GET /api/auth/me`, `POST /api/auth/logout-all`, and `GET /api/admin/access-check` verify the `HttpOnly` `__session` cookie with `checkRevoked = true` and load authoritative role/status from PostgreSQL.

| Endpoint | Method | Auth / Security | Purpose |
|---|---|---|---|
| `/api/auth/csrf` | `GET` | Rate limited | Issues `HttpOnly` `soulmate_csrf` cookie + token JSON |
| `/api/auth/session` | `POST` | Origin + CSRF + Rate limit + Zod | Verifies Firebase ID token, syncs PostgreSQL `users`, sets `HttpOnly` `__session` |
| `/api/auth/session` | `DELETE` | Origin + CSRF + Rate limit | Single-device logout + clears `__session` |
| `/api/auth/me` | `GET` | `__session` verified | Returns sanitized `UserProfileDto` (`401`/`403` if invalid/restricted) |
| `/api/auth/logout-all` | `POST` | Origin + CSRF + Rate limit + `requireAuth` | Revokes all Firebase refresh tokens across devices + clears `__session` |
| `/api/admin/access-check` | `GET` | `requirePermission("admin:access_dashboard")` | Verifies authoritative PostgreSQL admin role (`403` for non-admins) |

---

## 6. Health Check Endpoint

- **Route:** `GET /api/health`
- **Cache-Control:** `no-store, max-age=0`
- **Payload:** `{ status: "ok", service: "soulmate-v2", timestamp, database }` — never exposes URIs, credentials, hostnames, or stack traces.
