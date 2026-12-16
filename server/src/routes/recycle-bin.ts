import { Router, type Request, type Response } from 'express';
import { writeAuditLog, requestAuditContext } from '../lib/audit.js';
import { parseLimit } from '../lib/validation.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { AppError } from '../lib/errors.js';
import { serializePatient } from '../services/serialize.js';

export const recycleBinRouter = Router();

const RECYCLE_ROLES = ['super_admin', 'branch_manager', 'receptionist'] as const;

/**
 * GET /api/recycle-bin - list soft-deleted patients for the branch.
 */
recycleBinRouter.get(
  '/',
  authenticate,
  requireAuth,
  requireRole(...RECYCLE_ROLES),
  async (_req: Request, res: Response) => {
    const auth = _req.auth!;
    const branchId = auth.session.activeBranchId;
    const limit = parseLimit(_req.query.limit, 50, 200);

    const deleted = await prisma.patient.findMany({
      where: {
        homeBranchId: branchId,
        deletedAt: { not: null },
      },
      include: {
        allergies: true,
        comorbidities: true,
        medicines: true,
        documents: true,
      },
      orderBy: { deletedAt: 'desc' },
      take: limit,
    });

    res.status(200).json({
      patients: deleted.map(serializePatient),
      branchId,
      count: deleted.length,
    });
  },
);

/**
 * POST /api/recycle-bin/:id/restore - restore a soft-deleted patient.
 */
recycleBinRouter.post(
  '/:id/restore',
  authenticate,
  requireAuth,
  requireRole(...RECYCLE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = req.params.id;
    const patientId = typeof id === 'string' ? id : id?.[0] ?? '';

    const patient = await prisma.patient.findFirst({
      where: { id: patientId, homeBranchId: branchId, deletedAt: { not: null } },
    });
    if (!patient) {
      throw new AppError(404, 'DELETED_PATIENT_NOT_FOUND', 'Deleted patient not found in this branch recycle bin.');
    }

    const restored = await prisma.patient.update({
      where: { id: patientId },
      data: {
        deletedAt: null,
        deletedBy: null,
        deletionReason: null,
      },
      include: {
        allergies: true,
        comorbidities: true,
        medicines: true,
        documents: true,
      },
    });

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'RESTORE_PATIENT',
        entityType: 'patient',
        entityId: patientId,
        branchId,
        summary: `Patient '${patient.fullName}' (${patient.pid}) restored from recycle bin`,
        metadata: { ...requestAuditContext(req), pid: patient.pid },
      },
    );

    res.status(200).json({ patient: serializePatient(restored) });
  },
);
