# Soulmate 2.0 — Testing Guide

---

## 1. Testing Strategy

| Layer | Tool | Location | Purpose |
|---|---|---|---|
| **Unit Tests** | Vitest + Testing Library | `tests/unit/**/*.test.ts(x)` | Env validation, error sanitization, log redaction, API helpers, pure domain logic |
| **Integration Tests** | Vitest | `tests/integration/**/*.test.ts` | Mongoose models, Route Handlers, RBAC & PII authorization (Phase 3+) |
| **End-to-End Tests** | Playwright | `tests/e2e/**/*.spec.ts` | Full browser user journeys against live Next.js server |

---

## 2. Running Tests

```bash
# Unit tests (single run)
npm run test

# Unit tests (watch mode)
npm run test:watch

# End-to-end tests (requires Playwright browsers installed)
npx playwright install chromium
npm run test:e2e
```

---

## 3. Initial Phase 2 Test Coverage

- `tests/unit/env.test.ts` — Validates public & server Zod environment parsing, defaults, and invalid URL / MongoDB URI rejection.
- `tests/unit/errors.test.ts` — Validates `AppError` status mapping, internal error sanitization (no leaked secrets/stack traces), and sensitive key/URI redaction in structured logs.
- `tests/unit/api-response.test.ts` — Validates `apiSuccess`, `apiError`, `withApiHandler` requestId propagation, `parseObjectId`, and Zod schema validation.
- `tests/e2e/health.spec.ts` — Verifies `GET /api/health` and the foundation home route in Playwright.
