# Handover notes

Snapshot of where the project stands, for continuing on another device or with a
new assistant session. Keep secrets out of this file.

## Repo / hosting

- GitHub: https://github.com/starock-webs/resta-monetary-teller (branch `main`)
- Live: https://resta-monetary-teller.onrender.com
- Host: Render, Blueprint from `render.yaml`
  - Build: `npm install && npm run build`
  - Start: `npm start`
  - Health check: `/api/health`
- Database: Render PostgreSQL (free tier)

## What was fixed for hosting

1. `PORT` is dynamic (`Number(process.env.PORT) || 3000`), bind on `0.0.0.0`.
2. `start` uses `tsx server.ts`; `tsx` moved to `dependencies`; `engines.node >= 20`.
3. `.npmrc` with `legacy-peer-deps=true` — without it `npm install` fails with
   `ERESOLVE` (vite 8 wants esbuild 0.27/0.28, root pins 0.25).
4. Added `/api/health` (no external calls) and pointed the Render health check at it.
5. Fixed production SPA fallback: Express 4 needs `app.get('*', ...)`, not
   `'/{*splat}'`.
6. Added `DATABASE_URL` (preferred) + `SQL_SSL`, keeping discrete `SQL_*` fallback.
7. Added `/api/health/db` diagnostic and Firebase service-account support.
8. Added `npm run db:push` for schema creation.

## Verified before handover

- `npm run lint` — pass
- `npm run build` — pass (`dist/index.html` + assets)
- Production server locally: `/`, a deep client route, `/api/health`,
  `/api/market/snapshot` all 200
- `GET https://resta-monetary-teller.onrender.com/api/health` — 200

## Known issue at handover

Login and Create Account returned **500** on the live site:

- `/api/auth/bootstrap-status` → 500 `{"error":"Unable to check platform status."}`
- `/api/auth/login` → 500 `{"error":"Sign-in failed. Please try again."}`

Server is healthy, so the cause is the database layer: either the DB vars are not
set on Render, the DB is unreachable, or the tables do not exist yet.

## Exact next steps

1. Render → Postgres → copy **Internal Database URL**
   (`postgres://...@dpg-xxxx-a/dbname`, not the `*.oregon-postgres.render.com` host).
2. Render → web service → Environment:
   - `DATABASE_URL` = that internal URL
   - `APP_URL` = `https://resta-monetary-teller.onrender.com`
   - `NODE_ENV` = `production`
   - (Optional) remove now-unused `SQL_*` vars; `DATABASE_URL` wins if both exist.
3. Deploy latest commit (push or Manual Deploy → Deploy latest commit).
4. Web service → Shell → `npm run db:push` (creates all tables).
5. Open `https://resta-monetary-teller.onrender.com/api/health/db`; expect
   `{"db":"ok","usersTable":"users"}`.
6. Create an account, then log in.

## Troubleshooting `/api/health/db`

| Response | Meaning / fix |
| --- | --- |
| `password authentication failed` | Wrong user/password in `DATABASE_URL` |
| `ENOTFOUND` / `ECONNREFUSED` | Wrong host; use the **Internal** URL |
| `self-signed certificate in certificate chain` | Use Internal URL, or external URL + `SQL_SSL=true` |
| `relation "users" does not exist` / `usersTable: null` | Run `npm run db:push` |
| 503 with no body after redeploy | New commit not deployed yet; wait for build |

## Google sign-in

Password auth only needs the DB. Google sign-in additionally needs:

- `FIREBASE_SERVICE_ACCOUNT_JSON` (service-account key JSON on one line) on Render
- Render domain added to Firebase Console → Authentication → Settings →
  Authorized domains
- `firebase-applet-config.json` kept in sync with the Firebase project

## Continuing on another device

```bash
git clone https://github.com/starock-webs/resta-monetary-teller.git
cd resta-monetary-teller
npm install            # .npmrc handles peer deps
cp .env.example .env   # add DATABASE_URL for local dev
npm run dev
```

Open the repo in OpenCode; `AGENTS.md` is loaded automatically and carries the
project context. Render secrets are only in the Render dashboard, not in git.
