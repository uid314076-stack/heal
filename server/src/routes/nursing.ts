import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requestAuditContext, writeAuditLog } from '../lib/audit.js';
import { dateFromIso } from '../lib/defaults.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import {
  parseBody,
  routeParam,
} from '../lib/validation.js';
import {
  serializeNursingAdvice,
  serializeNursingMedOrder,
  serializeObservation,
  serializeProcedure,
  serializeVitals,
} from '../services/serialize.js';

export const nursingRouter = Router();

const NURSING_ROLES = ['super_admin', 'branch_manager', 'nurse', 'doctor'] as const;

/** Load a visit and confirm it belongs to the active branch. */
async function loadBranchVisit(visitId: string, branchId: string) {
  const visit = await prisma.visit.findFirst({ where: { id: visitId, branchId } });
  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found in this branch.');
  }
  return visit;
}

/** Ensure a consumable has enough stock and deduct it (FEFO-free: no batch/expiry tracking). */
async function deductConsumableStock(
  tx: Prisma.TransactionClient,
  consumableId: string,
  qty: number,
): Promise<void> {
  const consumable = await tx.consumableMaster.findUnique({ where: { id: consumableId } });
  if (!consumable) {
    throw new AppError(404, 'CONSUMABLE_NOT_FOUND', `Consumable ${consumableId} not found.`);
  }
  if (consumable.qtyOnHand < qty) {
    throw new AppError(
      400,
      'INSUFFICIENT_CONSUMABLE_STOCK',
      `Insufficient stock for ${consumable.name} (available ${consumable.qtyOnHand}, requested ${qty}).`,
    );
  }
  await tx.consumableMaster.update({
    where: { id: consumableId },
    data: { qtyOnHand: consumable.qtyOnHand - qty },
  });
}

const consumableLineSchema = z.object({
  consumableId: z.string().min(1),
  itemName: z.string().trim().min(1).max(200),
  batchNo: z.string().trim().min(1).max(100),
  qty: z.number().int().min(1).max(10000),
  unit: z.string().trim().min(1).max(50),
  rate: z.number().finite().min(0).max(10_000_000),
  amount: z.number().finite().min(0).max(10_000_000),
});

// ---------------------------------------------------------------------------
// Vitals
// ---------------------------------------------------------------------------

const vitalsSchema = z.object({
  visitId: z.string().min(1),
  bpSystolic: z.number().int().min(0).max(300).optional().nullable(),
  bpDiastolic: z.number().int().min(0).max(300).optional().nullable(),
  pulseBpm: z.number().int().min(0).max(300).optional().nullable(),
  tempC: z.number().finite().optional().nullable(),
  spo2Pct: z.number().int().min(0).max(100).optional().nullable(),
  spo2OnOxygen: z.boolean().optional().default(false),
  respRate: z.number().int().min(0).max(100).optional().nullable(),
  weightKg: z.number().finite().optional().nullable(),
  heightCm: z.number().finite().optional().nullable(),
  bloodSugarType: z.enum(['RBS', 'FBS', 'PPBS', 'GRBS']).optional().nullable(),
  bloodSugarMgdl: z.number().int().min(0).max(1000).optional().nullable(),
  painScore: z.number().int().min(0).max(10).optional().nullable(),
  gcsEye: z.number().int().min(1).max(4).optional().nullable(),
  gcsVerbal: z.number().int().min(1).max(5).optional().nullable(),
  gcsMotor: z.number().int().min(1).max(6).optional().nullable(),
  fallRisk: z.enum(['Low', 'Moderate', 'High']).optional().nullable(),
  triage: z.enum(['routine', 'urgent', 'emergency', 'vip']).optional(),
  remarks: z.string().trim().max(2000).optional().nullable(),
  moveToDoctor: z.boolean().optional().default(false),
});

nursingRouter.post(
  '/vitals',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(vitalsSchema, req.body);
    const now = new Date();

    const visit = await loadBranchVisit(body.visitId, branchId);

    const data: Prisma.VitalsRecordUncheckedCreateInput = {
      visitId: body.visitId,
      patientId: visit.patientId,
      branchId,
      ...(body.bpSystolic !== undefined ? { bpSystolic: body.bpSystolic } : {}),
      ...(body.bpDiastolic !== undefined ? { bpDiastolic: body.bpDiastolic } : {}),
      ...(body.pulseBpm !== undefined ? { pulseBpm: body.pulseBpm } : {}),
      ...(body.tempC != null ? { tempC: new Prisma.Decimal(body.tempC.toFixed(2)) } : {}),
      ...(body.spo2Pct !== undefined ? { spo2Pct: body.spo2Pct } : {}),
      ...(body.spo2OnOxygen !== undefined ? { spo2OnOxygen: body.spo2OnOxygen } : {}),
      ...(body.respRate !== undefined ? { respRate: body.respRate } : {}),
      ...(body.weightKg != null ? { weightKg: new Prisma.Decimal(body.weightKg.toFixed(2)) } : {}),
      ...(body.heightCm != null ? { heightCm: new Prisma.Decimal(body.heightCm.toFixed(2)) } : {}),
      ...(body.bloodSugarType !== undefined ? { bloodSugarType: body.bloodSugarType } : {}),
      ...(body.bloodSugarMgdl !== undefined ? { bloodSugarMgdl: body.bloodSugarMgdl } : {}),
      ...(body.painScore !== undefined ? { painScore: body.painScore } : {}),
      ...(body.gcsEye !== undefined ? { gcsEye: body.gcsEye } : {}),
      ...(body.gcsVerbal !== undefined ? { gcsVerbal: body.gcsVerbal } : {}),
      ...(body.gcsMotor !== undefined ? { gcsMotor: body.gcsMotor } : {}),
      ...(body.fallRisk !== undefined ? { fallRisk: body.fallRisk } : {}),
      ...(body.triage !== undefined ? { triage: body.triage } : {}),
      ...(body.remarks !== undefined ? { remarks: body.remarks ?? null } : {}),
      status: 'completed',
      recordedBy: auth.staff.fullName,
      recordedById: auth.staff.id,
      savedAt: now,
      startedAt: now,
    };

    const saved = await prisma.$transaction(async (tx) => {
      const existing = await tx.vitalsRecord.findUnique({ where: { visitId: body.visitId } });
      const record = existing
        ? await tx.vitalsRecord.update({ where: { id: existing.id }, data: data as unknown as Prisma.VitalsRecordUpdateInput })
        : await tx.vitalsRecord.create({ data });

      if (body.triage) {
        await tx.visit.update({ where: { id: body.visitId }, data: { triage: body.triage } });
      }

      if (body.moveToDoctor) {
        await tx.queueToken.updateMany({
          where: { visitId: body.visitId, branchId },
          data: { currentLocation: 'doctor_room', status: 'waiting' },
        });
      }

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: existing ? 'UPDATE_VITALS' : 'SAVE_VITALS',
          entityType: 'vitalsRecord',
          entityId: record.id,
          branchId,
          summary: `Vitals ${existing ? 'updated' : 'saved'} for visit ${visit.opCode}`,
          metadata: { ...requestAuditContext(req), visitId: body.visitId, triage: body.triage ?? null },
        },
        tx,
      );
      return record;
    });

    res.status(201).json({ vitals: serializeVitals(saved) });
  },
);

// ---------------------------------------------------------------------------
// Medication administration
// ---------------------------------------------------------------------------

const administerMedSchema = z.object({
  consumablesUsed: z.array(consumableLineSchema).optional().default([]),
  adminNotes: z.string().trim().max(1000).optional().nullable(),
  pushToBilling: z.boolean().default(false),
});

nursingRouter.post(
  '/med-admin/:id/administer',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const orderId = routeParam(req, 'id');
    const body = parseBody(administerMedSchema, req.body);
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.nursingMedAdminOrder.findFirst({
        where: { id: orderId, branchId },
        include: { consumablesUsed: true },
      });
      if (!order) {
        throw new AppError(404, 'NURSING_MED_ORDER_NOT_FOUND', 'Nursing medication order not found.');
      }
      if (order.status !== 'pending') {
        throw new AppError(409, 'NURSING_MED_ALREADY_ADMINISTERED', 'Order has already been administered.');
      }

      // Deduct consumable stock (FEFO-free for nursing).
      for (const line of body.consumablesUsed) {
        await deductConsumableStock(tx, line.consumableId, line.qty);
        await tx.nursingMedConsumable.create({
          data: {
            nursingMedOrderId: order.id,
            consumableId: line.consumableId,
            itemName: line.itemName,
            batchNo: line.batchNo,
            qty: line.qty,
            unit: line.unit,
            rate: new Prisma.Decimal(line.rate.toFixed(2)),
            amount: new Prisma.Decimal(line.amount.toFixed(2)),
          },
        });
      }

      const updated = await tx.nursingMedAdminOrder.update({
        where: { id: order.id },
        data: {
          status: 'administered',
          administeredBy: auth.staff.fullName,
          administeredById: auth.staff.id,
          administeredAt: now,
          adminNotes: body.adminNotes || null,
        },
        include: { consumablesUsed: true },
      });

      let invoicePushed = null;
      if (body.pushToBilling) {
        const invoice = await tx.invoice.findFirst({
          where: { visitId: order.visitId, branchId },
          orderBy: { createdAt: 'asc' },
          include: { items: true },
        });
        if (invoice) {
          const items =
            body.consumablesUsed.length > 0
              ? body.consumablesUsed.map((line) => ({
                  invoiceId: invoice.id,
                  billingDept: 'nursing' as const,
                  description: `${order.route} Med/Consumable: ${line.itemName} (${line.qty} ${line.unit})`,
                  qty: 1,
                  unitPrice: new Prisma.Decimal(line.amount.toFixed(2)),
                  discount: new Prisma.Decimal('0.00'),
                  isCancelled: false,
                }))
              : [
                  {
                    invoiceId: invoice.id,
                    billingDept: 'nursing' as const,
                    description: `${order.route} Administration Fee (${order.medDetails as any})`,
                    qty: 1,
                    unitPrice: new Prisma.Decimal(
                      body.consumablesUsed.reduce((s, l) => s + l.amount, 0) > 0
                        ? body.consumablesUsed.reduce((s, l) => s + l.amount, 0)
                        : 150,
                    ).toFixed(2),
                    discount: new Prisma.Decimal('0.00'),
                    isCancelled: false,
                  },
                ];
          const maxSort = await tx.invoiceItem.aggregate({
            where: { invoiceId: invoice.id },
            _max: { sortOrder: true },
          });
          const start = (maxSort._max.sortOrder || 0) + 1;
          for (let i = 0; i < items.length; i += 1) {
            const it = items[i];
            await tx.invoiceItem.create({
              data: {
                invoice: { connect: { id: invoice.id } },
                billingDept: it.billingDept,
                description: it.description,
                qty: it.qty,
                unitPrice: it.unitPrice,
                discount: it.discount,
                isCancelled: it.isCancelled,
                sortOrder: start + i,
              },
            });
          }
          await tx.nursingMedAdminOrder.update({
            where: { id: order.id },
            data: { pushedToBilling: true },
          });
          invoicePushed = invoice.id;
        }
      }

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: body.pushToBilling ? 'ADMINISTER_PUSH_BILLING' : 'ADMINISTER_NURSING_MED',
          entityType: 'nursingMedAdminOrder',
          entityId: order.id,
          branchId,
          summary: `${order.route} order ${order.summary} administered ${body.pushToBilling ? 'and pushed to billing' : ''}`,
          metadata: {
            ...requestAuditContext(req),
            visitId: order.visitId,
            consumables: body.consumablesUsed.length,
            pushToBilling: body.pushToBilling,
            invoiceId: invoicePushed,
          },
        },
        tx,
      );

      return { order: updated, invoiceId: invoicePushed };
    });

    const fresh = await prisma.nursingMedAdminOrder.findUnique({
      where: { id: orderId },
      include: { consumablesUsed: true },
    });
    res.status(200).json({
      order: fresh ? serializeNursingMedOrder(fresh) : null,
      invoiceId: result.invoiceId,
    });
  },
);

// ---------------------------------------------------------------------------
// Nursing advice (nurse-initiated) and acknowledgement
// ---------------------------------------------------------------------------

const adviceSchema = z.object({
  visitId: z.string().min(1),
  adviceText: z.string().trim().min(1).max(2000),
  source: z.enum(['EMR_Advice', 'Vitals_Alert', 'Post_Procedure', 'Consultation']).optional().default('Consultation'),
  priority: z.enum(['Routine', 'Important', 'Stat']).optional().default('Routine'),
});

nursingRouter.post(
  '/advice',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(adviceSchema, req.body);
    const now = new Date();

    const visit = await loadBranchVisit(body.visitId, branchId);

    const note = await prisma.$transaction(async (tx) => {
      const created = await tx.nursingAdviceNote.create({
        data: {
          visitId: visit.id,
          patientId: visit.patientId,
          branchId,
          doctorId: auth.staff.id,
          doctorName: auth.staff.fullName,
          source: body.source,
          adviceText: body.adviceText,
          priority: body.priority,
          sentAt: now,
        },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'SEND_NURSING_ADVICE',
          entityType: 'nursingAdvice',
          entityId: created.id,
          branchId,
          summary: `Sent ${body.source} nursing advice for ${visit.opCode}`,
          metadata: { ...requestAuditContext(req), visitId: visit.id, priority: body.priority },
        },
        tx,
      );
      return created;
    });

    res.status(201).json({ advice: serializeNursingAdvice(note) });
  },
);

nursingRouter.patch(
  '/advice/:id/acknowledge',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const now = new Date();

    const note = await prisma.$transaction(async (tx) => {
      const existing = await tx.nursingAdviceNote.findFirst({
        where: { id, branchId },
      });
      if (!existing) {
        throw new AppError(404, 'NURSING_ADVICE_NOT_FOUND', 'Nursing advice note not found.');
      }
      if (existing.acknowledgedById) {
        throw new AppError(409, 'NURSING_ADVICE_ALREADY_ACKNOWLEDGED', 'Advice already acknowledged.');
      }
      const updated = await tx.nursingAdviceNote.update({
        where: { id },
        data: {
          acknowledgedBy: auth.staff.fullName,
          acknowledgedById: auth.staff.id,
          acknowledgedAt: now,
        },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'ACK_NURSING_ADVICE',
          entityType: 'nursingAdvice',
          entityId: id,
          branchId,
          summary: `Nurse acknowledged treatment advice ${id}`,
          metadata: { ...requestAuditContext(req), visitId: existing.visitId },
        },
        tx,
      );
      return updated;
    });

    res.status(200).json({ advice: serializeNursingAdvice(note) });
  },
);

// ---------------------------------------------------------------------------
// Nursing procedures (nurse-initiated)
// ---------------------------------------------------------------------------

const createProcedureSchema = z.object({
  visitId: z.string().min(1),
  procedureType: z.string().trim().min(1).max(100),
  serviceId: z.string().min(1),
  serviceName: z.string().trim().min(1).max(200),
  procedureRoom: z.string().trim().min(1).max(100),
  reason: z.string().trim().min(1).max(500),
  clinicalDiagnosis: z.string().trim().min(1).max(500),
  consentType: z.enum(['type_1', 'type_2']),
  consentAcknowledged: z.boolean().default(false),
  consentSignerName: z.string().trim().max(200).optional().nullable(),
  preCondition: z.string().trim().max(1000).optional().default(''),
  postCondition: z.string().trim().max(1000).optional().default(''),
  remarks: z.string().trim().max(2000).optional().default(''),
  procedureFee: z.number().finite().min(0).max(10_000_000),
  consumables: z.array(consumableLineSchema).optional().default([]),
  nextReviewDate: z.string().optional().nullable(),
  assignedNurseId: z.string().optional().nullable(),
});

nursingRouter.post(
  '/procedures',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(createProcedureSchema, req.body);
    const now = new Date();

    const visit = await loadBranchVisit(body.visitId, branchId);

    const result = await prisma.$transaction(async (tx) => {
      // Verify service exists and is active.
      const service = await tx.serviceMaster.findFirst({
        where: { id: body.serviceId, isActive: true },
      });
      if (!service) {
        throw new AppError(404, 'SERVICE_NOT_FOUND', 'Procedure service not found or inactive.');
      }

      // Deduct consumable stock (FEFO-free).
      for (const line of body.consumables) {
        await deductConsumableStock(tx, line.consumableId, line.qty);
      }

      const created = await tx.nursingProcedure.create({
        data: {
          visitId: visit.id,
          patientId: visit.patientId,
          branchId,
          orderSource: 'nurse_initiated',
          orderedByDoctorId: auth.staff.role === 'doctor' ? auth.staff.id : null,
          nurseInitiatedReason:
            auth.staff.role !== 'doctor' ? 'Nurse initiated procedure.' : null,
          instruction: `${body.serviceName} - ${body.reason}`,
          procedureType: body.procedureType,
          serviceId: body.serviceId,
          serviceName: body.serviceName,
          procedureRoom: body.procedureRoom,
          reason: body.reason,
          clinicalDiagnosis: body.clinicalDiagnosis,
          consentType: body.consentType,
          consentAcknowledged: body.consentAcknowledged,
          consentSignerName: body.consentSignerName || null,
          preCondition: body.preCondition,
          postCondition: body.postCondition,
          remarks: body.remarks,
          procedureFee: new Prisma.Decimal(body.procedureFee.toFixed(2)),
          consumablesTotal: new Prisma.Decimal(
            body.consumables.reduce((s, l) => s + l.amount, 0).toFixed(2),
          ),
          nextReviewDate: body.nextReviewDate ? dateFromIso(body.nextReviewDate) : null,
          status: 'pending',
          assignedNurseId: body.assignedNurseId || visit.assignedNurseId || null,
          orderedAt: now,
        },
        include: { consumables: true },
      });

      for (const line of body.consumables) {
        await tx.procedureConsumable.create({
          data: {
            procedureId: created.id,
            consumableId: line.consumableId,
            itemName: line.itemName,
            batchNo: line.batchNo,
            qty: line.qty,
            unit: line.unit,
            rate: new Prisma.Decimal(line.rate.toFixed(2)),
            amount: new Prisma.Decimal(line.amount.toFixed(2)),
          },
        });
      }

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'CREATE_NURSING_PROCEDURE',
          entityType: 'nursingProcedure',
          entityId: created.id,
          branchId,
          summary: `Nurse-initiated procedure ${body.serviceName} ordered for ${visit.opCode}`,
          metadata: {
            ...requestAuditContext(req),
            visitId: visit.id,
            procedureType: body.procedureType,
            procedureFee: body.procedureFee,
            consumables: body.consumables.length,
          },
        },
        tx,
      );

      return created;
    });

    const fresh = await prisma.nursingProcedure.findUnique({
      where: { id: result.id },
      include: { consumables: true },
    });
    res.status(201).json({ procedure: fresh ? serializeProcedure(fresh) : null });
  },
);

const completeProcedureSchema = z.object({
  performedBy: z.string().trim().min(1).max(200).optional().nullable(),
  performedByCode: z.string().trim().max(100).optional().nullable(),
  consumables: z.array(consumableLineSchema).optional().default([]),
});

nursingRouter.patch(
  '/procedures/:id/complete',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const procId = routeParam(req, 'id');
    const body = parseBody(completeProcedureSchema, req.body);
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const proc = await tx.nursingProcedure.findFirst({
        where: { id: procId, branchId },
        include: { consumables: true },
      });
      if (!proc) {
        throw new AppError(404, 'NURSING_PROCEDURE_NOT_FOUND', 'Nursing procedure not found.');
      }
      if (proc.status === 'completed') {
        throw new AppError(409, 'NURSING_PROCEDURE_COMPLETED', 'Procedure is already completed.');
      }
      if (proc.status === 'cancelled') {
        throw new AppError(409, 'NURSING_PROCEDURE_CANCELLED', 'Procedure is cancelled.');
      }

      // Deduct any newly supplied consumable stock.
      for (const line of body.consumables) {
        const already = proc.consumables.find((c) => c.consumableId === line.consumableId && c.batchNo === line.batchNo);
        const extraQty = already ? Math.max(0, line.qty - already.qty) : line.qty;
        if (extraQty > 0) {
          await deductConsumableStock(tx, line.consumableId, extraQty);
        }
      }

      const updated = await tx.nursingProcedure.update({
        where: { id: procId },
        data: {
          status: 'completed',
          performedBy: body.performedBy ?? auth.staff.fullName,
          performedByCode: body.performedByCode ?? auth.staff.employeeCode,
          completedAt: now,
        },
        include: { consumables: true },
      });

      // Push procedure + consumables to the visit invoice once.
      const invoice = await tx.invoice.findFirst({
        where: { visitId: proc.visitId, branchId },
        orderBy: { createdAt: 'asc' },
        include: { items: true },
      });
      let invoiceId: string | null = null;
      if (invoice) {
        const alreadyProcedure = invoice.items.some(
          (i) => i.billingDept === 'procedure' && i.description === proc.serviceName,
        );
        const items: Array<Prisma.InvoiceItemCreateInput> = [];
        if (!alreadyProcedure) {
          items.push({
            invoice: { connect: { id: invoice.id } },
            billingDept: 'procedure',
            description: proc.serviceName,
            qty: 1,
            unitPrice: new Prisma.Decimal(proc.procedureFee.toFixed(2)),
            discount: new Prisma.Decimal('0.00'),
            isCancelled: false,
          });
        }
        for (const line of updated.consumables) {
          items.push({
            invoice: { connect: { id: invoice.id } },
            billingDept: 'nursing',
            description: `Consumable: ${line.itemName} (${line.qty} ${line.unit})`,
            qty: 1,
            unitPrice: new Prisma.Decimal(line.rate.toFixed(2)),
            discount: new Prisma.Decimal('0.00'),
            isCancelled: false,
          });
        }
        if (items.length > 0) {
          const maxSort = await tx.invoiceItem.aggregate({
            where: { invoiceId: invoice.id },
            _max: { sortOrder: true },
          });
          const start = (maxSort._max.sortOrder || 0) + 1;
          for (let i = 0; i < items.length; i += 1) {
            const it = items[i];
            await tx.invoiceItem.create({
              data: {
                invoice: { connect: { id: invoice.id } },
                billingDept: it.billingDept,
                description: it.description,
                qty: it.qty,
                unitPrice: it.unitPrice,
                discount: it.discount,
                isCancelled: it.isCancelled,
                sortOrder: start + i,
              },
            });
          }
          invoiceId = invoice.id;
        }
      }

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'COMPLETE_NURSING_PROCEDURE',
          entityType: 'nursingProcedure',
          entityId: proc.id,
          branchId,
          summary: `Procedure ${proc.serviceName} completed for ${proc.visitId}`,
          metadata: {
            ...requestAuditContext(req),
            visitId: proc.visitId,
            procedureFee: Number(proc.procedureFee),
            invoiceId,
          },
        },
        tx,
      );

      return { procedure: updated, invoiceId };
    });

    const fresh = await prisma.nursingProcedure.findUnique({
      where: { id: procId },
      include: { consumables: true },
    });
    res.status(200).json({
      procedure: fresh ? serializeProcedure(fresh) : null,
      invoiceId: result.invoiceId,
    });
  },
);

// ---------------------------------------------------------------------------
// Nursing observation
// ---------------------------------------------------------------------------

const createObservationSchema = z.object({
  visitId: z.string().min(1),
  sourceAuth: z.enum(['Doctor Referral', 'Nursing Initiated', 'Post Procedure', 'Emergency / Other']).optional().default('Nursing Initiated'),
  reason: z.string().trim().min(1).max(500),
  clinicalDiagnosis: z.string().trim().min(1).max(500),
  doctorInstruction: z.string().trim().max(2000),
  medicationOrProcedure: z.string().trim().min(1).max(200),
  doseRouteFreq: z.string().trim().min(1).max(200),
  consentType: z.enum(['type_1', 'type_2']),
  consentAcknowledged: z.boolean().default(false),
  expectedDurationMin: z.number().int().min(5).max(720).default(30),
  observationFee: z.number().finite().min(0).max(10_000_000).default(100),
  bayNo: z.string().trim().min(1).max(50).optional(),
  assignedNurseId: z.string().optional().nullable(),
});

nursingRouter.post(
  '/observations',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(createObservationSchema, req.body);
    const now = new Date();

    const visit = await loadBranchVisit(body.visitId, branchId);

    const sourceKey =
      body.sourceAuth === 'Doctor Referral' ? 'Doctor_Referral'
        : body.sourceAuth === 'Nursing Initiated' ? 'Nursing_Initiated'
        : body.sourceAuth === 'Post Procedure' ? 'Post_Procedure'
        : 'Emergency_Other';

    const openCount = await prisma.nursingObservation.count({
      where: { branchId, status: { not: 'completed' } },
    });
    const bayNo = body.bayNo ?? `Obs Bed ${openCount + 1}`;

    const observation = await prisma.$transaction(async (tx) => {
      const created = await tx.nursingObservation.create({
        data: {
          visitId: visit.id,
          patientId: visit.patientId,
          branchId,
          sourceAuth: sourceKey as any,
          referredByDoctorId: auth.staff.role === 'doctor' ? auth.staff.id : null,
          bayNo,
          reason: body.reason,
          clinicalDiagnosis: body.clinicalDiagnosis,
          doctorInstruction: body.doctorInstruction,
          medicationOrProcedure: body.medicationOrProcedure,
          doseRouteFreq: body.doseRouteFreq,
          consentType: body.consentType,
          consentAcknowledged: body.consentAcknowledged,
          expectedDurationMin: body.expectedDurationMin,
          initialBp: '120 / 80',
          initialPulse: 78,
          initialTempC: new Prisma.Decimal('37.00'),
          initialSpo2: 98,
          initialRespRate: 18,
          initialPainScore: 2,
          adverseReaction: false,
          adverseDetails: '',
          finalCondition: 'Stable',
          complications: 'None',
          doctorReviewStatus: 'Not_Required',
          observationFee: new Prisma.Decimal(body.observationFee.toFixed(2)),
          status: 'waiting',
          assignedNurseId: body.assignedNurseId ?? visit.assignedNurseId ?? null,
          recordedBy: auth.staff.fullName,
          recordedById: auth.staff.id,
          createdAt: now,
          updatedAt: now,
        },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'CREATE_NURSING_OBSERVATION',
          entityType: 'nursingObservation',
          entityId: created.id,
          branchId,
          summary: `Observation ${bayNo} created for ${visit.opCode}`,
          metadata: { ...requestAuditContext(req), visitId: visit.id, bayNo },
        },
        tx,
      );
      return created;
    });

    const fresh = await prisma.nursingObservation.findUnique({
      where: { id: observation.id },
      include: { repeatObservations: { orderBy: { time: 'asc' } } },
    });
    res.status(201).json({ observation: fresh ? serializeObservation(fresh) : null });
  },
);

const startObservationSchema = z.object({
  bayNo: z.string().trim().min(1).max(50),
});

nursingRouter.patch(
  '/observations/:id/start',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const body = parseBody(startObservationSchema, req.body);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      const existing = await tx.nursingObservation.findFirst({
        where: { id, branchId },
      });
      if (!existing) {
        throw new AppError(404, 'NURSING_OBSERVATION_NOT_FOUND', 'Observation not found.');
      }
      if (existing.status !== 'waiting') {
        throw new AppError(409, 'OBSERVATION_NOT_WAITING', 'Observation is not in waiting state.');
      }
      const updated = await tx.nursingObservation.update({
        where: { id },
        data: {
          bayNo: body.bayNo,
          status: 'in_observation',
          startedAt: now,
          nextReviewAt: new Date(now.getTime() + 30 * 60_000),
        },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'START_NURSING_OBSERVATION',
          entityType: 'nursingObservation',
          entityId: id,
          branchId,
          summary: `Observation ${existing.bayNo} started in ${body.bayNo}`,
          metadata: { ...requestAuditContext(req), bayNo: body.bayNo },
        },
        tx,
      );
      return updated;
    });

    const fresh = await prisma.nursingObservation.findUnique({
      where: { id },
      include: { repeatObservations: { orderBy: { time: 'asc' } } },
    });
    res.status(200).json({ observation: fresh ? serializeObservation(fresh) : null });
  },
);

const observationVitalsSchema = z.object({
  bp: z.string().trim().min(1).max(30),
  pulse: z.number().int().min(0).max(300),
  spo2: z.number().int().min(0).max(100),
  tempC: z.number().finite(),
  respRate: z.number().int().min(0).max(100).optional().nullable(),
  painScore: z.number().int().min(0).max(10).optional().nullable(),
  remarks: z.string().trim().max(1000).optional().nullable(),
});

nursingRouter.post(
  '/observations/:id/vitals',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const body = parseBody(observationVitalsSchema, req.body);

    const entry = await prisma.$transaction(async (tx) => {
      const observation = await tx.nursingObservation.findFirst({
        where: { id, branchId },
      });
      if (!observation) {
        throw new AppError(404, 'NURSING_OBSERVATION_NOT_FOUND', 'Observation not found.');
      }
      const created = await tx.observationVitalsEntry.create({
        data: {
          observationId: id,
          time: new Date(),
          bp: body.bp,
          pulse: body.pulse,
          spo2: body.spo2,
          tempC: new Prisma.Decimal(body.tempC.toFixed(2)),
          ...(body.respRate !== undefined ? { respRate: body.respRate } : {}),
          ...(body.painScore !== undefined ? { painScore: body.painScore } : {}),
          remarks: body.remarks ?? '',
        },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'ADD_OBSERVATION_VITALS',
          entityType: 'observationVitalsEntry',
          entityId: created.id,
          branchId,
          summary: `Repeat observation vitals recorded for observation ${id}`,
          metadata: { ...requestAuditContext(req), observationId: id },
        },
        tx,
      );
      return created;
    });

    res.status(201).json({
      id: entry.id,
      observationId: id,
      time: entry.time.toISOString(),
      bp: entry.bp,
      pulse: entry.pulse,
      spo2: entry.spo2,
      tempC: Number(entry.tempC),
      respRate: entry.respRate ?? undefined,
      painScore: entry.painScore ?? undefined,
      remarks: entry.remarks,
    });
  },
);

const reportAdverseSchema = z.object({
  details: z.string().trim().min(1).max(2000),
  complications: z.string().trim().max(1000).optional().default('Moderate (Intervention Given)'),
});

nursingRouter.patch(
  '/observations/:id/adverse',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const body = parseBody(reportAdverseSchema, req.body);

    await prisma.$transaction(async (tx) => {
      const existing = await tx.nursingObservation.findFirst({
        where: { id, branchId },
      });
      if (!existing) {
        throw new AppError(404, 'NURSING_OBSERVATION_NOT_FOUND', 'Observation not found.');
      }
      const updated = await tx.nursingObservation.update({
        where: { id },
        data: {
          adverseReaction: true,
          adverseDetails: body.details,
          complications: body.complications,
          doctorReviewStatus: 'Pending_Doctor_Review',
        },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'REPORT_OBSERVATION_ADVERSE',
          entityType: 'nursingObservation',
          entityId: id,
          branchId,
          summary: `Adverse reaction reported for observation ${existing.bayNo}; doctor review required`,
          metadata: { ...requestAuditContext(req), observationId: id },
        },
        tx,
      );
      return updated;
    });

    const fresh = await prisma.nursingObservation.findUnique({
      where: { id },
      include: { repeatObservations: { orderBy: { time: 'asc' } } },
    });
    res.status(200).json({ observation: fresh ? serializeObservation(fresh) : null });
  },
);

const completeObservationSchema = z.object({
  finalCondition: z.string().trim().max(1000).optional().default('Stable'),
  complications: z.string().trim().max(1000).optional().default('None'),
  disposition: z.string().trim().max(1000).optional().nullable(),
});

nursingRouter.patch(
  '/observations/:id/complete',
  authenticate,
  requireAuth,
  requireRole(...NURSING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const body = parseBody(completeObservationSchema, req.body);
    const now = new Date();

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.nursingObservation.findFirst({
        where: { id, branchId },
      });
      if (!existing) {
        throw new AppError(404, 'NURSING_OBSERVATION_NOT_FOUND', 'Observation not found.');
      }
      if (existing.status === 'completed') {
        throw new AppError(409, 'OBSERVATION_COMPLETED', 'Observation is already completed.');
      }
      if (existing.doctorReviewStatus === 'Pending_Doctor_Review') {
        throw new AppError(
          409,
          'OBSERVATION_PENDING_DOCTOR_REVIEW',
          'Observation has an adverse reaction pending doctor review; cannot complete discharge.',
        );
      }

      const updated = await tx.nursingObservation.update({
        where: { id },
        data: {
          status: 'completed',
          endedAt: now,
          finalCondition: body.finalCondition,
          complications: body.complications,
          ...(body.disposition !== undefined ? { disposition: body.disposition } : {}),
        },
      });

      // Push observation fee to the visit invoice once per visit.
      let invoiceId: string | null = null;
      const invoice = await tx.invoice.findFirst({
        where: { visitId: existing.visitId, branchId },
        orderBy: { createdAt: 'asc' },
        include: { items: true },
      });
      if (invoice) {
        const alreadyHasFee = invoice.items.some(
          (i) => i.billingDept === 'nursing' && i.description.includes('Observation'),
        );
        if (!alreadyHasFee) {
          const maxSort = await tx.invoiceItem.aggregate({
            where: { invoiceId: invoice.id },
            _max: { sortOrder: true },
          });
          await tx.invoiceItem.create({
            data: {
              invoice: { connect: { id: invoice.id } },
              billingDept: 'nursing',
              description: `Observation Care (${existing.expectedDurationMin} min)`,
              qty: 1,
              unitPrice: new Prisma.Decimal(existing.observationFee.toFixed(2)),
              discount: new Prisma.Decimal('0.00'),
              isCancelled: false,
              sortOrder: (maxSort._max.sortOrder || 0) + 1,
            },
          });
          invoiceId = invoice.id;
        }
      }

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'COMPLETE_NURSING_OBSERVATION',
          entityType: 'nursingObservation',
          entityId: id,
          branchId,
          summary: `Observation ${existing.bayNo} completed and discharged`,
          metadata: {
            ...requestAuditContext(req),
            observationId: id,
            invoiceId,
            feeOncePerVisit: invoiceId !== null,
          },
        },
        tx,
      );

      return { observation: updated, invoiceId };
    });

    const fresh = await prisma.nursingObservation.findUnique({
      where: { id },
      include: { repeatObservations: { orderBy: { time: 'asc' } } },
    });
    res.status(200).json({
      observation: fresh ? serializeObservation(fresh) : null,
      invoiceId: result.invoiceId,
    });
  },
);
