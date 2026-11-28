# Soulmate 2.0 — Development Guide

---

## 1. Prerequisites

- **Node.js:** v22+ or v24+ (verified on Node `v24.11.0`)
- **Package Manager:** `npm` (locked via `package-lock.json`)
- **Workspace:** Always run commands inside `soulmate-v2/`. Never modify `legacy-client/` or `legacy-server/`.

---

## 2. Available npm Scripts

| Script | Command | Description |
|---|---|---|
| `npm run dev` | `next dev` | Start Next.js 16 development server |
| `npm run build` | `next build` | Production build & static/type verification |
| `npm run start` | `next start` | Start production server |
| `npm run lint` | `eslint` | Run ESLint with strict TypeScript & Prettier rules |
| `npm run typecheck` | `tsc --noEmit` | Run strict TypeScript compiler check |
| `npm run test` | `vitest run` | Execute Vitest unit test suite |
| `npm run test:watch` | `vitest` | Run Vitest in watch mode |
| `npm run test:e2e` | `playwright test` | Run Playwright E2E test suite |
| `npm run format` | `prettier --write .` | Format all source & config files |
| `npm run format:check` | `prettier --check .` | Verify Prettier formatting |

---

## 3. Engineering Standards

1. **Strict TypeScript:** `strict`, `noImplicitAny`, `noUncheckedIndexedAccess`, `noImplicitOverride` are enabled. `any` and `@ts-ignore` are banned by ESLint.
2. **Server Components by Default:** Add `"use client"` only for interactive forms, dialogs, hooks, or browser-only SDKs.
3. **Server-Only Isolation:** Any module reading secrets or connecting to MongoDB must include `import "server-only"` at line 1.
4. **No Fake Data:** Never hardcode mock profiles, fake stats, or simulated success toasts.
5. **Pre-Commit Verification:** Before completing any task, run:
   ```bash
   npm run lint && npm run typecheck && npm run test && npm run build
   ```
