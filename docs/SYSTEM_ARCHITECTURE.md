# Soulmate 2.0 — Production System Architecture

---

## 1. High-Level Architecture Overview

Soulmate 2.0 consolidates the legacy split SPA (`legacy-client`) + monolithic Express server (`legacy-server`) into a **unified, modular Next.js 16 App Router full-stack TypeScript application** deployed on Vercel, using Node.js runtime for Route Handlers, **Neon Serverless PostgreSQL + Drizzle ORM** as the primary relational database, and external managed services for authentication, real-time messaging, media, payments, and rate limiting.

```mermaid
flowchart TB
  subgraph Client["Browser / Next.js Client Layer"]
    RSC["Server Components (SSR / Cached)"]
    UI["Client Components (shadcn/ui + Framer Motion)"]
    TQ["TanStack Query (Server State)"]
    ZS["Zustand (UI / Chat / Presence State)"]
    FBClient["Firebase Auth Web SDK"]
    AblyClient["Ably Realtime Client"]
    StripeJS["Stripe.js / Checkout"]
  end

  subgraph NextServer["Next.js 16 App Router (Vercel Node.js Runtime)"]
    Proxy["Proxy / Route Guard (Cookie Presence & Headers)"]
    RH["Route Handlers (/api/**)"]
    AuthGuard["Auth & RBAC Layer (Firebase Admin Session Verify)"]
    Validators["Zod Validation Layer"]
    Services["Domain Services (Biodata, Matchmaking, Billing, Chat, Admin)"]
    Repos["Drizzle ORM Repository & Transaction Layer"]
  end

  subgraph External["Managed Cloud Infrastructure"]
    PG["Neon Serverless PostgreSQL (Primary Relational DB)"]
    FBAdmin["Firebase Auth (Identity Provider)"]
    Ably["Ably (WebSockets, Presence, Typing, Notifications)"]
    Stripe["Stripe (Checkout, PaymentIntents, Webhooks)"]
    Cloudinary["Cloudinary (Signed Image Uploads & Blur Transforms)"]
    Redis["Upstash Redis (Rate Limiting & Short-Lived Cache)"]
  end

  UI --> TQ --> RH
  RSC --> Services
  FBClient -->|"ID Token"| RH
  AblyClient <-->|"Scoped Token"| Ably
  StripeJS --> Stripe
  Stripe -->|"Signed Webhook"| RH
  RH --> AuthGuard --> Validators --> Services --> Repos --> PG
  AuthGuard --> FBAdmin
  Services --> Ably
  Services --> Stripe
  Services --> Cloudinary
  RH --> Redis
```

---

## 2. Layered Modular Folder Structure (`soulmate-v2/src/`)

Strict separation of concerns is enforced so UI never touches Drizzle schemas or database clients directly, and Route Handlers remain thin controllers:

- `src/app/` — App Router layouts, pages, and thin Route Handlers (`/api/health`, future domain routes).
- `src/components/` & `src/features/` — Reusable UI primitives (`shadcn/ui`), shared states, and feature-sliced React components/hooks.
- `src/server/db/schema/` — 20 normalized PostgreSQL tables, 25 native enums, foreign keys, CHECK constraints, and Drizzle relations.
- `src/server/repositories/` — Type-safe Drizzle ORM data access with explicit projections, joins, transactional writes, and cursor pagination.
- `src/server/services/` — Pure domain orchestration, privacy-aware biodata serialization, and state transition guards.
- `src/server/policies/` — Server-side contact authorization and privacy policy rules.
- `src/lib/database/` — Neon serverless WebSocket pool (`@neondatabase/serverless`), DB isolation guard, PostgreSQL SQLSTATE error mapper, interactive transaction wrapper, and health probe.
- `src/lib/security/` — `AppError`, UUID/Zod validation, log redaction, and standardized `apiSuccess`/`apiError` wrappers.
- `src/schemas/` & `src/types/` — Shared client/server Zod contracts and DTO interfaces.

See [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md) for the full directory tree.

---

## 3. Core Subsystem Designs

### 3.1 Relational Persistence (Neon PostgreSQL + Drizzle ORM)
- **Why PostgreSQL + Drizzle:** Matrimony domains are inherently relational and transactional — users, biodatas, physically segregated private contacts, mutual interests/matches, conversations, payments, and audit logs benefit from strict foreign keys, `CHECK` constraints, partial unique indexes, PostgreSQL `IDENTITY` sequences, and ACID multi-table transactions.
- **Connection Pooling:** Application runtime uses Neon's PgBouncer pooled endpoint (`DATABASE_URL`) via `@neondatabase/serverless` `Pool` + `ws` (enabling full interactive `db.transaction(...)` support in Vercel serverless/Node.js runtimes). Drizzle migrations and administrative scripts use `DATABASE_URL_UNPOOLED`.
- **Privacy Isolation:** Private contact PII (`contact_email`, `mobile_number`, `residential_address`, `guardian_contact`) is stored in a physically separate `biodata_private_contacts` table (1:1 FK to `biodatas`) and never joined in public search queries.

### 3.2 Authentication & Session Architecture (Phase 4)
- **Identity Provider:** Firebase Authentication (Email/Password + Google OAuth), preserving all existing user UIDs and credentials.
- **Server Session:** Upon Firebase client login, client calls `POST /api/auth/session` with the Firebase ID token. The server verifies it via `firebase-admin`, links/upserts the PostgreSQL `users` row (`firebase_uid` unique index), and mints an **HTTP-only, Secure, SameSite=Lax** session cookie (`__session`).
- **Authorization:** Every protected Server Component and Route Handler calls `requireAuth()` or `requireAdmin()` which verifies the cookie with revocation checking and loads live role/status/membership entitlements from PostgreSQL.

### 3.3 Real-Time Communication (Ably — Phase 8)
- **Why Ably instead of Socket.IO:** Vercel Serverless Functions cannot hold persistent WebSocket connections. Ably provides globally distributed pub/sub, presence, and typing channels.
- **Channel Topology & Scoped Token Auth:**
  - `POST /api/ably/token` issues short-lived, capability-scoped Ably TokenRequests for the authenticated user ONLY:
    - `user:<userId>:notifications` — `subscribe` only.
    - `chat:<conversationId>` — `publish`, `subscribe`, `presence` ONLY for active participants in `conversation_participants` with an accepted match and no mutual block.
- **Message Persistence Flow:**
  1. Client sends `POST /api/messages/[conversationId]` (validated, rate-limited, block-checked).
  2. Server persists to PostgreSQL `messages` and updates `conversations.last_message_*` + `conversation_participants.unread_count` atomically inside `withTransaction()`.
  3. Server publishes `message:new` to Ably and `notification:new` to the recipient channel.
  4. History queries use keyset cursor pagination `(created_at DESC, id DESC)` backed by `messages_conversation_created_id_idx`.

### 3.4 Payments & Membership (Stripe — Phase 9)
- **Server-Side Pricing Authority:** Prices in integer minor units (`amount_minor`) are defined exclusively on the server and Stripe Price IDs — never accepted from the client.
- **Fulfillment via Webhooks Only:**
  - `POST /api/payments/checkout` creates a Stripe Checkout Session and a `pending` `payments` row.
  - `POST /api/webhooks/stripe` verifies `stripe-signature`, enforces idempotency via partial unique `payments.webhook_event_id`, updates `payments.status = 'succeeded'`, and atomically updates `contact_requests` or `users.membership_tier` + `biodatas.is_premium` in a single PostgreSQL transaction.

### 3.5 Image Storage & Photo Privacy (Cloudinary — Phase 6)
- Clients request a signed upload token from `POST /api/uploads/signature` (restricted to `image/jpeg`, `image/png`, `image/webp`, max 5 MB).
- **Server-Enforced Photo Blur:** When a biodata has `privacy_setting = 'blurred'` (or `'accepted_only'`), unauthorized viewers receive a server-side Cloudinary blurred transformation URL (`e_blur:1500,q_auto`) — never the raw original URL.

### 3.6 Compatibility Scoring Engine (Phase 7)
- Pure TypeScript service (`src/server/services/matching.service.ts`) scoring candidate biodatas against the viewer's `partner_preferences` row (0–100%) using weighted criteria (age, division, religion/sect/practice, education/occupation, marital status/family values, height/lifestyle).

---

## 4. Required Environment Variables

All variables are validated via `src/config/env.ts` and `src/config/env.server.ts` (Zod). See [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) for the complete reference table including `DATABASE_ENV`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, and future Phase 4–11 integration secrets.
