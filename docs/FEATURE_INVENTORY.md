# Soulmate 2.0 — Feature Inventory & Status Matrix

This inventory catalogs every feature discovered in `legacy-client/` and `legacy-server/`, distinguishing **Verified Working**, **Partially Implemented / Broken**, **Mocked / Hardcoded**, and **Unimplemented (Target 2.0)** capabilities.

---

## 1. Status Legend

- **Verified Working (Legacy):** End-to-end wired between UI and backend, though may still have security/validation flaws.
- **Broken / Incomplete:** UI and/or backend code exists, but runtime bugs, missing endpoints, or field mismatches prevent it from working properly.
- **Mocked / UI-Only:** Frontend displays static/hardcoded data or fake toasts with no real backend persistence.
- **Target 2.0 New:** Required capability for Soulmate 2.0 not present in legacy.

---

## 2. Complete Feature Matrix

| Domain | Feature | Legacy Source Files | Legacy Status | Specific Legacy Gaps / Notes | Target 2.0 Status |
|---|---|---|---|---|---|
| **Auth** | Email/Password Registration | `Register.jsx`, `AuthProvider.jsx`, `POST /users` | **Verified Working** (Insecure) | Unauthenticated `POST /users`, hardcoded admin email check, no email verification | Migrate + Firebase Admin Session Cookie + Zod |
| **Auth** | Email/Password Login | `Login.jsx`, `AuthProvider.jsx`, `GET /users/:email` | **Broken / Incomplete** | `GET /users/:email` returns empty body on miss (JSON crash); "Forgot Password" links to `#` | Migrate + Real Password Reset + Session Cookie |
| **Auth** | Google OAuth Login | `SocialLogin.jsx`, `AuthProvider.jsx` | **Broken / Incomplete** | Never creates MongoDB user record (`POST /users` never called) | Migrate + Auto-upsert user on session exchange |
| **Auth** | Logout | `Navbar.jsx`, `UserLayout.jsx`, `AdminLayout.jsx`, `Profile.jsx` | **Verified Working** | Client-side Firebase `signOut` only | Migrate + Server session cookie revocation |
| **Auth** | Route Protection (`Private`, `User`, `Admin`) | `PrivateRoute.jsx`, `UserRoute.jsx`, `AdminRoute.jsx`, `Router.jsx` | **Broken / Incomplete** | `AdminRoute` unused; `Checkout` guard commented out; missing `loading` check causes refresh redirect | Next.js `proxy.ts`/Middleware + Server Component/API guards |
| **Discovery** | Home Hero & Quick Match Search | `Home.jsx`, `Banner.jsx` | **Verified Working** | Navigates to `/biodata?type=...&minAge=...&maxAge=...` | Migrate with refined UI & real stats |
| **Discovery** | Biodata Directory & Filters | `BiodatasPage.jsx`, `FilterSidebar.jsx`, `GET /biodatas` | **Broken / Incomplete** | Fetches all records + 800ms fake delay + client-side filtering; `Chattogram` vs `Chattagram` mismatch; `age` missing from wizard | Server-side MongoDB query, pagination, indexing, URL state |
| **Discovery** | Biodata Quick Preview Modal | `BiodataModal.jsx` | **Mocked / UI-Only** | "Request Contact" fakes toast; "Send Interest" has no handler | Real modal/drawer wired to Interest & Contact APIs |
| **Discovery** | Biodata Full Detail Page | `BiodataDetails.jsx`, `GET /biodatas/:id` | **Broken / Incomplete** | Leaks `contactEmail` & `mobileNumber` in API response; "Add to Favourites" is an empty stub; similar profiles fetch all biodatas | Server-filtered PII projection, real favourites, compatibility score |
| **Discovery** | Premium Members Showcase | `PremiumMembers.jsx`, `GET /biodatas/premium` | **Mocked / UI-Only** | Renders 6 hardcoded profiles (`_id: 101-106`) whose links crash server; ignores `GET /biodatas/premium` | Real DB-backed SSR section with age sort |
| **Discovery** | Success Counter (Home) | `SuccessCounter.jsx` | **Mocked / UI-Only** | Hardcoded `2500`, `3000`, `1200` | Real cached MongoDB counts |
| **Discovery** | Success Stories Carousel | `SuccessStory.jsx`, `GET /success-stories` | **Verified Working** | Displays stories from DB; drops `marriageDate` & `reviewStar` on creation | Real DB-backed stories with moderation & ratings |
| **Discovery** | How It Works / FAQ / About | `HowItWorks.jsx`, `Faq.jsx`, `About.jsx`, `CallToAction.jsx` | **Verified Working** (Minor bugs) | `CallToAction` links to broken `/add-biodata`; renders stray `AiFillAlipayCircle` icon | Migrate with clean copy & working links |
| **Discovery** | Contact Us Page | `ContractUs.jsx` | **Mocked / UI-Only** | Form has no submit handler; contains Banglish placeholder copy | Real contact/support inquiry submission API |
| **Biodata** | Multi-Step Biodata Creation Wizard | `MultiStepBiodataWizard.jsx`, `biodataSchema.js`, `POST /biodatas` | **Broken / Incomplete** | Duplicate check hits wrong URL (`/biodatas/me` vs `/biodata/me`); omits `age`; no image upload (URL only); privacy setting unenforced on backend | 4-step Zod wizard + Cloudinary upload + server `age` derivation + enforced privacy |
| **Biodata** | View Own Biodata | `ViewBiodata.jsx`, `GET /biodata/me` | **Verified Working** (Insecure) | Trusts `?email=` query param | Authenticated `/api/biodatas/me` |
| **Biodata** | Edit Own Biodata | `EditBiodata.jsx`, `PUT /biodatas/:id` | **Broken / Incomplete** | Fails on submit due to immutable `_id` in `$set`; missing `Rajshahi`; dark-mode CSS leak; no ownership check | Authenticated `PATCH /api/biodatas/me` with Zod allowlist |
| **Biodata** | Request Premium Biodata | `ViewBiodata.jsx`, `POST /premium-requests` | **Verified Working** (Insecure) | Unauthenticated; no payment or verification tie-in | Integrated with Membership Plans & Stripe / Admin verification |
| **User Dashboard** | Dashboard Home Overview | `DashboardHome.jsx`, `Profile.jsx` | **Mocked / UI-Only** | 100% hardcoded metrics, completion ring (75%), fake matches, broken `/dashboard/settings` & `/pricing` links | Real DB-backed stats, dynamic completion %, real recommended matches |
| **User Dashboard** | Favourites / Shortlist | `Favourites .jsx`, `POST/GET/DELETE /favourites` | **Broken / Incomplete** | List & delete work (unauthenticated), but **no working UI button exists** to add a favourite | Full CRUD shortlist with toggle on cards & detail page |
| **User Dashboard** | My Contact Requests | `ContactRequests .jsx`, `GET/DELETE /contact-request` | **Broken / Incomplete** | Component exists but **not routed** in `Router.jsx`; `userEmail` vs `email` mismatch with Checkout | Routed under `/dashboard/contact-requests`, real status & unlocked contact info |
| **User Dashboard** | Connections / Interests | `Connections.jsx` | **Broken / Incomplete** | Calls `/connections/me` & `PUT /connections/:id` — **neither exists on server** | Full Interest/Connection workflow + Mutual Matches |
| **User Dashboard** | Real-Time Messaging | `Messages.jsx` | **Broken / Incomplete** | Uses `socket.io-client` & `/messages/:id` — **neither exists on server**; mobile list hidden; false E2EE claim | Ably real-time chat + MongoDB persistence + typing + presence + read receipts |
| **User Dashboard** | Got Married / Submit Story | `GotMarried .jsx`, `POST /success-stories` | **Broken / Incomplete** | Server drops `marriageDate` & `reviewStar`; no ownership verification | Authenticated submission with Cloudinary upload + Admin approval |
| **Payments** | Stripe Checkout (Contact Request) | `CheckoutPage.jsx`, `POST /contact-request` | **Broken / Incomplete** | `POST /create-payment-intent` missing; `stripe` not installed on server; route guard commented out | Server-side Stripe Checkout/PaymentIntents + Webhook verification + idempotent DB fulfillment |
| **Payments** | Membership Plans (Free/Premium/Gold) | `MembershipPlans.jsx` | **Broken / Incomplete** | Routes to `/checkout/Premium` (contact-request page) instead of subscription/tier checkout | Real Stripe Checkout for Premium/Gold tiers + server-verified entitlements |
| **Admin** | Admin Dashboard & Stats | `AdminDashboard.jsx`, `ChartBiodata.jsx`, `/biodatas/count`, `/dashboard/stats` | **Broken / Incomplete** | Unprotected route & API; 5 redundant API calls; broken PieChart math; hardcoded `$5` revenue | Protected `/admin` + single aggregation endpoint + accurate Recharts analytics |
| **Admin** | Manage Users (Search, Role, Premium) | `ManageUsers.jsx`, `GET /users`, `PATCH /users/:id`, `PATCH /users/premium/:id` | **Broken / Incomplete** | Unauthenticated; search ignored by server; inconsistent premium flags | Protected, paginated, server-side search, audit-logged role/ban/premium controls |
| **Admin** | Approve Premium Requests | `AdminPremiumRequests.jsx`, `PATCH /premium-requests/approve/:id` | **Verified Working** (Insecure) | Unauthenticated; updates `biodatas.isPremium` only, not `users` | Protected approval/rejection workflow synced across User & Biodata + audit log |
| **Admin** | Approved Premium List & Revoke | `ApprovedPremium.jsx`, `PATCH /users/remove-premium/:userId` | **Broken / Incomplete** | Passes `req.userId` (`undefined`) and checks wrong response path | Protected list + working revocation + audit log |
| **Admin** | Approve Contact Requests | `ApprovedContactRequest.jsx`, `GET /contact-requests/pending`, `PATCH /contact-requests/approve/:id` | **Verified Working** (Insecure) | Unauthenticated; no payment verification check | Protected queue showing verified payment status + approve/reject |
| **Admin** | Manage Success Stories | `AdminSuccessStories.jsx`, `GET /success-stories` | **Verified Working** (Insecure) | Read-only modal; no approve/reject/delete | Full moderation queue (pending/approved/rejected/featured) |
| **Trust & Safety** | Partner Preferences & Compatibility Scoring | `BiodataCard.jsx` (mocked %) | **Target 2.0 New** | Legacy uses fake hex math | Real weighted compatibility engine based on partner preferences |
| **Trust & Safety** | Profile Verification (ID/Photo) | `BiodataCard.jsx` (fake badge) | **Target 2.0 New** | Legacy hardcodes "Verified" on all cards | User verification request flow + Admin verification review |
| **Trust & Safety** | Real-Time Notifications | `Navbar.jsx`, `UserLayout.jsx` (mocked) | **Target 2.0 New** | Legacy uses static mock array | MongoDB `notifications` + Ably real-time push + mark read |
| **Trust & Safety** | Reporting, Blocking & Privacy Controls | `MultiStepBiodataWizard.jsx` (UI only) | **Target 2.0 New** | Privacy setting saved but never enforced; no block/report | Full block list, abuse reporting, admin moderation queue, server-enforced photo/contact privacy |
| **Trust & Safety** | Audit Logs | None | **Target 2.0 New** | None in legacy | Immutable `auditLogs` collection for all admin & security-sensitive actions |
