# Resta Monetary Teller — project guide

Read this before making changes. It is the shared memory for this repo so work can
continue on any machine.

## What this is

A full-stack currency/remittance/trading app:

- **Frontend:** React 19 + TypeScript + Vite + Tailwind 4, SPA served from `dist/`
- **Backend:** Express 4 + TypeScript, executed directly with `tsx` (no compile step)
- **DB:** PostgreSQL via Drizzle ORM (`drizzle-orm/node-postgres` + `pg`)
- **Auth:** email/password (bcrypt-style hashing in `src/server/security.ts`) plus
  optional Firebase Google sign-in
- **Market data:** aggregated public FX/crypto feeds (`src/server/marketService.ts`)

## Quick start

Prerequisites: **Node.js >= 20** and git.

```bash
npm install          # .npmrc sets legacy-peer-deps=true, required (see Gotchas)
cp .env.example .env # then fill in DATABASE_URL (or SQL_* vars)
npm run dev          # http://localhost:3000
```

Scripts:

| Script            | Purpose                                              |
| ----------------- | ---------------------------------------------------- |
| `npm run dev`     | Express + Vite middleware dev server on port 3000     |
| `npm run build`   | Vite production build into `dist/`                    |
| `npm start`       | Production server (`NODE_ENV=production`)             |
| `npm run lint`    | `tsc --noEmit` type check                             |
| `npm run db:push` | Create/update tables from `src/db/schema.ts`          |

Verify a change with `npm run lint && npm run build` before committing.

## Architecture

```text
server.ts                     Express entry point, API mounting, SPA serving
src/server/marketService.ts   Aggregated FX/crypto snapshot + history
src/server/security.ts        Password hashing / session helpers
src/server/seedUser.ts        Demo user seeding
src/server/routes/
  authRoutes.ts               /api/auth/*   register, login, logout, session, Google
  accountRoutes.ts            /api/me/*     profile, preferences
  rmtRoutes.ts                /api/rmt/*    remittance, settlement, trading
  adminRoutes.ts              /api/admin/*  admin console
src/db/index.ts               pg Pool + Drizzle client (DATABASE_URL or SQL_*)
src/db/schema.ts              All tables
src/db/drizzle.config.ts      drizzle-kit config for db:push
src/components/               Views (AuthGate, Converter, Remittance, Settlement,
                              TradingDesk, Account, Admin, charts, modals)
src/hooks/, src/lib/, src/utils/, src/types/, src/data/
```

Health endpoints: `/api/health` (liveness, no external calls) and
`/api/health/db` (DB connectivity + whether the `users` table exists).
`/api/health` is the Render health check; keep it dependency-free.

Tables: `users`, `user_sessions`, `user_preferences`, `trading_accounts`,
`trade_orders`, `beneficiaries`, `payment_methods`, `remittance_transfers`,
`settlement_receipts`, `audit_logs`.

## Environment variables

| Variable                        | Needed for                              |
| ------------------------------- | --------------------------------------- |
| `DATABASE_URL`                  | DB connection (preferred; takes priority) |
| `SQL_HOST`/`SQL_PORT`/`SQL_USER`/`SQL_PASSWORD`/`SQL_DB_NAME`/`SQL_SSL` | DB fallback when `DATABASE_URL` is unset |
| `SQL_ADMIN_*`                   | Optional override for `db:push` creds   |
| `PORT`                          | Server port (default 3000)              |
| `APP_URL`                       | Public app URL (CORS/callback)          |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Google sign-in on the server            |
| `NODE_ENV`                      | `production` serves `dist/`, else Vite middleware |

Never commit `.env*` (gitignored) or real credentials.

## Deployment (Render)

`render.yaml` blueprint, free web service + Render Postgres:

- Build: `npm install && npm run build`
- Start: `npm start`
- Health check: `/api/health`
- Env: `NODE_ENV=production`, `APP_URL`, `DATABASE_URL` (Render Postgres
  **Internal** Database URL), optionally `FIREBASE_SERVICE_ACCOUNT_JSON`

First-time setup:

1. Create the Render Postgres instance, copy its **Internal Database URL**.
2. Set `DATABASE_URL` and `APP_URL` on the web service, then deploy.
3. Open the service **Shell** and run `npm run db:push` once to create tables.
4. Check `/api/health/db` returns `{"db":"ok","usersTable":"users"}`.
5. Try Create Account, then Login.

Repo: https://github.com/starock-webs/resta-monetary-teller (branch `main`,
auto-deploy on push). Live app: https://resta-monetary-teller.onrender.com

## Gotchas

- **Do not remove `.npmrc`.** `legacy-peer-deps=true` is required: `vite@8`
  peer-wants `esbuild@^0.27|^0.28` while the root/drizzle-kit pin `esbuild@^0.25`,
  so plain `npm install` fails with `ERESOLVE` (this broke the first Render build).
- **Express 4, not 5.** The SPA catch-all must be `app.get('*', ...)`. Express 5
  syntax `'/{*splat}'` silently 404s client routes here.
- `dist/` is gitignored and built by Render. Run `npm run build` locally before
  testing production behavior.
- The server binds `0.0.0.0:$PORT`; never hardcode the port for hosting.
- `tsx` is a **runtime dependency** (used by `npm start`); keep it in
  `dependencies`, not `devDependencies`.
- Windows: Node/npm/git are often not on PATH in this environment. Use
  `C:\Program Files\nodejs\npm.cmd`, `C:\Program Files\nodejs\node.exe`,
  `C:\Program Files\Git\cmd\git.exe`, or prepend to `$env:Path`.
- Render free tier sleeps; first request after idle is slow. That is not a bug.

## Current status / open work

Update this section whenever state changes.

- [x] Render-ready: dynamic port, `tsx` start, `.npmrc`, health check, SPA routing
- [x] `DATABASE_URL` + SSL support, Firebase service-account support
- [x] Deployed; `/api/health` returns 200
- [ ] `DATABASE_URL` set to the Render Postgres **Internal** URL, then redeploy
- [ ] `npm run db:push` run once in Render Shell
- [ ] Verify `/api/health/db` and password registration/login end-to-end
- [ ] Google sign-in: `FIREBASE_SERVICE_ACCOUNT_JSON` + add Render domain to
      Firebase Auth → Authorized domains
- [ ] Full manual test of account/remittance/settlement/trading/admin flows

## Conventions

- Keep changes consistent with existing structure/naming; TypeScript strict.
- Verify with `npm run lint && npm run build`.
- Commit messages: short imperative summary; push to `main` triggers Render deploy.
- Do not delete unfamiliar files or `bun.lock`/`metadata.json` without asking.
