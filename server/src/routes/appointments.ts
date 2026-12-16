import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { requestAuditContext, writeAuditLog } from '../lib/audit.js';
import { dateFromIso, isIsoDate, todayIso } from '../lib/defaults.js';
import { AppError, validationError } from '../lib/errors.js';
import { allocateAptCode } from '../lib/ids.js';
import { prisma } from '../lib/prisma.js';
import {
  APPOINTMENT_VISIT_TYPE_INPUT,
  SLOT_BLOCK_TYPE_INPUT,
  isoDateSchema,
  keyOf,
  optionalText,
  parseBody,
  parseDateQuery,
  routeParam,
} from '../lib/validation.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import {
  serializeAppointment,
  serializeFollowUp,
  serializeSlotBlock,
} from '../services/serialize.js';

export const appointmentsRouter = Router();

const APPOINTMENT_ROLES = [
  'super_admin',
  'branch_manager',
  'receptionist',
  'doctor',
  'coordinator',
] as const;
const BLOCK_ROLES = ['super_admin', 'branch_manager', 'doctor'] as const;

const bookAppointmentSchema = z.object({
  branchId: z.string().optional(),
  patientId: z.string().min(1),
  departmentId: z.string().min(1),
  doctorId: z.string().min(1),
  slotDate: isoDateSchema,
  session: z.enum(['morning', 'evening']),
  slotTime: z
    .string()
    .trim()
    .regex(/^(0[1-9]|1[0-2]):[0-5]\d (AM|PM)$/, 'Slot time must look like 09:45 AM.'),
  visitType: z.enum([
    'New Visit',
    'Revisit',
    'Renewal',
    'Outpatient',
    'Follow-up',
    'Procedure',
  ]),
  notes: z.string().trim().max(500).optional().nullable(),
});

const patchAppointmentSchema = z.object({
  status: z.enum(['booked', 'checked_in', 'cancelled', 'no_show']),
  reason: z.string().trim().max(300).optional().nullable(),
});

const slotBlockSchema = z.object({
  branchId: z.string().optional(),
  doctorId: z.string().min(1),
  blockDate: isoDateSchema,
  slotTime: z
    .string()
    .trim()
    .max(20)
    .refine(
      (value) =>
        ['ALL_DAY', 'MORNING', 'EVENING'].includes(value) ||
        /^(0[1-9]|1[0-2]):[0-5]\d (AM|PM)$/.test(value),
      'Slot must be ALL_DAY, MORNING, EVENING or a time like 09:45 AM.',
    ),
  blockType: z.enum(['Blocked', 'Leave / Unavailable']),
  reason: z.string().trim().max(300).optional().default(''),
});

const dutySchema = z.object({
  status: z.enum(['Available', 'Break']).optional(),
});

async function branchDoctor(
  doctorId: string,
  branchId: string,
): Promise<{ id: string; fullName: string; role: string }> {
  const doctor = await prisma.staffUser.findFirst({
    where: {
      id: doctorId,
      role: 'doctor',
      active: true,
      OR: [{ defaultBranchId: branchId }, { allBranchesAccess: true }],
    },
    select: { id: true, fullName: true, role: true },
  });
  if (!doctor) {
    throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Doctor not available in this branch.');
  }
  return doctor;
}

appointmentsRouter.get(
  '/',
  authenticate,
  requireAuth,
  requireRole(...APPOINTMENT_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const date = parseDateQuery(req.query.date, 'date');
    const doctorIdRaw = req.query.doctorId;
    if (doctorIdRaw !== undefined && typeof doctorIdRaw !== 'string') {
      throw validationError({ doctorId: 'doctorId must be a single string.' });
    }
    const doctorId = doctorIdRaw?.trim() || undefined;
    const appointments = await prisma.appointment.findMany({
      where: {
        branchId,
        ...(date ? { slotDate: dateFromIso(date) } : {}),
        ...(doctorId ? { doctorId } : {}),
      },
      orderBy: [{ slotDate: 'asc' }, { slotTime: 'asc' }],
    });
    res.status(200).json({ appointments: appointments.map(serializeAppointment) });
  },
);

appointmentsRouter.post(
  '/',
  authenticate,
  requireAuth,
  requireRole(...APPOINTMENT_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(bookAppointmentSchema, req.body ?? {});
    if (body.branchId && body.branchId !== branchId) {
      throw new AppError(
        403,
        'BRANCH_FORBIDDEN',
        'You can only book appointments in your active branch.',
      );
    }
    const visitTypeKey = keyOf(APPOINTMENT_VISIT_TYPE_INPUT, body.visitType)!;
    const slotDate = dateFromIso(body.slotDate);

    const result = await prisma.$transaction(async (tx) => {
      const [patient, department, doctor, settings] = await Promise.all([
        tx.patient.findFirst({ where: { id: body.patientId, deletedAt: null } }),
        tx.department.findFirst({ where: { id: body.departmentId, branchId } }),
        tx.staffUser.findFirst({
          where: {
            id: body.doctorId,
            role: 'doctor',
            active: true,
            OR: [{ defaultBranchId: branchId }, { allBranchesAccess: true }],
          },
        }),
        tx.clinicSettings.findUnique({ where: { id: 'default' } }),
      ]);
      if (!patient) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found.');
      }
      const patientAccess = await tx.visit.count({
        where: { patientId: patient.id, branchId },
      });
      if (patient.homeBranchId !== branchId && patientAccess === 0) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found in this branch.');
      }
      if (!department) {
        throw new AppError(404, 'DEPARTMENT_NOT_FOUND', 'Department not found in this branch.');
      }
      if (!doctor) {
        throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Doctor not available in this branch.');
      }

      const activeStatuses = ['booked', 'checked_in'] as const;
      if (settings?.enforceOneApptPerDay !== false) {
        const sameDay = await tx.appointment.findFirst({
          where: {
            branchId,
            patientId: patient.id,
            slotDate,
            status: { in: [...activeStatuses] },
          },
        });
        if (sameDay) {
          const otherDoc = await tx.staffUser.findUnique({
            where: { id: sameDay.doctorId },
            select: { fullName: true },
          });
          throw new AppError(
            409,
            'APPOINTMENT_SAME_DAY',
            `Patient already has an active appointment on ${body.slotDate} with ${
              otherDoc?.fullName ?? 'another doctor'
            } (${sameDay.slotTime}).`,
          );
        }
      }

      const conflict = await tx.appointment.findFirst({
        where: {
          branchId,
          doctorId: body.doctorId,
          slotDate,
          slotTime: body.slotTime,
          status: { in: [...activeStatuses] },
        },
      });
      if (conflict) {
        throw new AppError(
          409,
          'SLOT_ALREADY_BOOKED',
          `Slot ${body.slotTime} is already booked.`,
        );
      }

      const blocked = await tx.doctorSlotBlock.findFirst({
        where: {
          branchId,
          doctorId: body.doctorId,
          blockDate: slotDate,
          slotTime: {
            in: [body.slotTime, 'ALL_DAY', body.session.toUpperCase()],
          },
        },
      });
      if (blocked) {
        const label =
          blocked.blockType === 'Leave_Unavailable'
            ? 'Leave / Unavailable'
            : 'Blocked';
        throw new AppError(
          409,
          'SLOT_BLOCKED',
          `Slot ${body.slotTime} is marked ${label}.`,
        );
      }

      const aptAlloc = await allocateAptCode(tx, branchId);
      const appointment = await tx.appointment.create({
        data: {
          aptCode: aptAlloc.formatted,
          branchId,
          patientId: patient.id,
          departmentId: department.id,
          doctorId: doctor.id,
          slotDate,
          session: body.session,
          slotTime: body.slotTime,
          visitType: visitTypeKey,
          status: 'booked',
          notes: optionalText(body.notes) ?? null,
          bookedById: auth.staff.id,
          bookedBy: auth.staff.fullName,
        },
      });

      const followUp = await tx.followUpTask.create({
        data: {
          branchId,
          patientId: patient.id,
          source: 'appointment',
          reasonDetails: `Appointment with ${doctor.fullName} at ${body.slotTime}`,
          dueDate: slotDate,
          priority: 'Medium',
          assignedTo: 'Reception',
          status: 'Scheduled',
        },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'BOOK_APPOINTMENT',
          entityType: 'appointment',
          entityId: appointment.id,
          branchId,
          summary: `${appointment.aptCode} booked for ${body.slotDate} ${body.slotTime}`,
          metadata: {
            ...requestAuditContext(req),
            patientId: patient.id,
            doctorId: doctor.id,
            slotDate: body.slotDate,
            slotTime: body.slotTime,
          },
        },
        tx,
      );

      return { appointment, followUp };
    });

    const apt = serializeAppointment(result.appointment);
    res.status(201).json({
      ok: true,
      appointment: apt,
      apt,
      followUp: serializeFollowUp(result.followUp),
    });
  },
);

appointmentsRouter.patch(
  '/:id',
  authenticate,
  requireAuth,
  requireRole(...APPOINTMENT_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(patchAppointmentSchema, req.body ?? {});
    const id = routeParam(req, 'id');

    const result = await prisma.$transaction(async (tx) => {
      const appointment = await tx.appointment.findFirst({
        where: { id, branchId },
      });
      if (!appointment) {
        throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found.');
      }
      if (appointment.status === 'completed') {
        throw new AppError(
          409,
          'APPOINTMENT_FINALIZED',
          'Completed appointments cannot be changed.',
        );
      }
      if (appointment.status === body.status) {
        return { appointment, followUp: null };
      }
      const terminal = ['cancelled', 'no_show'];
      if (
        terminal.includes(appointment.status) &&
        body.status !== appointment.status
      ) {
        throw new AppError(
          409,
          'INVALID_APPOINTMENT_TRANSITION',
          `Cannot change a ${appointment.status} appointment to ${body.status}.`,
        );
      }
      if (body.status === 'booked' && appointment.status === 'checked_in') {
        throw new AppError(
          409,
          'INVALID_APPOINTMENT_TRANSITION',
          'Checked-in appointments cannot be moved back to booked.',
        );
      }

      const updated = await tx.appointment.update({
        where: { id: appointment.id },
        data: { status: body.status },
      });

      let followUp = null;
      if (body.status === 'no_show') {
        const [patient, doctor] = await Promise.all([
          tx.patient.findUnique({ where: { id: appointment.patientId }, select: { fullName: true } }),
          tx.staffUser.findUnique({ where: { id: appointment.doctorId }, select: { fullName: true } }),
        ]);
        followUp = await tx.followUpTask.create({
          data: {
            branchId,
            patientId: appointment.patientId,
            source: 'appointment',
            reasonDetails: `Missed ${appointment.slotTime} appointment with ${
              doctor?.fullName ?? 'Doctor'
            } — rebook`,
            dueDate: dateFromIso(todayIso()),
            priority: 'High',
            assignedTo: 'Reception',
            status: 'Pending',
          },
        });
        await writeAuditLog(
          {
            actorId: auth.staff.id,
            actorName: auth.staff.fullName,
            actorRole: auth.staff.role,
            action: 'APPOINTMENT_NO_SHOW',
            entityType: 'appointment',
            entityId: updated.id,
            branchId,
            summary: `${appointment.aptCode} (${patient?.fullName ?? 'Patient'}) marked No-Show — rebook follow-up created`,
            metadata: { ...requestAuditContext(req), reason: optionalText(body.reason) ?? null },
          },
          tx,
        );
      } else if (body.status === 'cancelled') {
        await writeAuditLog(
          {
            actorId: auth.staff.id,
            actorName: auth.staff.fullName,
            actorRole: auth.staff.role,
            action: 'CANCEL_APPOINTMENT',
            entityType: 'appointment',
            entityId: updated.id,
            branchId,
            summary: `Cancelled ${appointment.aptCode}${optionalText(body.reason) ? ` (${optionalText(body.reason)})` : ''}`,
            metadata: { ...requestAuditContext(req), reason: optionalText(body.reason) ?? null },
          },
          tx,
        );
      } else {
        await writeAuditLog(
          {
            actorId: auth.staff.id,
            actorName: auth.staff.fullName,
            actorRole: auth.staff.role,
            action: 'UPDATE_APPOINTMENT_STATUS',
            entityType: 'appointment',
            entityId: updated.id,
            branchId,
            summary: `${appointment.aptCode} status changed from ${appointment.status} to ${body.status}`,
            metadata: { ...requestAuditContext(req) },
          },
          tx,
        );
      }
      return { appointment: updated, followUp };
    });

    res.status(200).json({
      ok: true,
      appointment: serializeAppointment(result.appointment),
      apt: serializeAppointment(result.appointment),
      followUp: result.followUp ? serializeFollowUp(result.followUp) : null,
    });
  },
);

// ---------------------------------------------------------------------------
// Doctor slot blocks
// ---------------------------------------------------------------------------

appointmentsRouter.get(
  '/slot-blocks/list',
  authenticate,
  requireAuth,
  requireRole(...APPOINTMENT_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const date = parseDateQuery(req.query.date, 'date');
    const doctorIdRaw = req.query.doctorId;
    if (doctorIdRaw !== undefined && typeof doctorIdRaw !== 'string') {
      throw validationError({ doctorId: 'doctorId must be a single string.' });
    }
    const doctorId = doctorIdRaw?.trim() || undefined;
    const blocks = await prisma.doctorSlotBlock.findMany({
      where: {
        branchId,
        ...(date ? { blockDate: dateFromIso(date) } : {}),
        ...(doctorId ? { doctorId } : {}),
      },
      orderBy: [{ blockDate: 'asc' }, { slotTime: 'asc' }],
    });
    res.status(200).json({ slotBlocks: blocks.map(serializeSlotBlock) });
  },
);

appointmentsRouter.post(
  '/slot-blocks',
  authenticate,
  requireAuth,
  requireRole(...BLOCK_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(slotBlockSchema, req.body ?? {});
    if (body.branchId && body.branchId !== branchId) {
      throw new AppError(
        403,
        'BRANCH_FORBIDDEN',
        'You can only block slots in your active branch.',
      );
    }
    if (auth.staff.role === 'doctor' && body.doctorId !== auth.staff.id) {
      throw new AppError(403, 'FORBIDDEN', 'Doctors can only block their own slots.');
    }
    const doctor = await branchDoctor(body.doctorId, branchId);
    const block = await prisma.$transaction(async (tx) => {
      const created = await tx.doctorSlotBlock.create({
        data: {
          branchId,
          doctorId: doctor.id,
          blockDate: dateFromIso(body.blockDate),
          slotTime: body.slotTime,
          blockType: keyOf(SLOT_BLOCK_TYPE_INPUT, body.blockType)!,
          reason: body.reason,
        },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'BLOCK_SLOTS',
          entityType: 'slotBlock',
          entityId: created.id,
          branchId,
          summary: `${body.blockType} saved for ${body.blockDate} (${body.slotTime})`,
          metadata: {
            ...requestAuditContext(req),
            doctorId: doctor.id,
            blockDate: body.blockDate,
            slotTime: body.slotTime,
            reason: body.reason,
          },
        },
        tx,
      );
      return created;
    });
    res.status(201).json({ slotBlock: serializeSlotBlock(block) });
  },
);

appointmentsRouter.delete(
  '/slot-blocks/:id',
  authenticate,
  requireAuth,
  requireRole(...BLOCK_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const deleted = await prisma.$transaction(async (tx) => {
      const existing = await tx.doctorSlotBlock.findFirst({
        where: { id, branchId },
      });
      if (!existing) {
        throw new AppError(404, 'SLOT_BLOCK_NOT_FOUND', 'Slot block not found.');
      }
      if (auth.staff.role === 'doctor' && existing.doctorId !== auth.staff.id) {
        throw new AppError(403, 'FORBIDDEN', 'Doctors can only remove their own slot blocks.');
      }
      await tx.doctorSlotBlock.delete({ where: { id: existing.id } });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'UNBLOCK_SLOTS',
          entityType: 'slotBlock',
          entityId: existing.id,
          branchId,
          summary: `Removed ${existing.slotTime} block for ${existing.blockDate.toISOString().slice(0, 10)}`,
          metadata: { ...requestAuditContext(req) },
        },
        tx,
      );
      return existing;
    });
    res.status(200).json({ ok: true, id: deleted.id });
  },
);

// ---------------------------------------------------------------------------
// Doctor duty status
// ---------------------------------------------------------------------------

appointmentsRouter.put(
  '/doctor-duty/:doctorId',
  authenticate,
  requireAuth,
  requireRole(...BLOCK_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const doctorId = routeParam(req, 'doctorId');
    const body = parseBody(dutySchema, req.body ?? {});
    if (auth.staff.role === 'doctor' && doctorId !== auth.staff.id) {
      throw new AppError(403, 'FORBIDDEN', 'Doctors can only change their own duty status.');
    }
    const doctor = await branchDoctor(doctorId, branchId);
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.doctorDutyStatus.findUnique({
        where: { doctorId: doctor.id },
      });
      const next =
        body.status ??
        ((existing?.status ?? 'Available') === 'Break' ? 'Available' : 'Break');
      const updated = await tx.doctorDutyStatus.upsert({
        where: { doctorId: doctor.id },
        create: { doctorId: doctor.id, status: next },
        update: { status: next },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'TOGGLE_DOCTOR_DUTY',
          entityType: 'doctorDuty',
          entityId: doctor.id,
          branchId,
          summary: `${doctor.fullName} is now ${next}`,
          metadata: { ...requestAuditContext(req), previous: existing?.status ?? 'Available' },
        },
        tx,
      );
      return updated;
    });
    res.status(200).json({
      ok: true,
      doctorId: doctor.id,
      status: result.status,
    });
  },
);

// Keep the date helper exercised for callers that only import one validation path.
export function appointmentDateIsValid(value: string): boolean {
  return isIsoDate(value);
}
