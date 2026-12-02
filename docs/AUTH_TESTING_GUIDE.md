# Soulmate 2.0 — Authentication & Authorization Testing Guide

---

## 1. Test Layers & Exact Distinction (Unit vs. Real PostgreSQL vs. Firebase Emulator)

| Suite | Command | Real Infrastructure Used | Coverage |
|---|---|---|---|
| **Unit Tests** | `npm run test` | None (pure functions & `NextRequest`) | Zod auth/password rules, mass-assignment rejection, Firebase `aud`/`iss`/`auth_time` claim checks, error sanitization, cookie attributes, DTO redaction, Origin/CSRF/body-size guards, open-redirect sanitizer, RBAC matrix, ownership & account status guards, emergency rate-limit threshold |
| **PostgreSQL + Firebase Emulator Integration** | `firebase emulators:exec --only auth --project demo-soulmate-v2 "npm run test:integration"` | Real **Neon PostgreSQL 18.7** (isolated `soulmate_v2_test` DB, never destructive on `neondb`) + Real **Firebase Auth Emulator** (`127.0.0.1:9099`) | Concurrent registration deduplication, admin/membership preservation on repeat sync, email/UID collision rejection + `audit_logs` conflict entry, verified-only legacy linking, suspended/banned/deleted rejection, transaction rollback, real Firebase Emulator ID token -> session cookie minting -> `checkRevoked=true` verification -> `revokeAllUserSessions()` rejection |
| **Playwright E2E** | `npm run test:e2e` (and with Auth Emulator env) | Real Next.js app + Real Neon `neondb` + Real Firebase Auth Emulator | Unauthenticated redirects (`/dashboard`, `/admin`), `401`/`403` API checks, CSRF enforcement, form validation, password toggle, mobile `375x812` layout check, full registration -> `/verify-email` -> `/dashboard` -> `/admin` denial (`403`) -> logout -> invalid login -> valid login -> password recovery initiation |

---

## 2. Running Local Emulator Tests

### Integration Suite (PostgreSQL + Firebase Auth Emulator)
```powershell
$env:FIREBASE_ADMIN_PROJECT_ID = "demo-soulmate-v2"
firebase.cmd emulators:exec --only auth --project demo-soulmate-v2 "npm.cmd run test:integration"
```

### Playwright E2E Suite (Full Live Registration / Login / RBAC / Logout Journey)
```powershell
$env:NEXT_PUBLIC_FIREBASE_PROJECT_ID = "demo-soulmate-v2"
$env:NEXT_PUBLIC_FIREBASE_API_KEY = "demo-api-key"
$env:NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "demo-soulmate-v2.firebaseapp.com"
$env:NEXT_PUBLIC_FIREBASE_APP_ID = "1:000000000000:web:demo"
$env:NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST = "127.0.0.1:9099"
$env:FIREBASE_ADMIN_PROJECT_ID = "demo-soulmate-v2"
firebase.cmd emulators:exec --only auth --project demo-soulmate-v2 "npm.cmd run test:e2e -- --reporter=list"
```

> **Safety Rule:** Automated tests **never** connect to or create accounts in the legacy production Firebase project, and destructive PostgreSQL truncation runs strictly against `soulmate_v2_test`.
