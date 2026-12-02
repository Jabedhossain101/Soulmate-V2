import type {
  MembershipTier,
  PrivacySetting,
  PublicationStatus,
  UserRole,
} from "@/types/common";

export interface BiodataAccessContext {
  viewerUserId: string | null;
  viewerRole: UserRole | null;
  viewerMembershipTier: MembershipTier;
  isBlockedBetween: boolean;
  isMatchedOrAcceptedConnection: boolean;
  hasApprovedContactRequest: boolean;
}

export interface BiodataPolicyTarget {
  userId: string;
  publicationStatus: PublicationStatus;
  privacySetting: PrivacySetting;
  deletedAt: Date | null;
}

export function canViewBiodata(
  target: BiodataPolicyTarget,
  ctx: BiodataAccessContext
): boolean {
  if (target.deletedAt !== null) {
    return ctx.viewerRole === "admin";
  }

  if (ctx.isBlockedBetween && ctx.viewerRole !== "admin") {
    return false;
  }

  const isOwner = ctx.viewerUserId !== null && ctx.viewerUserId === target.userId;
  const isStaff = ctx.viewerRole === "admin" || ctx.viewerRole === "moderator";

  if (isOwner || isStaff) {
    return true;
  }

  return target.publicationStatus === "published";
}

export function canViewUnblurredPhoto(
  target: BiodataPolicyTarget,
  ctx: BiodataAccessContext
): boolean {
  if (!canViewBiodata(target, ctx)) {
    return false;
  }

  const isOwner = ctx.viewerUserId !== null && ctx.viewerUserId === target.userId;
  const isStaff = ctx.viewerRole === "admin" || ctx.viewerRole === "moderator";

  if (isOwner || isStaff) {
    return true;
  }

  if (target.privacySetting === "public") {
    return true;
  }

  return ctx.isMatchedOrAcceptedConnection;
}

export function canViewPrivateContact(
  target: BiodataPolicyTarget,
  ctx: BiodataAccessContext
): boolean {
  if (!canViewBiodata(target, ctx) || ctx.viewerUserId === null) {
    return false;
  }

  const isOwner = ctx.viewerUserId === target.userId;
  const isAdmin = ctx.viewerRole === "admin";

  if (isOwner || isAdmin) {
    return true;
  }

  if (ctx.hasApprovedContactRequest) {
    return true;
  }

  return ctx.viewerMembershipTier === "premium" || ctx.viewerMembershipTier === "gold";
}
