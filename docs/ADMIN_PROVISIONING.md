# Soulmate 2.0 — Operator-Controlled Administrator Provisioning

**CLI Script:** `scripts/auth-provision-admin.ts`  
**NPM Command:** `npm run auth:provision-admin`

---

## 1. Security Guardrails

- **No public admin registration** exists in the UI or API.
- **No default admin password** or hardcoded credentials exist anywhere in the codebase.
- **No automatic promotion by email** (`INITIAL_ADMIN_EMAILS` auto-promotion has been eliminated).
- **Explicit Firebase UID required:** Operator must pass `--firebase-uid <uid>`, verified against Firebase Admin SDK (`getUser(uid)` confirms account exists and is not disabled) and PostgreSQL `users.firebase_uid`.
- **Explicit environment gate:** Requires `AUTH_ADMIN_PROVISION_ALLOW=true` in the operator shell (kept `false` in `.env.example` and runtime environments).
- **Database guardrails:** Validates target URL against `validateDatabaseTarget()` and confirms live `SELECT current_database()` identity via `assertConnectedDatabaseIdentity()`.
- **Production double confirmation:** If `DATABASE_ENV=production` or `NODE_ENV=production`, requires **both** `--confirm-production` AND `--confirm-database <exactDbName>` (and forbids `--skip-firebase-check`).
- **Transactional Audit Trail:** Executes `userRepository.updateRole()` and `auditLogRepository.append("auth.admin_role_provisioned")` inside a single PostgreSQL transaction.

---

## 2. Usage (Development / Staging)

1. The target administrator first creates and verifies a normal account via Firebase Authentication and signs in once so their PostgreSQL `users` record is synchronized.
2. Run the controlled provisioning CLI with explicit operator env gate:
   ```bash
   AUTH_ADMIN_PROVISION_ALLOW=true npm run auth:provision-admin -- \
     --firebase-uid "<verified-firebase-uid>" \
     --role admin \
     --confirm-database "neondb" \
     --reason "Initial development administrator provisioning"
   ```
3. To demote or assign `moderator`:
   ```bash
   AUTH_ADMIN_PROVISION_ALLOW=true npm run auth:provision-admin -- \
     --firebase-uid "<verified-firebase-uid>" \
     --role user \
     --confirm-database "neondb" \
     --reason "Revoke temporary administrative access"
   ```

> **Rule:** Never assign real production administrator roles during development.
