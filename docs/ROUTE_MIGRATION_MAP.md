# Soulmate 2.0 — Route Migration Map (React Router 7 -> Next.js App Router)

This document maps every route from `legacy-client/src/Router/Router.jsx` (and broken/missing internal links discovered in the audit) to the target Next.js 16 App Router hierarchy inside `soulmate-v2/src/app/`.

---

## 1. Route Group Architecture

We organize `soulmate-v2/src/app/` into four clean route groups:

- `(public)/` — Marketing, discovery, biodata details, success stories, static pages (SSR/ISR + shared `PublicNavbar` and `Footer`).
- `(auth)/` — Login, registration, password reset, email verification (clean split auth layout, redirects authenticated users to `/dashboard`).
- `(dashboard)/` — Authenticated member workspace (`/dashboard/*`, shared `DashboardSidebar` + `DashboardHeader`, requires valid session cookie).
- `(admin)/` — Admin operations console (`/admin/*`, shared `AdminSidebar` + `AdminHeader`, requires valid session cookie + `role === 'admin'`).

---

## 2. Complete Route Mapping Table

| Legacy Route (`Router.jsx`) | Legacy Component | Legacy Guard | Target Next.js App Router Path | Target Rendering | Target Guard & Auth | Notes / Redirects |
|---|---|---|---|---|---|---|
| `/` | `Home` (`MainLayout`) | Public | `/` (`(public)/page.tsx`) | Server Component (cached dynamic/ISR) | Public | Replaces mock `PremiumMembers` & `SuccessCounter` with real DB queries |
| `/biodata` | `BiodatasPage` | Public | `/biodatas` (`(public)/biodatas/page.tsx`) | Server Component + Client filters | Public (PII stripped) | Add 301/308 redirect from `/biodata` -> `/biodatas` in `next.config.ts` |
| `/biodata/:id` | `BiodataDetails` | `PrivateRoute` | `/biodatas/[id]` (`(public)/biodatas/[id]/page.tsx`) | Server Component | Public preview (PII hidden) or Authenticated full view | Redirect `/biodata/:id` -> `/biodatas/:id`; contact info only returned server-side if authorized |
| `/about` | `About` | Public | `/about` (`(public)/about/page.tsx`) | Static Server Component | Public | Preserve brand story, clean copy |
| `/contact` | `ContractUs` | Public | `/contact` (`(public)/contact/page.tsx`) | Server + Client Form | Public | Wire form to `POST /api/support/contact` |
| `/added-member` | `MultiStepBiodataWizard` | `PrivateRoute` | `/dashboard/biodata/create` (`(dashboard)/dashboard/biodata/create/page.tsx`) | Client Wizard in Server Layout | Authenticated | Redirect `/added-member` & `/add-biodata` -> `/dashboard/biodata/create` |
| `/checkout/:biodataId` | `CheckoutPage` | **None (bug)** | `/checkout/contact/[biodataId]` & `/checkout/membership/[plan]` | Server + Stripe Client | Authenticated | Separate contact-unlock checkout from membership subscription checkout |
| `/login` | `Login` (`AuthLayout`) | Public | `/login` (`(auth)/login/page.tsx`) | Client Form | Guest only (redirect if logged in) | Add real forgot-password link to `/forgot-password` |
| `/register` | `Register` (`AuthLayout`) | Public | `/register` (`(auth)/register/page.tsx`) | Client Form | Guest only | Sync Firebase + MongoDB + session cookie |
| *(broken `#` in Login)* | — | — | `/forgot-password` (`(auth)/forgot-password/page.tsx`) | Client Form | Guest only | Firebase `sendPasswordResetEmail` |
| `/profile` | `Profile` (standalone, no layout!) | **None (bug)** | `/dashboard/profile` (`(dashboard)/dashboard/profile/page.tsx`) | Server + Client | Authenticated | Redirect `/profile` -> `/dashboard/profile` |
| `/dashboard` | `DashboardHome` (`UserLayout`) | `UserRoute` | `/dashboard` (`(dashboard)/dashboard/page.tsx`) | Server Component | Authenticated (user or admin) | Real DB stats, profile completion, recommended matches |
| `/dashboard/edit-biodata` | `EditBiodata` | `UserRoute` | `/dashboard/biodata/edit` (`(dashboard)/dashboard/biodata/edit/page.tsx`) | Server + Client Form | Authenticated | Redirect `/dashboard/edit-biodata` -> `/dashboard/biodata/edit` |
| `/dashboard/view-biodata` | `ViewBiodata` | `UserRoute` | `/dashboard/biodata` (`(dashboard)/dashboard/biodata/page.tsx`) | Server Component | Authenticated | Redirect `/dashboard/view-biodata` -> `/dashboard/biodata` |
| `/dashboard/connections` | `Connections` | `UserRoute` | `/dashboard/connections` (`(dashboard)/dashboard/connections/page.tsx`) | Server + Client Tabs | Authenticated | Received, Sent, Mutual Matches tabs |
| `/dashboard/messages` | `Messages` | `UserRoute` | `/dashboard/messages` (`(dashboard)/dashboard/messages/page.tsx`) | Client (Ably + TanStack Query) | Authenticated | Full mobile + desktop split view; `?connection=[id]` supported |
| `/dashboard/favourites` | `Favourites` | `UserRoute` | `/dashboard/favourites` (`(dashboard)/dashboard/favourites/page.tsx`) | Server + Client Actions | Authenticated | Shortlist management |
| `/dashboard/got-married` | `GotMarried` | `UserRoute` | `/dashboard/success-story` (`(dashboard)/dashboard/success-story/page.tsx`) | Client Form | Authenticated | Redirect `/dashboard/got-married` -> `/dashboard/success-story` |
| *(orphaned `ContactRequests .jsx`)* | `ContactRequests` | Missing | `/dashboard/contact-requests` (`(dashboard)/dashboard/contact-requests/page.tsx`) | Server + Client Actions | Authenticated | Restores orphaned legacy feature |
| *(broken link in `Profile.jsx`)* | — | — | `/dashboard/settings` (`(dashboard)/dashboard/settings/page.tsx`) | Client Form | Authenticated | Privacy, blocked users, notifications, partner preferences |
| *(broken link in `Navbar.jsx`)* | — | — | `/dashboard/notifications` (`(dashboard)/dashboard/notifications/page.tsx`) | Server + Client (Ably) | Authenticated | Real-time & historical notification center |
| *(broken link in `Profile.jsx`)* | — | — | `/membership` (`(public)/membership/page.tsx`) | Server + Client | Public / Authenticated | Redirect `/pricing` -> `/membership` |
| *(New 2.0)* | — | — | `/dashboard/verification` (`(dashboard)/dashboard/verification/page.tsx`) | Client Form | Authenticated | ID / selfie verification submission |
| `/admin-dashboard` | `AdminDashboard` (`AdminLayout`) | **None (CRITICAL BUG)** | `/admin` (`(admin)/admin/page.tsx`) | Server Component | **Admin Only** | Redirect `/admin-dashboard` -> `/admin` |
| `/admin-dashboard/manage` | `ManageUsers` | **None** | `/admin/users` (`(admin)/admin/users/page.tsx`) | Server + Client Table | **Admin Only** | Search, filter, role management, suspend/ban |
| `/admin-dashboard/approvedPremium` | `ApprovedPremium` | **None** | `/admin/premium/approved` (`(admin)/admin/premium/approved/page.tsx`) | Server + Client Table | **Admin Only** | Active premium members & revocation |
| `/admin-dashboard/premiumRequests` | `AdminPremiumRequests` | **None** | `/admin/premium/requests` (`(admin)/admin/premium/requests/page.tsx`) | Server + Client Queue | **Admin Only** | Approve / reject premium requests |
| `/admin-dashboard/approvedContactRequest` | `ApprovedContactRequest` | **None** | `/admin/contact-requests` (`(admin)/admin/contact-requests/page.tsx`) | Server + Client Queue | **Admin Only** | Pending & approved contact requests with Stripe payment status |
| `/admin-dashboard/chartBiodata` | `ChartBiodata` | **None** | `/admin/analytics` (`(admin)/admin/analytics/page.tsx`) | Server + Recharts Client | **Admin Only** | Accurate biodata, growth, and revenue analytics |
| `/admin-dashboard/success-stories` | `AdminSuccessStories` | **None** | `/admin/success-stories` (`(admin)/admin/success-stories/page.tsx`) | Server + Client Moderation | **Admin Only** | Approve, reject, feature, delete stories |
| *(New 2.0)* | — | — | `/admin/verifications` (`(admin)/admin/verifications/page.tsx`) | Server + Client Queue | **Admin Only** | Review profile verification submissions |
| *(New 2.0)* | — | — | `/admin/reports` (`(admin)/admin/reports/page.tsx`) | Server + Client Queue | **Admin Only** | Abuse reports & moderation actions |
| *(New 2.0)* | — | — | `/admin/audit-logs` (`(admin)/admin/audit-logs/page.tsx`) | Server + Client Table | **Admin Only** | Immutable admin & security audit trail |
| `*` | `Error` | Public | `not-found.tsx` + `error.tsx` | Server / Client | Public | Branded 404 and error boundaries |

---

## 3. Legacy URL Preservation (`next.config.ts` Redirects)

To ensure zero broken bookmarks or external links during cutover, configure permanent redirects in `next.config.ts`:
- `/biodata` -> `/biodatas`
- `/biodata/:id` -> `/biodatas/:id`
- `/added-member` & `/add-biodata` -> `/dashboard/biodata/create`
- `/profile` -> `/dashboard/profile`
- `/pricing` -> `/membership`
- `/dashboard/edit-biodata` -> `/dashboard/biodata/edit`
- `/dashboard/view-biodata` -> `/dashboard/biodata`
- `/dashboard/got-married` -> `/dashboard/success-story`
- `/admin-dashboard` -> `/admin`
- `/admin-dashboard/:path*` -> `/admin`
