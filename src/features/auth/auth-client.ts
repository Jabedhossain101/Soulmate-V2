"use client";

import {
  applyActionCode,
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  getRedirectResult,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  verifyPasswordResetCode,
  type User as FirebaseUser,
} from "firebase/auth";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  createGoogleAuthProvider,
  getFirebaseClientAuth,
  isFirebaseClientConfigured,
} from "@/lib/firebase/client";
import { mapFirebaseAuthError } from "@/lib/firebase/errors";
import type { UserProfileDto } from "@/types/database-contracts";

export const AUTH_BROADCAST_CHANNEL = "soulmate-auth-events";

export interface SessionExchangeResponse {
  authenticated: true;
  outcome: "created" | "updated" | "legacy_linked";
  user: UserProfileDto;
}

export interface MeResponse {
  authenticated: true;
  user: UserProfileDto;
}

export type AuthBroadcastEvent =
  | { type: "LOGOUT" }
  | { type: "SESSION_UPDATED"; userId: string };

export function broadcastAuthEvent(event: AuthBroadcastEvent): void {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return;
  }
  try {
    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);
    channel.postMessage(event);
    channel.close();
  } catch {
    // Ignore broadcast restrictions in private browsing contexts
  }
}

export async function fetchCsrfToken(): Promise<string> {
  const data = await apiFetch<{ csrfToken: string }>("/api/auth/csrf", {
    method: "GET",
    cache: "no-store",
  });
  return data.csrfToken;
}

export async function exchangeFirebaseIdToken(
  idToken: string,
  displayName?: string
): Promise<SessionExchangeResponse> {
  const csrfToken = await fetchCsrfToken();
  const payload = displayName ? { idToken, displayName } : { idToken };

  const result = await apiFetch<SessionExchangeResponse>("/api/auth/session", {
    method: "POST",
    headers: {
      "x-csrf-token": csrfToken,
    },
    body: JSON.stringify(payload),
  });

  broadcastAuthEvent({ type: "SESSION_UPDATED", userId: result.user.id });
  return result;
}

export async function fetchCurrentUser(): Promise<UserProfileDto | null> {
  try {
    const data = await apiFetch<MeResponse>("/api/auth/me", {
      method: "GET",
      cache: "no-store",
    });
    return data.user;
  } catch (error: unknown) {
    if (error instanceof ApiClientError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

export class RegistrationSyncError extends Error {
  public readonly firebaseUserCreated = true;

  constructor(message: string) {
    super(message);
    this.name = "RegistrationSyncError";
  }
}

export async function registerWithEmailAndPassword(params: {
  displayName: string;
  email: string;
  password: string;
}): Promise<SessionExchangeResponse> {
  const auth = await getFirebaseClientAuth();
  let firebaseUser: FirebaseUser;

  try {
    const credential = await createUserWithEmailAndPassword(
      auth,
      params.email.trim().toLowerCase(),
      params.password
    );
    firebaseUser = credential.user;
    await updateProfile(firebaseUser, { displayName: params.displayName.trim() });
  } catch (error: unknown) {
    const mapped = mapFirebaseAuthError(error);
    throw new Error(mapped.message);
  }

  try {
    const idToken = await firebaseUser.getIdToken(true);
    const session = await exchangeFirebaseIdToken(idToken, params.displayName.trim());

    // Best-effort verification email delivery (never blocks server sync confirmation)
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      await sendEmailVerification(firebaseUser, origin ? { url: `${origin}/verify-email` } : undefined);
    } catch {
      // User can trigger resend from /verify-email
    }

    return session;
  } catch (error: unknown) {
    const message =
      error instanceof ApiClientError
        ? error.message
        : "Your authentication identity was created, but account setup could not finish. Click Retry Setup to complete synchronization.";
    throw new RegistrationSyncError(message);
  }
}

/**
 * Safe retry recovery if Firebase registration succeeded but PostgreSQL sync
 * failed due to a transient network or database error.
 */
export async function retryPendingRegistrationSync(
  displayName?: string
): Promise<SessionExchangeResponse> {
  const auth = await getFirebaseClientAuth();
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("No active registration session found. Please sign in to complete account setup.");
  }

  const idToken = await currentUser.getIdToken(true);
  return exchangeFirebaseIdToken(idToken, displayName ?? currentUser.displayName ?? undefined);
}

export async function loginWithEmailAndPassword(params: {
  email: string;
  password: string;
}): Promise<SessionExchangeResponse> {
  const auth = await getFirebaseClientAuth();

  let firebaseUser: FirebaseUser;
  try {
    const credential = await signInWithEmailAndPassword(
      auth,
      params.email.trim().toLowerCase(),
      params.password
    );
    firebaseUser = credential.user;
  } catch (error: unknown) {
    const mapped = mapFirebaseAuthError(error);
    throw new Error(mapped.message);
  }

  const idToken = await firebaseUser.getIdToken(true);
  return exchangeFirebaseIdToken(idToken);
}

export async function signInWithGoogleOAuth(): Promise<SessionExchangeResponse | "redirected"> {
  const auth = await getFirebaseClientAuth();
  const provider = createGoogleAuthProvider();

  try {
    const credential = await signInWithPopup(auth, provider);
    const idToken = await credential.user.getIdToken(true);
    return await exchangeFirebaseIdToken(idToken, credential.user.displayName ?? undefined);
  } catch (error: unknown) {
    if (error instanceof ApiClientError) {
      throw error;
    }

    const mapped = mapFirebaseAuthError(error);
    if (mapped.code === "OAUTH_POPUP_BLOCKED") {
      await signInWithRedirect(auth, provider);
      return "redirected";
    }
    throw new Error(mapped.message);
  }
}

export async function completePendingGoogleRedirect(): Promise<SessionExchangeResponse | null> {
  if (!isFirebaseClientConfigured()) {
    return null;
  }
  const auth = await getFirebaseClientAuth();
  const redirectResult = await getRedirectResult(auth);
  if (!redirectResult?.user) {
    return null;
  }
  const idToken = await redirectResult.user.getIdToken(true);
  return exchangeFirebaseIdToken(idToken, redirectResult.user.displayName ?? undefined);
}

export async function resendVerificationEmail(): Promise<void> {
  const auth = await getFirebaseClientAuth();
  const user = auth.currentUser;
  if (!user) {
    throw new Error(
      "For security, please sign in again to send a fresh verification email."
    );
  }
  try {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    await sendEmailVerification(user, origin ? { url: `${origin}/verify-email` } : undefined);
  } catch (error: unknown) {
    const mapped = mapFirebaseAuthError(error);
    throw new Error(mapped.message);
  }
}

export async function applyVerificationActionCode(oobCode: string): Promise<void> {
  const auth = await getFirebaseClientAuth();
  try {
    await applyActionCode(auth, oobCode);
    if (auth.currentUser) {
      await auth.currentUser.reload();
      const refreshedToken = await auth.currentUser.getIdToken(true);
      await exchangeFirebaseIdToken(refreshedToken);
    }
  } catch (error: unknown) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    const mapped = mapFirebaseAuthError(error);
    throw new Error(mapped.message);
  }
}

export async function refreshVerificationSession(): Promise<SessionExchangeResponse | null> {
  if (!isFirebaseClientConfigured()) {
    return null;
  }
  const auth = await getFirebaseClientAuth();
  if (!auth.currentUser) {
    return null;
  }
  await auth.currentUser.reload();
  const refreshedToken = await auth.currentUser.getIdToken(true);
  return exchangeFirebaseIdToken(refreshedToken);
}

export async function requestPasswordRecovery(email: string): Promise<void> {
  const auth = await getFirebaseClientAuth();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  try {
    await sendPasswordResetEmail(
      auth,
      email.trim().toLowerCase(),
      origin ? { url: `${origin}/reset-password` } : undefined
    );
  } catch (error: unknown) {
    const mapped = mapFirebaseAuthError(error);
    // Suppress account-not-found / invalid-credential errors to prevent email enumeration
    if (mapped.code === "INVALID_CREDENTIALS") {
      return;
    }
    throw new Error(mapped.message);
  }
}

export async function validatePasswordResetCode(oobCode: string): Promise<string> {
  const auth = await getFirebaseClientAuth();
  try {
    return await verifyPasswordResetCode(auth, oobCode);
  } catch (error: unknown) {
    const mapped = mapFirebaseAuthError(error);
    throw new Error(mapped.message);
  }
}

export async function completePasswordReset(oobCode: string, newPassword: string): Promise<void> {
  const auth = await getFirebaseClientAuth();
  try {
    await confirmPasswordReset(auth, oobCode, newPassword);
  } catch (error: unknown) {
    const mapped = mapFirebaseAuthError(error);
    throw new Error(mapped.message);
  }
}

export async function logoutSingleDevice(): Promise<void> {
  try {
    const csrfToken = await fetchCsrfToken();
    await apiFetch<{ loggedOut: true }>("/api/auth/session", {
      method: "DELETE",
      headers: {
        "x-csrf-token": csrfToken,
      },
    });
  } finally {
    if (isFirebaseClientConfigured()) {
      try {
        const auth = await getFirebaseClientAuth();
        await signOut(auth);
      } catch {
        // Ignore client-side sign-out errors if session already cleared
      }
    }
    broadcastAuthEvent({ type: "LOGOUT" });
  }
}

export async function logoutEveryDevice(): Promise<void> {
  try {
    const csrfToken = await fetchCsrfToken();
    await apiFetch<{ revokedAllDevices: true }>("/api/auth/logout-all", {
      method: "POST",
      headers: {
        "x-csrf-token": csrfToken,
      },
    });
  } finally {
    if (isFirebaseClientConfigured()) {
      try {
        const auth = await getFirebaseClientAuth();
        await signOut(auth);
      } catch {
        // Ignore client-side sign-out errors
      }
    }
    broadcastAuthEvent({ type: "LOGOUT" });
  }
}
