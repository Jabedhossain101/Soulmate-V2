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
- Use `parseObjectId(id)` before passing route params to MongoDB queries.

---

## 5. Health Check Endpoint

- **Route:** `GET /api/health`
- **Cache-Control:** `no-store, max-age=0`
- **Payload:** `{ status: "ok", service: "soulmate-v2", timestamp, database }` — never exposes URIs, credentials, hostnames, or stack traces.
