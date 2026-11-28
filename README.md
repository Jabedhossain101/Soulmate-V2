# Soulmate 2.0

Production-grade full-stack modernization of the Soulmate matrimony platform built with **Next.js 16 App Router**, **React 19**, **TypeScript (strict mode)**, **Tailwind CSS v4**, **shadcn/ui**, **Mongoose**, and **Zod**.

## Architecture & Documentation

All audit, architecture, security, migration, and developer guides live in `docs/`:

- **Phase 1 Audit & Plans:**
  - [Legacy Audit](docs/LEGACY_AUDIT.md)
  - [Feature Inventory](docs/FEATURE_INVENTORY.md)
  - [Route Migration Map](docs/ROUTE_MIGRATION_MAP.md)
  - [API Migration Map](docs/API_MIGRATION_MAP.md)
  - [Database Migration Plan](docs/DATABASE_MIGRATION_PLAN.md)
  - [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
  - [Security Plan](docs/SECURITY_PLAN.md)
  - [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
  - [Design System Plan](docs/DESIGN_SYSTEM_PLAN.md)
- **Phase 2 Foundation Guides:**
  - [Project Structure](docs/PROJECT_STRUCTURE.md)
  - [Environment Setup](docs/ENVIRONMENT_SETUP.md)
  - [Development Guide](docs/DEVELOPMENT_GUIDE.md)
  - [API Standards](docs/API_STANDARDS.md)
  - [Testing Guide](docs/TESTING_GUIDE.md)
  - [Phase 2 Completion Report](docs/PHASE_02_COMPLETION_REPORT.md)

## Quick Start

```bash
cp .env.example .env.local
npm install
npm run dev
```

Verify health at `http://localhost:3000/api/health`.

## Quality Checks

```bash
npm run lint
npm run typecheck
npm run test
npm run build
```
