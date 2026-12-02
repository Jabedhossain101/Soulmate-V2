import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth, type DecodedIdToken } from "firebase-admin/auth";
import { getServerEnv } from "@/config/env.server";
import { ServiceUnavailableError, UnauthorizedError } from "@/lib/security/errors";
import { mapFirebaseAuthError } from "./errors";

const ADMIN_APP_NAME = "soulmate-v2-admin";
const MAX_ID_TOKEN_AUTH_AGE_SECONDS = 5 * 60; // Require recent sign-in (<5m) when minting a session cookie

interface FirebaseAdminGlobalState {
  __soulmateFirebaseAdminApp?: App;
}

const globalState = globalThis as unknown as FirebaseAdminGlobalState;

export interface FirebaseAdminConfigStatus {
  configured: boolean;
  mode: "emulator" | "service_account" | "not_configured";
  projectId: string | null;
}

function normalizePrivateKey(rawKey: string): string {
  return rawKey.replace(/\\n/g, "\n").trim();
}

export function getExpectedFirebaseProjectId(): string | null {
  const env = getServerEnv();
  return env.FIREBASE_ADMIN_PROJECT_ID ?? env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? null;
}

export function getFirebaseAdminStatus(): FirebaseAdminConfigStatus {
  const env = getServerEnv();
  const isProduction = env.NODE_ENV === "production" || env.DATABASE_ENV === "production";

  if (env.FIREBASE_AUTH_EMULATOR_HOST) {
    if (isProduction) {
      return { configured: false, mode: "not_configured", projectId: null };
    }
    const projectId = env.FIREBASE_ADMIN_PROJECT_ID ?? env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "demo-soulmate-v2";
    return { configured: true, mode: "emulator", projectId };
  }

  if (
    env.FIREBASE_ADMIN_PROJECT_ID &&
    env.FIREBASE_ADMIN_CLIENT_EMAIL &&
    env.FIREBASE_ADMIN_PRIVATE_KEY
  ) {
    return {
      configured: true,
      mode: "service_account",
      projectId: env.FIREBASE_ADMIN_PROJECT_ID,
    };
  }

  return { configured: false, mode: "not_configured", projectId: null };
}

export function getFirebaseAdminApp(): App {
  if (globalState.__soulmateFirebaseAdminApp) {
    return globalState.__soulmateFirebaseAdminApp;
  }

  const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);
  if (existing) {
    globalState.__soulmateFirebaseAdminApp = existing;
    return existing;
  }

  const env = getServerEnv();
  const isProduction = env.NODE_ENV === "production" || env.DATABASE_ENV === "production";

  if (env.FIREBASE_AUTH_EMULATOR_HOST) {
    if (isProduction) {
      throw new Error(
        "FIREBASE_AUTH_EMULATOR_HOST is strictly prohibited in production environments."
      );
    }

    const projectId =
      env.FIREBASE_ADMIN_PROJECT_ID ?? env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "demo-soulmate-v2";

    const emulatorApp = initializeApp({ projectId }, ADMIN_APP_NAME);
    globalState.__soulmateFirebaseAdminApp = emulatorApp;
    return emulatorApp;
  }

  const projectId = env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = env.FIREBASE_ADMIN_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) {
    throw new ServiceUnavailableError(
      "Authentication provider is not configured for this environment."
    );
  }

  if (
    env.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
    env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== projectId
  ) {
    throw new Error(
      "Firebase project mismatch: FIREBASE_ADMIN_PROJECT_ID must match NEXT_PUBLIC_FIREBASE_PROJECT_ID."
    );
  }

  const app = initializeApp(
    {
      credential: cert({
        projectId,
        clientEmail,
        privateKey: normalizePrivateKey(privateKey),
      }),
      projectId,
    },
    ADMIN_APP_NAME
  );

  globalState.__soulmateFirebaseAdminApp = app;
  return app;
}

export function getFirebaseAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function assertVerifiedTokenClaims(
  decoded: DecodedIdToken,
  options: { requireRecentAuth?: boolean; maxAuthAgeSeconds?: number } = {}
): void {
  const expectedProjectId = getExpectedFirebaseProjectId();
  if (expectedProjectId && decoded.aud !== expectedProjectId) {
    throw new UnauthorizedError("Authentication token audience does not match this project.");
  }

  const expectedIssuerPrefix = expectedProjectId
    ? `https://securetoken.google.com/${expectedProjectId}`
    : null;
  const expectedSessionIssuerPrefix = expectedProjectId
    ? `https://session.firebase.google.com/${expectedProjectId}`
    : null;

  if (
    expectedIssuerPrefix &&
    expectedSessionIssuerPrefix &&
    decoded.iss !== expectedIssuerPrefix &&
    decoded.iss !== expectedSessionIssuerPrefix
  ) {
    throw new UnauthorizedError("Authentication token issuer is not trusted.");
  }

  if (!decoded.uid || typeof decoded.uid !== "string") {
    throw new UnauthorizedError("Authentication token is missing subject identity.");
  }

  if (options.requireRecentAuth) {
    const maxAge = options.maxAuthAgeSeconds ?? MAX_ID_TOKEN_AUTH_AGE_SECONDS;
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (typeof decoded.auth_time !== "number" || nowSeconds - decoded.auth_time > maxAge) {
      throw new UnauthorizedError(
        "Recent authentication is required to establish a session. Please sign in again."
      );
    }
  }
}

export async function verifyFirebaseIdToken(
  idToken: string,
  options: { requireRecentAuth?: boolean; checkRevoked?: boolean } = {}
): Promise<DecodedIdToken> {
  const auth = getFirebaseAdminAuth();
  try {
    const decoded = await auth.verifyIdToken(idToken, options.checkRevoked ?? true);
    assertVerifiedTokenClaims(decoded, {
      requireRecentAuth: options.requireRecentAuth ?? false,
    });
    return decoded;
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError || error instanceof ServiceUnavailableError) {
      throw error;
    }
    const mapped = mapFirebaseAuthError(error);
    throw new UnauthorizedError(mapped.message);
  }
}

export async function createFirebaseSessionCookie(
  idToken: string,
  expiresInMs: number
): Promise<string> {
  const auth = getFirebaseAdminAuth();
  try {
    return await auth.createSessionCookie(idToken, { expiresIn: expiresInMs });
  } catch (error: unknown) {
    const mapped = mapFirebaseAuthError(error);
    throw new UnauthorizedError(mapped.message);
  }
}

export async function verifyFirebaseSessionCookie(
  sessionCookie: string,
  checkRevoked = true
): Promise<DecodedIdToken> {
  const auth = getFirebaseAdminAuth();
  try {
    const decoded = await auth.verifySessionCookie(sessionCookie, checkRevoked);
    assertVerifiedTokenClaims(decoded, { requireRecentAuth: false });
    return decoded;
  } catch (error: unknown) {
    if (error instanceof UnauthorizedError || error instanceof ServiceUnavailableError) {
      throw error;
    }
    const mapped = mapFirebaseAuthError(error);
    throw new UnauthorizedError(mapped.message);
  }
}

export async function revokeFirebaseUserSessions(firebaseUid: string): Promise<void> {
  const auth = getFirebaseAdminAuth();
  await auth.revokeRefreshTokens(firebaseUid);
}

export function resetFirebaseAdminCacheForTests(): void {
  globalState.__soulmateFirebaseAdminApp = undefined;
}
