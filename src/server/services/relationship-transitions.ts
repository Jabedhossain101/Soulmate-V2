import type { ContactRequestStatus, InterestStatus } from "@/types/common";
import { ConflictError } from "@/lib/security/errors";

const ALLOWED_INTEREST_TRANSITIONS: Record<InterestStatus, readonly InterestStatus[]> = {
  pending: ["accepted", "declined", "cancelled"],
  accepted: [],
  declined: [],
  cancelled: [],
};

const ALLOWED_CONTACT_REQUEST_TRANSITIONS: Record<
  ContactRequestStatus,
  readonly ContactRequestStatus[]
> = {
  pending: ["approved", "rejected", "cancelled"],
  approved: [],
  rejected: [],
  cancelled: [],
};

export function canTransitionInterestStatus(
  current: InterestStatus,
  next: InterestStatus
): boolean {
  return ALLOWED_INTEREST_TRANSITIONS[current].includes(next);
}

export function assertInterestTransition(
  current: InterestStatus,
  next: InterestStatus
): void {
  if (!canTransitionInterestStatus(current, next)) {
    throw new ConflictError(`Cannot transition interest status from '${current}' to '${next}'.`);
  }
}

export function canTransitionContactRequestStatus(
  current: ContactRequestStatus,
  next: ContactRequestStatus
): boolean {
  return ALLOWED_CONTACT_REQUEST_TRANSITIONS[current].includes(next);
}

export function assertContactRequestTransition(
  current: ContactRequestStatus,
  next: ContactRequestStatus
): void {
  if (!canTransitionContactRequestStatus(current, next)) {
    throw new ConflictError(
      `Cannot transition contact request status from '${current}' to '${next}'.`
    );
  }
}
