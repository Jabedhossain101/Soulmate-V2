# Soulmate 2.0

Production-grade full-stack modernization of the Soulmate matrimony platform built with **Next.js 16 App Router**, **React 19**, **TypeScript (strict mode)**, **Tailwind CSS v4**, **shadcn/ui**, **PostgreSQL (Neon Serverless)**, **Drizzle ORM**, and **Zod 4**.

## Architecture & Documentation

All audit, architecture, database, security, migration, and developer guides live in `docs/`:

- **Phase 1 Audit & Plans:**
  - [Legacy Audit](docs/LEGACY_AUDIT.md)
  - [Feature Inventory](docs/FEATURE_INVENTORY.md)
  - [Route Migration Map](docs/ROUTE_MIGRATION_MAP.md)
  - [API Migration Map](docs/API_MIGRATION_MAP.md)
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
- **Phase 3 PostgreSQL & Drizzle Guides (Active Architecture):**
  - [PostgreSQL Refactor Plan](docs/POSTGRESQL_REFACTOR_PLAN.md)
  - [Neon Setup Guide](docs/NEON_SETUP.md)
  - [Drizzle ORM Guide](docs/DRIZZLE_ORM_GUIDE.md)
  - [Database Architecture](docs/DATABASE_ARCHITECTURE.md)
  - [Database Schema Reference](docs/DATABASE_SCHEMA.md)
  - [Database ERD](docs/DATABASE_ERD.md)
  - [Database Index Strategy](docs/DATABASE_INDEX_STRATEGY.md)
  - [Database Migration Plan](docs/DATABASE_MIGRATION_PLAN.md)
  - [Database Security](docs/DATABASE_SECURITY.md)
  - [Data Privacy Policy Plan](docs/DATA_PRIVACY_POLICY_PLAN.md)
  - [Database Backup & Rollback](docs/DATABASE_BACKUP_ROLLBACK.md)
  - [Database Testing Guide](docs/DATABASE_TESTING_GUIDE.md)
  - [Phase 3 PostgreSQL Completion Report](docs/PHASE_03_POSTGRESQL_COMPLETION_REPORT.md)
  - [Historical Phase 3 MongoDB Report (Superseded)](docs/PHASE_03_COMPLETION_REPORT.md)
- **Phase 4 Authentication, Authorization & Identity Management:**
  - [Authentication Architecture](docs/AUTHENTICATION_ARCHITECTURE.md)
  - [Authentication Flows (Mermaid)](docs/AUTHENTICATION_FLOWS.md)
  - [Firebase Setup Guide](docs/FIREBASE_SETUP.md)
  - [PostgreSQL User Synchronization](docs/POSTGRESQL_USER_SYNCHRONIZATION.md)
  - [Session Management](docs/SESSION_MANAGEMENT.md)
  - [RBAC & Permission Matrix](docs/RBAC_PERMISSION_MATRIX.md)
  - [Auth Security Controls](docs/AUTH_SECURITY.md)
  - [Admin Provisioning CLI](docs/ADMIN_PROVISIONING.md)
  - [Auth Testing Guide](docs/AUTH_TESTING_GUIDE.md)
  - [Phase 4 Completion Report](docs/PHASE_04_COMPLETION_REPORT.md)

## Quick Start

```bash
cp .env.example .env.local
npm install
npm run db:check
npm run db:migrate
npm run db:seed
npm run dev
```

Verify health at `http://localhost:3000/api/health`.

## Database & Quality Commands

```bash
npm run lint
npm run typecheck
npm run test
npm run test:integration
npm run test:e2e
npm run build
npm run db:generate
npm run db:migrate
npm run db:check
npm run db:seed
npm run db:studio
npm run db:import:dry -- --fixtures
npm run auth:provision-admin
```
