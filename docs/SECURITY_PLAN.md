# Soulmate 2.0 — Security & Privacy Engineering Plan

This plan systematically remediates every vulnerability discovered in `LEGACY_AUDIT.md` (SEC-01 through SEC-13) and establishes defense-in-depth controls for a production matrimony platform handling sensitive personal and payment data.

---

## 1. Threat Model & Legacy Vulnerability Remediation

| Legacy Vuln | Attack Vector in Legacy | Soulmate 2.0 Control |
|---|---|---|
| **SEC-01** Unauthenticated API | Any caller invokes all 28 endpoints | Mandatory `requireAuth()` / `requireAdmin()` backed by `firebase-admin` `verifySessionCookie(cookie, true)` |
| **SEC-02** Role Escalation | Anonymous `PATCH /users/admin/:id` | Admin-only `PATCH /api/admin/users/[id]/role` + self-demotion guard + immutable audit log + bootstrap admin via server env var |
| **SEC-03** Unprotected Admin Panel | `/admin-dashboard` has no guard | Defense-in-depth: Next.js proxy redirect + Server Component layout `requireAdmin()` + API `requireAdmin()` |
| **SEC-04** Plaintext PII Leak | `GET /biodatas` returns phone & email | Strict MongoDB projection & DTO serializer (`serializePublicBiodata` vs `serializeFullBiodata`); PII never leaves server unless explicitly authorized |
| **SEC-05** IDOR | `?email=` and `:id` trusted blindly | Ownership derived strictly from `session.userId`; all mutations scope query with `{ _id, userId: session.userId }` |
| **SEC-06** Payment Bypass | `POST /contact-request` without payment | Stripe Checkout/PaymentIntent with server-side pricing + webhook-only fulfillment + `stripe-signature` verification + idempotency key |
| **SEC-07** Mass Assignment | `...req.body` written directly to DB | Strict Zod schemas (`.strict()`) with explicit field allowlists; privileged fields (`role`, `membershipTier`, `isPremium`, `isVerified`, `biodataId`) excluded from user DTOs |
| **SEC-08** Hardcoded Admin Email | `ahmedrafsan@gmail.com` in source code | Removed from code; replaced by `INITIAL_ADMIN_EMAILS` env var evaluated only on verified Firebase email |
| **SEC-09** User Enumeration | `GET /users/:email` public | Removed; `/api/auth/me` returns only caller's own session profile |
| **SEC-10** Unprotected Checkout | `<PrivateRoute>` commented out | Server-side `requireAuth()` on checkout page & API |
| **SEC-11** NoSQL Injection | Unvalidated query/body objects | Zod primitive validation + `mongoose.isValidObjectId()` + escaped regex helpers |
| **SEC-12** Permissive CORS / Headers | `cors()` allows `*`, no headers | Same-origin Next.js APIs; strict CSP, HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` |
| **SEC-13** False Security Claims | Fake "end-to-end encrypted" banner | Accurate privacy copy: TLS in transit, encrypted at rest, server-side moderation & block enforcement |

---

## 2. Authentication & Session Security

1. **HTTP-Only Session Cookies:** `__session` cookie set with `httpOnly: true`, `secure: true` (in production), `sameSite: 'lax'`, `path: '/'`, `maxAge: 5 days`. Never store tokens in `localStorage`.
2. **Revocation Support:** Logout (`DELETE /api/auth/session`) clears the cookie AND calls `adminAuth.revokeRefreshTokens(uid)` when explicitly signing out of all devices or when an admin suspends/bans a user.
3. **Account Status Enforcement:** `requireAuth()` rejects `status === 'suspended' | 'banned'` users with `403 ACCOUNT_SUSPENDED` on every request.
4. **CSRF Protection:** `SameSite=Lax` cookie + `Origin`/`Host` header verification on all state-changing (`POST`, `PUT`, `PATCH`, `DELETE`) Route Handlers (except Stripe webhooks which verify `stripe-signature`).

---

## 3. Sensitive Biodata & Contact Authorization Matrix

Contact details (`mobileNumber`, `contactEmail`) and unblurred photos are governed by a central policy function `canViewPrivateContact(viewer, targetBiodata, context)`:

| Viewer Role / Relationship | Public Summary | Full Bio / Family Details | Unblurred Photo (if `blurred`) | Direct Contact (`mobileNumber`, `contactEmail`) |
|---|---|---|---|---|
| Guest (Unauthenticated) | Yes (if `isPublished`) | Limited preview | **No** (Cloudinary blurred URL) | **Never** |
| Logged-in Free User | Yes | Yes (unless blocked) | Only if `privacySetting === 'public'` | **No** |
| Logged-in + Accepted Connection | Yes | Yes | **Yes** | Only if Premium or Approved Contact Request |
| Logged-in + Approved Contact Request | Yes | Yes | **Yes** | **Yes** |
| Active Premium / Gold Member | Yes | Yes | Only if `public` or accepted connection | **Yes** (within plan contact quota, logged) |
| Biodata Owner | Yes | Yes | **Yes** | **Yes** |
| Admin / Moderator | Yes | Yes | **Yes** | **Yes** (audit-logged) |
| Blocked User (either direction) | **Hidden (404)** | **Hidden (404)** | **Hidden** | **Never** |

---

## 4. Rate Limiting & Abuse Prevention (Upstash Redis)

| Endpoint Group | Limit | Window | Key |
|---|---|---|---|
| `POST /api/auth/session` | 10 req | 1 min | IP |
| `POST /api/support/contact` | 3 req | 15 min | IP |
| `GET /api/biodatas` (search) | 60 req | 1 min | IP / UserId |
| `POST /api/connections` (send interest) | 20 req | 1 hour | UserId |
| `POST /api/messages/[connectionId]` | 30 req | 1 min | UserId |
| `POST /api/reports` | 5 req | 1 hour | UserId |
| `POST /api/payments/checkout` | 10 req | 10 min | UserId |
| `POST /api/uploads/signature` | 15 req | 10 min | UserId |

---

## 5. Audit Logging & Compliance

Every privileged or security-critical event writes an append-only record to `auditLogs`:
- Admin role changes (`USER_ROLE_UPDATED`)
- Membership grants/revocations (`USER_MEMBERSHIP_UPDATED`)
- User suspensions/bans (`USER_STATUS_UPDATED`)
- Premium request approvals/rejections (`PREMIUM_REQUEST_REVIEWED`)
- Contact request approvals/rejections (`CONTACT_REQUEST_REVIEWED`)
- Profile verification approvals/rejections (`VERIFICATION_REVIEWED`)
- Report resolutions & content removals (`REPORT_RESOLVED`)
- Success story moderation (`SUCCESS_STORY_MODERATED`)

---

## 6. Security Verification Checklist (Gate for Phase 11)

- [ ] Zero unauthenticated access to `/api/admin/**`, `/api/dashboard/**`, `/api/messages/**`, `/api/connections/**`, `/api/favourites/**`, `/api/contact-requests/**`.
- [ ] Automated integration tests proving a regular `user` receives `403` on all admin endpoints.
- [ ] Automated tests proving `GET /api/biodatas` and `GET /api/biodatas/[id]` never leak `mobileNumber` or `contactEmail` to unauthorized callers.
- [ ] Automated tests proving IDOR attempts (editing/deleting another user's biodata, favourite, or contact request) return `403`/`404`.
- [ ] Automated test proving Stripe webhook rejects missing/invalid `stripe-signature` with `400` and handles duplicate events idempotently.
- [ ] Security headers verified via `curl -I` / Playwright response inspection.
- [ ] `npm audit` clean of high/critical vulnerabilities.
