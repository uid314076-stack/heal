import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requestAuditContext, writeAuditLog } from '../lib/audit.js';
import { dateFromIso, todayIso } from '../lib/defaults.js';
import { AppError, validationError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  QUEUE_LOCATIONS,
  TRIAGE_LEVELS,
  optionalText,
  parseBody,
  parseDateQuery,
  routeParam,
  triageRank,
} from '../lib/validation.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import {
  serializeQueueToken,
  serializeStaff,
  serializeVisit,
} from '../services/serialize.js';

export const queueRouter = Router();

const QUEUE_ROLES = [
  'super_admin',
  'branch_manager',
  'doctor',
  'nurse',
  'receptionist',
  'cashier',
  'lab_tech',
  'pharmacist',
] as const;

const tokenInclude = {
  notes: { orderBy: { createdAt: 'asc' as const } },
  stageEvents: { orderBy: { enteredAt: 'asc' as const } },
  visit: true,
};

const queueActionSchema = z.object({
  action: z.enum([
    'call',
    'call_next',
    'mark_arrived',
    'hold',
    'resume',
    'hold_resume',
    'transfer',
    'update_status',
    'complete',
    'no_show',
    'cancel',
    'prioritize',
    'add_note',
  ]),
  reason: z.string().trim().max(500).optional().nullable(),
  targetLocation: z.enum(QUEUE_LOCATIONS).optional().nullable(),
  targetDeptId: z.string().min(1).optional().nullable(),
  targetDoctorId: z.string().min(1).optional().nullable(),
  triage: z.enum(TRIAGE_LEVELS).optional().nullable(),
  note: z.string().trim().max(1000).optional().nullable(),
});

const TERMINAL_TOKEN_STATUSES = ['completed', 'cancelled', 'no_show'] as const;

queueRouter.use(authenticate, requireAuth, requireRole(...QUEUE_ROLES));

queueRouter.get('/', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const date = parseDateQuery(req.query.date, 'date') ?? todayIso();
  const tokens = await prisma.queueToken.findMany({
    where: { branchId, queueDate: dateFromIso(date) },
    include: {
      notes: { orderBy: { createdAt: 'asc' } },
      stageEvents: { orderBy: { enteredAt: 'asc' } },
    },
    orderBy: [{ priorityRank: 'asc' }, { issuedAt: 'asc' }],
  });
  res.status(200).json({ date, tokens: tokens.map(serializeQueueToken) });
});

queueRouter.post('/:tokenId/actions', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const tokenId = routeParam(req, 'tokenId');
  const body = parseBody(queueActionSchema, req.body ?? {});
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const token = await tx.queueToken.findFirst({
      where: { id: tokenId, branchId },
      include: tokenInclude,
    });
    if (!token) {
      throw new AppError(404, 'TOKEN_NOT_FOUND', 'Queue token not found.');
    }
    if (
      (TERMINAL_TOKEN_STATUSES as readonly string[]).includes(token.status)
    ) {
      throw new AppError(
        409,
        'TOKEN_TERMINAL',
        `Token ${token.tokenNumber} is already ${token.status} and cannot be changed.`,
      );
    }

    let actionLabel = body.action;
    const tokenPatch: Prisma.QueueTokenUpdateInput = {};
    let visitPatch: Prisma.VisitUncheckedUpdateInput | null = null;
    const notesToCreate: string[] = [];

    const closeLastStage = () => {
      const last = token.stageEvents[token.stageEvents.length - 1];
      if (last && !last.exitedAt) {
        return tx.tokenStageEvent.update({
          where: { id: last.id },
          data: { exitedAt: now, handledBy: auth.staff.fullName },
        });
      }
      return Promise.resolve(null);
    };

    switch (body.action) {
      case 'call':
      case 'call_next': {
        tokenPatch.status = 'called';
        break;
      }
      case 'mark_arrived': {
        tokenPatch.status = 'in_progress';
        break;
      }
      case 'hold_resume': {
        const isHeld = token.status === 'on_hold';
        tokenPatch.status = isHeld ? 'waiting' : 'on_hold';
        tokenPatch.holdReason = isHeld
          ? null
          : optionalText(body.reason) ?? 'On hold';
        break;
      }
      case 'hold': {
        tokenPatch.status = 'on_hold';
        tokenPatch.holdReason =
          optionalText(body.reason) ?? token.holdReason ?? 'On hold';
        break;
      }
      case 'resume': {
        tokenPatch.status = 'waiting';
        tokenPatch.holdReason = null;
        break;
      }
      case 'no_show': {
        const reason = optionalText(body.reason) ?? 'no_show';
        tokenPatch.status = 'no_show';
        tokenPatch.cancelReason = reason;
        visitPatch = { status: 'no_show' };
        break;
      }
      case 'cancel': {
        const reason = optionalText(body.reason) ?? 'cancel';
        tokenPatch.status = 'cancelled';
        tokenPatch.cancelReason = reason;
        visitPatch = { status: 'cancelled' };
        break;
      }
      case 'prioritize': {
        const level = body.triage ?? 'urgent';
        tokenPatch.priorityRank = triageRank(level);
        visitPatch = { triage: level };
        const reason = optionalText(body.reason);
        if (reason) notesToCreate.push(`Prioritized (${level}): ${reason}`);
        break;
      }
      case 'transfer': {
        const targetLocation = body.targetLocation ?? token.currentLocation;
        let departmentId: string | undefined;
        if (body.targetDeptId) {
          const dept = await tx.department.findFirst({
            where: { id: body.targetDeptId, branchId },
          });
          if (!dept) {
            throw new AppError(404, 'DEPARTMENT_NOT_FOUND', 'Target department not found.');
          }
          departmentId = dept.id;
        }
        let doctorId: string | undefined;
        if (body.targetDoctorId) {
          const doctor = await tx.staffUser.findFirst({
            where: {
              id: body.targetDoctorId,
              role: 'doctor',
              active: true,
              OR: [{ defaultBranchId: branchId }, { allBranchesAccess: true }],
            },
          });
          if (!doctor) {
            throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Target doctor not found.');
          }
          doctorId = doctor.id;
        }
        if (departmentId || doctorId) {
          visitPatch = {
            ...(departmentId ? { departmentId } : {}),
            ...(doctorId ? { doctorId } : {}),
          };
        }
        await closeLastStage();
        tokenPatch.currentLocation = targetLocation;
        tokenPatch.status = 'waiting';
        await tx.tokenStageEvent.create({
          data: { tokenId: token.id, location: targetLocation, enteredAt: now },
        });
        const reason = optionalText(body.reason);
        if (reason) notesToCreate.push(`Transferred: ${reason}`);
        break;
      }
      case 'update_status':
      case 'complete': {
        const targetLocation =
          body.action === 'complete' ? 'completed' : body.targetLocation;
        if (!targetLocation) {
          throw validationError({
            targetLocation: 'targetLocation is required for update_status.',
          });
        }
        await closeLastStage();
        tokenPatch.currentLocation = targetLocation;
        tokenPatch.status =
          targetLocation === 'completed' ? 'completed' : 'in_progress';
        if (targetLocation !== 'completed') {
          await tx.tokenStageEvent.create({
            data: { tokenId: token.id, location: targetLocation, enteredAt: now },
          });
        }
        if (body.action === 'complete' && body.targetLocation) {
          actionLabel = 'complete';
        }
        break;
      }
      case 'add_note': {
        const note = optionalText(body.note);
        if (!note) {
          throw validationError({ note: 'Note text is required.' });
        }
        notesToCreate.push(note);
        actionLabel = 'add_note';
        break;
      }
      default:
        break;
    }

    // Explicit note/translations for aliases so audits stay meaningful.
    if (body.action === 'call') actionLabel = 'call_next';

    if (Object.keys(tokenPatch).length > 0) {
      await tx.queueToken.update({ where: { id: token.id }, data: tokenPatch });
    }
    if (visitPatch) {
      await tx.visit.update({ where: { id: token.visitId }, data: visitPatch });
    }
    for (const note of notesToCreate) {
      await tx.tokenNote.create({
        data: {
          tokenId: token.id,
          note,
          createdById: auth.staff.id,
        },
      });
    }

    const updated = await tx.queueToken.findUniqueOrThrow({
      where: { id: token.id },
      include: tokenInclude,
    });
    const updatedVisit = await tx.visit.findUniqueOrThrow({
      where: { id: token.visitId },
    });

    const actionMessages: Record<string, string> = {
      call_next: `Token ${token.tokenNumber} called`,
      mark_arrived: `Token ${token.tokenNumber} marked arrived`,
      hold_resume: `Token ${token.tokenNumber} hold/resume toggled`,
      hold: `Token ${token.tokenNumber} put on hold`,
      resume: `Token ${token.tokenNumber} resumed`,
      transfer: `Token ${token.tokenNumber} transferred to ${updated.currentLocation}`,
      update_status: `Token ${token.tokenNumber} moved to ${updated.currentLocation} (${updated.status})`,
      complete: `Token ${token.tokenNumber} completed`,
      no_show: `Token ${token.tokenNumber} marked no-show`,
      cancel: `Token ${token.tokenNumber} cancelled`,
      prioritize: `Token ${token.tokenNumber} prioritized (${body.triage ?? 'urgent'})`,
      add_note: `Note added to token ${token.tokenNumber}`,
    };

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: `QUEUE_${actionLabel.toUpperCase()}`,
        entityType: 'queueToken',
        entityId: token.id,
        branchId,
        summary: actionMessages[actionLabel] ?? `Queue action ${actionLabel} on ${token.tokenNumber}`,
        metadata: {
          ...requestAuditContext(req),
          tokenNumber: token.tokenNumber,
          visitId: token.visitId,
          queueAction: actionLabel,
          reason: optionalText(body.reason) ?? null,
          triage: body.triage ?? null,
          targetLocation: updated.currentLocation,
          status: updated.status,
        },
      },
      tx,
    );

    return { token: updated, visit: updatedVisit };
  });

  res.status(200).json({
    ok: true,
    token: serializeQueueToken(result.token),
    visit: serializeVisit(result.visit),
  });
});

// ---------------------------------------------------------------------------
// Per-user display preferences
// ---------------------------------------------------------------------------

export const mePreferencesRouter = Router();
mePreferencesRouter.use(authenticate, requireAuth);

const queuePrefsSchema = z.object({
  showPaymentColumn: z.boolean(),
  showPerAreaCollection: z.boolean(),
  colorIndicator: z.boolean(),
  visibleColumns: z.object({
    visitType: z.boolean(),
    location: z.boolean(),
    waitTime: z.boolean(),
    timeBreakdown: z.boolean(),
    totalTime: z.boolean(),
  }),
});

const nursingPrefsSchema = z.object({
  tempUnit: z.enum(['C', 'F']),
  showTriage: z.object({
    routine: z.boolean(),
    urgent: z.boolean(),
    emergency: z.boolean(),
    vip: z.boolean(),
  }),
  showFields: z.object({
    bp: z.boolean(),
    pulse: z.boolean(),
    temp: z.boolean(),
    spo2: z.boolean(),
    respRate: z.boolean(),
    bmi: z.boolean(),
    bloodSugar: z.boolean(),
    painScore: z.boolean(),
    gcs: z.boolean(),
    fallRisk: z.boolean(),
  }),
});

mePreferencesRouter.put('/queue', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const prefs = parseBody(queuePrefsSchema, req.body ?? {});
  const saved = await prisma.$transaction(async (tx) => {
    const row = await tx.userPreference.upsert({
      where: { staffId: auth.staff.id },
      create: {
        staffId: auth.staff.id,
        queuePrefs: prefs as Prisma.InputJsonValue,
      },
      update: { queuePrefs: prefs as Prisma.InputJsonValue },
    });
    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'UPDATE_QUEUE_PREFS',
        entityType: 'userPreference',
        entityId: auth.staff.id,
        branchId,
        summary: 'Updated queue display preferences',
        metadata: { ...requestAuditContext(req) },
      },
      tx,
    );
    return row;
  });
  res.status(200).json({ queuePrefs: saved.queuePrefs });
});

mePreferencesRouter.put('/nursing', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const prefs = parseBody(nursingPrefsSchema, req.body ?? {});
  const saved = await prisma.$transaction(async (tx) => {
    const row = await tx.userPreference.upsert({
      where: { staffId: auth.staff.id },
      create: {
        staffId: auth.staff.id,
        nursingPrefs: prefs as Prisma.InputJsonValue,
      },
      update: { nursingPrefs: prefs as Prisma.InputJsonValue },
    });
    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'UPDATE_NURSING_PREFS',
        entityType: 'userPreference',
        entityId: auth.staff.id,
        branchId,
        summary: 'Updated nursing display preferences',
        metadata: { ...requestAuditContext(req) },
      },
      tx,
    );
    return row;
  });
  res.status(200).json({ nursingPrefs: saved.nursingPrefs });
});

// Referenced so the staff serializer stays in the bundle contract check.
export function serializeQueueStaff(staff: Parameters<typeof serializeStaff>[0]) {
  return serializeStaff(staff);
}
