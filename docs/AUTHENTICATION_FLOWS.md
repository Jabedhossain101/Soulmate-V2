# Soulmate 2.0 — Authentication & Authorization Flows

All diagrams below reflect the exact runtime flows implemented in `soulmate-v2/`.

---

## 1. Registration & PostgreSQL User Synchronization

```mermaid
sequenceDiagram
    actor User
    participant UI as "/register (RegisterForm)"
    participant FBClient as "Firebase Web SDK (inMemory)"
    participant API as "POST /api/auth/session"
    participant FBAdmin as "Firebase Admin SDK"
    participant PG as "Neon PostgreSQL (Drizzle)"

    User->>UI: Submit name, email, strong password
    UI->>UI: Validate with registerFormSchema (Zod)
    UI->>FBClient: createUserWithEmailAndPassword + updateProfile
    FBClient-->>UI: Fresh Firebase ID Token
    UI->>API: GET /api/auth/csrf -> csrfToken + HttpOnly cookie
    UI->>API: POST /api/auth/session (idToken, displayName, x-csrf-token)
    API->>API: Validate Origin, CSRF, body size, Upstash rate limit
    API->>FBAdmin: verifyIdToken(idToken, checkRevoked=true) + aud/iss/auth_time
    FBAdmin-->>API: DecodedIdToken (uid, email, email_verified)
    API->>PG: Transaction: syncVerifiedUserToPostgres (role='user', free tier)
    PG-->>API: Persisted UserRow
    API->>FBAdmin: createSessionCookie(idToken, expiresIn)
    FBAdmin-->>API: Signed Session Cookie
    API->>PG: Append audit_logs (auth.session_created)
    API-->>UI: 201 Created + Set-Cookie __session (HttpOnly, SameSite=Lax)
    UI->>FBClient: sendEmailVerification(/verify-email)
    UI-->>User: Redirect to /verify-email
```

---

## 2. Login & Secure Session Establishment

```mermaid
sequenceDiagram
    actor User
    participant UI as "/login (LoginForm)"
    participant FBClient as "Firebase Web SDK"
    participant API as "POST /api/auth/session"
    participant FBAdmin as "Firebase Admin SDK"
    participant PG as "Neon PostgreSQL (Drizzle)"

    User->>UI: Submit email & password
    UI->>FBClient: signInWithEmailAndPassword
    FBClient-->>UI: Fresh Firebase ID Token
    UI->>API: Fetch CSRF token & POST /api/auth/session
    API->>FBAdmin: verifyIdToken (recent auth_time <= 5m)
    API->>PG: Lookup by firebase_uid (incl. soft-deleted)
    alt Account suspended, banned, or deleted
        API->>PG: Append audit_logs (blocked event)
        API-->>UI: 403 Forbidden
        UI-->>User: Redirect to /account-status
    else Active account
        API->>PG: Update last_login_at / verified fields (preserve role & membership)
        API->>FBAdmin: createSessionCookie
        API->>PG: Append audit_logs (auth.session_created)
        API-->>UI: 200 OK + Set-Cookie __session (HttpOnly)
        UI-->>User: Redirect to sanitized returnUrl or /verify-email
    end
```

---

## 3. Protected Route & API Authorization

```mermaid
flowchart TD
    Req["Incoming Request (/dashboard, /admin, /api/**)"] --> Proxy{"src/proxy.ts (Pages only)"}
    Proxy -->|"Missing __session cookie"| RedirectLogin["302 Redirect -> /login?returnUrl=..."]
    Proxy -->|"Cookie present"| ServerCheck["Server Component (Suspense) / Route Handler"]
    ServerCheck --> VerifyCookie["verifyFirebaseSessionCookie(__session, checkRevoked=true)"]
    VerifyCookie -->|"Expired / Revoked / Invalid"| Unauth["Redirect /login?reason=expired OR 401 + Clear Cookie"]
    VerifyCookie -->|"Valid DecodedIdToken"| LoadPG["PostgreSQL users lookup by firebase_uid"]
    LoadPG -->|"Deleted / Suspended / Banned"| Restricted["Redirect /account-status OR 403 + Clear Cookie"]
    LoadPG -->|"Active UserRow"| RBAC{"Check requireRole / requirePermission / emailVerified"}
    RBAC -->|"Insufficient Role"| Denied["Admin Denied View OR 403 Forbidden"]
    RBAC -->|"Authorized"| Render["Render Protected View / Return 200 no-store JSON"]
```

---

## 4. Google OAuth Authentication

```mermaid
sequenceDiagram
    actor User
    participant UI as "Login / Register Page"
    participant Google as "Firebase GoogleAuthProvider"
    participant API as "POST /api/auth/session"
    participant FBAdmin as "Firebase Admin SDK"
    participant PG as "Neon PostgreSQL"

    User->>UI: Click "Continue with Google"
    UI->>Google: signInWithPopup (falls back to signInWithRedirect if popup blocked)
    Google-->>UI: Verified Google Credential + Firebase ID Token
    UI->>API: POST /api/auth/session (CSRF + Origin verified)
    API->>FBAdmin: verifyIdToken (provider = google.com)
    API->>PG: syncVerifiedUserToPostgres
    alt Email belongs to different Firebase UID
        API->>PG: Append auth.identity_conflict audit log
        API-->>UI: 409 Conflict (no silent merge)
    else Safe new, existing, or verified legacy match
        API->>FBAdmin: createSessionCookie
        API-->>UI: Set-Cookie __session + UserProfileDto
        UI-->>User: Navigate to sanitized returnUrl
    end
```

---

## 5. Single-Device Logout vs. Logout All Devices

```mermaid
sequenceDiagram
    actor User
    participant Browser as "Browser Tabs (BroadcastChannel)"
    participant SingleAPI as "DELETE /api/auth/session"
    participant AllAPI as "POST /api/auth/logout-all"
    participant FBAdmin as "Firebase Admin SDK"
    participant PG as "Neon PostgreSQL"

    alt Normal Logout (This Device Only)
        User->>Browser: Click "Sign Out"
        Browser->>SingleAPI: DELETE /api/auth/session (x-csrf-token)
        SingleAPI->>PG: Append auth.logout audit event
        SingleAPI-->>Browser: Clear __session cookie (maxAge=0)
    else Logout From All Devices
        User->>Browser: Click "Sign Out All Devices"
        Browser->>AllAPI: POST /api/auth/logout-all (x-csrf-token)
        AllAPI->>FBAdmin: revokeRefreshTokens(firebaseUid)
        AllAPI->>PG: Append auth.sessions_revoked_all audit event
        AllAPI-->>Browser: Clear __session cookie (maxAge=0)
    end
    Browser->>Browser: signOut(inMemoryAuth) + queryClient.clear() + Broadcast LOGOUT
    Browser-->>User: Redirect to /login
```
