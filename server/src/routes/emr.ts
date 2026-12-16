import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requestAuditContext, writeAuditLog } from '../lib/audit.js';
import { dateFromIso, todayIso } from '../lib/defaults.js';
import { AppError, validationError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  ADVICE_PRIORITY_INPUT,
  MEDICATION_ROUTES,
  NURSING_ADVICE_SOURCE_INPUT,
  isoDateSchema,
  keyOf,
  optionalText,
  parseBody,
  parseDateQuery,
  routeParam,
} from '../lib/validation.js';
import { authenticate, requireAuth, requireRole } from '../middleware/auth.js';
import {
  serializeAddendum,
  serializeConsultation,
  serializeLabOrder,
  serializeNursingAdvice,
  serializeNursingMedOrder,
  serializeObservation,
  serializePatient,
  serializePrescriptionLine,
  serializeProcedure,
  serializeQueueToken,
  serializeVitals,
  serializeVisit,
} from '../services/serialize.js';

export const emrRouter = Router();

emrRouter.use(authenticate, requireAuth, requireRole('doctor'));

const NURSING_ROUTES = new Set(['IVF', 'Neb', 'Inj', 'Suppository']);

function toCents(value: number | string | Prisma.Decimal): number {
  return Math.round(Number(value) * 100);
}

const prescriptionSchema = z.object({
  id: z.string().optional(),
  route: z.enum(MEDICATION_ROUTES).optional().nullable(),
  form: z.string().trim().max(80).optional().nullable(),
  medicineName: z.string().trim().min(1).max(200),
  strength: z.string().trim().max(100).optional().default(''),
  dosagePattern: z.string().trim().max(100).optional().default(''),
  frequency: z.string().trim().max(100).optional().default(''),
  durationDays: z.number().int().min(1).max(365).optional().default(1),
  qty: z.number().int().min(1).max(10000).optional().default(1),
  isChronicRefillable: z.boolean().optional().default(false),
  instructions: z.string().max(1000).optional().nullable(),
  ivfFluid: z.string().max(100).optional().nullable(),
  ivfVolumeMl: z.number().int().min(1).max(5000).optional().nullable(),
  flowRateMlHr: z.number().int().min(1).max(5000).optional().nullable(),
  ivfAddons: z.string().max(500).optional().nullable(),
  bottles: z.number().int().min(1).max(100).optional().nullable(),
  nebMode: z.enum(['Single', 'Combined']).optional().nullable(),
  nebAgents: z
    .array(
      z.object({
        drugName: z.string().max(120),
        dose: z.string().max(80),
        diluent: z.string().max(120).optional().nullable(),
      }),
    )
    .max(10)
    .optional()
    .nullable(),
  injRoute: z.enum(['IM', 'IV', 'SC', 'ID']).optional().nullable(),
  adminMode: z.enum(['Direct', 'Mixed', 'Diluted']).optional().nullable(),
  adminFluid: z.string().max(120).optional().nullable(),
  adminNote: z.string().max(500).optional().nullable(),
});

const complaintSchema = z.object({
  complaint: z.string().max(300),
  duration: z.string().max(100).optional(),
  severity: z.enum(['Mild', 'Moderate', 'Severe']).optional(),
});

const secondaryDxSchema = z.object({
  code: z.string().max(20),
  description: z.string().max(300),
});

const consultationFields = {
  emrMode: z.enum(['fast', 'detailed']).optional().nullable(),
  chiefComplaints: z.string().max(5000).optional(),
  complaintList: z.array(complaintSchema).max(50).optional().nullable(),
  hpi: z.string().max(10000).optional().nullable(),
  pastHistory: z.string().max(10000).optional().nullable(),
  examFindings: z.string().max(10000).optional().nullable(),
  clinicalNotes: z.string().max(20000).optional(),
  icd10Code: z.string().trim().max(20).optional(),
  diagnosisText: z.string().max(500).optional(),
  secondaryDiagnoses: z.array(secondaryDxSchema).max(20).optional().nullable(),
  adviceLines: z.array(z.string().max(1000)).max(50).optional().nullable(),
  allergyOverrideReason: z.string().max(1000).optional().nullable(),
  prescriptions: z.array(prescriptionSchema).max(100).optional().default([]),
  orderedLabServiceIds: z.array(z.string().min(1)).max(50).optional().default([]),
  orderedProcedureServiceIds: z.array(z.string().min(1)).max(50).optional().default([]),
  observationRequested: z.boolean().optional(),
  observationReason: z.string().max(500).optional().nullable(),
  observationInstruction: z.string().max(2000).optional().nullable(),
  observationDurationMin: z.number().int().min(5).max(720).optional().nullable(),
  followupDate: isoDateSchema.optional().nullable(),
};

const draftSchema = z.object(consultationFields);

const signSchema = z.object({
  ...consultationFields,
  chiefComplaints: z.string().max(5000).optional().default(''),
  clinicalNotes: z.string().max(20000).optional().default(''),
  icd10Code: z.string().trim().max(20).optional().default(''),
  diagnosisText: z.string().max(500).optional().default(''),
  observationRequested: z.boolean().optional().default(false),
});

const addendumSchema = z.object({
  text: z.string().trim().min(1, 'Addendum text is required.').max(5000),
});

const adviceSchema = z.object({
  adviceText: z.string().trim().min(1, 'Advice text is required.').max(2000),
  source: z
    .enum(['EMR Advice', 'Vitals Alert', 'Post-Procedure', 'Consultation'])
    .optional()
    .default('EMR Advice'),
  priority: z.enum(['Routine', 'Important', 'Stat']).optional().default('Routine'),
});

const repeatVitalsSchema = z.object({
  reason: z.string().trim().max(1000).optional().nullable(),
});

const adverseClearSchema = z.object({
  observationId: z.string().min(1).optional().nullable(),
});

async function loadOwnedVisit(visitId: string, branchId: string, doctorId: string) {
  const visit = await prisma.visit.findFirst({ where: { id: visitId, branchId } });
  if (!visit) {
    throw new AppError(404, 'VISIT_NOT_FOUND', 'Visit not found.');
  }
  if (visit.doctorId !== doctorId) {
    throw new AppError(403, 'FORBIDDEN', 'This visit belongs to another doctor.');
  }
  return visit;
}

function jsonOrNull(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  if (value === undefined || value === null) return Prisma.JsonNull;
  return value as Prisma.InputJsonValue;
}

function lineData(line: z.infer<typeof prescriptionSchema>, sortOrder: number) {
  return {
    route: line.route ?? null,
    form: optionalText(line.form) ?? null,
    medicineName: line.medicineName,
    strength: line.strength ?? '',
    dosagePattern: line.dosagePattern ?? '',
    frequency: line.frequency ?? '',
    durationDays: line.durationDays ?? 1,
    qty: line.qty ?? 1,
    isChronicRefillable: line.isChronicRefillable ?? false,
    instructions: optionalText(line.instructions) ?? null,
    ivfFluid: optionalText(line.ivfFluid) ?? null,
    ivfVolumeMl: line.ivfVolumeMl ?? null,
    flowRateMlHr: line.flowRateMlHr ?? null,
    ivfAddons: optionalText(line.ivfAddons) ?? null,
    bottles: line.bottles ?? null,
    nebMode: line.nebMode ?? null,
    ...(line.nebAgents != null ? { nebAgents: line.nebAgents as Prisma.InputJsonValue } : {}),
    injRoute: line.injRoute ?? null,
    adminMode: line.adminMode ?? null,
    adminFluid: optionalText(line.adminFluid) ?? null,
    adminNote: optionalText(line.adminNote) ?? null,
    sortOrder,
  };
}

async function replaceConsultationLines(
  tx: Prisma.TransactionClient,
  consultationId: string,
  lines: z.infer<typeof prescriptionSchema>[],
) {
  await tx.prescriptionLine.deleteMany({ where: { consultationId } });
  const created = [];
  for (let i = 0; i < lines.length; i += 1) {
    created.push(
      await tx.prescriptionLine.create({
        data: { consultationId, ...lineData(lines[i]!, i) },
      }),
    );
  }
  return created;
}

async function recomputeInvoiceStatus(
  tx: Prisma.TransactionClient,
  invoiceId: string,
): Promise<void> {
  const invoice = await tx.invoice.findUnique({
    where: { id: invoiceId },
    include: { items: true, payments: true },
  });
  if (!invoice) return;
  const activeItems = invoice.items.filter((i) => !i.isCancelled);
  const gross = activeItems.reduce((s, i) => s + toCents(i.unitPrice) * i.qty, 0);
  const discounts =
    activeItems.reduce((s, i) => s + toCents(i.discount), 0) +
    toCents(invoice.overallDiscount);
  const net = Math.max(0, gross - discounts);
  const paid = invoice.payments
    .filter((p) => p.method !== 'credit_due')
    .reduce((s, p) => s + toCents(p.amount), 0);
  const balance = Math.max(0, net - paid);
  const status = balance === 0 ? 'paid' : paid > 0 ? 'partial' : 'pending';
  await tx.invoice.update({ where: { id: invoice.id }, data: { status } });
}

// ---------------------------------------------------------------------------
// Queue & aggregate read
// ---------------------------------------------------------------------------

emrRouter.get('/queue', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const doctorId = auth.staff.id;
  const visits = await prisma.visit.findMany({
    where: { branchId, doctorId, status: 'active' },
    orderBy: { registeredAt: 'desc' },
  });
  const tokens = await prisma.queueToken.findMany({
    where: { branchId, visit: { doctorId, status: 'active' } },
    include: {
      notes: { orderBy: { createdAt: 'asc' } },
      stageEvents: { orderBy: { enteredAt: 'asc' } },
    },
    orderBy: [{ priorityRank: 'asc' }, { issuedAt: 'asc' }],
  });
  res.status(200).json({
    visits: visits.map(serializeVisit),
    tokens: tokens.map(serializeQueueToken),
  });
});

emrRouter.get('/:id', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const visit = await loadOwnedVisit(routeParam(req, 'id'), branchId, auth.staff.id);
  const [
    patient,
    vitals,
    consultation,
    labOrders,
    pharmacyOrders,
    nursingMedOrders,
    nursingAdvice,
    procedures,
    observations,
    token,
  ] = await Promise.all([
    prisma.patient.findUnique({
      where: { id: visit.patientId },
      include: {
        allergies: true,
        comorbidities: true,
        medicines: { orderBy: { sortOrder: 'asc' } },
        documents: { orderBy: { uploadedAt: 'desc' } },
        notes: { orderBy: { createdAt: 'desc' } },
      },
    }),
    prisma.vitalsRecord.findUnique({ where: { visitId: visit.id } }),
    prisma.consultation.findUnique({
      where: { visitId: visit.id },
      include: {
        prescriptions: { orderBy: { sortOrder: 'asc' } },
        addenda: { orderBy: { createdAt: 'asc' } },
      },
    }),
    prisma.labOrder.findMany({ where: { visitId: visit.id }, orderBy: { orderedAt: 'desc' } }),
    prisma.pharmacyOrder.findMany({
      where: { visitId: visit.id },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { orderedAt: 'desc' },
    }),
    prisma.nursingMedAdminOrder.findMany({
      where: { visitId: visit.id },
      include: { consumablesUsed: true },
      orderBy: { orderedAt: 'desc' },
    }),
    prisma.nursingAdviceNote.findMany({ where: { visitId: visit.id }, orderBy: { sentAt: 'desc' } }),
    prisma.nursingProcedure.findMany({
      where: { visitId: visit.id },
      include: { consumables: true },
      orderBy: { orderedAt: 'desc' },
    }),
    prisma.nursingObservation.findMany({
      where: { visitId: visit.id },
      include: { repeatObservations: { orderBy: { time: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.queueToken.findUnique({
      where: { visitId: visit.id },
      include: {
        notes: { orderBy: { createdAt: 'asc' } },
        stageEvents: { orderBy: { enteredAt: 'asc' } },
      },
    }),
  ]);
  res.status(200).json({
    visit: serializeVisit(visit),
    ...(patient ? { patient: serializePatient(patient) } : {}),
    vitals: vitals ? serializeVitals(vitals) : null,
    consultation: consultation
      ? {
          ...serializeConsultation(consultation),
          addenda: (consultation.addenda ?? []).map(serializeAddendum),
        }
      : null,
    labOrders: labOrders.map(serializeLabOrder),
    pharmacyOrders: pharmacyOrders.map(serializeNursingMedOrderSafePharmacy),
    nursingMedOrders: nursingMedOrders.map(serializeNursingMedOrder),
    nursingAdvice: nursingAdvice.map(serializeNursingAdvice),
    procedures: procedures.map(serializeProcedure),
    observations: observations.map(serializeObservation),
    token: token ? serializeQueueToken(token) : null,
  });
});

function serializeNursingMedOrderSafePharmacy(order: {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  doctorId: string;
  items: Array<Record<string, unknown>>;
  totalAmount: Prisma.Decimal;
  status: string;
  dispensedBy: string | null;
  orderedAt: Date;
  dispensedAt: Date | null;
}) {
  return {
    id: order.id,
    visitId: order.visitId,
    patientId: order.patientId,
    branchId: order.branchId,
    doctorId: order.doctorId,
    items: order.items.map(serializePrescriptionLine),
    totalAmount: Number(order.totalAmount),
    status: order.status,
    dispensedBy: order.dispensedBy ?? undefined,
    orderedAt: order.orderedAt.toISOString(),
    dispensedAt: order.dispensedAt ? order.dispensedAt.toISOString() : undefined,
  };
}

// ---------------------------------------------------------------------------
// Consultation draft
// ---------------------------------------------------------------------------

emrRouter.put('/:id/consultation', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const visit = await loadOwnedVisit(routeParam(req, 'id'), branchId, auth.staff.id);
  const body = parseBody(draftSchema, req.body ?? {});

  const consultation = await prisma.$transaction(async (tx) => {
    const existing = await tx.consultation.findUnique({
      where: { visitId: visit.id },
      include: { prescriptions: { orderBy: { sortOrder: 'asc' } } },
    });
    if (existing?.isSigned) {
      throw new AppError(
        409,
        'CONSULTATION_SIGNED',
        'Signed consultations are locked; add an addendum instead.',
      );
    }
    const data: Prisma.ConsultationUpdateInput = {
      ...(body.emrMode !== undefined ? { emrMode: body.emrMode } : {}),
      ...(body.chiefComplaints !== undefined ? { chiefComplaints: body.chiefComplaints } : {}),
      ...(body.complaintList !== undefined
        ? { complaintList: jsonOrNull(body.complaintList) }
        : {}),
      ...(body.hpi !== undefined ? { hpi: optionalText(body.hpi) ?? null } : {}),
      ...(body.pastHistory !== undefined
        ? { pastHistory: optionalText(body.pastHistory) ?? null }
        : {}),
      ...(body.examFindings !== undefined
        ? { examFindings: optionalText(body.examFindings) ?? null }
        : {}),
      ...(body.clinicalNotes !== undefined ? { clinicalNotes: body.clinicalNotes } : {}),
      ...(body.icd10Code !== undefined ? { icd10Code: body.icd10Code } : {}),
      ...(body.diagnosisText !== undefined ? { diagnosisText: body.diagnosisText } : {}),
      ...(body.secondaryDiagnoses !== undefined
        ? { secondaryDiagnoses: jsonOrNull(body.secondaryDiagnoses) }
        : {}),
      ...(body.adviceLines !== undefined
        ? { adviceLines: jsonOrNull(body.adviceLines) }
        : {}),
      ...(body.allergyOverrideReason !== undefined
        ? { allergyOverrideReason: optionalText(body.allergyOverrideReason) ?? null }
        : {}),
      ...(body.orderedLabServiceIds !== undefined
        ? { orderedLabServiceIds: body.orderedLabServiceIds as Prisma.InputJsonValue }
        : {}),
      ...(body.orderedProcedureServiceIds !== undefined
        ? { orderedProcedureServiceIds: body.orderedProcedureServiceIds as Prisma.InputJsonValue }
        : {}),
      ...(body.observationRequested !== undefined
        ? { observationRequested: body.observationRequested }
        : {}),
      ...(body.observationReason !== undefined
        ? { observationReason: optionalText(body.observationReason) ?? null }
        : {}),
      ...(body.observationInstruction !== undefined
        ? { observationInstruction: optionalText(body.observationInstruction) ?? null }
        : {}),
      ...(body.observationDurationMin !== undefined
        ? { observationDurationMin: body.observationDurationMin }
        : {}),
      ...(body.followupDate !== undefined
        ? { followupDate: body.followupDate ? dateFromIso(body.followupDate) : null }
        : {}),
      status: 'in_progress',
    };
    const saved = existing
      ? await tx.consultation.update({ where: { id: existing.id }, data })
      : await tx.consultation.create({
          data: {
            ...(data as unknown as Prisma.ConsultationUncheckedCreateInput),
            visitId: visit.id,
            branchId,
            patientId: visit.patientId,
            doctorId: auth.staff.id,
            chiefComplaints: visit.reasonForVisit,
            clinicalNotes: '',
            icd10Code: '',
            diagnosisText: '',
          },
        });
    if (body.prescriptions !== undefined) {
      await replaceConsultationLines(tx, saved.id, body.prescriptions);
    }
    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'SAVE_CONSULTATION_DRAFT',
        entityType: 'consultation',
        entityId: saved.id,
        branchId,
        summary: `Saved consultation draft for visit ${visit.opCode}`,
        metadata: {
          ...requestAuditContext(req),
          visitId: visit.id,
          prescriptionCount: body.prescriptions?.length ?? existing?.prescriptions.length ?? 0,
        },
      },
      tx,
    );
    return tx.consultation.findUniqueOrThrow({
      where: { id: saved.id },
      include: {
        prescriptions: { orderBy: { sortOrder: 'asc' } },
        addenda: { orderBy: { createdAt: 'asc' } },
      },
    });
  });

  res.status(200).json({
    consultation: {
      ...serializeConsultation(consultation),
      addenda: (consultation.addenda ?? []).map(serializeAddendum),
    },
  });
});

// ---------------------------------------------------------------------------
// Sign consultation: lock record and dispatch orders in one transaction
// ---------------------------------------------------------------------------

emrRouter.post('/:id/consultation/sign', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const visit = await loadOwnedVisit(routeParam(req, 'id'), branchId, auth.staff.id);
  const body = parseBody(signSchema, req.body ?? {});
  const now = new Date();

  const outcome = await prisma.$transaction(async (tx) => {
    const [existing, patient, doctor] = await Promise.all([
      tx.consultation.findUnique({
        where: { visitId: visit.id },
        include: { prescriptions: true },
      }),
      tx.patient.findUniqueOrThrow({
        where: { id: visit.patientId },
        include: { allergies: true },
      }),
      tx.staffUser.findUniqueOrThrow({ where: { id: auth.staff.id } }),
    ]);
    if (existing?.isSigned) {
      throw new AppError(
        409,
        'CONSULTATION_ALREADY_SIGNED',
        'This consultation has already been signed.',
      );
    }

    // Allergy safety check: conflicting prescriptions require an override reason.
    const allergies = patient.allergies.map((a) => a.name);
    if (!patient.noKnownAllergies && allergies.length > 0) {
      const tokens = allergies.flatMap((a) =>
        a
          .toLowerCase()
          .split(/[\s,/()-]+/)
          .filter((w) => w.length >= 4),
      );
      const hits: string[] = [];
      for (const rx of body.prescriptions) {
        const hay = `${rx.medicineName} ${rx.ivfAddons ?? ''} ${rx.instructions ?? ''}`.toLowerCase();
        for (const token of tokens) {
          if (hay.includes(token)) {
            hits.push(`${rx.medicineName} matches allergy "${token}"`);
          }
        }
      }
      if (hits.length > 0 && !optionalText(body.allergyOverrideReason)) {
        throw new AppError(
          400,
          'ALLERGY_OVERRIDE_REQUIRED',
          `Allergy conflict requires an override reason: ${hits[0]}`,
        );
      }
    }

    // Services must exist before any orders are created.
    const labIds = [...new Set(body.orderedLabServiceIds)];
    const procIds = [...new Set(body.orderedProcedureServiceIds)];
    const services = await tx.serviceMaster.findMany({
      where: { id: { in: [...labIds, ...procIds] }, isActive: true },
    });
    const serviceById = new Map(services.map((s) => [s.id, s]));
    const missing = [...labIds, ...procIds].filter((id) => !serviceById.has(id));
    if (missing.length > 0) {
      throw validationError({
        orderedServices: `Unknown or inactive service ids: ${missing.join(', ')}`,
      });
    }

    const conData = {
      emrMode: body.emrMode ?? null,
      chiefComplaints: body.chiefComplaints,
      complaintList: jsonOrNull(body.complaintList),
      hpi: optionalText(body.hpi) ?? null,
      pastHistory: optionalText(body.pastHistory) ?? null,
      examFindings: optionalText(body.examFindings) ?? null,
      clinicalNotes: body.clinicalNotes,
      icd10Code: body.icd10Code,
      diagnosisText: body.diagnosisText,
      secondaryDiagnoses: jsonOrNull(body.secondaryDiagnoses),
      adviceLines: jsonOrNull(body.adviceLines),
      allergyOverrideReason: optionalText(body.allergyOverrideReason) ?? null,
      orderedLabServiceIds: labIds as Prisma.InputJsonValue,
      orderedProcedureServiceIds: procIds as Prisma.InputJsonValue,
      observationRequested: body.observationRequested,
      observationReason: optionalText(body.observationReason) ?? null,
      observationInstruction: optionalText(body.observationInstruction) ?? null,
      observationDurationMin: body.observationDurationMin ?? null,
      followupDate: body.followupDate ? dateFromIso(body.followupDate) : null,
      status: 'completed' as const,
      isSigned: true,
      signedAt: now,
      doctorId: auth.staff.id,
    };

    const consultation = existing
      ? await tx.consultation.update({ where: { id: existing.id }, data: conData })
      : await tx.consultation.create({
          data: {
            visitId: visit.id,
            branchId,
            patientId: visit.patientId,
            ...conData,
          },
        });

    const consultationLines = await replaceConsultationLines(
      tx,
      consultation.id,
      body.prescriptions,
    );
    const lineSnapshots = consultationLines.map(serializePrescriptionLine);
    const nursingRx = body.prescriptions
      .map((line, index) => ({ line, snapshot: lineSnapshots[index]!, index }))
      .filter((entry) => entry.line.route && NURSING_ROUTES.has(entry.line.route));
    const pharmacyRx = body.prescriptions
      .map((line, index) => ({ line, snapshot: lineSnapshots[index]!, index }))
      .filter((entry) => !entry.line.route || !NURSING_ROUTES.has(entry.line.route));

    // Lab orders
    const newLabs = [];
    for (const srvId of labIds) {
      const srv = serviceById.get(srvId)!;
      newLabs.push(
        await tx.labOrder.create({
          data: {
            visitId: visit.id,
            patientId: visit.patientId,
            branchId,
            doctorId: auth.staff.id,
            serviceId: srv.id,
            testName: srv.name,
            status: 'pending',
            orderedAt: now,
          },
        }),
      );
    }

    // Pharmacy order with server-calculated total from medicine master prices.
    const meds = await tx.medicineMaster.findMany({ where: { isActive: true } });
    let rxTotalCents = 0;
    for (const entry of pharmacyRx) {
      const med = meds.find((m) => entry.line.medicineName.startsWith(m.name));
      const unitCents = toCents(med?.unitPrice ?? 5);
      rxTotalCents += unitCents * (entry.line.qty ?? 1);
    }
    const rxTotalRupees = Math.round(rxTotalCents / 100);
    const pharmacyOrder = pharmacyRx.length
      ? await tx.pharmacyOrder.create({
          data: {
            visitId: visit.id,
            patientId: visit.patientId,
            branchId,
            doctorId: auth.staff.id,
            totalAmount: new Prisma.Decimal(rxTotalRupees.toFixed(2)),
            status: 'pending',
            orderedAt: now,
            items: {
              create: pharmacyRx.map((entry, i) => lineData(entry.line, i)),
            },
          },
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        })
      : null;

    // Nursing medication orders (snapshot pricing is intentionally not pre-priced).
    const newNursingMeds = [];
    for (const entry of nursingRx) {
      const route = entry.line.route as 'IVF' | 'Neb' | 'Inj' | 'Suppository';
      const r = entry.line;
      let summary = `${r.medicineName} (${r.strength})`;
      if (route === 'IVF') {
        summary = `${r.medicineName} in ${r.ivfFluid || 'NS 0.9%'} (${r.ivfVolumeMl || 100} ml) @ ${r.flowRateMlHr || 100} ml/hr`;
      } else if (route === 'Neb') {
        summary =
          r.nebMode === 'Combined' && r.nebAgents && r.nebAgents.length > 0
            ? `Combined Neb (${r.nebAgents.length} agents): ${r.nebAgents
                .map((a) => `${a.drugName} ${a.dose}`)
                .join(' + ')}`
            : `Nebulization: ${r.medicineName} ${r.strength} (${r.frequency})`;
      } else if (route === 'Inj') {
        summary = `Inj ${r.medicineName} ${r.strength} • ${r.injRoute || 'IV'} (${
          r.adminMode || 'Direct'
        }${r.adminFluid ? ` in ${r.adminFluid}` : ''})`;
      } else if (route === 'Suppository') {
        summary = `Suppository: ${r.medicineName} ${r.strength} • ${r.frequency}`;
      }
      let assignedNurseId = visit.assignedNurseId;
      if (!assignedNurseId) {
        const nurse = await tx.staffUser.findFirst({
          where: {
            role: 'nurse',
            active: true,
            OR: [{ defaultBranchId: branchId }, { allBranchesAccess: true }],
          },
          orderBy: { employeeCode: 'asc' },
        });
        assignedNurseId = nurse?.id ?? null;
      }
      newNursingMeds.push(
        await tx.nursingMedAdminOrder.create({
          data: {
            visitId: visit.id,
            patientId: visit.patientId,
            branchId,
            doctorId: auth.staff.id,
            route,
            summary,
            prescriptionLineId: consultationLines[entry.index]!.id,
            medDetails: entry.snapshot as unknown as Prisma.InputJsonValue,
            status: 'pending',
            assignedNurseId,
            orderedAt: now,
          },
        }),
      );
    }

    // EMR advice auto-sent to Nursing Advice Inbox.
    const newAdvice = [];
    const adviceLines = (body.adviceLines ?? []).map((l) => l.trim()).filter(Boolean);
    if (adviceLines.length > 0) {
      newAdvice.push(
        await tx.nursingAdviceNote.create({
          data: {
            visitId: visit.id,
            patientId: visit.patientId,
            branchId,
            doctorId: auth.staff.id,
            doctorName: doctor.fullName,
            source: 'EMR_Advice',
            adviceText: adviceLines.join(' • '),
            priority: 'Routine',
            sentAt: now,
          },
        }),
      );
    }

    // Procedure orders
    const newProcs = [];
    for (const srvId of procIds) {
      const srv = serviceById.get(srvId)!;
      const nurse = await tx.staffUser.findFirst({
        where: {
          role: 'nurse',
          active: true,
          OR: [{ defaultBranchId: branchId }, { allBranchesAccess: true }],
        },
        orderBy: { employeeCode: 'asc' },
      });
      newProcs.push(
        await tx.nursingProcedure.create({
          data: {
            visitId: visit.id,
            patientId: visit.patientId,
            branchId,
            orderSource: 'doctor_emr',
            orderedByDoctorId: auth.staff.id,
            instruction: `${srv.name} ordered by doctor.`,
            procedureType: srv.procedureType || 'Dressing',
            serviceId: srv.id,
            serviceName: srv.name,
            procedureRoom: 'Nursing Room-1',
            reason: 'Doctor Ordered',
            clinicalDiagnosis: body.diagnosisText || body.chiefComplaints,
            consentType: srv.consentRequired,
            consentAcknowledged: false,
            preCondition: '',
            postCondition: '',
            remarks: '',
            procedureFee: srv.defaultRate,
            consumablesTotal: new Prisma.Decimal('0.00'),
            status: 'pending',
            assignedNurseId: visit.assignedNurseId ?? nurse?.id ?? null,
            orderedAt: now,
          },
        }),
      );
    }

    // Observation referral
    const newObs = [];
    if (body.observationRequested) {
      const [lastVitals, openObsCount] = await Promise.all([
        tx.vitalsRecord.findUnique({ where: { visitId: visit.id } }),
        tx.nursingObservation.count({ where: { branchId, status: { not: 'completed' } } }),
      ]);
      const initialVitals = {
        bp: lastVitals?.bpSystolic
          ? `${lastVitals.bpSystolic} / ${lastVitals.bpDiastolic ?? 80}`
          : '120 / 80',
        pulse: lastVitals?.pulseBpm ?? 78,
        tempC: lastVitals?.tempC ?? 37.0,
        spo2: lastVitals?.spo2Pct ?? 98,
        respRate: lastVitals?.respRate ?? 18,
        painScore: lastVitals?.painScore ?? 2,
      };
      const nurse = await tx.staffUser.findFirst({
        where: {
          role: 'nurse',
          active: true,
          OR: [{ defaultBranchId: branchId }, { allBranchesAccess: true }],
        },
        orderBy: { employeeCode: 'asc' },
      });
      const firstRx = body.prescriptions[0];
      newObs.push(
        await tx.nursingObservation.create({
          data: {
            visitId: visit.id,
            patientId: visit.patientId,
            branchId,
            sourceAuth: 'Doctor_Referral',
            referredByDoctorId: auth.staff.id,
            bayNo: `Obs Bed ${openObsCount + 1}`,
            reason: optionalText(body.observationReason) ?? 'Post-Consultation Observation',
            clinicalDiagnosis: body.diagnosisText || body.chiefComplaints,
            doctorInstruction:
              optionalText(body.observationInstruction) ??
              'Monitor vitals and watch for adverse reaction.',
            medicationOrProcedure: firstRx?.medicineName || 'Observation',
            doseRouteFreq: firstRx?.frequency || 'As ordered',
            consentType: 'type_1',
            consentAcknowledged: false,
            expectedDurationMin: body.observationDurationMin ?? 30,
            initialBp: initialVitals.bp,
            initialPulse: initialVitals.pulse,
            initialTempC: new Prisma.Decimal(
              (toCents(initialVitals.tempC) / 100).toFixed(2),
            ),
            initialSpo2: initialVitals.spo2,
            initialRespRate: initialVitals.respRate,
            initialPainScore: initialVitals.painScore,
            adverseReaction: false,
            adverseDetails: '',
            finalCondition: 'Stable',
            complications: 'None',
            doctorReviewStatus: 'Not_Required',
            observationFee: new Prisma.Decimal('100.00'),
            status: 'waiting',
            assignedNurseId: visit.assignedNurseId ?? nurse?.id ?? null,
          },
        }),
      );
    }

    // Route the queue token to the next station.
    let nextLocation:
      | 'procedure'
      | 'observation'
      | 'laboratory'
      | 'pharmacy'
      | 'billing' = 'billing';
    if (newProcs.length > 0 || newNursingMeds.length > 0) nextLocation = 'procedure';
    else if (newObs.length > 0) nextLocation = 'observation';
    else if (newLabs.length > 0) nextLocation = 'laboratory';
    else if (pharmacyOrder) nextLocation = 'pharmacy';

    const token = await tx.queueToken.findUnique({
      where: { visitId: visit.id },
      include: { stageEvents: { orderBy: { enteredAt: 'asc' } } },
    });
    if (token) {
      const last = token.stageEvents[token.stageEvents.length - 1];
      if (last && !last.exitedAt) {
        await tx.tokenStageEvent.update({
          where: { id: last.id },
          data: { exitedAt: now },
        });
      }
      await tx.queueToken.update({
        where: { id: token.id },
        data: { currentLocation: nextLocation, status: 'waiting' },
      });
      await tx.tokenStageEvent.create({
        data: { tokenId: token.id, location: nextLocation, enteredAt: now },
      });
    }

    // Push ordered lab items to the visit invoice immediately.
    const invoice = await tx.invoice.findFirst({
      where: { visitId: visit.id, branchId },
      orderBy: { createdAt: 'asc' },
      include: { items: true },
    });
    if (invoice && newLabs.length > 0) {
      const startOrder = invoice.items.length;
      for (let i = 0; i < labIds.length; i += 1) {
        const srv = serviceById.get(labIds[i]!)!;
        await tx.invoiceItem.create({
          data: {
            invoiceId: invoice.id,
            billingDept: 'laboratory',
            description: srv.name,
            qty: 1,
            unitPrice: srv.defaultRate,
            discount: new Prisma.Decimal('0.00'),
            isCancelled: false,
            sortOrder: startOrder + i,
          },
        });
      }
      await recomputeInvoiceStatus(tx, invoice.id);
    }

    // Doctor follow-up task.
    let followUp = null;
    if (body.followupDate) {
      followUp = await tx.followUpTask.create({
        data: {
          branchId,
          patientId: visit.patientId,
          visitId: visit.id,
          source: 'doctor',
          reasonDetails: `${body.diagnosisText || 'Follow-up review'} with ${doctor.fullName}`,
          dueDate: dateFromIso(body.followupDate),
          priority: 'Medium',
          assignedTo: 'Reception',
          status: 'Scheduled',
        },
      });
    }

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'SIGN_CONSULTATION',
        entityType: 'consultation',
        entityId: consultation.id,
        branchId,
        summary: `Consultation signed for ${visit.opCode} (${body.diagnosisText || 'Diagnosis recorded'})`,
        metadata: {
          ...requestAuditContext(req),
          visitId: visit.id,
          patientId: visit.patientId,
          labOrders: newLabs.length,
          pharmacyOrderId: pharmacyOrder?.id ?? null,
          nursingMedOrders: newNursingMeds.length,
          procedures: newProcs.length,
          observationId: newObs[0]?.id ?? null,
          nextLocation,
          followUpId: followUp?.id ?? null,
        },
      },
      tx,
    );

    const savedConsultation = await tx.consultation.findUniqueOrThrow({
      where: { id: consultation.id },
      include: {
        prescriptions: { orderBy: { sortOrder: 'asc' } },
        addenda: { orderBy: { createdAt: 'asc' } },
      },
    });

    return {
      consultation: savedConsultation,
      labOrders: newLabs,
      pharmacyOrder,
      nursingMedOrders: newNursingMeds,
      nursingAdvice: newAdvice,
      procedures: newProcs,
      observations: newObs,
      followUp,
      nextLocation,
    };
  });

  res.status(200).json({
    ok: true,
    consultation: serializeConsultation(outcome.consultation),
    labOrders: outcome.labOrders.map(serializeLabOrder),
    pharmacyOrders: outcome.pharmacyOrder ? [serializePharmacyOrderSafe(outcome.pharmacyOrder)] : [],
    nursingMedOrders: outcome.nursingMedOrders.map((o) =>
      serializeNursingMedOrder({ ...o, consumablesUsed: [] }),
    ),
    nursingAdvice: outcome.nursingAdvice.map(serializeNursingAdvice),
    procedures: outcome.procedures.map((p) => serializeProcedure({ ...p, consumables: [] })),
    observations: outcome.observations.map((o) =>
      serializeObservation({ ...o, repeatObservations: [] }),
    ),
    followUpId: outcome.followUp?.id ?? null,
    nextLocation: outcome.nextLocation,
  });
});

function serializePharmacyOrderSafe(order: {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  doctorId: string;
  items: Array<Record<string, unknown>>;
  totalAmount: Prisma.Decimal;
  status: string;
  dispensedBy: string | null;
  orderedAt: Date;
  dispensedAt: Date | null;
}) {
  return serializeNursingMedOrderSafePharmacy(order);
}

// ---------------------------------------------------------------------------
// Addenda (append-only, only after signing)
// ---------------------------------------------------------------------------

emrRouter.post('/:id/consultation/addenda', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const visit = await loadOwnedVisit(routeParam(req, 'id'), branchId, auth.staff.id);
  const body = parseBody(addendumSchema, req.body ?? {});

  const addendum = await prisma.$transaction(async (tx) => {
    const consultation = await tx.consultation.findUnique({
      where: { visitId: visit.id },
    });
    if (!consultation || !consultation.isSigned) {
      throw new AppError(
        409,
        'CONSULTATION_NOT_SIGNED',
        'Addenda can only be added to a signed consultation.',
      );
    }
    const created = await tx.consultationAddendum.create({
      data: {
        consultationId: consultation.id,
        text: body.text,
        authorId: auth.staff.id,
        authorName: auth.staff.fullName,
      },
    });
    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'ADD_CONSULTATION_ADDENDUM',
        entityType: 'consultation',
        entityId: consultation.id,
        branchId,
        summary: `Addendum added to signed consultation for ${visit.opCode}`,
        metadata: { ...requestAuditContext(req), addendumId: created.id },
      },
      tx,
    );
    return created;
  });

  res.status(201).json({ addendum: serializeAddendum(addendum) });
});

// ---------------------------------------------------------------------------
// Advice, repeat vitals and adverse-event clearance
// ---------------------------------------------------------------------------

emrRouter.post('/:id/advice', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const visit = await loadOwnedVisit(routeParam(req, 'id'), branchId, auth.staff.id);
  const body = parseBody(adviceSchema, req.body ?? {});
  const sourceKey = keyOf(NURSING_ADVICE_SOURCE_INPUT, body.source)!;
  const priorityKey = keyOf(ADVICE_PRIORITY_INPUT, body.priority)!;
  const now = new Date();

  const note = await prisma.$transaction(async (tx) => {
    const created = await tx.nursingAdviceNote.create({
      data: {
        visitId: visit.id,
        patientId: visit.patientId,
        branchId,
        doctorId: auth.staff.id,
        doctorName: auth.staff.fullName,
        source: sourceKey,
        adviceText: body.adviceText,
        priority: priorityKey,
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
        summary: `Sent ${body.source} note to Nursing Station`,
        metadata: { ...requestAuditContext(req), visitId: visit.id, priority: body.priority },
      },
      tx,
    );
    return created;
  });

  res.status(201).json({ advice: serializeNursingAdvice(note) });
});

emrRouter.post('/:id/repeat-vitals', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const visit = await loadOwnedVisit(routeParam(req, 'id'), branchId, auth.staff.id);
  const body = parseBody(repeatVitalsSchema, req.body ?? {});
  const now = new Date();
  const text =
    optionalText(body.reason) ??
    `Please record Repeat Vitals check for ${visit.opCode} during/after consultation.`;

  const note = await prisma.$transaction(async (tx) => {
    const created = await tx.nursingAdviceNote.create({
      data: {
        visitId: visit.id,
        patientId: visit.patientId,
        branchId,
        doctorId: auth.staff.id,
        doctorName: auth.staff.fullName,
        source: 'Vitals_Alert',
        adviceText: text,
        priority: 'Important',
        sentAt: now,
      },
    });
    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'REPEAT_VITALS_REQUEST',
        entityType: 'nursingAdvice',
        entityId: created.id,
        branchId,
        summary: `Doctor requested repeat vitals for ${visit.opCode}`,
        metadata: { ...requestAuditContext(req), visitId: visit.id },
      },
      tx,
    );
    return created;
  });

  res.status(201).json({ advice: serializeNursingAdvice(note) });
});

emrRouter.post('/:id/adverse-clear', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const visit = await loadOwnedVisit(routeParam(req, 'id'), branchId, auth.staff.id);
  const body = parseBody(adverseClearSchema, req.body ?? {});

  const observation = await prisma.$transaction(async (tx) => {
    const existing = body.observationId
      ? await tx.nursingObservation.findFirst({
          where: { id: body.observationId, visitId: visit.id, branchId },
        })
      : await tx.nursingObservation.findFirst({
          where: {
            visitId: visit.id,
            branchId,
            doctorReviewStatus: 'Pending_Doctor_Review',
          },
          orderBy: { createdAt: 'desc' },
        });
    if (!existing) {
      throw new AppError(404, 'OBSERVATION_NOT_FOUND', 'Observation requiring review not found.');
    }
    const updated = await tx.nursingObservation.update({
      where: { id: existing.id },
      data: { doctorReviewStatus: 'Reviewed_Cleared' },
      include: { repeatObservations: { orderBy: { time: 'asc' } } },
    });
    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'CLEAR_OBSERVATION',
        entityType: 'nursingObservation',
        entityId: updated.id,
        branchId,
        summary: `Observation ${updated.bayNo} cleared by Doctor for discharge`,
        metadata: {
          ...requestAuditContext(req),
          visitId: visit.id,
          previousStatus: existing.doctorReviewStatus,
        },
      },
      tx,
    );
    return updated;
  });

  res.status(200).json({ observation: serializeObservation(observation) });
});

// ---------------------------------------------------------------------------
// Doctor's visit queue
// ---------------------------------------------------------------------------

emrRouter.get('/queue', async (req: Request, res: Response) => {
  const auth = req.auth!;
  const branchId = auth.session.activeBranchId;
  const date = parseDateQuery(req.query.date, 'date') ?? todayIso();
  const queueDate = dateFromIso(date);

  // Get visits that are active and assigned to this doctor
  const visits = await prisma.visit.findMany({
    where: {
      branchId,
      doctorId: auth.staff.id,
      status: 'active',
      registeredAt: { gte: queueDate },
    },
    include: {
      patient: true,
      token: true,
    },
    orderBy: { registeredAt: 'asc' },
  });

  // Filter out visits that already have signed consultations
  const signedVisitIds = await prisma.consultation
    .findMany({
      where: {
        visitId: { in: visits.map((v) => v.id) },
        status: 'completed',
      },
      select: { visitId: true },
    })
    .then((rows) => new Set(rows.map((r) => r.visitId)));

  const queueVisits = visits.filter((v) => !signedVisitIds.has(v.id));

  res.status(200).json({ visits: queueVisits.map(serializeVisit) });
});
