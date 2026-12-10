import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { getAuthSession, getDb } from './db.ts';
import { authRouter } from './routes/auth.ts';
import { billingRouter } from './routes/billing.ts';
import { deliveryRouter } from './routes/delivery.ts';
import { directoryRouter } from './routes/directory.ts';
import { rulesRouter } from './routes/rules.ts';
import { surveysRouter } from './routes/surveys.ts';
import { templatesRouter } from './routes/templates.ts';
import { tenantsRouter } from './routes/tenants.ts';
import { extractSessionIdFromHeaders, isPublicApiRoute } from './services/ssoService.ts';

export function createApp() {
  getDb();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    const apiPath = `/api${req.path}`;
    if (isPublicApiRoute(req.method, apiPath)) {
      next();
      return;
    }
    const db = getDb();
    const sessionId = extractSessionIdFromHeaders({
      cookieHeader: req.get('cookie'),
      authHeader: req.get('authorization'),
    });
    const session = sessionId ? getAuthSession(db, sessionId) : null;
    if (!session) {
      res.status(401).json({
        error: 'Microsoft 365 SSO session required. Please sign in with Microsoft 365.',
        code: 'UNAUTHENTICATED',
      });
      return;
    }
    res.locals.session = session;
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'ZedTwo Email Signatures Studio',
      regions: [
        { name: 'US East (Virginia)', status: 'Operational', latencyMs: 18 },
        { name: 'North Europe (Dublin)', status: 'Operational', latencyMs: 31 },
        { name: 'UAE North (Dubai)', status: 'Operational', latencyMs: 24 },
        { name: 'Australia East (Sydney)', status: 'Operational', latencyMs: 42 },
      ],
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', authRouter);
  app.use('/api', billingRouter);
  app.use('/api', tenantsRouter);
  app.use('/api', rulesRouter);
  app.use('/api', templatesRouter);
  app.use('/api', directoryRouter);
  app.use(surveysRouter);
  app.use(deliveryRouter);

  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/^(?!\/(api|survey|t|outlook-addin)\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isDirectRun) {
  const port = Number(process.env.PORT || 3488);
  const app = createApp();
  app.listen(port, (err?: Error) => {
    if (err) {
      console.error('Failed to start server:', err);
      process.exit(1);
    }
    console.log(`ZedTwo Email Signatures Studio backend running at http://localhost:${port}`);
  });
}
