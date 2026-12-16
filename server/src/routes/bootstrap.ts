import { Router } from 'express';
import { authenticate, requireAuth } from '../middleware/auth.js';
import { buildBootstrap } from '../services/bootstrap.js';

/** Public runtime configuration for the client (never includes secrets). */
export const configRouter = Router();

configRouter.get('/', async (_req, res) => {
  const demoMode = process.env.DEMO_MODE === 'true';
  res.status(200).json({ demoMode });
});

export const bootstrapRouter = Router();

bootstrapRouter.get('/', authenticate, requireAuth, async (req, res) => {
  const auth = req.auth!;
  const payload = await buildBootstrap(auth.staff, auth.session.activeBranchId);
  res.status(200).json(payload);
});
