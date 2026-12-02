# Soulmate 2.0 — Firebase Authentication Setup Guide

This guide covers configuring **Firebase Authentication** safely for local development (Auth Emulator or isolated dev Firebase project) and Vercel production deployment without ever touching the legacy production Firebase project during development.

---

## 1. Local Development Using Firebase Auth Emulator (Recommended)

`soulmate-v2/firebase.json` preconfigures the Auth Emulator on `127.0.0.1:9099`.

1. Ensure `firebase-tools` and Java 17+ are installed.
2. Start the local emulator (or run tests inside `firebase emulators:exec`):
   ```bash
   firebase emulators:start --only auth --project demo-soulmate-v2
   ```
3. Set emulator variables in `.env.local` (never in production):
   ```dotenv
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-soulmate-v2
   NEXT_PUBLIC_FIREBASE_API_KEY=demo-api-key
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-soulmate-v2.firebaseapp.com
   NEXT_PUBLIC_FIREBASE_APP_ID=1:000000000000:web:demo
   NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
   FIREBASE_ADMIN_PROJECT_ID=demo-soulmate-v2
   FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
   ```
4. Both `src/lib/firebase/client.ts` and `src/lib/firebase/admin.ts` automatically block emulator hosts if `NODE_ENV=production` or `DATABASE_ENV=production`.

---

## 2. Isolated Development / Production Firebase Project Configuration

1. Create a dedicated **development** Firebase project for staging/dev work (never use the legacy production Firebase project during development).
2. Enable **Email/Password** and **Google** providers under *Authentication -> Sign-in method*.
3. Configure **Authorized Domains** under *Authentication -> Settings -> Authorized domains*:
   - Local development: `localhost`, `127.0.0.1`
   - Staging / Production: your Vercel preview/production domain(s)
4. Configure **Action URL** templates for email verification (`/verify-email`) and password reset (`/reset-password`).
5. Generate a Firebase Admin Service Account key (*Project Settings -> Service Accounts -> Generate new private key*) and place only the three required fields into `.env.local` or Vercel Server Environment Variables:
   - `FIREBASE_ADMIN_PROJECT_ID` (must match `NEXT_PUBLIC_FIREBASE_PROJECT_ID`)
   - `FIREBASE_ADMIN_CLIENT_EMAIL`
   - `FIREBASE_ADMIN_PRIVATE_KEY` (with escaped `\n` newlines; normalized in `src/lib/firebase/admin.ts`)
6. **Never** commit service account JSON files or `.env.local` to Git.

---

## 3. Preserving Legacy Firebase Production Migration Compatibility

During Phase 12 final production cutover, pointing `NEXT_PUBLIC_FIREBASE_*` and `FIREBASE_ADMIN_*` to the original production Firebase project allows existing Soulmate members to log in seamlessly with their existing credentials and UIDs while `syncVerifiedUserToPostgres()` links or updates their PostgreSQL `users` records cleanly.
