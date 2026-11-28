# Soulmate 2.0 — Database Architecture & Zero-Data-Loss Migration Plan

**Legacy Database:** MongoDB Atlas (`metrimonyDB` on `cluster0.va98kgc.mongodb.net`)  
**Target ODM:** Mongoose v8+ with strict TypeScript interfaces and schema validation  
**Non-Negotiable Rule:** **Never modify the production database during development.** All development and migration dry runs execute against an isolated staging/dev database clone.

---

## 1. Legacy Collection Audit (`metrimonyDB`)

Based on `legacy-server/index.js` and `legacy-client/` payloads, the 6 existing collections have the following observed shapes and data quality issues:

### 1.1 `users`
- **Observed Fields:** `_id`, `uid` (Firebase UID — missing for some legacy/Google users), `name`, `email`, `photoURL`, `role` (`'user' | 'admin' | 'premium'`), `isPremium` (boolean, inconsistent).
- **Data Risks:**
  - Google OAuth users exist in Firebase Auth but may be **missing** from `users`.
  - Conflicting premium state: some records have `role: 'premium'` (from line 536), others have `isPremium: true` (from line 524), others have `biodatas.isPremium: true` without `users` updated.
  - No unique index on `email` or `uid`.

### 1.2 `biodatas`
- **Observed Fields:** `_id`, `biodataId` (auto-incremented integer), `biodataType` (`'male' | 'female'`), `name`, `profileImage`, `dob`, `age` (missing on wizard submissions; string or number), `height`, `weight`, `occupation`, `race`, `fathersName`, `mothersName`, `permanentDivision` (`Chattagram` vs `Chattogram`), `presentDivision`, `expectedPartnerAge` (string or number), `expectedPartnerHeight`, `expectedPartnerWeight`, `contactEmail`, `mobileNumber`, `isPremium`, `premiumStatus`, plus optional wizard fields (`sect`, `practiceLevel`, `maritalStatus`, `privacySetting`, `educationLevel`, `incomeRange`, `familyType`, `familyValues`, `diet`).
- **Data Risks:**
  - Linked to `users` only by `contactEmail` (no `userId` ObjectId foreign key).
  - `age` may be missing or stored as string.
  - `permanentDivision` / `presentDivision` has inconsistent spelling (`Chattagram` vs `Chattogram` vs `Chittagong`).
  - `biodataId` has no unique index.

### 1.3 `contactRequests`
- **Observed Fields:** `_id`, `biodataId` (ObjectId string or numeric string), `email` OR `userEmail` (field mismatch!), `name`, `mobile`, `paymentMethodId`, `price` (often missing), `status` (`'pending' | 'approved'`), `requestedAt`.
- **Data Risks:**
  - `CheckoutPage.jsx` wrote `email`, while `GET /contact-request/me` queried `userEmail`.
  - No `requesterUserId` or `targetBiodataObjectId` typed references.

### 1.4 `favourites`
- **Observed Fields:** `_id`, `userEmail`, `biodataId`, `name`, `permanentDivision`, `occupation`.
- **Data Risks:** Denormalized fields go stale when a user edits their biodata; linked by `userEmail` instead of `userId`.

### 1.5 `premiumRequests`
- **Observed Fields:** `_id`, `biodataId`, `name`, `email`, `status` (`'pending' | 'approved'`), `createdAt`.
- **Data Risks:** Missing `userId` (caused `ApprovedPremium.jsx` revoke failure).

### 1.6 `successStories`
- **Observed Fields:** `_id`, `selfBiodataId`, `partnerBiodataId`, `image`, `review`, `createdAt` (`marriageDate` & `reviewStar` dropped by legacy server, though older records may have them).

---

## 2. Target MongoDB Schema Architecture (16 Collections)

### Preserved & Evolved Collections (6)
1. **`users`**
   - `firebaseUid` (String, unique, sparse until backfilled), `email` (String, unique, lowercase, indexed), `name`, `photoURL`, `role` (`'user' | 'moderator' | 'admin'`, default `'user'`), `membershipTier` (`'free' | 'premium' | 'gold'`, default `'free'`), `membershipExpiresAt` (Date | null), `status` (`'active' | 'suspended' | 'banned'`), `verificationStatus` (`'unverified' | 'pending' | 'verified'`), `lastSeenAt` (Date), `createdAt`, `updatedAt`.
2. **`biodatas`**
   - `biodataId` (Number, unique, indexed — generated via atomic `counters` collection), `userId` (ObjectId ref `users`, unique, indexed), `contactEmail` (String, indexed — kept synced for backward compatibility), `biodataType` (`'male' | 'female'`), `name`, `profileImage`, `galleryImages` (String[]), `dob` (Date), `age` (Number, derived/indexed), `heightCm` (Number) + `heightDisplay` (String), `weightKg` (Number) + `weightDisplay` (String), `maritalStatus`, `religion`, `sect`, `practiceLevel`, `educationLevel`, `occupation`, `incomeRange`, `fathersName`, `mothersName`, `familyType`, `familyValues`, `permanentDivision` (normalized enum), `presentDivision` (normalized enum), `race`, `diet`, `aboutMe`, `expectedPartnerAgeMin`, `expectedPartnerAgeMax`, `expectedPartnerHeight`, `expectedPartnerWeight`, `mobileNumber`, `privacySetting` (`'public' | 'accepted_only' | 'blurred'`), `isPremium` (Boolean, synced with user tier), `isVerified` (Boolean), `isPublished` (Boolean), `viewsCount` (Number), `completionScore` (Number), `createdAt`, `updatedAt`.
3. **`contactRequests`**
   - `requesterUserId` (ObjectId ref `users`, indexed), `requesterEmail` (String, normalized from legacy `userEmail`/`email`), `targetBiodataId` (ObjectId ref `biodatas`, indexed), `targetLegacyBiodataId` (Number), `paymentId` (ObjectId ref `payments`), `amountCents` (Number), `currency` (String), `status` (`'pending' | 'approved' | 'rejected' | 'cancelled'`), `reviewedBy` (ObjectId ref `users`), `reviewedAt` (Date), `createdAt`, `updatedAt`.
4. **`favourites`**
   - `userId` (ObjectId ref `users`), `biodataId` (ObjectId ref `biodatas`), `createdAt`. Compound unique index `{ userId: 1, biodataId: 1 }`.
5. **`premiumRequests`**
   - `userId` (ObjectId ref `users`), `biodataId` (ObjectId ref `biodatas`), `requestedTier` (`'premium' | 'gold'`), `paymentId` (ObjectId ref `payments`), `status` (`'pending' | 'approved' | 'rejected'`), `reviewedBy`, `reviewedAt`, `reviewNote`, `createdAt`.
6. **`successStories`**
   - `submittedByUserId` (ObjectId ref `users`), `selfBiodataId` (String/Number), `partnerBiodataId` (String/Number), `coupleImage` (String), `review` (String), `marriageDate` (Date), `rating` (Number 1–5), `status` (`'pending' | 'approved' | 'rejected'`), `isFeatured` (Boolean), `createdAt`, `updatedAt`.

### Net-New Collections (10)
7. **`counters`** — Atomic sequences (`_id: 'biodataId'`, `seq: Number`) to eliminate auto-increment race conditions.
8. **`partnerPreferences`** — 1:1 per user (`userId` unique): preferred age range, divisions, sects, practice levels, marital statuses, education, occupation, height range, weights for compatibility scoring.
9. **`connections`** — Interest/match requests (`senderUserId`, `receiverUserId`, `senderBiodataId`, `receiverBiodataId`, `status: 'pending' | 'accepted' | 'declined' | 'cancelled'`, `acceptedAt`, `createdAt`). Unique pair index.
10. **`conversations`** — 1:1 per mutually accepted connection (`connectionId` unique, `participants: [ObjectId, ObjectId]`, `lastMessageText`, `lastMessageAt`, `lastMessageSenderId`, `unreadCounts: Map`).
11. **`messages`** — Persistent chat (`conversationId` indexed, `senderId`, `receiverId`, `body`, `readAt`, `deletedBy: ObjectId[]`, `createdAt`). Compound index `{ conversationId: 1, createdAt: -1 }`.
12. **`notifications`** — Persistent user notifications (`userId` indexed, `type`, `title`, `body`, `link`, `isRead`, `metadata`, `createdAt`).
13. **`payments`** — Authoritative Stripe ledger (`userId`, `stripePaymentIntentId` unique, `stripeCheckoutSessionId`, `stripeCustomerId`, `type: 'contact_request' | 'membership'`, `planTier`, `targetBiodataId`, `amountCents`, `currency`, `status: 'pending' | 'succeeded' | 'failed' | 'refunded'`, `webhookEventId` unique sparse, `createdAt`).
14. **`verifications`** — Profile verification queue (`userId`, `documentType`, `documentUrl` (private Cloudinary signed), `selfieUrl`, `status: 'pending' | 'approved' | 'rejected'`, `reviewedBy`, `reviewedAt`, `rejectionReason`).
15. **`blocks`** — User privacy blocks (`blockerUserId`, `blockedUserId`, `createdAt`). Compound unique index `{ blockerUserId: 1, blockedUserId: 1 }`.
16. **`reports`** — Abuse moderation (`reporterUserId`, `reportedUserId`, `targetType: 'biodata' | 'message' | 'user'`, `targetId`, `reason`, `details`, `status: 'open' | 'reviewing' | 'resolved' | 'dismissed'`, `resolvedBy`, `resolutionNote`).
17. **`auditLogs`** — Append-only admin & security log (`actorUserId`, `actorEmail`, `action`, `resourceType`, `resourceId`, `before`, `after`, `ipAddress`, `userAgent`, `createdAt`).
18. **`supportInquiries`** — Contact Us submissions (`name`, `email`, `subject`, `message`, `status`, `createdAt`).

---

## 3. Preserving Existing Firebase Identities & MongoDB Records

### 3.1 Firebase Identity Preservation Strategy
- **Keep the exact same Firebase Project** (or export/import Firebase Auth users preserving `uid` and password hashes via `firebase auth:export` / `auth:import` if moving projects).
- When any existing user signs in to Soulmate 2.0:
  1. Client obtains Firebase ID token (`user.getIdToken()`).
  2. `POST /api/auth/session` verifies the token with `firebase-admin`, extracting `uid` and `email`.
  3. Server looks up `users` by `{ firebaseUid: uid }`; if not found, falls back to `{ email: email.toLowerCase() }` and **atomically backfills `firebaseUid = uid`** onto the existing MongoDB user document!
  4. If the user signed in with Google previously and had no MongoDB record, the server creates their `users` document automatically and links any existing `biodatas` document matching `contactEmail === email`.
  5. **Result:** 100% of existing users keep their exact Firebase login, password, Google sign-in, `biodataId`, favourites, and history seamlessly.

### 3.2 Idempotent Backfill Migration Scripts (Run on Staging Clone First)
All scripts will live in `soulmate-v2/scripts/migrations/` and run idempotently (`--dry-run` by default):

1. **`01-init-counters.ts`**: Reads `max(biodatas.biodataId)` and seeds `counters._id = 'biodataId'` to `maxId`.
2. **`02-normalize-users.ts`**:
   - Lowercases all `users.email`.
   - Migrates legacy `role: 'premium'` -> `role: 'user'`, `membershipTier: 'premium'`.
   - Migrates `users.isPremium: true` OR matching `biodatas.isPremium: true` -> `membershipTier: 'premium'`.
   - Sets default `status: 'active'`, `verificationStatus: 'unverified'`.
   - Ensures every `biodatas.contactEmail` without a `users` document gets a stub `users` document (linked when they next sign in).
3. **`03-normalize-biodatas.ts`**:
   - Backfills `userId` ObjectId from `users.email === biodatas.contactEmail`.
   - Normalizes division spellings: `Chattagram` / `Chittagong` -> `Chattogram`.
   - Computes integer `age` from `dob` where missing or string-typed.
   - Normalizes `expectedPartnerAge` to `expectedPartnerAgeMin` / `expectedPartnerAgeMax`.
   - Preserves original `_id` and `biodataId` untouched.
4. **`04-normalize-contact-requests.ts`**:
   - Unifies `email` and `userEmail` into `requesterEmail` and backfills `requesterUserId` + `targetBiodataId`.
   - Marks legacy approved records with `legacyMigrated: true` so existing unlocked contacts remain accessible.
5. **`05-normalize-favourites-and-requests.ts`**:
   - Backfills `userId` and `biodataId` ObjectId references on `favourites` and `premiumRequests`.
   - Sets `status: 'approved'` on legacy `successStories` so existing public stories remain visible.
6. **`06-create-indexes.ts`**:
   - Builds all unique, compound, and search indexes with `background: true` and validates zero duplicate-key collisions before enabling uniqueness.

### 3.3 Cutover & Rollback Plan
1. Take full MongoDB Atlas snapshot before production migration.
2. Run migration scripts against staging clone -> run automated verification assertions (row counts, referential integrity, zero orphaned biodatas).
3. During production cutover, put legacy app in read-only maintenance window (5–10 minutes), take fresh snapshot, run idempotent scripts, verify counts, switch DNS/Vercel production alias.
4. **Rollback:** Because all migration scripts are strictly **additive** (legacy fields like `contactEmail`, `biodataId`, `_id` are preserved, never dropped during cutover), rolling back to legacy deployment requires only switching DNS/Vercel alias back (or restoring the pre-cutover Atlas snapshot if needed).
