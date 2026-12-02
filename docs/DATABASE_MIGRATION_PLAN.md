# Soulmate 2.0 — Database Migration Plan (`metrimonyDB` -> `soulmate_v2_*`)

**Source Legacy DB:** `metrimonyDB` (read-only during migration; **never modified, renamed, or dropped**)  
**Target DBs:** `soulmate_v2_dev` (staging rehearsal) -> `soulmate_v2_prod` (final production cutover in Phase 12)  
**Migration Tooling:** `scripts/db-migrate.ts`, `scripts/migrations/runner.ts`, `scripts/migrations/transformers.ts`

---

## 1. Source-Code Verified Legacy Collections vs. Fields Requiring Live DB Inspection

From `legacy-server/index.js` and `legacy-client/src/`, the following 6 collections and fields are **confirmed in source code**, while legacy production documents may also carry extra unvalidated keys due to raw `...req.body` writes in `legacy-server`:

| Legacy Collection | Confirmed in Source Code | Requires Read-Only Live DB Inspection Before Final Cutover |
|---|---|---|
| `users` | `_id`, `uid`, `name`, `email`, `photoURL`, `role` (`user`/`admin`/`premium`), `isPremium` | Whether Google OAuth users exist without `users` docs; duplicate `email` rows; null/missing `uid` count |
| `biodatas` | `_id`, `biodataId`, `biodataType`, `name`, `profileImage`, `dob`, `age`, `height`, `weight`, `occupation`, `race`, `fathersName`, `mothersName`, `permanentDivision`, `presentDivision`, `expectedPartnerAge`, `expectedPartnerHeight`, `expectedPartnerWeight`, `contactEmail`, `mobileNumber`, `isPremium`, `premiumStatus`, `sect`, `practiceLevel`, `maritalStatus`, `privacySetting`, `educationLevel`, `incomeRange`, `familyType`, `familyValues`, `diet` | Actual `dob` formats, missing `age` rows, any underage (`< 18`) test entries, non-enum division strings, duplicate `biodataId` values |
| `favourites` | `_id`, `userEmail`, `biodataId` (plus optional denormalized fields) | Whether `biodataId` was stored as ObjectId string or numeric `biodataId`; orphaned `userEmail` / `biodataId` count |
| `contactRequests` | `_id`, `biodataId`, `email`, `userEmail`, `name`, `mobile`, `paymentMethodId`, `price`, `status`, `requestedAt` | Proportion of rows using `email` vs `userEmail`; missing `price` rows; invalid `biodataId` references |
| `premiumRequests` | `_id`, `biodataId`, `name`, `email`, `status`, `createdAt` | Duplicate pending requests per email; `biodataId` format |
| `successStories` | `_id`, `selfBiodataId`, `partnerBiodataId`, `image`, `review`, `createdAt` | Older rows that may contain `marriageDate` / `reviewStar` |

*(No `payments` or `connections` or `messages` collections exist in `legacy-server/index.js`.)*

---

## 2. Identity & Data Normalization Rules (`scripts/migrations/transformers.ts`)

1. **Firebase UID & Email Conflict Safety:**
   - Preserves original `_id` and `uid` (`firebaseUid`).
   - **Never auto-merges** users based only on email when conflicting `firebaseUid` values exist; flags the record in `report.conflicts` for manual review.
2. **Role & Membership Normalization:**
   - Legacy `role: "premium"` -> `role: "user"` + `membershipTier: "premium"`.
   - `users.isPremium === true` OR `biodatas.isPremium === true` -> `membershipTier: "premium"`.
3. **Biodata Privacy & Eligibility:**
   - Moves `contactEmail` and `mobileNumber` into `privateContact` (`select: false`).
   - Normalizes `"Chattagram"` / `"Chittagong"` -> `"Chattogram"`.
   - Recomputes integer `age` from `dob` and rejects/flags any record outside `[18..100]`.
4. **Orphan Detection:**
   - Favourites, contact requests, biodatas, and premium requests whose owner/target cannot be resolved are recorded in `report.orphans` and skipped rather than inserting broken references.

---

## 3. Execution Modes & Safety Gates

- **Default Dry Run (`npm run db:migrate:dry -- --fixtures` or `--dry-run`):** Reads dataset, runs all validators/transformers, detects conflicts/orphans/errors, and outputs a full JSON `MigrationReport` with **zero writes** to source or target.
- **Explicit Execution (`npm run db:migrate -- --execute`):**
  1. Requires `MIGRATION_ALLOW_EXECUTE=true` in environment.
  2. Requires separate read-only `MIGRATION_SOURCE_MONGODB_URI` and target `MONGODB_URI`.
  3. Target validated via `assertMigrationTargetAllowed` (unconditionally rejects `metrimonyDB`).
  4. Executes idempotent `$setOnInsert` upserts by `_id` in batches (`DEFAULT_BATCH_SIZE = 100`), updates `counters.biodataId` via `$max`, and emits per-collection `checkpoints`.
  5. Never runs automatically on app startup or Vercel builds.
