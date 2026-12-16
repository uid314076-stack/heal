import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requestAuditContext, writeAuditLog } from '../lib/audit.js';
import { parseBody, parseLimit } from '../lib/validation.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { serializeLabOrder } from '../services/serialize.js';

export const laboratoryRouter = Router();

const LAB_ROLES = ['super_admin', 'branch_manager', 'lab_tech', 'doctor', 'nurse', 'receptionist'] as const;
const PUBLISH_ROLES = ['super_admin', 'branch_manager', 'lab_tech'] as const;

/**
 * Laboratory worklist: pending / sample-collected orders for the branch.
 */
laboratoryRouter.get(
  '/worklist',
  authenticate,
  requireAuth,
  requireRole(...LAB_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const statusRaw = req.query.status;
    const limit = parseLimit(req.query.limit, 20, 100);
    const pageRaw = req.query.page;
    const page = pageRaw && typeof pageRaw === 'string' ? Math.max(1, parseInt(pageRaw, 10)) : 1;
    const skip = (page - 1) * limit;

    const statusFilter = statusRaw && typeof statusRaw === 'string' ? statusRaw.split(',') : undefined;
    const validStatuses = ['pending', 'sample_collected', 'completed', 'cancelled'];
    const whereStatus = statusFilter
      ? statusFilter.filter((s) => validStatuses.includes(s))
      : undefined;

    const where: Prisma.LabOrderWhereInput = {
      branchId,
      ...(whereStatus && whereStatus.length > 0 ? { status: { in: whereStatus as any[] } } : {}),
    };

    const [orders, total] = await Promise.all([
      prisma.labOrder.findMany({
        where,
        include: { patient: true, visit: true, doctor: true, service: true, completedByStaff: true },
        orderBy: { orderedAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.labOrder.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      labOrders: orders.map(serializeLabOrder),
      page,
      limit,
      total,
      totalPages,
    });
  },
);

/**
 * Publish a lab result. Marks the order completed and advances the queue token.
 */
const publishResultSchema = z.object({
  resultSummary: z.string().trim().min(1).max(2000),
  abnormalFlag: z.boolean().default(false),
});

laboratoryRouter.post(
  '/:id/result',
  authenticate,
  requireAuth,
  requireRole(...PUBLISH_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = req.params.id;
    const labOrderId = typeof id === 'string' ? id : id?.[0] ?? '';
    const body = parseBody(publishResultSchema, req.body);
    const now = new Date();

    const order = await prisma.$transaction(async (tx) => {
      const existing = await tx.labOrder.findFirst({
        where: { id: labOrderId, branchId },
        include: { visit: true },
      });
      if (!existing) {
        throw new AppError(404, 'LAB_ORDER_NOT_FOUND', 'Laboratory order not found in this branch.');
      }
      if (existing.status === 'completed') {
        throw new AppError(409, 'LAB_ORDER_COMPLETED', 'Lab order already has a published result.');
      }

      const updated = await tx.labOrder.update({
        where: { id: labOrderId },
        data: {
          status: 'completed',
          resultSummary: body.resultSummary,
          abnormalFlag: body.abnormalFlag,
          completedBy: auth.staff.fullName,
          completedById: auth.staff.id,
          completedAt: now,
        },
      });

      // Route the queue token to the next station.
      const token = await tx.queueToken.findFirst({
        where: { visitId: existing.visitId },
      });
      if (token && token.status !== 'completed') {
        const last = await tx.tokenStageEvent.findFirst({
          where: { tokenId: token.id },
          orderBy: { enteredAt: 'desc' },
        });
        if (last && !last.exitedAt) {
          await tx.tokenStageEvent.update({
            where: { id: last.id },
            data: { exitedAt: now },
          });
        }
        const hasPendingPharmacy = await tx.pharmacyOrder.findFirst({
          where: { visitId: existing.visitId, status: 'pending' },
        });
        const nextLocation = hasPendingPharmacy ? 'pharmacy' : 'billing';
        await tx.queueToken.update({
          where: { id: token.id },
          data: { currentLocation: nextLocation, status: 'waiting' },
        });
        await tx.tokenStageEvent.create({
          data: { tokenId: token.id, location: nextLocation, enteredAt: now },
        });
      }

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'PUBLISH_LAB_RESULT',
          entityType: 'labOrder',
          entityId: labOrderId,
          branchId,
          summary: `Lab result published for ${existing.testName} (${existing.visitId})`,
          metadata: {
            ...requestAuditContext(req),
            testName: existing.testName,
            resultSummary: body.resultSummary,
            abnormalFlag: body.abnormalFlag,
            visitId: existing.visitId,
          },
        },
        tx,
      );

      return updated;
    });

    res.status(200).json({ labOrder: serializeLabOrder(order) });
  },
);
