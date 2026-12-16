# HEAL Aesthetic Clinic

React + TypeScript clinic application being migrated from browser `localStorage` to an Express + Prisma + PostgreSQL backend without changing the existing UI.

## Repository layout

```text
app/
├─ client/                 React + Vite frontend (existing UI, still localStorage-backed)
├─ server/                 Express API, Prisma schema, migrations and seed
│  ├─ prisma/
│  │  ├─ schema.prisma
│  │  ├─ migrations/
│  │  └─ seed.ts
│  ├─ src/
│  │  ├─ app.ts            Express app factory
│  │  ├─ index.ts          HTTP server bootstrap
│  │  ├─ config/roles.ts   Server RBAC role policies
│  │  ├─ lib/              env, Prisma, sessions/cookies, audit, errors
│  │  ├─ middleware/       authenticate, requireAuth, requireRole, requireCapability, errors
│  │  ├─ routes/           /api/auth and read-only /api/audit-logs
│  │  └─ services/         branch scope rules
│  └─ test/                Auth, RBAC, branch and audit integration tests
├─ docker-compose.yml      PostgreSQL 16
├─ .env.example            All required environment variables
└─ package.json            Root orchestration scripts
```

## Quick start

Requirements: Node.js 20+ (developed on Node 24), npm and Docker Desktop.

```bash
# 1. Configure local environment (never commit .env)
cp .env.example .env
# Edit .env and set strong local DEMO_STAFF_PASSWORD / POSTGRES_PASSWORD values

# 2. Install packages (client, server and root orchestration are separate packages)
npm install
npm install --prefix client
npm install --prefix server

# 3. Start PostgreSQL, apply migrations, seed the demo data
npm run db:up
npm run db:migrate
npm run db:seed

# 4. Run API and frontend together
npm run dev
```

- Client: <http://localhost:5173>
- API health: <http://localhost:4000/api/health>
- The Vite dev server proxies `/api` to the API.

All seeded staff share the `DEMO_STAFF_PASSWORD` from `.env` (bcrypt-hashed in the database). Example employee codes: `ADMIN-001` (super admin), `EMP-MGR-001` (branch manager), `EMP-REC-014` (receptionist), `SINI001` (nurse), `EMP-DOC-001` (doctor).

> Phase 2 status: the server authentication, RBAC, branch scope and audit foundation is implemented and tested. The existing React UI still uses its demo localStorage auth/data flow, so its pages and behaviour are unchanged until the frontend migration phase. The server session cookie is named `heal_session` and does not collide with the demo client cookie.

## Root scripts

| Script | What it does |
|---|---|
| `npm run db:up` | Start PostgreSQL 16 in Docker |
| `npm run db:down` | Stop PostgreSQL |
| `npm run db:migrate` | Create/apply Prisma migrations using the root `.env` |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:seed` | Seed demo data; refuses if the database already has data |
| `npm run db:reset` | Truncate all application tables and reseed |
| `npm run dev:server` | Express API with `tsx watch` on port 4000 |
| `npm run dev:client` | Vite dev server on port 5173 |
| `npm run dev` | Run API and client together |
| `npm test` | Run server integration tests against the configured database |

## Environment variables

All variables live in the root `.env` (loaded automatically by the API, seed, and Prisma CLI via `dotenv-cli`). See `.env.example` for local-safe defaults.

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `development`, `test` or `production` |
| `PORT` | API port (default 4000) |
| `DATABASE_URL` | PostgreSQL connection string |
| `CLIENT_ORIGIN` | Exact browser origin allowed for credentialed CORS |
| `COOKIE_SECURE` | `true` in production/HTTPS to mark the session cookie `Secure` |
| `TRUST_PROXY` | Express trust-proxy setting (`false`, `true`, number or string) |
| `DEMO_MODE` | Demo environment flag |
| `DEMO_STAFF_PASSWORD` | Shared password for seeded demo staff |
| `BCRYPT_COST` | bcrypt work factor used when seeding staff passwords |
| `POSTGRES_*` | Credentials/port consumed by `docker-compose.yml` |

Integration secrets (webhook URLs, provider API keys) must be supplied through server environment/secret storage, never stored in the database.

## Phase 2 API

All responses are JSON. Errors use `{ "error": { "code": "...", "message": "...", "fields"?: { ... } } }`.

| Method & path | Access | Description |
|---|---|---|
| `GET /api/health` | Public | Returns `{ ok: true, db: "up" }` or HTTP 503 with `db: "down"` |
| `POST /api/auth/login` | Public | Body: `{ employeeCode, password, branchId?, rememberMe? }`. Verifies bcrypt password, creates a server session, sets `heal_session` cookie |
| `GET /api/auth/me` | Authenticated | Current safe user profile, active branch, accessible branches, role policy and session metadata |
| `POST /api/auth/logout` | Cookie (idempotent) | Revokes the session, clears the cookie and writes a `LOGOUT` audit row if signed in |
| `POST /api/auth/switch-branch` | Authenticated + branch-switch role | Body: `{ branchId }`. Super Admin only; updates the session's active branch and audits the switch |
| `GET /api/audit-logs` | `super_admin`, `branch_manager` | Read-only, active-branch audit history. Query: `limit` (1–200, default 50), `action`, `entityType` |

### Session and security model

- **Opaque server sessions:** login generates 256 bits of random data. Only its SHA-256 hash is stored in `Session.tokenHash`; the raw token lives only in the browser cookie.
- **Cookie:** `heal_session`, `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` when `COOKIE_SECURE=true`. `rememberMe: true` gives a 7-day persistent cookie; otherwise the cookie ends with the browser session and the server expiry is 12 hours.
- **Session checks:** revoked, expired, inactive-staff or branch-revoked sessions are treated as signed out and the stale cookie is cleared. `lastSeenAt` is refreshed at most once every 5 minutes.
- **Password safety:** bcrypt comparison runs even for unknown employee codes (dummy hash) to reduce timing leaks. Login failures return the same generic 401 message. Password/PIN hashes are never returned by the API.
- **Origin protection:** state-changing requests with a browser `Origin` header are accepted only from `CLIENT_ORIGIN` or the API's own origin, adding CSRF protection on top of `SameSite=Lax`.
- **RBAC:** `server/src/config/roles.ts` mirrors the client role matrix. `requireRole(...)` and `requireCapability('canViewAuditLogs' | 'canViewBilling' | ...)` guard future business routes. A test asserts the server matrix stays in sync with `client/src/lib/rbac.ts`.
- **Branch scope:** the active branch is stored on the session. Only a role with `branchScope: all_branches`, `canSwitchBranch`, and the account's `allBranchesAccess` flag can switch branches. Other roles are fixed to their default branch. Future branch-owned queries should use `activeBranchFilter(req.auth)` and `assertBranchAccess(...)`.
- **Audit:** `AuditLog` is append-only by application design — `server/src/lib/audit.ts` exposes only `writeAuditLog` and there are no write API routes for audit rows. Login success/failure, logout and branch switch are recorded in the same transaction as the session change where applicable. `actorRole` is nullable only for unauthenticated failures with an unknown employee code.

### Audit actions in Phase 2

`LOGIN_SUCCESS`, `LOGIN_FAILED` (with metadata reason such as `UNKNOWN_EMPLOYEE`, `INVALID_PASSWORD`, `ACCOUNT_INACTIVE`, `BRANCH_FORBIDDEN`), `LOGOUT`, `BRANCH_SWITCH`.

## Database and seed

- Schema: `server/prisma/schema.prisma` (52 models, 45 enums).
- Migrations: `server/prisma/migrations/`.
- Seed: `server/prisma/seed.ts` reuses `client/src/data/seedData.ts` so visible IDs and today-relative dates match the browser demo. It bcrypt-hashes the shared demo password using `DEMO_STAFF_PASSWORD` and `BCRYPT_COST`.
- `npm run db:seed` refuses to run when data already exists (exit code 1); `npm run db:reset` wipes all application tables (keeping `_prisma_migrations`) and reseeds.
- Phase 1 schema rules: every branch-owned record has `branchId`, money uses `Decimal(10, 2)`, fixed statuses use PostgreSQL enums, visible IDs are unique, and all tables have `createdAt`/`updatedAt`. Patient supports soft delete through `deletedAt`/`deletedBy`/`deletionReason`.
- Phase 2 migration (`20261216030704_phase2_auth_audit`): removed `ClinicSettings.webhooksUrl` and `apiKeyHint`, added `Queued`/`Failed` to `MessageStatus`, and made `AuditLog.actorRole` nullable for unknown-employee login failures.

## Tests

```bash
npm test
```

`server/test/auth.test.ts` runs against the configured PostgreSQL database and covers health, role-policy parity, input validation, malformed JSON, wrong password/unknown/inactive staff, session hashing and cookie attributes, remembered vs browser-session expiry, expired/bogus/missing sessions, logout revocation, audit-log permissions, branch-manager scope and switch denial, super-admin branch switching and active-branch audit filtering, origin checks, and read-only audit routes. The suite cleans up its test branch/sessions/audit rows; run `npm run db:reset` afterwards if you want a pristine demo dataset.

## Build

```bash
npm run build --prefix client
npm run build --prefix server
```
