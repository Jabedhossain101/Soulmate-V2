# Soulmate 2.0 — Comprehensive Legacy Codebase Audit

**Audit Date:** 2026-11-28  
**Scope:** `legacy-client/` (React 19 + Vite 7 + React Router 7 + Tailwind CSS v4) & `legacy-server/` (Express 5 + MongoDB Node Driver 6)  
**Target Workspace:** `soulmate-v2/` (Next.js 16.4.6 App Router + React 19.3 + TypeScript Strict + Tailwind CSS v4.3)

---

## 1. Executive Summary

The legacy Soulmate matrimony platform consists of a single-page React/Vite frontend (`legacy-client/`, deployed via Firebase Hosting) communicating with a monolithic 565-line single-file Express backend (`legacy-server/index.js`, deployed to `https://metrimony-server-ten.vercel.app`) backed by MongoDB Atlas (`metrimonyDB`).

While the frontend presents a rich visual prototype covering biodata browsing, multi-step biodata creation, user/admin dashboards, Stripe checkout, connection requests, and real-time chat, **source-level inspection reveals severe security gaps, extensive hardcoded mock data, and multiple completely unimplemented backend subsystems**:

- **Zero backend authentication or authorization:** Every single one of the 28 Express route handlers in `legacy-server/index.js` is publicly accessible without a Firebase ID token, JWT, or session check. Any unauthenticated caller can grant themselves `admin` privileges, read all users' private phone numbers/emails, approve premium/contact requests, or overwrite/delete any record.
- **Unimplemented backend subsystems:** Stripe PaymentIntents (`/create-payment-intent`), Connections (`/connections/me`, `/connections/:id`), and Real-time Messaging (`/messages/:connectionId`, Socket.IO server) **do not exist** in `legacy-server/index.js`.
- **Broken core flows:** Editing an existing biodata fails due to immutable `_id` in `$set`; Google OAuth login never creates a MongoDB user document; Admin dashboard has no route guard; `AdminRoute` is imported but unused; removing premium from Approved Premium passes `undefined` as `userId`.
- **Inconsistent data models:** Three conflicting representations of "premium" status (`users.isPremium`, `users.role = 'premium'`, `biodatas.isPremium`), mismatched field names (`email` vs `userEmail` in `contactRequests`), and spelling inconsistencies (`Chattagram` vs `Chattogram`).

---

## 2. Repository Structure & Dependency Audit

### 2.1 `legacy-server/`
- **Files:** Single monolithic file `legacy-server/index.js` (565 lines), `package.json`.
- **Dependencies:** `express@^5.1.0`, `mongodb@^6.17.0`, `cors@^2.8.5`, `dotenv@^17.2.0`.
- **Missing Backend Dependencies (referenced by client but absent on server):** `firebase-admin`, `stripe`, `socket.io`, `zod`, `helmet`, `express-rate-limit`.
- **Database Connection:** Hardcoded cluster host `cluster0.va98kgc.mongodb.net` with `DB_USER` and `DB_PASS` env vars. Database name: `metrimonyDB`.
- **Collections Used (6):**
  1. `biodatas`
  2. `contactRequests`
  3. `favourites`
  4. `users`
  5. `premiumRequests`
  6. `successStories`
- **Critical Code Defects in `legacy-server/index.js`:**
  - **Duplicate routes:** `GET /premium-requests` is defined twice (lines 236 & 473); `PATCH /users/make-premium/:id` is defined twice (lines 241 & 529). Express matches the first definition and silently shadows the second.
  - **ReferenceError bugs:** Lines 475 and 540 reference `premiumRequestsCollection` (plural), which is **undefined** (the variable declared at line 30 is `premiumRequestCollection`).
  - **Uncaught `ObjectId` crashes:** Most `:id` endpoints (`GET /biodatas/:id`, `PUT /biodatas/:id`, `PATCH /users/admin/:id`, `DELETE /contact-request/:id`, `DELETE /favourites/:id`, etc.) call `new ObjectId(id)` without validating `ObjectId.isValid(id)` and without `try/catch`, crashing the request on malformed IDs.
  - **No `try/catch` on most routes** and no global Express error middleware.
  - **Permissive CORS:** `app.use(cors())` allows any origin (`*`).
  - **No pagination or projection:** `GET /biodatas` and `GET /users` execute `.find().toArray()` returning the entire collection including sensitive PII.
  - **Auto-increment race condition:** `POST /biodatas` computes `biodataId` via `.find().sort({ biodataId: -1 }).limit(1)` + 1, which is susceptible to duplicate IDs under concurrent writes (no unique index or atomic counter).

### 2.2 `legacy-client/`
- **Framework:** React 19.1.0, Vite 7.0.4, React Router 7.6.3, Tailwind CSS 4.1.11.
- **Hardcoded Production API URL:** Every single `fetch()` and `io()` call across 18+ files hardcodes `https://metrimony-server-ten.vercel.app` instead of an environment variable.
- **Duplicate/Bloated Dependencies:**
  - **3 notification libraries** simultaneously installed and rendered: `react-hot-toast`, `react-toastify`, and `sweetalert2` (both `<Toaster />` and `<ToastContainer />` are mounted in `src/main.jsx`).
  - **2 icon libraries:** `lucide-react` and `react-icons`.
  - **3 animation libraries:** `framer-motion`, `aos`, `lottie-react`, plus `react-tsparticles` & `tsparticles` (unused).
  - **Unused/redundant packages:** `axios`, `react-responsive-carousel`, `sass-embedded`, `react-modal` (only used in `AdminSuccessStories.jsx` with `Modal.setAppElement('#root')`), `socket.io-client` (no backend).
- **Filename & Code Hygiene Issues:**
  - Trailing spaces in filenames: `ContactRequests .jsx`, `Favourites .jsx`, `GotMarried .jsx`.
  - Orphaned/unused components: `AddedMember.jsx`, `BiodataCardList.jsx`, `ContactRequests .jsx`, `FeaturedBiodatas.jsx`, `Success.jsx`, `App.jsx`, `index.jsx`.
  - Typo in component/file name: `ContractUs.jsx` instead of `ContactUs.jsx`.
  - Unused `AiFillAlipayCircle` icon accidentally rendered in `CallToAction.jsx` (line 39).
  - Duplicate `<HiOutlineSave>` icon rendered side-by-side in `EditBiodata.jsx` (lines 302–303).

---

## 3. Critical Security Vulnerabilities

| ID | Severity | Area | Finding & Evidence |
|---|---|---|---|
| SEC-01 | **CRITICAL** | Authentication | **Zero server-side authentication.** `legacy-server/index.js` never verifies Firebase ID tokens or session cookies. All 28 endpoints are completely public. |
| SEC-02 | **CRITICAL** | Authorization / Privilege Escalation | **Unauthenticated role escalation.** Any anonymous user can call `PATCH /users/admin/:id`, `PATCH /users/:id` (with `{ "role": "admin" }`), or `PATCH /users/toggle-admin/:id` to become an admin. |
| SEC-03 | **CRITICAL** | Admin Route Guard | **Unprotected Admin Panel.** `AdminRoute.jsx` is imported in `Router.jsx` (line 23) but **never wraps** `/admin-dashboard` (lines 147–178). Anyone can navigate directly to `/admin-dashboard`. |
| SEC-04 | **CRITICAL** | Sensitive PII Exposure | **Contact info leaked to unauthenticated callers.** `GET /biodatas` and `GET /biodatas/:id` return `contactEmail`, `mobileNumber`, `fathersName`, `mothersName`, and `dob` in plaintext. `BiodataDetails.jsx` hides contact details only via client-side UI (`const isPremium = user?.role === 'premium'`). |
| SEC-05 | **CRITICAL** | IDOR / Missing Ownership | **Arbitrary modification & deletion.** `PUT /biodatas/:id`, `DELETE /contact-request/:id`, `DELETE /favourites/:id`, `GET /biodata/me?email=...`, `GET /contact-request/me?email=...`, and `GET /favourites/me?email=...` trust client-supplied IDs/emails with zero ownership checks. |
| SEC-06 | **CRITICAL** | Payment & Contact Bypass | **Unverified contact request creation.** `POST /contact-request` accepts any JSON body directly without verifying a Stripe PaymentIntent. Anyone can submit a contact request without paying, and then call `PATCH /contact-requests/approve/:id` to self-approve it. |
| SEC-07 | **HIGH** | Mass Assignment | `POST /biodatas` (`...req.body`), `PUT /biodatas/:id` (`$set: updatedData`), `POST /users` (`req.body`), `POST /contact-request`, and `POST /favourites` write raw `req.body` directly into MongoDB. A user can submit `isPremium: true` on `POST /biodatas` or `PUT /biodatas/:id`. |
| SEC-08 | **HIGH** | Hardcoded Admin Email | `legacy-server/index.js` line 452 hardcodes `if (user.email === 'ahmedrafsan@gmail.com') user.role = 'admin'` — coupled with unauthenticated `POST /users`, anyone can spoof registration payloads. |
| SEC-09 | **HIGH** | User Enumeration & PII Leak | `GET /users` and `GET /users/:email` return full user documents (including emails, UIDs, roles) without authentication. |
| SEC-10 | **HIGH** | Broken Checkout Guard | `Router.jsx` lines 77–83 comment out `<PrivateRoute>` on `/checkout/:biodataId`. |
| SEC-11 | **MEDIUM** | No Input Validation / NoSQL Injection Risk | Zero server-side schema validation (no Zod/Joi). Query params (`req.query.email`, `req.query.type`) and body fields are passed directly into MongoDB queries. |
| SEC-12 | **MEDIUM** | CORS & Security Headers | `app.use(cors())` allows all origins; no CSP, HSTS, X-Frame-Options, or rate limiting. |
| SEC-13 | **MEDIUM** | False Encryption Claim | `Messages.jsx` line 334 displays *"Messages are end-to-end encrypted and monitored for community safety"* when messaging has no encryption and no backend implementation. |

---

## 4. Broken, Incomplete, and Mocked Functionality

### 4.1 Completely Missing Backend Endpoints (404 / Dead Features)
1. **Stripe Payments:** `CheckoutPage.jsx` calls `POST /create-payment-intent` -> **Does not exist** in `legacy-server/index.js`.
2. **Connections / Interests:** `Connections.jsx` and `Messages.jsx` call `GET /connections/me?email=...` and `PUT /connections/:id` -> **Do not exist**.
3. **Real-Time Messaging:** `Messages.jsx` connects via `socket.io-client` to `https://metrimony-server-ten.vercel.app` and fetches `GET /messages/:connectionId` -> **Neither Socket.IO nor `/messages/:connectionId` exists**. (Moreover, Vercel Serverless Functions do not support persistent Socket.IO WebSockets.)

### 4.2 Broken Existing Flows
1. **Editing Biodata (`EditBiodata.jsx`):** `reset(data)` loads `_id` (string) into form state; submitting calls `PUT /biodatas/:id` with `_id` in the body, causing MongoDB error `Performing an update on the path '_id' would modify the immutable field '_id'`.
2. **Duplicate Biodata Check (`MultiStepBiodataWizard.jsx`):** Calls `GET /biodatas/me?email=...` (plural), whereas server only exposes `GET /biodata/me` (singular).
3. **Missing `age` Calculation (`MultiStepBiodataWizard.jsx`):** Collects `dob` but never calculates or saves `age`, breaking age filtering on `BiodatasPage.jsx` and sorting on `GET /biodatas/premium`.
4. **Google OAuth User Sync (`SocialLogin.jsx`):** Signs in with Firebase Google popup but **never calls `POST /users`**. Google users have no record in MongoDB `users` collection.
5. **AuthProvider JSON Parse Crash (`AuthProvider.jsx`):** Fetches `GET /users/:email`. When a user doesn't exist in MongoDB, Express executes `res.send(null)` (empty body), causing `await res.json()` to throw a `SyntaxError`. Also fails to attach `_id` to `user`, causing `Messages.jsx` (`if (!user?._id) return`) to exit early.
6. **Route Guards Race Condition (`PrivateRoute.jsx`, `UserRoute.jsx`, `AdminRoute.jsx`):** None of them check `loading` from `AuthContext`. Refreshing any protected page redirects authenticated users to `/` or `/login` before Firebase resolves `onAuthStateChanged`.
7. **Add to Favourites (`BiodataDetails.jsx`):** Button `onClick` handler (line 131) is an empty stub comment `/* handleAddToFavourites function logic */`.
8. **BiodataCard Quick Actions (`BiodataCard.jsx`):** Interest, Shortlist, and Pass buttons (lines 125–136) only call `e.stopPropagation()` and perform no action.
9. **BiodataModal Fake Contact Request (`BiodataModal.jsx`):** `handleRequestContact` only toggles local React state and shows a fake success toast — makes zero API calls. "Send Interest" button has no `onClick` handler at all.
10. **Contact Request Field Mismatch (`CheckoutPage.jsx` vs `legacy-server/index.js`):** `CheckoutPage` sends `{ email: userEmail }` without `price`, while `GET /contact-request/me` queries `{ userEmail: email }` and `GET /contact-request/revenue` sums `$price`.
11. **Approved Premium Revocation (`ApprovedPremium.jsx`):** Passes `req.userId` (which does not exist on `premiumRequests` documents -> `undefined`) to `PATCH /users/remove-premium/undefined`, and reads `result.modifiedCount` instead of `result.result.modifiedCount`.
12. **Manage Users Search (`ManageUsers.jsx`):** Sends `?search=...` to `GET /users`, which ignores query parameters and returns all users.
13. **Success Story Fields Dropped (`GotMarried .jsx` vs `legacy-server/index.js`):** Client sends `marriageDate` and `reviewStar`, but server `POST /success-stories` drops both fields.
14. **Division Spelling Mismatch:** `MultiStepBiodataWizard.jsx` and `AddedMember.jsx` save `Chattagram`; `FilterSidebar.jsx` filters by `Chattogram`; `EditBiodata.jsx` omits `Rajshahi` entirely.
15. **Broken Navigation Links:**
    - `CallToAction.jsx` links to `/add-biodata` (route is `/added-member`).
    - `Profile.jsx` links to `/dashboard/settings` and `/pricing` (neither route exists).
    - `Navbar.jsx` (mobile) links to `/notifications` (route does not exist).
    - `Footer.jsx` links are all `href="#"` and newsletter form has no handler.
    - `ContractUs.jsx` contact form has no `onSubmit` handler and contains Banglish placeholder copy.
    - `Login.jsx` "Forgot Password?" links to `#`.
    - `Home.jsx` -> `MembershipPlans.jsx` navigates to `/checkout/Premium` (passing plan name as `:biodataId` to contact-request checkout!).

### 4.3 Hardcoded / Mocked UI Components
- `PremiumMembers.jsx`: 6 hardcoded fake profiles (`_id: '101'..'106'`). Clicking "View Profile" navigates to `/biodata/101`, crashing `new ObjectId('101')` on the server! (Ignores the actual `GET /biodatas/premium` endpoint.)
- `FeaturedBiodatas.jsx`: 3 hardcoded fake profiles (`_id: '1'..'3'`). (Not rendered in `Home.jsx`.)
- `SuccessCounter.jsx`: Hardcoded `2500`, `3000`, `1200` counts (never queries `GET /biodatas/count` or `GET /dashboard/stats`).
- `DashboardHome.jsx`: 100% hardcoded stats (`142` views, `24` matches, `5` pending, `12` shortlisted, `75%` completion, fake matches "Aisha Rahman" & "Fatima Khan").
- `UserLayout.jsx`: Hardcoded mock notifications array & hardcoded "Premium" badge on every user.
- `BiodataCard.jsx`: Fake match score computed as `70 + (parseInt(_id.slice(-2), 16) % 30)` and hardcoded `"Verified"` badge on every profile.
- `ChartBiodata.jsx`: PieChart mixes `Total`, `Male`, `Female`, and `Premium` in one pie (double-counting).

---

## 5. Performance, Responsive Design & Accessibility Audit

### 5.1 Performance Bottlenecks
- **Unbounded Full-Collection Reads:** `BiodatasPage.jsx` fetches ALL biodatas (`GET /biodatas`), waits an artificial `setTimeout(..., 800)` delay, and filters/paginates in memory on the client.
- **N+1 / Redundant Requests:** `AdminDashboard.jsx` makes 5 parallel HTTP calls (`4x /biodatas/count` + `1x /contact-request/revenue`) instead of using `/dashboard/stats`.
- **Unoptimized Images:** External hotlinked images (`i.ibb.co`, `images.unsplash.com`, `ui-avatars.com`, `transparenttextures.com`) without sizing, lazy loading, or CDN optimization.
- **No MongoDB Indexes:** Zero indexes defined on `contactEmail`, `biodataId`, `biodataType`, `permanentDivision`, `age`, `userEmail`, `status`, or `email`.
- **Client-Side Only Rendering:** Entire app is a Vite SPA with zero SSR/SEO for public pages (`Home`, `Biodatas`, `About`, `Contact`, `Success Stories`).

### 5.2 Responsive Design & Accessibility (a11y) Gaps
- **Mobile Chat Unusable:** `Messages.jsx` line 179 applies `hidden md:flex` to the conversation list with no mobile toggle or back button — mobile users cannot switch conversations.
- **Missing ARIA & Labels:** Icon-only buttons (`Navbar` bell/menu, `Login`/`Register` password visibility toggle, `BiodataModal` close button, `BiodataCard` quick actions) lack `aria-label`. Form `<label>` elements lack `htmlFor`/`id` associations.
- **Keyboard & Focus Management:** Custom checkboxes in `FilterSidebar.jsx` use `className="hidden"` on `<input type="checkbox">`, breaking keyboard navigation and screen readers. `BiodataModal` has no focus trap or Escape-key dismissal.
- **Color Contrast & Theme Leaks:** `EditBiodata.jsx` mixes dark-mode Tailwind classes (`text-white`, `border-slate-800`) on a light `#FAFAF9` background, rendering section headings nearly invisible.
- **Conflicting Visual Systems:** Marketing/Auth pages mix raw `pink-600`/`rose-600`/`blue-600` classes with semantic CSS variables (`bg-primary`, `bg-card`), while Admin tables use raw unstyled HTML tables.

---

## 6. Environment Variables Audit (Names Only — No Secrets Exposed)

### Legacy Client (`legacy-client/src/Firebase/firebase.init.js`, `CheckoutPage.jsx`)
- `VITE_apiKey`
- `VITE_authDomain`
- `VITE_projectId`
- `VITE_storageBucket`
- `VITE_messagingSenderId`
- `VITE_appId`
- `VITE_STRIPE_PK`

### Legacy Server (`legacy-server/index.js`)
- `PORT`
- `DB_USER`
- `DB_PASS`

### Target (`soulmate-v2/`) Required Environment Variables
See `SYSTEM_ARCHITECTURE.md` and `SECURITY_PLAN.md` for the complete, strictly typed Zod-validated environment schema (`NEXT_PUBLIC_FIREBASE_*`, `FIREBASE_ADMIN_*`, `MONGODB_URI`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `ABLY_API_KEY`, `CLOUDINARY_*`, `UPSTASH_REDIS_REST_*`, `NEXT_PUBLIC_APP_URL`).

---

## 7. Target Dependency Compatibility Assessment (`soulmate-v2/`)

`soulmate-v2/package.json` is initialized with:
- `next`: `16.4.6` (App Router, `cacheComponents: true`, `partialPrefetching: true`)
- `react` / `react-dom`: `19.3.0`
- `tailwindcss`: `4.3.3` with `@tailwindcss/turbopack`
- `typescript`: `^5` (`strict: true` enabled in `tsconfig.json`)

**Key Compatibility Notes for Phase 2:**
- Use **Zod v4** (`zod@^4`) or **Zod v3.24+** consistently with `@hookform/resolvers` (verify exact resolver compatibility before install).
- Use **shadcn/ui** initialized for Tailwind v4 + React 19 (Radix UI primitives).
- Use **Mongoose v8+** with Node.js runtime (`export const runtime = 'nodejs'`) on all DB Route Handlers.
- Use **Ably (`ably`)** with token authentication (`/api/ably/token`) instead of `socket.io-client` for full Vercel serverless compatibility.
- Use **Stripe (`stripe` + `@stripe/stripe-js` + `@stripe/react-stripe-js`)** with webhook verification (`/api/webhooks/stripe`).
- Use **`firebase` (client) + `firebase-admin` (server)** with HTTP-only session cookies (`createSessionCookie` / `verifySessionCookie`).
- Replace `react-hot-toast`, `react-toastify`, and `sweetalert2` with a single accessible toast/dialog stack (`sonner` + shadcn `AlertDialog`).
- Replace `react-modal` with shadcn `Dialog`.
- Remove `aos`, `lottie-react`, `react-tsparticles`, `tsparticles`, `react-fast-marquee`, `react-responsive-carousel`, `axios`, `react-icons`.
