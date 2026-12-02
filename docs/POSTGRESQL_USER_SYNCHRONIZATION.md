# Soulmate 2.0 — PostgreSQL User Synchronization (`Drizzle ORM`)

**Implementation:** `src/server/services/user-sync.service.ts`, `src/server/repositories/user.repository.ts`, `src/server/db/schema/users.ts`

---

## 1. Identity & Schema Model

Soulmate 2.0 maintains a single `users` table in PostgreSQL (no duplicate auth table):
- **External Identity:** `firebase_uid` (`varchar(128) UNIQUE`, nullable solely for unlinked legacy-migrated accounts)
- **Normalized Email:** `email` (`varchar(254) UNIQUE`) + case-insensitive expression index `uniq_users_lower_email ON lower(email)`
- **Separated Concerns:**
  - Identity: `firebase_uid`, `email`, `email_verified`, `display_name`, `photo_url`
  - Authorization: `role` (`user | moderator | admin`)
  - Lifecycle: `account_status` (`active | suspended | banned`), `status_reason`, `deleted_at`, `deleted_reason`
  - Commercial Entitlement: `membership_tier` (`free | premium | gold`), `membership_expires_at`
  - Trust Verification: `verification_status` (`unverified | pending | verified | rejected`)
  - Activity: `last_login_at` (added in `drizzle/0001_silky_luke_cage.sql`), `last_seen_at`, `created_at`, `updated_at`

---

## 2. Synchronization Invariants (`syncVerifiedUserToPostgres`)

Executed inside `withTransaction(..., { maxRetries: 2 })`:

1. **Canonical Lookup by `firebase_uid` (Including Soft-Deleted Rows):**
   - If found and `deleted_at IS NOT NULL`: appends `auth.deleted_account_blocked` audit log and throws `403 Forbidden`.
   - If found and `account_status IN ('suspended', 'banned')`: appends `auth.suspended_account_blocked` audit log and throws `403 Forbidden`.
   - If active: updates **only** verified identity fields (`email_verified`, `last_login_at`, `last_seen_at`, empty `photo_url`, and verified email change if unowned). **Unconditionally preserves** `role`, `account_status`, `membership_tier`, `verification_status`, and `created_at`.
2. **Email Conflict Isolation (Zero Silent Merging):**
   - If `firebase_uid` is new, checks `lower(email)` including deleted records.
   - If the email belongs to a **different** `firebase_uid`: never merges! Appends `auth.identity_conflict` to `audit_logs` and returns sanitized `409 Conflict`.
3. **Verified-Only Legacy Account Linking:**
   - If an email row has `firebase_uid IS NULL` AND `legacy_migrated = true`, linking is permitted **only** when `identity.emailVerified === true` (preventing unverified account takeover). Preserves legacy `role` and `membership_tier` and appends `auth.legacy_identity_linked`.
4. **Concurrent Registration Race Safety:**
   - Parallel first-login calls for the same `firebase_uid` catch PostgreSQL SQLSTATE `23505`, re-query the winning row by `firebase_uid`, validate active status, and return cleanly without creating duplicate users or leaking DB constraint details.
5. **Failure Recovery:**
   - If Firebase account creation succeeds but PostgreSQL sync fails transiently, the Firebase account is **never** destructively deleted; the UI exposes a safe **Retry Account Setup** button (`retryPendingRegistrationSync`) that re-submits a fresh ID token idempotently.
