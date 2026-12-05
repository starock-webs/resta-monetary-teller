# Resta Monetary Teller

Multi-feed currency converter, global remittance desk, intercontinental
settlement rails, and paper-trading terminal.

React 19 + Vite + Tailwind front end, Express 4 API, PostgreSQL via Drizzle ORM.

- Live: https://resta-monetary-teller.onrender.com
- Health: https://resta-monetary-teller.onrender.com/api/health

## Run locally

Prerequisites: **Node.js >= 20**.

```bash
npm install
cp .env.example .env      # fill in DATABASE_URL (or SQL_* vars)
npm run db:push           # create tables (first run only)
npm run dev               # http://localhost:3000
```

> `npm install` works because `.npmrc` sets `legacy-peer-deps=true`. Do not
> remove it — plain install fails with `ERESOLVE` (vite 8 vs esbuild 0.25).

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Dev server (Express + Vite middleware) |
| `npm run build` | Production build into `dist/` |
| `npm start` | Production server |
| `npm run lint` | TypeScript type check |
| `npm run db:push` | Push schema from `src/db/schema.ts` |

## Deploy to Render

`render.yaml` defines the web service:

- Build: `npm install && npm run build`
- Start: `npm start`
- Health check: `/api/health`

Environment variables:

- `NODE_ENV=production`
- `DATABASE_URL` — Render Postgres **Internal** Database URL
- `APP_URL` — public URL of the service
- `FIREBASE_SERVICE_ACCOUNT_JSON` — only for Google sign-in

After the first deploy, open the service Shell and run `npm run db:push`, then
check `/api/health/db`.

## Documentation

- [`AGENTS.md`](AGENTS.md) — architecture, conventions, deployment, gotchas
  (auto-loaded by OpenCode, so project context follows you between machines)
- [`docs/HANDOVER.md`](docs/HANDOVER.md) — current status, open issues, exact
  next steps, troubleshooting
