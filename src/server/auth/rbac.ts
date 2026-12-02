import "server-only";
import { ForbiddenError, UnauthorizedError } from "@/lib/security/errors";
import type { UserRow } from "@/server/db/schema/users";
import { getSessionContext } from "@/server/auth/session";
import type { UserRole } from "@/types/common";

export const AUTH_PERMISSIONS = [
  "profile:read_own",
  "profile:update_own",
  "biodata:manage_own",
  "matchmaking:interact",
  "messaging:participate",
  "contact_request:create",
  "moderation:review_content",
  "admin:access_dashboard",
  "admin:manage_users",
  "admin:approve_requests",
  "admin:view_audit_logs",
] as const;

export type AuthPermission = (typeof AUTH_PERMISSIONS)[number];

/**
 * Authoritative RBAC role-permission matrix.
 * NOTE: Paid membership (`premium`, `gold`) is strictly a commercial entitlement
 * (`user.membershipTier`), NEVER an administrative role.
 */
export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly AuthPermission[]>> = {
  user: [
    "profile:read_own",
    "profile:update_own",
    "biodata:manage_own",
    "matchmaking:interact",
    "messaging:participate",
    "contact_request:create",
  ],
  moderator: [
    "profile:read_own",
    "profile:update_own",
    "biodata:manage_own",
    "matchmaking:interact",
    "messaging:participate",
    "contact_request:create",
    "moderation:review_content",
  ],
  admin: [
    "profile:read_own",
    "profile:update_own",
    "biodata:manage_own",
    "matchmaking:interact",
    "messaging:participate",
    "contact_request:create",
    "moderation:review_content",
    "admin:access_dashboard",
    "admin:manage_users",
    "admin:approve_requests",
    "admin:view_audit_logs",
  ],
};

export function roleHasPermission(role: UserRole, permission: AuthPermission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Verifies a PostgreSQL user row is active and non-deleted.
 */
export function assertActiveAccount(user: UserRow | null | undefined): asserts user is UserRow {
  if (!user) {
    throw new UnauthorizedError("Authentication required.");
  }
  if (user.deletedAt) {
    throw new ForbiddenError("This account has been deactivated.");
  }
  if (user.accountStatus === "suspended" || user.accountStatus === "banned") {
    throw new ForbiddenError("This account is currently restricted.");
  }
}

/**
 * Returns the authenticated active PostgreSQL user or `null` if unauthenticated/inactive.
 */
export async function getCurrentUser(): Promise<UserRow | null> {
  const session = await getSessionContext();
  if (session.status !== "authenticated") {
    return null;
  }
  return session.user;
}

/**
 * Requires an active, non-deleted authenticated user verified against Firebase Admin
 * and PostgreSQL. Denies access by default.
 */
export async function requireAuth(): Promise<UserRow> {
  const session = await getSessionContext();

  switch (session.status) {
    case "authenticated":
      return session.user;
    case "unauthenticated":
      throw new UnauthorizedError("Authentication required.");
    case "deleted":
      throw new ForbiddenError("This account has been deactivated.");
    case "suspended":
    case "banned":
      throw new ForbiddenError("This account is currently restricted.");
  }
}

/**
 * Requires an active authenticated user with a verified email address.
 * Protects sensitive matrimonial workflows (biodata creation, interests, chat, contact requests).
 */
export async function requireVerifiedEmail(): Promise<UserRow> {
  const user = await requireAuth();
  if (!user.emailVerified) {
    throw new ForbiddenError("Please verify your email address before accessing this feature.");
  }
  return user;
}

/**
 * Requires the authenticated user to hold one of the explicitly allowed roles
 * retrieved authoritatively from PostgreSQL.
 */
export async function requireRole(allowedRoles: readonly UserRole[]): Promise<UserRow> {
  const user = await requireAuth();
  if (!allowedRoles.includes(user.role)) {
    throw new ForbiddenError("You do not have permission to access this resource.");
  }
  return user;
}

/**
 * Requires the authenticated user's authoritative PostgreSQL role to include
 * the specified permission.
 */
export async function requirePermission(permission: AuthPermission): Promise<UserRow> {
  const user = await requireAuth();
  if (!roleHasPermission(user.role, permission)) {
    throw new ForbiddenError("Insufficient permissions to perform this action.");
  }
  return user;
}

/**
 * Prevents IDOR / BOLA by verifying that the actor owns the target resource
 * (or holds `admin` role when `allowAdminOverride` is explicitly enabled).
 */
export function assertOwnership(
  actor: Pick<UserRow, "id" | "role">,
  resourceOwnerUserId: string,
  options: { allowAdminOverride?: boolean } = {}
): void {
  if (actor.id === resourceOwnerUserId) {
    return;
  }
  if (options.allowAdminOverride && actor.role === "admin") {
    return;
  }
  throw new ForbiddenError("You do not have access to modify or view this resource.");
}
