# Soulmate 2.0 — API Migration Map (Express 5 -> Next.js Route Handlers)

This document catalogs all **28 Express endpoints** in `legacy-server/index.js` plus **4 phantom endpoints** called by `legacy-client/` that do not exist on the legacy server, and maps each to its secure, Zod-validated Next.js App Router Route Handler in `soulmate-v2/src/app/api/`.

---

## 1. API Design Standards for Soulmate 2.0

- **Runtime:** `export const runtime = 'nodejs'` on all MongoDB / Firebase Admin / Stripe / Cloudinary Route Handlers.
- **Envelope:** Consistent JSON response format:
  - Success: `{ success: true, data: T, meta?: { page, limit, total, totalPages } }`
  - Error: `{ success: false, error: { code: string, message: string, details?: unknown } }`
- **Authentication:** Server-verified HTTP-only Firebase session cookie (`__session`) via `requireAuth()` / `requireAdmin()`. Never trust `req.query.email`, `req.body.userEmail`, `req.body.role`, or `req.body.price`.
- **Validation:** Every request body, query string, and route param validated with strict Zod schemas (`z.object(...).strict()`).
- **Rate Limiting:** Upstash Redis sliding-window rate limits on auth, messaging, contact requests, and public search endpoints.

---

## 2. Legacy Express Endpoints -> Target Next.js Route Handlers

| # | Legacy Endpoint (`legacy-server/index.js`) | Legacy Auth | Legacy Issues | Target Next.js Route Handler | Target Auth & Rules |
|---|---|---|---|---|---|
| 1 | `GET /` | None | Health string | `GET /api/health` | Public (returns DB & service status without secrets) |
| 2 | `GET /biodatas` | None | Returns ALL records + plaintext PII (`contactEmail`, `mobileNumber`) | `GET /api/biodatas` | Public/Optional Auth; server-side filters, pagination, projection stripping PII, excludes blocked users |
| 3 | `POST /biodatas` | None | Raw `req.body` spread (mass assignment); auto-increment race; trusts `contactEmail` | `POST /api/biodatas` | `requireAuth()`; derives `userId` & `contactEmail` from session; atomic sequence counter; Zod allowlist; computes `age` from `dob` |
| 4 | `GET /biodatas/count` | None | Public stats | `GET /api/stats/public` | Public (cached via Upstash/Next cache); returns aggregate counts only |
| 5 | `GET /biodatas/premium` | None | Returns plaintext PII; hardcoded limit 6 | `GET /api/biodatas/premium` | Public; PII stripped; validated `sort=asc|desc` & `limit` |
| 6 | `GET /biodata/me` | None | IDOR via `?email=` query param | `GET /api/biodatas/me` | `requireAuth()`; queries by `session.userId` (fallback `session.email` for legacy records) |
| 7 | `GET /biodatas/:id` | None | Returns plaintext PII; crashes on invalid ObjectId | `GET /api/biodatas/[id]` | Optional Auth; validates ObjectId; returns contact PII **only** if viewer is owner, admin, active premium member, or has an approved contact request |
| 8 | `PUT /biodatas/:id` | None | IDOR; mass assignment; breaks when `_id` in body | `PATCH /api/biodatas/me` | `requireAuth()`; updates only caller's own biodata via explicit Zod allowlist (never allows `isPremium`, `role`, `biodataId`, `_id`) |
| 9 | `POST /success-stories` | None | Drops `marriageDate` & `reviewStar`; unauthenticated | `POST /api/success-stories` | `requireAuth()`; validates all fields; saves with `status: 'pending'` for admin moderation |
| 10 | `GET /success-stories` | None | Returns all unmoderated stories | `GET /api/success-stories` | Public returns `status: 'approved'` only; Admin returns all via `/api/admin/success-stories` |
| 11 | `POST /premium-requests` | None | Unauthenticated; trusts `email` & `biodataId` | `POST /api/premium-requests` | `requireAuth()`; verifies caller owns the biodata; prevents duplicates |
| 12 | `GET /premium-requests` *(dup L236 & L473)* | None | Duplicate route; L475 ReferenceError; leaks PII | `GET /api/admin/premium-requests` | `requireAdmin()`; supports `?status=pending|approved|rejected` & pagination |
| 13 | `PATCH /premium-requests/approve/:id` | None | Unauthenticated; updates `biodatas` only, not `users` | `PATCH /api/admin/premium-requests/[id]` | `requireAdmin()`; accepts `{ action: 'approve' \| 'reject', note? }`; transactionally updates `premiumRequests`, `biodatas`, `users` + audit log |
| 14 | `PATCH /users/make-premium/:id` *(dup L241 & L529)* | None | Duplicate route with conflicting behavior (`biodatas` vs `users.role='premium'`) | **Consolidated into** `PATCH /api/admin/users/[id]/membership` | `requireAdmin()`; single source of truth for membership tier + audit log |
| 15 | `PATCH /users/remove-premium/:userId` | None | Unauthenticated; broken client call (`undefined`) | **Consolidated into** `PATCH /api/admin/users/[id]/membership` | `requireAdmin()`; revokes premium across `users`, `biodatas`, and `memberships` + audit log |
| 16 | `PATCH /users/premium/:id` | None | Unauthenticated; toggles `users.isPremium` only | **Consolidated into** `PATCH /api/admin/users/[id]/membership` | `requireAdmin()` |
| 17 | `POST /contact-request` | None | Unauthenticated; no payment verification; `email` vs `userEmail` mismatch | `POST /api/contact-requests` | `requireAuth()`; initiated via Stripe Checkout/PaymentIntent and fulfilled **only** via verified Stripe webhook (or free quota for eligible membership) |
| 18 | `GET /contact-request/me` | None | IDOR via `?email=` | `GET /api/contact-requests/me` | `requireAuth()`; joins target biodata; masks `mobileNumber`/`contactEmail` unless `status === 'approved'` |
| 19 | `DELETE /contact-request/:id` | None | Unauthenticated IDOR | `DELETE /api/contact-requests/[id]` | `requireAuth()`; verifies `requesterUserId === session.userId` and `status === 'pending'` |
| 20 | `GET /contact-requests/pending` | None | Unauthenticated | `GET /api/admin/contact-requests` | `requireAdmin()`; filterable by `status` + payment verification status |
| 21 | `PATCH /contact-requests/approve/:id` | None | Unauthenticated; no payment check | `PATCH /api/admin/contact-requests/[id]` | `requireAdmin()`; verifies payment succeeded before approval; notifies requester + audit log |
| 22 | `GET /contact-request/revenue` | None | Unauthenticated; sums `$price` (which is never stored!) | `GET /api/admin/analytics` | `requireAdmin()`; computes real revenue from verified `payments` collection |
| 23 | `POST /favourites` | None | Unauthenticated; trusts `userEmail` | `POST /api/favourites` | `requireAuth()`; derives `userId` from session; validates target biodata exists |
| 24 | `GET /favourites/me` | None | IDOR via `?email=` | `GET /api/favourites` | `requireAuth()`; joins live biodata summary (PII stripped) |
| 25 | `DELETE /favourites/:id` | None | Unauthenticated IDOR | `DELETE /api/favourites/[id]` | `requireAuth()`; verifies `userId === session.userId` |
| 26 | `GET /dashboard/stats` | None | Unauthenticated; hardcoded `* 5` revenue | `GET /api/admin/analytics` | `requireAdmin()`; real MongoDB aggregations |
| 27 | `GET /users` | None | Unauthenticated; ignores `?search=`; leaks all PII | `GET /api/admin/users` | `requireAdmin()`; paginated, safe regex/text search, role/status filters |
| 28 | `POST /users` | None | Unauthenticated; hardcoded admin email | `POST /api/auth/session` | Verifies Firebase ID token via Admin SDK; upserts user in MongoDB; sets HTTP-only `__session` cookie |
| 29 | `GET /users/:email` | None | Unauthenticated user enumeration; returns empty body on miss | `GET /api/auth/me` | `requireAuth()`; returns authenticated user's own profile & entitlements |
| 30 | `PATCH /users/admin/:id` | None | **CRITICAL:** Unauthenticated privilege escalation | `PATCH /api/admin/users/[id]/role` | `requireAdmin()`; prevents self-demotion; writes immutable audit log |
| 31 | `PATCH /users/:id` | None | **CRITICAL:** Unauthenticated arbitrary role write | `PATCH /api/admin/users/[id]/role` | Consolidated; strict enum `['user', 'admin', 'moderator']` |
| 32 | `PATCH /users/toggle-admin/:id` | None | **CRITICAL:** Unauthenticated role toggle | `PATCH /api/admin/users/[id]/role` | Consolidated; explicit role target instead of blind toggle |

---

## 3. Phantom Legacy Endpoints (Called by Client, Missing on Server) -> New 2.0 Endpoints

| Phantom Client Call | Calling File | Target Next.js Route Handler | Purpose |
|---|---|---|---|
| `POST /create-payment-intent` | `CheckoutPage.jsx` | `POST /api/payments/checkout` + `POST /api/webhooks/stripe` | Server-priced Stripe Checkout/PaymentIntent creation & webhook fulfillment |
| `GET /connections/me?email=...` | `Connections.jsx`, `Messages.jsx` | `GET /api/connections` | Fetch authenticated user's received, sent, and mutual connections |
| `PUT /connections/:id` | `Connections.jsx` | `POST /api/connections` & `PATCH /api/connections/[id]` | Send interest; accept/decline (receiver only) or cancel (sender only) |
| `GET /messages/:connectionId` + Socket.IO | `Messages.jsx` | `GET/POST /api/messages/[connectionId]` + `POST /api/ably/token` + `PATCH /api/messages/[connectionId]/read` | Persistent messages + Ably real-time delivery, presence, typing, read receipts |

---

## 4. Net-New Soulmate 2.0 API Endpoints

| Route Handler | Auth | Purpose |
|---|---|---|
| `POST /api/auth/session` & `DELETE /api/auth/session` | Firebase ID Token / Session | Exchange Firebase ID token for HTTP-only session cookie; revoke on logout |
| `POST /api/uploads/signature` | `requireAuth()` | Generate signed Cloudinary upload parameters (strict MIME/size validation) |
| `GET/PATCH /api/preferences` | `requireAuth()` | Manage partner preferences for compatibility scoring |
| `GET /api/matches/recommended` | `requireAuth()` | Server-computed compatibility-ranked matches |
| `GET /api/dashboard/overview` | `requireAuth()` | Real user stats (profile views, matches, pending requests, shortlist, completion %) |
| `GET /api/notifications` & `PATCH /api/notifications/read` | `requireAuth()` | Fetch & mark notifications read (pushed in real-time via Ably) |
| `POST/GET/DELETE /api/blocks` | `requireAuth()` | Block/unblock users (enforced across search, profile view, connections, chat) |
| `POST /api/reports` | `requireAuth()` | Report suspicious/abusive profiles or messages |
| `POST/GET /api/verifications` | `requireAuth()` | Submit identity/profile verification documents |
| `POST /api/support/contact` | Public (rate-limited) | Persist Contact Us inquiries |
| `GET/PATCH /api/admin/verifications/[id]` | `requireAdmin()` | Approve/reject user verification requests |
| `GET/PATCH /api/admin/reports/[id]` | `requireAdmin()` | Moderate abuse reports & suspend accounts |
| `GET/PATCH/DELETE /api/admin/success-stories/[id]` | `requireAdmin()` | Approve, feature, or remove success stories |
| `GET /api/admin/audit-logs` | `requireAdmin()` | Query immutable admin & security audit logs |
