import './lib/env.js';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError } from './lib/errors.js';
import { prisma } from './lib/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { appointmentsRouter } from './routes/appointments.js';
import { auditLogsRouter } from './routes/audit-logs.js';
import { authRouter } from './routes/auth.js';
import { billingRouter } from './routes/billing.js';
import { bootstrapRouter, configRouter } from './routes/bootstrap.js';
import { csvIoRouter } from './routes/csv-io.js';
import { dashboardRouter } from './routes/dashboard.js';
import { emrRouter } from './routes/emr.js';
import { followUpsRouter } from './routes/follow-ups.js';
import { laboratoryRouter } from './routes/laboratory.js';
import { messageTemplatesRouter } from './routes/message-templates.js';
import { mePreferencesRouter, queueRouter } from './routes/queue.js';
import { nursingRouter } from './routes/nursing.js';
import { pharmacyRouter } from './routes/pharmacy.js';
import { recycleBinRouter } from './routes/recycle-bin.js';
import { registrationRouter } from './routes/registration.js';
import { reportsRouter } from './routes/reports.js';
import { settingsRouter } from './routes/settings.js';
import usersStaffRouter from './routes/users-staff.js';
import departmentsRouter from './routes/departments.js';

// Respect X-Forwarded-* only when the deployment explicitly enables it.
export function resolveTrustProxy(raw: string | undefined): boolean | number | string {
  if (!raw || raw === 'false' || raw === '0') return false;
  if (raw === 'true') return 1;
  const asNumber = Number(raw);
  return Number.isInteger(asNumber) ? asNumber : raw;
}

/**
 * Cookies are sent automatically by browsers, so state-changing requests are
 * accepted only from the configured client origin or the API's own origin.
 * Requests without an Origin header (server-to-server, curl, tests) pass.
 */
function originAllowed(
  req: Request,
  configuredClientOrigin: string | undefined,
): boolean {
  const origin = req.get('origin');
  if (!origin) return true;
  if (configuredClientOrigin && origin === configuredClientOrigin) return true;
  const host = req.get('host');
  if (Boolean(host) && origin === `${req.protocol}://${host}`) return true;
  if (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?$/.test(origin)) {
    return true;
  }
  return false;
}

export function createApp() {
  const app = express();
  const clientOrigin = process.env.CLIENT_ORIGIN?.trim() || undefined;

  app.set('trust proxy', resolveTrustProxy(process.env.TRUST_PROXY));
  app.use(helmet());

  // Same-origin is the default. Cross-origin browser access is allowed only for
  // the single configured CLIENT_ORIGIN, and cookies are accepted for it.
  if (clientOrigin) {
    app.use(cors({ origin: clientOrigin, credentials: true }));
  } else if (process.env.NODE_ENV !== 'production') {
    app.use(cors({ origin: true, credentials: true }));
  }

  // Reject cross-origin writes before parsing their bodies.
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }
    if (!originAllowed(req, clientOrigin)) {
      next(
        new AppError(
          403,
          'ORIGIN_NOT_ALLOWED',
          'Request origin is not allowed.',
        ),
      );
      return;
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      await prisma.$runCommandRaw({ ping: 1 });
      res.status(200).json({ ok: true, db: 'up' });
    } catch {
      res.status(503).json({ ok: true, db: 'down' });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/audit-logs', auditLogsRouter);
  app.use('/api/billing', billingRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/settings', settingsRouter);
  app.use('/api/users-staff', usersStaffRouter);
  app.use('/api/departments', departmentsRouter);
  app.use('/api/message-templates', messageTemplatesRouter);
  app.use('/api/recycle-bin', recycleBinRouter);
  app.use('/api/csv', csvIoRouter);
  app.use('/api/nursing', nursingRouter);
  app.use('/api/laboratory', laboratoryRouter);
  app.use('/api/pharmacy', pharmacyRouter);
  app.use('/api/follow-ups', followUpsRouter);
  app.use('/api/config', configRouter);
  app.use('/api/bootstrap', bootstrapRouter);
  app.use('/api', registrationRouter);
  app.use('/api/appointments', appointmentsRouter);
  app.use('/api/queue', queueRouter);
  app.use('/api/me/preferences', mePreferencesRouter);
  app.use('/api/visits', emrRouter);

  // ---------------------------------------------------------------------------
  // Single-origin build serving (production)
  // ---------------------------------------------------------------------------
  // In production the Express server serves the Vite-built client from
  // client/dist so the API and UI share one origin. Client-side routes fall
  // back to index.html so React Router can handle them.
  if (process.env.NODE_ENV === 'production') {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = join(__filename, '..', '..');
    const clientDist = join(__dirname, '..', 'client', 'dist');

    app.use(express.static(clientDist, { index: false }));

    app.get('/*splat', (_req: Request, res: Response) => {
      const indexHtml = join(clientDist, 'index.html');
      if (existsSync(indexHtml)) {
        res.status(200).sendFile(indexHtml);
      } else {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Client build not found.' } });
      }
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
