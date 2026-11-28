# Soulmate 2.0 — Production System Architecture

---

## 1. High-Level Architecture Overview

Soulmate 2.0 consolidates the legacy split SPA (`legacy-client`) + monolithic Express server (`legacy-server`) into a **unified, modular Next.js 16 App Router full-stack TypeScript application** deployed on Vercel, using Node.js runtime for Route Handlers and external managed services for persistence, real-time messaging, media, payments, and rate limiting.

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
    Proxy["Edge/Proxy Route Guard (Cookie Presence & Headers)"]
    RH["Route Handlers (/api/**)"]
    AuthGuard["Auth & RBAC Layer (Firebase Admin Session Verify)"]
    Validators["Zod Validation Layer"]
    Services["Domain Services (Biodata, Matchmaking, Billing, Chat, Admin)"]
    Repos["Mongoose Repository / Model Layer"]
  end

  subgraph External["Managed Cloud Infrastructure"]
    Mongo["MongoDB Atlas (Primary DB)"]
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
  RH --> AuthGuard --> Validators --> Services --> Repos --> Mongo
  AuthGuard --> FBAdmin
  Services --> Ably
  Services --> Stripe
  Services --> Cloudinary
  RH --> Redis
```

---

## 2. Layered Modular Folder Structure (`soulmate-v2/src/`)

Strict separation of concerns is enforced so UI never touches Mongoose models directly, and Route Handlers remain thin controllers:

```text
soulmate-v2/
├── docs/                           # Architecture, audit, migration & roadmap docs
├── scripts/
│   └── migrations/                 # Idempotent MongoDB backfill & index scripts
├── src/
│   ├── app/
│   │   ├── (public)/               # Marketing, biodata search, detail, membership, stories
│   │   ├── (auth)/                 # Login, register, forgot-password
│   │   ├── (dashboard)/            # Authenticated member dashboard
│   │   ├── (admin)/                # Admin operations console
│   │   ├── api/                    # Modular Next.js Route Handlers (runtime = 'nodejs')
│   │   ├── layout.tsx              # Root layout (Fonts, Providers, Toaster)
│   │   ├── not-found.tsx
│   │   └── error.tsx
│   ├── components/
│   │   ├── ui/                     # shadcn/ui primitives
│   │   ├── layout/                 # Navbar, Footer, Sidebars, NotificationBell
│   │   ├── biodata/                # Cards, Filters, Wizard, Detail sections
│   │   ├── messaging/              # ConversationList, ChatWindow, PresenceBadge
│   │   ├── dashboard/              # Member dashboard widgets
│   │   └── admin/                  # Admin tables, queues, analytics charts
│   ├── server/
│   │   ├── config/                 # Zod-validated env.ts, constants.ts
│   │   ├── db/
│   │   │   ├── connect.ts          # Cached Mongoose singleton for serverless
│   │   │   └── models/             # Strictly typed Mongoose models (18 schemas)
│   │   ├── auth/                   # firebase-admin.ts, session.ts, guards.ts
│   │   ├── services/               # Pure business logic (biodata, matching, billing, chat, admin, audit)
│   │   ├── integrations/           # stripe.ts, ably.ts, cloudinary.ts, redis.ts
│   │   └── http/                   # api-response.ts, error-handler.ts, rate-limit.ts
│   ├── lib/
│   │   ├── validations/            # Shared Zod schemas (client + server)
│   │   ├── api-client.ts           # Typed fetch wrapper for TanStack Query
│   │   └── utils.ts                # cn(), formatters, date/age helpers
│   ├── hooks/                      # Custom hooks (useAuth, useAbly, useDebounce)
│   ├── stores/                     # Zustand stores (chatStore, uiStore)
│   └── types/                      # Shared domain TypeScript interfaces & DTOs
└── tests/
    ├── unit/                       # Vitest unit & service tests
    ├── integration/                # Route Handler + in-memory MongoDB tests
    └── e2e/                        # Playwright critical user journeys
```

---

## 3. Core Subsystem Designs

### 3.1 Authentication & Session Architecture
- **Identity Provider:** Firebase Authentication (Email/Password + Google OAuth), preserving all existing user UIDs and credentials.
- **Server Session:** Upon Firebase client login, client calls `POST /api/auth/session` with the Firebase ID token. The server verifies it via `firebase-admin`, upserts/links the MongoDB `users` record, and mints a signed, **HTTP-only, Secure, SameSite=Lax** session cookie (`__session`, 5-day expiry) via `adminAuth.createSessionCookie()`.
- **Authorization:** Every protected Server Component and Route Handler calls `requireAuth()` or `requireAdmin()` which verifies the cookie with `verifySessionCookie(cookie, true)` (checking revocation) and loads live role/status/membership entitlements from MongoDB.

### 3.2 Real-Time Communication (Ably)
- **Why Ably instead of Socket.IO:** Vercel Serverless Functions cannot hold persistent WebSocket connections. Ably provides globally distributed pub/sub, presence, and typing channels that scale effortlessly with Next.js.
- **Channel Topology & Scoped Token Auth:**
  - `POST /api/ably/token` issues short-lived, capability-scoped Ably TokenRequests for the authenticated user ONLY:
    - `user:<userId>:notifications` — `subscribe` only (server publishes notifications).
    - `chat:<conversationId>` — `publish`, `subscribe`, `presence` ONLY for conversations where the user is an active participant of an `accepted` connection and neither user has blocked the other.
- **Message Persistence Flow:**
  1. Client sends `POST /api/messages/[connectionId]` (validated, rate-limited, block-checked).
  2. Server persists message to MongoDB `messages` + updates `conversations.lastMessage*` & `unreadCounts`.
  3. Server publishes `message:new` to Ably channel `chat:<conversationId>` and `notification:new` to `user:<receiverId>:notifications`.
  4. Typing indicators (`typing:start`/`typing:stop`) and online presence run directly on Ably ephemeral channels (no DB writes).
  5. Read receipts call `PATCH /api/messages/[connectionId]/read`, updating `readAt` in MongoDB and publishing `message:read` on Ably.

### 3.3 Payments & Membership (Stripe)
- **Server-Side Pricing Authority:** Prices (`contact_unlock`, `premium_monthly`, `premium_lifetime`, `gold_lifetime`) are defined exclusively in `src/server/config/plans.ts` and Stripe Price IDs — **never** accepted from the client.
- **Fulfillment via Webhooks Only:**
  - `POST /api/payments/checkout` creates a Stripe Checkout Session with `metadata: { userId, type, targetBiodataId, planTier }` and creates a `pending` `payments` record.
  - `POST /api/webhooks/stripe` verifies the `stripe-signature` header against `STRIPE_WEBHOOK_SECRET`, enforces idempotency via `webhookEventId` unique index, marks `payments.status = 'succeeded'`, and atomically creates the verified `contactRequest` or activates `users.membershipTier` + `biodatas.isPremium`.

### 3.4 Image Storage & Photo Privacy (Cloudinary)
- Clients request a signed upload token from `POST /api/uploads/signature` (restricted to `image/jpeg`, `image/png`, `image/webp`, max 5 MB).
- **Server-Enforced Photo Blur:** When a biodata has `privacySetting === 'blurred'` (or `'accepted_only'`), and the viewer is NOT authorized (owner, admin, or accepted connection), the API returns a **server-side Cloudinary blurred transformation URL** (`e_blur:1500,q_auto`) — never the raw unblurred original URL!

### 3.5 Compatibility Scoring Engine
- Pure TypeScript service (`src/server/services/matching.service.ts`) scoring candidate biodatas against the viewer's `partnerPreferences` (0–100%):
  - Age range match (25%)
  - Division / location match (15%)
  - Religion / sect & practice level (20%)
  - Education & occupation alignment (15%)
  - Marital status & family values (15%)
  - Height / lifestyle preference (10%)

---

## 4. Required Environment Variables

All variables are validated at boot via `src/server/config/env.ts` (Zod).

| Variable | Visibility | Purpose |
|---|---|---|
| `MONGODB_URI` | Server only | MongoDB Atlas connection string (dev/staging/prod isolated) |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Public | Firebase Web SDK |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Public | Firebase Web SDK |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | Public | Firebase Web SDK |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Public | Firebase Web SDK |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Public | Firebase Web SDK |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Public | Firebase Web SDK |
| `FIREBASE_ADMIN_PROJECT_ID` | Server only | Firebase Admin SDK |
| `FIREBASE_ADMIN_CLIENT_EMAIL` | Server only | Firebase Admin SDK |
| `FIREBASE_ADMIN_PRIVATE_KEY` | Server only | Firebase Admin SDK (escaped newlines) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Public | Stripe.js client |
| `STRIPE_SECRET_KEY` | Server only | Stripe server SDK |
| `STRIPE_WEBHOOK_SECRET` | Server only | Stripe webhook HMAC verification |
| `ABLY_API_KEY` | Server only | Ably token minting & server publishing |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Public | Cloudinary delivery URLs |
| `CLOUDINARY_API_KEY` | Server only | Signed upload generation |
| `CLOUDINARY_API_SECRET` | Server only | Signed upload generation |
| `UPSTASH_REDIS_REST_URL` | Server only | Upstash Redis rate limiting & caching |
| `UPSTASH_REDIS_REST_TOKEN` | Server only | Upstash Redis auth |
| `NEXT_PUBLIC_APP_URL` | Public | Canonical app URL for redirects & Stripe callbacks |
| `INITIAL_ADMIN_EMAILS` | Server only | Comma-separated bootstrap admin emails (replaces hardcoded email) |
