# Soulmate 2.0 — RBAC & Permission Matrix

**Implementation:** `src/server/auth/rbac.ts`, `src/server/db/schema/enums.ts` (`user_role`)

---

## 1. Authoritative Roles vs. Commercial Membership

- **Roles (`users.role` in PostgreSQL):** `user`, `moderator`, `admin`.
- **Commercial Membership (`users.membership_tier`):** `free`, `premium`, `gold`.
- **Hard Rule:** `premium` and `gold` tiers are commercial entitlements ONLY. A `gold` member with `role = 'user'` has **zero** administrative or moderation permissions.

---

## 2. Role-Permission Matrix (`ROLE_PERMISSIONS`)

| Permission | `user` | `moderator` | `admin` | Email Verification Required? |
|---|---|---|---|---|
| `profile:read_own` | Allowed | Allowed | Allowed | No (limited dashboard access) |
| `profile:update_own` | Allowed | Allowed | Allowed | Recommended |
| `biodata:manage_own` | Allowed | Allowed | Allowed | **Yes** (`requireVerifiedEmail`) |
| `matchmaking:interact` | Allowed | Allowed | Allowed | **Yes** (`requireVerifiedEmail`) |
| `messaging:participate` | Allowed | Allowed | Allowed | **Yes** (`requireVerifiedEmail`) |
| `contact_request:create` | Allowed | Allowed | Allowed | **Yes** (`requireVerifiedEmail`) |
| `moderation:review_content` | Denied | Allowed | Allowed | Yes |
| `admin:access_dashboard` | Denied | Denied | Allowed | Yes |
| `admin:manage_users` | Denied | Denied | Allowed | Yes |
| `admin:approve_requests` | Denied | Denied | Allowed | Yes |
| `admin:view_audit_logs` | Denied | Denied | Allowed | Yes |

---

## 3. Centralized Server Authorization Utilities (`src/server/auth/rbac.ts`)

| Utility | Behavior | Failure Status |
|---|---|---|
| `getCurrentUser()` | Returns verified active PostgreSQL `UserRow` or `null` | Never throws for unauthenticated |
| `requireAuth()` | Verifies `__session` cookie (`checkRevoked = true`) + active non-deleted PostgreSQL user | `401 Unauthorized` / `403 Forbidden` |
| `requireVerifiedEmail()` | Calls `requireAuth()` + enforces `user.emailVerified === true` | `401` / `403 Forbidden` |
| `requireRole(roles)` | Calls `requireAuth()` + checks authoritative PostgreSQL `user.role` | `401` / `403 Forbidden` |
| `requirePermission(perm)` | Calls `requireAuth()` + checks `ROLE_PERMISSIONS[user.role]` | `401` / `403 Forbidden` |
| `assertOwnership(actor, ownerId, opts?)` | Prevents IDOR / BOLA; optional `allowAdminOverride` | `403 Forbidden` |
| `assertActiveAccount(user)` | Rejects `suspended`, `banned`, or soft-deleted records | `401` / `403 Forbidden` |

Access is **denied by default**. Frontend UI role visibility is purely cosmetic; every protected Server Component and Route Handler enforces server-side RBAC against PostgreSQL.
