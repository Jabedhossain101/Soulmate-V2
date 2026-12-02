"use client";

import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  type Auth,
} from "firebase/auth";
import { publicEnv } from "@/config/env";

interface FirebaseClientGlobalState {
  __soulmateFirebaseApp?: FirebaseApp;
  __soulmateFirebaseAuth?: Auth;
  __soulmateFirebaseEmulatorConnected?: boolean;
  __soulmateFirebasePersistenceConfigured?: Promise<void>;
}

const globalState = globalThis as unknown as FirebaseClientGlobalState;

export function isFirebaseClientConfigured(): boolean {
  if (
    process.env.NODE_ENV !== "production" &&
    Boolean(publicEnv.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST)
  ) {
    return Boolean(publicEnv.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  }

  return Boolean(
    publicEnv.NEXT_PUBLIC_FIREBASE_API_KEY &&
      publicEnv.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      publicEnv.NEXT_PUBLIC_FIREBASE_PROJECT_ID &&
      publicEnv.NEXT_PUBLIC_FIREBASE_APP_ID
  );
}

function getFirebaseClientOptions(): FirebaseOptions {
  const emulatorHost =
    process.env.NODE_ENV !== "production"
      ? publicEnv.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST
      : undefined;

  if (emulatorHost) {
    const projectId = publicEnv.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "demo-soulmate-v2";
    return {
      apiKey: publicEnv.NEXT_PUBLIC_FIREBASE_API_KEY ?? "demo-api-key",
      authDomain: publicEnv.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? `${projectId}.firebaseapp.com`,
      projectId,
      storageBucket: publicEnv.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: publicEnv.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: publicEnv.NEXT_PUBLIC_FIREBASE_APP_ID ?? "1:000000000000:web:demo",
    };
  }

  const apiKey = publicEnv.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = publicEnv.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = publicEnv.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = publicEnv.NEXT_PUBLIC_FIREBASE_APP_ID;

  if (!apiKey || !authDomain || !projectId || !appId) {
    throw new Error(
      "Firebase client SDK is not configured. Set NEXT_PUBLIC_FIREBASE_* variables or configure the local Auth Emulator."
    );
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket: publicEnv.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: publicEnv.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId,
  };
}

export function getFirebaseClientApp(): FirebaseApp {
  if (globalState.__soulmateFirebaseApp) {
    return globalState.__soulmateFirebaseApp;
  }

  const app = getApps().length > 0 ? getApp() : initializeApp(getFirebaseClientOptions());
  globalState.__soulmateFirebaseApp = app;
  return app;
}

/**
 * Returns the lazy singleton Firebase Auth instance configured with in-memory
 * persistence so the server-issued HttpOnly session cookie remains the single
 * persistent authentication mechanism (no long-lived tokens in localStorage/IndexedDB).
 */
export async function getFirebaseClientAuth(): Promise<Auth> {
  const app = getFirebaseClientApp();
  const auth = globalState.__soulmateFirebaseAuth ?? getAuth(app);
  globalState.__soulmateFirebaseAuth = auth;

  const emulatorHost =
    process.env.NODE_ENV !== "production"
      ? publicEnv.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST
      : undefined;

  if (emulatorHost && !globalState.__soulmateFirebaseEmulatorConnected) {
    const normalizedUrl = emulatorHost.startsWith("http")
      ? emulatorHost
      : `http://${emulatorHost}`;
    connectAuthEmulator(auth, normalizedUrl, { disableWarnings: true });
    globalState.__soulmateFirebaseEmulatorConnected = true;
  }

  if (!globalState.__soulmateFirebasePersistenceConfigured) {
    globalState.__soulmateFirebasePersistenceConfigured = setPersistence(
      auth,
      inMemoryPersistence
    ).catch(() => {
      // Fallback safely if the browser environment rejects persistence change
    });
  }

  await globalState.__soulmateFirebasePersistenceConfigured;
  return auth;
}

export function createGoogleAuthProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope("email");
  provider.addScope("profile");
  provider.setCustomParameters({
    prompt: "select_account",
  });
  return provider;
}
