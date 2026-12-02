export interface SanitizedAuthError {
  code: string;
  message: string;
  isPopupCancelled?: boolean;
  requiresAccountLinking?: boolean;
}

function extractFirebaseCode(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string") {
      return code;
    }
  }
  return null;
}

/**
 * Translates Firebase Client & Admin SDK error codes into safe, user-facing
 * messages without leaking account existence or internal provider diagnostics.
 */
export function mapFirebaseAuthError(error: unknown): SanitizedAuthError {
  const code = extractFirebaseCode(error);

  switch (code) {
    // Login & credential errors — intentionally uniform to prevent account enumeration
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-email":
      return {
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password. Please check your credentials and try again.",
      };

    case "auth/email-already-in-use":
      return {
        code: "EMAIL_IN_USE",
        message:
          "Unable to complete registration with this email address. Try signing in or resetting your password.",
      };

    case "auth/weak-password":
      return {
        code: "WEAK_PASSWORD",
        message:
          "Please choose a stronger password with at least 10 characters, including upper/lowercase letters and a number.",
      };

    case "auth/user-disabled":
      return {
        code: "ACCOUNT_DISABLED",
        message: "This account is currently restricted. Please contact support for assistance.",
      };

    case "auth/too-many-requests":
      return {
        code: "RATE_LIMITED",
        message: "Too many authentication attempts. Please wait a few minutes and try again.",
      };

    case "auth/network-request-failed":
      return {
        code: "NETWORK_ERROR",
        message: "Unable to reach the authentication service. Please check your connection.",
      };

    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return {
        code: "OAUTH_CANCELLED",
        message: "Sign-in was cancelled before completion.",
        isPopupCancelled: true,
      };

    case "auth/popup-blocked":
      return {
        code: "OAUTH_POPUP_BLOCKED",
        message: "Popup was blocked by your browser. Please allow popups or retry with redirect.",
      };

    case "auth/account-exists-with-different-credential":
      return {
        code: "ACCOUNT_LINKING_REQUIRED",
        message:
          "An account already exists with this email using a different sign-in method. Sign in with your original method first to link Google securely.",
        requiresAccountLinking: true,
      };

    case "auth/expired-action-code":
      return {
        code: "EXPIRED_ACTION_CODE",
        message: "This verification or reset link has expired. Please request a new one.",
      };

    case "auth/invalid-action-code":
      return {
        code: "INVALID_ACTION_CODE",
        message: "This verification or reset link is invalid or has already been used.",
      };

    case "auth/id-token-expired":
    case "auth/session-cookie-expired":
      return {
        code: "SESSION_EXPIRED",
        message: "Your session has expired. Please sign in again.",
      };

    case "auth/id-token-revoked":
    case "auth/session-cookie-revoked":
      return {
        code: "SESSION_REVOKED",
        message: "Your session is no longer active. Please sign in again.",
      };

    case "auth/argument-error":
    case "auth/invalid-id-token":
      return {
        code: "INVALID_TOKEN",
        message: "Authentication token could not be verified. Please sign in again.",
      };

    case "auth/requires-recent-login":
      return {
        code: "RECENT_LOGIN_REQUIRED",
        message: "For your security, please sign in again before completing this action.",
      };

    default:
      return {
        code: "AUTH_ERROR",
        message: "Authentication could not be completed. Please try again.",
      };
  }
}
