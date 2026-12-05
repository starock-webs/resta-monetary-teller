import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { buildAggregatedSnapshot, getMarketHistory } from './src/server/marketService.ts';
import { authRouter } from './src/server/routes/authRoutes.ts';
import { accountRouter } from './src/server/routes/accountRoutes.ts';
import { rmtRouter } from './src/server/routes/rmtRoutes.ts';
import { adminRouter } from './src/server/routes/adminRoutes.ts';
import { pool } from './src/db/index.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

// Lightweight health check (does not depend on external market feeds)
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

// Database diagnostic: tells you whether DB is reachable and whether tables exist.
// Safe to remove after setup is verified.
app.get('/api/health/db', async (_req, res) => {
  try {
    const result = await pool.query("select to_regclass('public.users') as users_table");
    res.json({ db: 'ok', usersTable: result.rows[0]?.users_table ?? null });
  } catch (err: any) {
    res.status(503).json({
      db: 'error',
      code: err?.code ?? null,
      message: err?.message ?? 'Database connection failed',
    });
  }
});

// Public Market Data Endpoints (Guest + Authenticated)
app.get('/api/market/snapshot', async (req, res) => {
  try {
    const force = req.query.force === '1' || req.query.force === 'true';
    const snapshot = await buildAggregatedSnapshot(force);
    const allError = snapshot.feeds.every((f) => f.status === 'error');
    if (allError && Object.keys(snapshot.ratesPerUsd).length <= 1) {
      res.status(503).json({ error: 'All market feeds unavailable', feeds: snapshot.feeds });
      return;
    }
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Market feed error' });
  }
});

app.get('/api/market/history', async (req, res) => {
  const base = String(req.query.base || 'USD').toUpperCase();
  const quote = String(req.query.quote || 'EUR').toUpperCase();
  const days = Math.min(30, Math.max(1, Number(req.query.days || 30)));
  try {
    const payload = await getMarketHistory(base, quote, days);
    res.json(payload);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'History fetch failed' });
  }
});

// Multi-User Auth, User Account, RMT Desks, and Admin Console APIs
app.use('/api/auth', authRouter);
app.use('/api/me', accountRouter);
app.use('/api/rmt', rmtRouter);
app.use('/api/admin', adminRouter);

async function startServer() {
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    // Express 4 catch-all (Express 5-style '/{*splat}' does not match in Express 4)
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Resta Monetary Teller server listening on http://localhost:${PORT}`);
  });
}

startServer();

