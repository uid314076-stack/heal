import { Router, type Request } from 'express';
import type { Prisma } from '@prisma/client';
import { validationError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
  requireCapability,
} from '../middleware/auth.js';

export const auditLogsRouter = Router();

function queryString(
  value: unknown,
  field: string,
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw validationError({ [field]: `${field} must be a single string.` });
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Read-only audit history for the session's active branch. Only roles with
 * canViewAuditLogs (super_admin, branch_manager) reach this router. There are
 * intentionally no create/update/delete endpoints for audit rows.
 */
auditLogsRouter.get(
  '/',
  authenticate,
  requireAuth,
  requireCapability('canViewAuditLogs'),
  async (req: Request, res) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;

    const limitRaw = queryString(req.query.limit, 'limit');
    let limit = 50;
    if (limitRaw !== undefined) {
      const parsed = Number(limitRaw);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 200) {
        throw validationError({
          limit: 'Limit must be an integer from 1 to 200.',
        });
      }
      limit = parsed;
    }

    const action = queryString(req.query.action, 'action');
    const entityType = queryString(req.query.entityType, 'entityType');

    const where: Prisma.AuditLogWhereInput = { branchId };
    if (action) where.action = action;
    if (entityType) where.entityType = entityType;

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
      take: limit,
    });

    res.status(200).json({ logs, branchId, limit });
  },
);
