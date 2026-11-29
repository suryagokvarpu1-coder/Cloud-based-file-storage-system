<div align="center">

# 🌲 CedarVault

### Production-Ready Cloud File Storage — built with NestJS & Next.js

**Secure · Scalable · Self-Hostable**

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-brightgreen)](https://nodejs.org)
[![NestJS](https://img.shields.io/badge/NestJS-10-red)](https://nestjs.com)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://typescriptlang.org)
[![pnpm](https://img.shields.io/badge/pnpm-workspace-orange)](https://pnpm.io)
[![Firebase Hosting](https://img.shields.io/badge/Live%20Demo-Firebase-orange?logo=firebase)](https://cedarvault-df794.web.app)

### 🚀 [**Live Demo → cedarvault-df794.web.app**](https://cedarvault-df794.web.app)

> Try it instantly with the demo accounts below — no sign-up needed.

| Role | Email | Password |
|---|---|---|
| 👤 Standard User | `demo@cedarvault.io` | `CedarUser!2026` |
| 🛡️ Admin | `admin@cedarvault.io` | `CedarAdmin!2026` |
| 👑 Super Admin | `superadmin@cedarvault.io` | `CedarSuper!2026` |

</div>

---

## 📋 Table of Contents

1. [Project Overview](#-project-overview)
2. [Key Features](#-key-features)
3. [Technology Stack](#-technology-stack)
4. [Project Architecture](#-project-architecture)
5. [Folder Structure](#-folder-structure)
6. [Prerequisites](#-prerequisites)
7. [Installation & Setup](#-installation--setup)
8. [Environment Variable Configuration](#-environment-variable-configuration)
9. [Database Setup & Migrations](#-database-setup--migrations)
10. [Cloud Storage Configuration](#-cloud-storage-configuration)
11. [Running the Application](#-running-the-application)
12. [API Documentation](#-api-documentation)
13. [Testing](#-testing)
14. [Production Build & Deployment](#-production-build--deployment)
15. [Troubleshooting](#-troubleshooting)
16. [Security Considerations](#-security-considerations)
17. [License](#-license)

---

## 🌲 Project Overview

**CedarVault** is a production-grade, self-hostable cloud file storage platform — think Google Drive or Dropbox, but one you control completely.

It is a full-stack monorepo consisting of:

- **Backend**: A NestJS REST API with JWT authentication, role-based access control, multipart file uploads, AES-256 encrypted local storage or S3/R2 cloud storage, file sharing with signed URLs, real-time job queues, and a comprehensive admin panel.
- **Frontend**: A Next.js 15 (App Router) single-page application with a premium, non-blue design system (warm neutrals + emerald + terracotta), full dark/light theme support, and a fully responsive layout.

The application is designed from the ground up for real production use: every secret lives in `.env`, startup fails fast on misconfiguration, and the backend exposes a full Swagger API reference.

---

## ✨ Key Features

### 🔐 Authentication & Users
- Register, login, secure logout
- Email verification & forgot/reset password flow
- JWT access + refresh tokens with rotation and reuse detection
- Role-based access control: **Super Admin**, **Admin**, **Standard User**
- Profile management, avatar upload, change password
- Active session management & remote session revocation
- Storage quota per user, configurable by admins

### 📁 File Management
- Single, multi-file, and drag-and-drop uploads
- Large file multipart/resumable uploads (S3 or local)
- Real-time upload & download progress
- File preview (images, PDF, video, audio, text)
- Rename, move, copy, delete, restore from trash
- File versioning & activity logs
- File tagging, labeling, starring (favorites)
- Bulk operations (select all, move, delete, download)
- Advanced search: filter by name, type, size, date, owner
- Grid and list views with keyboard shortcuts
- Duplicate file detection

### 📂 Folders
- Create, rename, delete, restore folders
- Unlimited nesting with breadcrumb navigation
- Folder-level permissions and sharing

### 🔗 File Sharing
- Public shareable links with optional:
  - Expiration date
  - Password protection
  - Download count limit
  - View-only or download mode
- Private sharing with specific registered users (Viewer / Editor / Owner)
- Revoke links at any time
- Track link access activity

### 📊 Dashboard & Analytics
- Storage used / available / percentage
- File count by category with visual breakdown
- Recently uploaded and recently accessed files
- Shared files, starred files, trash overview
- Interactive storage analytics charts

### 🛡️ Admin Panel
- User management: suspend, activate, change role, adjust quota
- System storage overview
- Audit logs (filterable by user / action / date)
- Moderation: view reported files
- Share link monitoring

### 🏗️ Backend Quality
- Modular NestJS architecture (one module per domain)
- Joi-validated environment variables on startup
- Centralized typed configuration module
- Global exception filter, response interceptor, logging interceptor
- BullMQ background jobs (virus scan stub, thumbnail generation) with in-process fallback
- Comprehensive E2E test suite (Jest + Supertest)

---

## 🛠 Technology Stack

### Backend
| Layer | Technology |
|---|---|
| Runtime | Node.js 20+ |
| Framework | NestJS 10 |
| Language | TypeScript 5 |
| ORM | Prisma 5 |
| Database | PostgreSQL 15+ (or embedded PGlite for dev) |
| Auth | Passport.js + JWT (access + refresh tokens) |
| Storage | AWS S3 / Cloudflare R2 / local AES-256-GCM |
| Queue | BullMQ + Redis (in-process fallback for dev) |
| Validation | class-validator + Joi (env schema) |
| Rate Limiting | @nestjs/throttler |
| API Docs | Swagger / OpenAPI |
| Testing | Jest + Supertest |

### Frontend
| Layer | Technology |
|---|---|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript 5 |
| Styling | Tailwind CSS 4 |
| Theme | CSS custom properties, light/dark via ThemeProvider |
| State | React Context API |
| HTTP | Native `fetch` with interceptors |
| Upload | XHR with progress + S3 multipart |

### Infrastructure
| Layer | Technology |
|---|---|
| Monorepo | pnpm workspaces |
| Containers | Docker + Docker Compose |
| Package manager | pnpm 10 |

---

## 🏛 Project Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT BROWSER                          │
│               Next.js 15 App Router (apps/web)                  │
└──────────────────────────┬──────────────────────────────────────┘
                           │  HTTPS / REST + JSON
┌──────────────────────────▼──────────────────────────────────────┐
│                     NestJS API (apps/api)                       │
│  ┌─────────┐  ┌──────────┐  ┌──────────┐  ┌────────────────┐  │
│  │  Auth   │  │  Files   │  │ Sharing  │  │    Admin       │  │
│  │ Module  │  │  Module  │  │  Module  │  │    Module      │  │
│  └────┬────┘  └────┬─────┘  └────┬─────┘  └───────┬────────┘  │
│       │            │             │                  │            │
│  ┌────▼────────────▼─────────────▼──────────────────▼────────┐  │
│  │                  Shared Services Layer                     │  │
│  │  StorageService │ AuditService │ JobQueueService           │  │
│  └───────────────────────────────────────────────────────────┘  │
└───────────┬────────────────────────────────┬────────────────────┘
            │                                │
┌───────────▼──────────┐        ┌────────────▼─────────────┐
│   PostgreSQL 15       │        │  AWS S3 / R2 / Local FS  │
│  (or PGlite in dev)  │        │  (AES-256-GCM encrypted)  │
└───────────────────────┘        └──────────────────────────┘
            │
┌───────────▼──────────┐
│   Redis (optional)   │
│   BullMQ Queues      │
└───────────────────────┘
```

**Request lifecycle:**
1. Request hits NestJS → `ThrottlerGuard` checks rate limit
2. `JwtAuthGuard` validates Bearer token
3. `RolesGuard` enforces RBAC
4. Controller delegates to domain Service
5. Service interacts with Prisma (DB) and/or StorageService (object store)
6. `ResponseInterceptor` wraps response in `{ success, data, meta }` envelope
7. `AllExceptionsFilter` catches unhandled errors, returns structured error JSON

---

## 📂 Folder Structure

```
cedarvault/                         ← project root
├── .env                            ← your local secrets (gitignored)
├── .env.example                    ← safe template, commit this
├── .env.test                       ← test-only configuration
├── .env.production                 ← production template (no real secrets)
├── .gitignore
├── docker-compose.yml              ← full-stack local dev with Postgres + Redis
├── package.json                    ← root scripts
├── pnpm-workspace.yaml
├── README.md
│
├── apps/
│   ├── api/                        ← NestJS backend
│   │   ├── prisma/
│   │   │   ├── schema.prisma       ← database schema (18 models)
│   │   │   └── seed.ts             ← seed: roles, permissions, demo users
│   │   ├── src/
│   │   │   ├── config/
│   │   │   │   ├── app.config.ts   ← centralized typed config factories
│   │   │   │   └── env.validation.ts ← Joi startup validation schema
│   │   │   ├── common/
│   │   │   │   ├── decorators/     ← @Public, @Roles, @CurrentUser
│   │   │   │   ├── filters/        ← AllExceptionsFilter
│   │   │   │   ├── guards/         ← JwtAuthGuard, RolesGuard
│   │   │   │   ├── interceptors/   ← ResponseInterceptor, LoggingInterceptor
│   │   │   │   └── utils/          ← file.util.ts (sanitize, validate, category)
│   │   │   ├── prisma/             ← PrismaModule + PrismaService
│   │   │   ├── audit/              ← AuditService (global activity log)
│   │   │   ├── jobs/               ← JobQueueService (BullMQ + fallback)
│   │   │   ├── storage/            ← StorageService (S3 + local AES-256)
│   │   │   ├── auth/               ← register, login, refresh, verify-email, reset-password
│   │   │   ├── users/              ← profile, avatar, password, sessions, deletion
│   │   │   ├── folders/            ← CRUD, hierarchy, breadcrumbs, trash
│   │   │   ├── files/              ← upload, download, preview, rename, copy, move, versions
│   │   │   ├── sharing/            ← public links, private shares, shared-with-me
│   │   │   ├── analytics/          ← dashboard stats, notifications
│   │   │   ├── admin/              ← user management, audit logs, moderation
│   │   │   ├── health.controller.ts
│   │   │   ├── app.module.ts
│   │   │   └── main.ts
│   │   ├── test/
│   │   │   └── app.e2e-spec.ts     ← 6 E2E integration tests
│   │   ├── Dockerfile
│   │   ├── jest.config.js
│   │   └── tsconfig.json
│   │
│   └── web/                        ← Next.js frontend
│       ├── src/
│       │   ├── app/
│       │   │   ├── layout.tsx
│       │   │   ├── page.tsx        ← main SPA shell
│       │   │   ├── globals.css     ← CSS variables, palette, dark mode
│       │   │   └── share/[token]/page.tsx
│       │   ├── components/
│       │   │   ├── AuthScreen.tsx  ← login/register/forgot/reset
│       │   │   ├── DashboardView.tsx
│       │   │   ├── DriveView.tsx   ← full file manager UI
│       │   │   ├── SettingsView.tsx
│       │   │   └── AdminView.tsx
│       │   ├── context/
│       │   │   ├── auth-context.tsx
│       │   │   ├── theme-context.tsx
│       │   │   └── toast-context.tsx
│       │   └── lib/
│       │       └── api.ts          ← typed fetch, upload with progress
│       ├── Dockerfile
│       └── next.config.ts
```

---

## ✅ Prerequisites

Before you begin, make sure the following are installed:

| Tool | Version | Notes |
|---|---|---|
| [Node.js](https://nodejs.org) | 20.x or 22.x | LTS recommended |
| [pnpm](https://pnpm.io/installation) | 10.x | `npm install -g pnpm` |
| [Git](https://git-scm.com) | Any | — |
| PostgreSQL | 15+ | **Optional** — embedded PGlite works without it |
| Redis | 7+ | **Optional** — in-process queue fallback works without it |
| Docker & Docker Compose | 24+ | **Optional** — for containerized deployment |

> **Windows users:** Use PowerShell 7+ or Windows Terminal. WSL2 is recommended for the best experience with Docker.

---

## 🚀 Installation & Setup

Follow these steps exactly to get CedarVault running locally.

### 1 — Clone the repository

```bash
git clone https://github.com/your-org/cedarvault.git
cd cedarvault
```

### 2 — Install dependencies

```bash
pnpm install
```

> This installs all workspace dependencies for both `apps/api` and `apps/web` in a single command.

### 3 — Configure environment variables

```bash
cp .env.example .env
```

Open `.env` in your editor and fill in the **required** values. The minimum set for local development with embedded PGlite:

```env
NODE_ENV=development
USE_EMBEDDED_PG=true
DATABASE_URL=postgresql://cedar:cedar@localhost:54328/cedar_dev

JWT_ACCESS_SECRET=any_random_string_at_least_32_characters!!
JWT_REFRESH_SECRET=another_random_string_minimum_32_chars!!
SIGNED_URL_SECRET=yet_another_random_string_min_32_chars!!
STORAGE_ENCRYPTION_KEY=exactly32asciicharactersright!!!
```

> See the [Environment Variable Configuration](#-environment-variable-configuration) section for a full reference.

### 4 — Generate Prisma client

```bash
pnpm --filter @cedarvault/api exec prisma generate
```

> This reads `apps/api/prisma/schema.prisma` and generates type-safe database client code.

### 5 — Run database migrations

```bash
# Development: push schema directly (fast, no migration history)
pnpm --filter @cedarvault/api exec prisma db push

# OR: Create a named migration (recommended for teams)
pnpm --filter @cedarvault/api exec prisma migrate dev --name init
```

### 6 — Seed the database

```bash
pnpm --filter @cedarvault/api exec prisma db seed
```

This creates:
- 3 roles: `SUPER_ADMIN`, `ADMIN`, `USER`
- Default permissions
- 3 demo users (see login details below)

#### Demo Accounts

| Email | Password | Role |
|---|---|---|
| `admin@cedarvault.local` | `Admin@1234` | Super Admin |
| `manager@cedarvault.local` | `Manager@1234` | Admin |
| `user@cedarvault.local` | `User@12345` | Standard User |

---

## ⚙️ Environment Variable Configuration

> All secrets and environment-specific settings are managed exclusively through `.env` files. No secrets are ever hardcoded in source code.

### Full Variable Reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | No | `development` | Runtime mode: `development`, `test`, `production` |
| `PORT` | No | `3001` | API server port |
| `API_URL` | No | `http://localhost:3001` | Public backend URL |
| `FRONTEND_URL` | No | `http://localhost:3000` | Public frontend URL |
| `CORS_ORIGINS` | No | `http://localhost:3000` | Comma-separated CORS origins |
| `LOG_LEVEL` | No | `log` | `error`, `warn`, `log`, `verbose`, `debug` |
| `SWAGGER_ENABLED` | No | `true` | Show Swagger UI (`false` in production) |
| **DATABASE** | | | |
| `DATABASE_URL` | **Yes** | — | `postgresql://user:pass@host:port/db` |
| `USE_EMBEDDED_PG` | No | `false` | `true` = use PGlite (no Postgres install needed) |
| **JWT** | | | |
| `JWT_ACCESS_SECRET` | **Yes** | — | ≥32 chars; signs access tokens |
| `JWT_REFRESH_SECRET` | **Yes** | — | ≥32 chars; signs refresh tokens |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | No | `30d` | Refresh token lifetime |
| **SIGNED URLs** | | | |
| `SIGNED_URL_SECRET` | **Yes** | — | ≥32 chars; HMAC for download URLs |
| `SIGNED_URL_TTL_SECONDS` | No | `900` | Signed URL validity (seconds) |
| **STORAGE** | | | |
| `STORAGE_DRIVER` | No | `local` | `local`, `s3`, or `r2` |
| `STORAGE_LOCAL_DIR` | No | `./uploads` | Local file directory |
| `STORAGE_ENCRYPTION_KEY` | **Yes** | — | Exactly 32 ASCII chars (AES-256 key) |
| `AWS_ACCESS_KEY_ID` | S3/R2 only | — | AWS / R2 access key |
| `AWS_SECRET_ACCESS_KEY` | S3/R2 only | — | AWS / R2 secret |
| `AWS_REGION` | No | `us-east-1` | Bucket region |
| `AWS_S3_BUCKET` | S3/R2 only | — | Bucket name |
| `AWS_S3_ENDPOINT` | No | — | Custom endpoint (R2/MinIO) |
| `AWS_S3_FORCE_PATH_STYLE` | No | `false` | Required for MinIO |
| **REDIS** | | | |
| `REDIS_URL` | No | — | Redis URL; omit to use in-process queue |
| `QUEUE_CONCURRENCY` | No | `5` | Background job workers |
| **EMAIL** | | | |
| `SMTP_HOST` | No | — | SMTP hostname; omit to disable email |
| `SMTP_PORT` | No | `587` | SMTP port |
| `SMTP_SECURE` | No | `false` | `true` for TLS on port 465 |
| `SMTP_USER` | No | — | SMTP username |
| `SMTP_PASS` | No | — | SMTP password / API key |
| `EMAIL_FROM` | No | `noreply@cedarvault.local` | Sender address |
| **THROTTLE** | | | |
| `THROTTLE_TTL_SECONDS` | No | `60` | Rate limit window (seconds) |
| `THROTTLE_LIMIT` | No | `120` | Requests per window |
| **LIMITS** | | | |
| `MAX_FILE_SIZE_BYTES` | No | `5368709120` (5 GB) | Per-file upload size cap |
| `MULTIPART_PART_SIZE_BYTES` | No | `10485760` (10 MB) | S3 multipart part size |
| `MAX_FILES_PER_REQUEST` | No | `50` | Bulk upload file count |
| `DEFAULT_STORAGE_QUOTA_BYTES` | No | `10737418240` (10 GB) | Default user quota |
| **SECURITY** | | | |
| `BCRYPT_ROUNDS` | No | `12` | bcrypt work factor (10–14) |
| `SESSION_SECRET` | No | — | Optional session signing secret |
| **OBSERVABILITY** | | | |
| `SENTRY_DSN` | No | — | Sentry error tracking DSN |

### Generating Secure Secrets

```bash
# macOS / Linux / WSL:
openssl rand -base64 48    # for JWT secrets (use first 32+ chars)
openssl rand -hex 16       # for STORAGE_ENCRYPTION_KEY (exactly 32 hex chars)

# Node.js (cross-platform):
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"
```

### Environment File Hierarchy

| File | Purpose | Commit to Git? |
|---|---|---|
| `.env` | Your local dev secrets | ❌ Never |
| `.env.example` | Template with placeholders | ✅ Yes |
| `.env.test` | Test-only safe values | ✅ Yes (no real secrets) |
| `.env.production` | Production template | ❌ Never (inject via CI/CD) |

---

## 🗄️ Database Setup & Migrations

### Option A — Embedded PGlite (zero setup, recommended for development)

Set `USE_EMBEDDED_PG=true` in `.env`. On startup, CedarVault automatically starts an in-process PostgreSQL-compatible database. No PostgreSQL installation required.

```env
USE_EMBEDDED_PG=true
DATABASE_URL=postgresql://cedar:cedar@localhost:54328/cedar_dev
```

> **Note:** PGlite stores data in memory by default and is reset on each restart. This is intentional for development. For persistent dev storage, switch to a real PostgreSQL instance.

### Option B — Local PostgreSQL

```bash
# Create database and user (run in psql)
CREATE USER cedarvault_user WITH PASSWORD 'your_password';
CREATE DATABASE cedarvault_db OWNER cedarvault_user;

# Apply schema
pnpm --filter @cedarvault/api exec prisma migrate dev --name init

# Seed
pnpm --filter @cedarvault/api exec prisma db seed
```

### Option C — Docker Compose (PostgreSQL + Redis)

```bash
docker compose up -d postgres redis
```

The `docker-compose.yml` starts PostgreSQL on port 5432 and Redis on port 6379.

Then apply migrations:

```bash
pnpm --filter @cedarvault/api exec prisma migrate deploy
pnpm --filter @cedarvault/api exec prisma db seed
```

### Prisma Studio (visual database browser)

```bash
pnpm --filter @cedarvault/api exec prisma studio
# Opens at http://localhost:5555
```

### Reset database (development only)

```bash
pnpm --filter @cedarvault/api exec prisma migrate reset
```

---

## ☁️ Cloud Storage Configuration

CedarVault supports three storage backends, controlled by `STORAGE_DRIVER`.

### Option 1 — Local Encrypted Storage (`STORAGE_DRIVER=local`)

Best for development and self-hosted deployments without cloud dependencies.

```env
STORAGE_DRIVER=local
STORAGE_LOCAL_DIR=./uploads
STORAGE_ENCRYPTION_KEY=exactly32asciicharactersright!!!
```

Files are stored encrypted with **AES-256-GCM**. The 16-byte auth tag is prepended to each encrypted file, so you can verify integrity on decryption.

### Option 2 — AWS S3 (`STORAGE_DRIVER=s3`)

```env
STORAGE_DRIVER=s3
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=us-east-1
AWS_S3_BUCKET=cedarvault-files-prod
STORAGE_ENCRYPTION_KEY=exactly32asciicharactersright!!!
```

**Recommended S3 bucket configuration:**
- Block all public access ✅
- Enable server-side encryption (SSE-S3 or SSE-KMS) ✅
- Enable versioning for accidental deletion protection ✅
- Set a lifecycle policy to expire multipart upload fragments after 1 day ✅

### Option 3 — Cloudflare R2 (`STORAGE_DRIVER=r2`)

```env
STORAGE_DRIVER=r2
AWS_ACCESS_KEY_ID=<R2_TOKEN_ID>
AWS_SECRET_ACCESS_KEY=<R2_TOKEN_SECRET>
AWS_S3_BUCKET=cedarvault-files
AWS_S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
AWS_S3_FORCE_PATH_STYLE=true
STORAGE_ENCRYPTION_KEY=exactly32asciicharactersright!!!
```

### Option 4 — MinIO (self-hosted S3-compatible)

```env
STORAGE_DRIVER=s3
AWS_ACCESS_KEY_ID=minio_root_user
AWS_SECRET_ACCESS_KEY=minio_root_password
AWS_S3_BUCKET=cedarvault
AWS_S3_ENDPOINT=https://minio.yourdomain.com
AWS_S3_FORCE_PATH_STYLE=true
STORAGE_ENCRYPTION_KEY=exactly32asciicharactersright!!!
```

---

## ▶️ Running the Application

### Backend (NestJS API)

```bash
# Development (watch mode — auto-restarts on file changes)
pnpm --filter @cedarvault/api start:dev

# Production build
pnpm --filter @cedarvault/api build
pnpm --filter @cedarvault/api start:prod

# Debug mode
pnpm --filter @cedarvault/api start:debug
```

The API server starts at **http://localhost:3001** (or the port set in `PORT`).

### Frontend (Next.js)

```bash
# Development (hot reload)
pnpm --filter @cedarvault/web dev

# Production build
pnpm --filter @cedarvault/web build
pnpm --filter @cedarvault/web start
```

The frontend starts at **http://localhost:3000**.

### Running Both Together

```bash
# From the project root (runs both dev servers concurrently)
pnpm dev
```

---

## 📖 API Documentation

The NestJS backend ships with a fully generated Swagger / OpenAPI 3 UI.

| URL | Description |
|---|---|
| `http://localhost:3001/api/docs` | Swagger interactive UI |
| `http://localhost:3001/api/docs-json` | OpenAPI JSON spec |
| `http://localhost:3001/health` | Health check endpoint |

> Swagger is **disabled in production** (`SWAGGER_ENABLED=false`). To re-enable for staging debugging, set `SWAGGER_ENABLED=true` and protect the endpoint with network-level access control.

### Key API Groups

| Prefix | Description |
|---|---|
| `POST /auth/register` | Create new account |
| `POST /auth/login` | Login, receive token pair |
| `POST /auth/refresh` | Rotate refresh token |
| `POST /auth/logout` | Invalidate session |
| `GET /auth/verify-email` | Verify email via token |
| `POST /auth/forgot-password` | Request password reset |
| `POST /auth/reset-password` | Apply password reset |
| `GET /users/me` | Get current user profile |
| `PATCH /users/me` | Update profile |
| `POST /users/me/avatar` | Upload profile picture |
| `GET /folders` | List root folders |
| `POST /folders` | Create folder |
| `GET /folders/:id/contents` | List folder contents |
| `POST /files/upload` | Upload single/multi files |
| `POST /files/multipart/init` | Initiate multipart upload |
| `POST /files/multipart/:id/part` | Upload a single part |
| `POST /files/multipart/:id/complete` | Complete multipart upload |
| `GET /files/:id/download` | Get signed download URL |
| `GET /files/:id/preview` | Get signed preview URL |
| `POST /sharing/links` | Create public share link |
| `GET /sharing/links/:token` | Access public share |
| `POST /sharing/private` | Share with specific user |
| `GET /analytics/dashboard` | Dashboard stats |
| `GET /admin/users` | List all users (Admin+) |
| `PATCH /admin/users/:id/status` | Change user status (Admin+) |

---

## 🧪 Testing

CedarVault includes unit tests and comprehensive E2E integration tests.

### Run All Tests

```bash
# Unit tests
pnpm --filter @cedarvault/api test

# Unit tests with coverage report
pnpm --filter @cedarvault/api test:cov

# E2E integration tests
pnpm --filter @cedarvault/api test:e2e
```

### Unit Tests

| File | Tests |
|---|---|
| `src/common/utils/file.util.spec.ts` | 9 tests: filename sanitization, MIME validation, file category detection |
| `src/storage/storage.service.spec.ts` | Storage driver selection, local encryption, S3 config |

### E2E Tests (`test/app.e2e-spec.ts`)

| Test | What It Covers |
|---|---|
| **Health check** | `GET /health` returns 200 |
| **Auth flow + token rotation** | Register → login → access protected route → refresh → verify rotation |
| **Folder + file + IDOR** | Create folder → upload file → download (owner) → attempt access as other user (403) |
| **Multipart upload** | Init → upload part → complete → verify file |
| **Password-protected share + revocation** | Create share with password → access with correct/wrong password → revoke |
| **RBAC admin routes** | Regular user blocked on admin endpoints; admin user succeeds |

> **Note:** E2E tests use embedded PGlite — no external database needed. Tests automatically apply the Prisma schema to a fresh in-memory database.

### Test Environment

Tests read from `.env.test`. Key settings:
- `USE_EMBEDDED_PG=true` — no Postgres install needed
- `STORAGE_DRIVER=local` — no S3 credentials needed
- `BCRYPT_ROUNDS=10` — faster hashing in tests
- `THROTTLE_LIMIT=10000` — no rate limiting in tests

---

## 🐳 Production Build & Deployment

### Docker Compose (Full Stack)

The included `docker-compose.yml` orchestrates the full stack locally or in production.

```bash
# 1. Copy and configure production environment
cp .env.example .env
# Edit .env with real credentials

# 2. Build and start all services
docker compose up -d --build

# 3. Run migrations inside the api container
docker compose exec api pnpm --filter @cedarvault/api exec prisma migrate deploy

# 4. Seed the database (first time only)
docker compose exec api pnpm --filter @cedarvault/api exec prisma db seed
```

Services started by Docker Compose:

| Service | Port | Description |
|---|---|---|
| `api` | 3001 | NestJS backend |
| `web` | 3000 | Next.js frontend |
| `postgres` | 5432 | PostgreSQL 15 |
| `redis` | 6379 | Redis 7 |

### Individual Docker Builds

```bash
# Backend
docker build -f apps/api/Dockerfile -t cedarvault-api .

# Frontend
docker build -f apps/web/Dockerfile -t cedarvault-web .
```

### Environment Variables in Production

**Never put real secrets in Docker images or Dockerfiles.** Pass them at runtime:

```bash
docker run -d \
  --env-file .env.production \
  -p 3001:3001 \
  cedarvault-api
```

Or use your deployment platform's secret facility:
- **Railway**: Settings → Environment Variables
- **Render**: Dashboard → Environment
- **AWS ECS**: Secrets Manager + Task Definition
- **Kubernetes**: Sealed Secrets or External Secrets Operator

### Reverse Proxy (Nginx / Caddy)

Point a reverse proxy to the running containers. Example Caddy configuration:

```
api.yourdomain.com {
    reverse_proxy localhost:3001
}

app.yourdomain.com {
    reverse_proxy localhost:3000
}
```

---

## 🔧 Troubleshooting

### Prisma client not found

```
Error: Cannot find module '@prisma/client'
```

**Fix:** Regenerate the Prisma client:
```bash
pnpm --filter @cedarvault/api exec prisma generate
```

---

### App fails to start: "Config validation error"

The Joi validation schema detected a missing or invalid environment variable.

**Fix:** Check the error message — it lists every failing variable. Open `.env` and correct the values. Common mistakes:
- `STORAGE_ENCRYPTION_KEY` must be **exactly** 32 characters
- `JWT_ACCESS_SECRET` must be **at least** 32 characters
- `DATABASE_URL` must be a valid PostgreSQL connection string

---

### `next build` fails with EPERM symlink error (Windows sandbox)

```
Error: EPERM: operation not permitted, symlink ...
```

**Fix:** This is a Windows sandbox limitation with `output: 'standalone'`. It does **not** affect:
- `next dev` (development server) ✅
- Docker builds (Linux containers) ✅
- Vercel / Railway deployments ✅

For local development, use `pnpm --filter @cedarvault/web dev` instead of `build`.

---

### Prisma migrate fails: "P1001: Can't reach database server"

**Fix:** Ensure PostgreSQL is running, or set `USE_EMBEDDED_PG=true` and use `prisma db push` instead of `prisma migrate dev`.

---

### "CORS error" in browser

**Fix:** Set `CORS_ORIGINS` in `.env` to match your frontend URL exactly, including the protocol and port:
```env
CORS_ORIGINS=http://localhost:3000
```

---

### Upload fails with 413 "Request entity too large"

**Fix:** Increase `MAX_FILE_SIZE_BYTES` in `.env` and restart. If behind nginx, also increase `client_max_body_size`:
```nginx
client_max_body_size 6G;
```

---

### Redis connection refused (queue errors in logs)

**Fix:** If you don't have Redis running, set `REDIS_URL=` (empty) in `.env`. CedarVault automatically falls back to an in-process queue — no jobs are lost.

---

## 🔒 Security Considerations

### Authentication
- JWT access tokens expire in **15 minutes** by default; refresh tokens in **30 days**
- Refresh token rotation: each use issues a new refresh token; reuse of an old token invalidates the entire session family
- Passwords hashed with **bcrypt** (12 rounds by default)
- Email verification required before account activation

### File Access
- Files are served exclusively via **signed, short-lived URLs** (default: 15 minutes)
- Backend validates ownership before generating any URL
- Path traversal and IDOR attacks are prevented — users can only access their own files
- File type, MIME type, and size validated on every upload

### Storage
- Local storage: files encrypted with **AES-256-GCM**, with authentication tag verification on read
- S3/R2: use server-side encryption (`AES-256` or `KMS`) + bucket versioning
- Multipart upload fragments are cleaned up on completion or failure

### Transport
- All API endpoints should be served over **HTTPS** in production (use Caddy, nginx, or Cloudflare)
- Helmet sets security headers on every response (HSTS, CSP, X-Frame-Options, etc.)

### Admin Access
- Admin route authorization is enforced server-side via `RolesGuard` — it cannot be bypassed by front-end manipulation
- Admin actions are recorded in the audit log

### Secrets Management
- Never commit `.env`, `.env.production`, or any file containing real credentials
- Use a secrets manager in production (AWS Secrets Manager, HashiCorp Vault, etc.)
- Rotate secrets immediately if they are ever exposed

### Production Checklist

- [ ] `SWAGGER_ENABLED=false`
- [ ] `NODE_ENV=production`
- [ ] All secrets ≥32 characters, randomly generated
- [ ] `STORAGE_DRIVER=s3` or `r2` (not `local`)
- [ ] HTTPS termination at reverse proxy
- [ ] Database connection with TLS (`?sslmode=require`)
- [ ] Redis connection with TLS (use `rediss://`)
- [ ] Real SMTP provider configured
- [ ] `BCRYPT_ROUNDS=12` or higher
- [ ] `.env` files excluded from Docker images
- [ ] Audit logs monitored

---

## 📄 License

```
MIT License

Copyright (c) 2025 CedarVault Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

<div align="center">

Made with 🌲 by the CedarVault team

**🌐 Live Site:** [cedarvault-df794.web.app](https://cedarvault-df794.web.app) &nbsp;|&nbsp;
**📦 GitHub:** [Cloud-based-file-storage-system](https://github.com/suryagokvarpu1-coder/Cloud-based-file-storage-system)

</div>
