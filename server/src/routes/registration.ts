import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requestAuditContext, writeAuditLog } from '../lib/audit.js';
import { dateFromIso, todayIso } from '../lib/defaults.js';
import { AppError, validationError } from '../lib/errors.js';
import {
  allocateInvoiceNo,
  allocateOpCode,
  allocatePatientPid,
  allocateTokenNumber,
  allocateVisitCode,
} from '../lib/ids.js';
import { prisma } from '../lib/prisma.js';
import {
  AGE_UNITS,
  OUTPATIENT_PURPOSE_INPUT,
  PATIENT_MEDICINE_SOURCES,
  PAYMENT_METHODS,
  SEX_VALUES,
  TRIAGE_LEVELS,
  VISIT_SOURCE_INPUT,
  VISIT_TYPE_INPUT,
  isoDateSchema,
  keyOf,
  optionalText,
  parseBody,
  parseLimit,
  routeParam,
  triageRank,
} from '../lib/validation.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import {
  serializeInvoice,
  serializePatient,
  serializeQueueToken,
  serializeVisit,
} from '../services/serialize.js';
import { upload } from '../lib/upload.js';

export const registrationRouter = Router();

const FRONT_DESK_ROLES = ['super_admin', 'branch_manager', 'receptionist'] as const;
const PATIENT_CREATE_ROLES = [...FRONT_DESK_ROLES, 'doctor'] as const;

const patientInclude = {
  allergies: true,
  comorbidities: true,
  medicines: { orderBy: { sortOrder: 'asc' as const } },
  documents: { orderBy: { uploadedAt: 'desc' as const } },
  notes: { orderBy: { createdAt: 'desc' as const } },
};

function toCents(value: number): number {
  return Math.round(value * 100);
}

function moneyField(required = false) {
  const base = z.number().finite().min(0).max(10_000_000);
  return required ? base : base.optional().default(0);
}

const patientSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  mobile: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number starting with 6-9.'),
  alternatePhone: z.string().trim().max(20).optional().nullable(),
  place: z.string().trim().min(2, 'Place is required.').max(120),
  dob: isoDateSchema,
  dobIsEstimated: z.boolean().default(false),
  ageValue: z.number().int().min(0).max(120),
  ageUnit: z.enum(AGE_UNITS),
  sex: z.enum(SEX_VALUES),
  bloodGroup: z.string().trim().max(10).optional().nullable(),
  idProofType: z.string().trim().max(40).optional().nullable(),
  idProofNo: z.string().trim().max(40).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  pinCode: z
    .string()
    .trim()
    .regex(/^[1-9]\d{5}$/, 'PIN Code must be a valid 6-digit number.')
    .optional()
    .nullable()
    .or(z.literal('')),
  guardianName: z.string().trim().max(120).optional().nullable(),
  guardianRelationship: z.string().trim().max(60).optional().nullable(),
  guardianMobile: z.string().trim().max(20).optional().nullable(),
  noKnownAllergies: z.boolean(),
  allergies: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  noKnownComorbidities: z.boolean(),
  comorbidities: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  noCurrentMedicines: z.boolean(),
  currentMedicines: z
    .array(
      z.object({
        medicineLabel: z.string().trim().min(1).max(160),
        strength: z.string().trim().max(80).default(''),
        frequency: z.string().trim().max(80).default(''),
        sourceKind: z.enum(PATIENT_MEDICINE_SOURCES).default('patient_reported'),
      }),
    )
    .max(50)
    .default([]),
  clinicalInfoVerified: z.boolean().default(false),
  whatsappOptIn: z.boolean().default(true),
});

const registerVisitSchema = z.object({
  existingPatientId: z.string().min(1).optional().nullable(),
  appointmentId: z.string().min(1).optional().nullable(),
  patient: patientSchema,
  visitType: z.enum(['New Visit', 'Revisit', 'Renewal', 'Outpatient']),
  outpatientPurpose: z
    .enum(['Laboratory', 'Pharmacy', 'Procedure / Dressing'])
    .optional()
    .nullable(),
  departmentId: z.string().min(1),
  doctorId: z.string().min(1),
  assignedNurseId: z.string().min(1).optional().nullable(),
  source: z.enum([
    'Walk-in',
    'Appointment',
    'Phone Booking',
    'WhatsApp Booking',
    'Emergency',
    'Doctor Referral',
    'Health Camp',
  ]),
  reasonForVisit: z.string().max(500).optional().default(''),
  triage: z.enum(TRIAGE_LEVELS).optional().default('routine'),
  charges: z.object({
    consultationFee: z.number().finite().min(0).max(10_000_000).optional().default(0),
    consultationDiscount: moneyField(),
    pharmacyCharge: moneyField(),
    labCharge: moneyField(),
    procedureCharge: moneyField(),
  }),
  payments: z
    .array(
      z.object({
        method: z.enum(PAYMENT_METHODS),
        amount: z.number().finite().min(0).max(10_000_000),
        referenceNo: z.string().trim().max(80).optional().nullable(),
        approvedBy: z.string().trim().max(120).optional().nullable(),
      }),
    )
    .max(10)
    .default([]),
  discountApprovedBy: z.string().trim().max(120).optional().nullable(),
  generateToken: z.boolean(),
});

const quickPatientSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/),
  ageValue: z.number().int().min(0).max(120),
  sex: z.enum(SEX_VALUES),
  place: z.string().trim().max(120).optional().default('Kozhikode'),
});

function validatePatientRules(p: z.infer<typeof patientSchema>): void {
  const fields: Record<string, string> = {};
  if (!p.noKnownAllergies && p.allergies.length === 0) {
    fields.allergies = 'Add known allergies or mark no known allergies.';
  }
  if (p.ageUnit === 'Years' && p.ageValue < 18) {
    if (!p.guardianName || p.guardianName.trim().length < 2) {
      fields.guardianName = 'Guardian name is required for patients under 18.';
    }
    if (!p.guardianRelationship) {
      fields.guardianRelationship = 'Guardian relationship is required for patients under 18.';
    }
    if (!/^[6-9]\d{9}$/.test((p.guardianMobile ?? '').replace(/\D/g, ''))) {
      fields.guardianMobile = 'Valid guardian mobile is required for patients under 18.';
    }
  }
  if (Object.keys(fields).length > 0) throw validationError(fields);
}

function patientScalarData(p: z.infer<typeof patientSchema>) {
  return {
    fullName: p.fullName,
    mobile: p.mobile,
    alternatePhone: optionalText(p.alternatePhone) ?? null,
    place: p.place,
    dob: dateFromIso(p.dob),
    dobIsEstimated: p.dobIsEstimated,
    ageValue: p.ageValue,
    ageUnit: p.ageUnit,
    sex: p.sex,
    bloodGroup: optionalText(p.bloodGroup) ?? null,
    idProofType: optionalText(p.idProofType) ?? null,
    idProofNo: optionalText(p.idProofNo) ?? null,
    address: optionalText(p.address) ?? null,
    pinCode: optionalText(p.pinCode) ?? null,
    guardianName: optionalText(p.guardianName) ?? null,
    guardianRelationship: optionalText(p.guardianRelationship) ?? null,
    guardianMobile: optionalText(p.guardianMobile) ?? null,
    noKnownAllergies: p.noKnownAllergies,
    noKnownComorbidities: p.noKnownComorbidities,
    noCurrentMedicines: p.noCurrentMedicines,
    clinicalInfoVerified: p.clinicalInfoVerified,
    whatsappOptIn: p.whatsappOptIn,
  };
}

function patientRelationCreates(p: z.infer<typeof patientSchema>) {
  return {
    allergies: {
      create: p.allergies.map((name) => ({ name })),
    },
    comorbidities: {
      create: p.comorbidities.map((name) => ({ name })),
    },
    medicines: {
      create: p.currentMedicines.map((m, index) => ({
        medicineLabel: m.medicineLabel,
        strength: m.strength,
        frequency: m.frequency,
        sourceKind: m.sourceKind,
        sortOrder: index,
      })),
    },
  };
}

async function replacePatientRelations(
  tx: Prisma.TransactionClient,
  patientId: string,
  p: z.infer<typeof patientSchema>,
): Promise<void> {
  await tx.patientAllergy.deleteMany({ where: { patientId } });
  await tx.patientComorbidity.deleteMany({ where: { patientId } });
  await tx.patientMedicine.deleteMany({ where: { patientId } });
  if (p.allergies.length > 0) {
    await tx.patientAllergy.createMany({
      data: p.allergies.map((name) => ({ patientId, name })),
    });
  }
  if (p.comorbidities.length > 0) {
    await tx.patientComorbidity.createMany({
      data: p.comorbidities.map((name) => ({ patientId, name })),
    });
  }
  if (p.currentMedicines.length > 0) {
    await tx.patientMedicine.createMany({
      data: p.currentMedicines.map((m, index) => ({
        patientId,
        medicineLabel: m.medicineLabel,
        strength: m.strength,
        frequency: m.frequency,
        sourceKind: m.sourceKind,
        sortOrder: index,
      })),
    });
  }
}

/** Active patient directory search limited to the active branch. */
registrationRouter.get(
  '/patients/search',
  authenticate,
  requireAuth,
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const qRaw = req.query.q;
    if (qRaw !== undefined && typeof qRaw !== 'string') {
      throw validationError({ q: 'Search query must be a single string.' });
    }
    const q = (qRaw ?? '').trim().slice(0, 100);
    const limit = parseLimit(req.query.limit, 10, 50);
    if (!q) {
      res.status(200).json({ patients: [], query: q, limit, total: 0, page: 1, totalPages: 0 });
      return;
    }
    const patients = await prisma.patient.findMany({
      where: {
        deletedAt: null,
        AND: [
          { OR: [{ homeBranchId: branchId }, { visits: { some: { branchId } } }] },
          {
            OR: [
              { fullName: { contains: q, mode: 'insensitive' } },
              { mobile: { contains: q } },
              { pid: { contains: q, mode: 'insensitive' } },
              { latestOpCode: { contains: q, mode: 'insensitive' } },
            ],
          },
        ],
      },
      include: patientInclude,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    res.status(200).json({ patients: patients.map(serializePatient), query: q, limit, total: patients.length, page: 1, totalPages: 1 });
  },
);

/** Paginated patient search with page/limit for Patient 360. */
registrationRouter.get(
  '/patients/paginated',
  authenticate,
  requireAuth,
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const qRaw = req.query.q;
    if (qRaw !== undefined && typeof qRaw !== 'string') {
      throw validationError({ q: 'Search query must be a single string.' });
    }
    const q = (qRaw ?? '').trim().slice(0, 100);
    const limit = parseLimit(req.query.limit, 20, 100);
    const pageRaw = req.query.page;
    const page = pageRaw && typeof pageRaw === 'string' ? Math.max(1, parseInt(pageRaw, 10)) : 1;
    const skip = (page - 1) * limit;

    // Build base where clause - match the pattern from the existing search endpoint
    const where: Prisma.PatientWhereInput = q
      ? {
          deletedAt: null,
          AND: [
            { OR: [{ homeBranchId: branchId }, { visits: { some: { branchId } } }] },
            {
              OR: [
                { fullName: { contains: q, mode: 'insensitive' } },
                { mobile: { contains: q } },
                { pid: { contains: q, mode: 'insensitive' } },
                { latestOpCode: { contains: q, mode: 'insensitive' } },
              ],
            },
          ],
        }
      : {
          deletedAt: null,
          AND: [
            { OR: [{ homeBranchId: branchId }, { visits: { some: { branchId } } }] },
          ],
        };

    const [patients, total] = await Promise.all([
      prisma.patient.findMany({
        where,
        include: patientInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.patient.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      patients: patients.map(serializePatient),
      query: q,
      limit,
      page,
      total,
      totalPages,
    });
  },
);

/** Quick-create a patient with a server-generated PID and OP preview code. */
registrationRouter.post(
  '/patients',
  authenticate,
  requireAuth,
  requireRole(...PATIENT_CREATE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(quickPatientSchema, req.body ?? {});
    const year = new Date().getUTCFullYear() - body.ageValue;

    const result = await prisma.$transaction(async (tx) => {
      const op = await allocateOpCode(tx, branchId);
      const pid = await allocatePatientPid(tx, branchId);
      const patient = await tx.patient.create({
        data: {
          pid: pid.formatted,
          latestOpCode: op.formatted,
          fullName: body.fullName,
          mobile: body.mobile,
          place: body.place || 'Kozhikode',
          dob: new Date(`${year}-01-01T00:00:00.000Z`),
          dobIsEstimated: true,
          ageValue: body.ageValue,
          ageUnit: 'Years',
          sex: body.sex,
          noKnownAllergies: true,
          noKnownComorbidities: true,
          noCurrentMedicines: true,
          whatsappOptIn: true,
          homeBranchId: branchId,
          createdById: auth.staff.id,
          createdBy: auth.staff.fullName,
          assignedReceptionistId:
            auth.staff.role === 'receptionist' ? auth.staff.id : null,
        },
        include: patientInclude,
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'CREATE_PATIENT',
          entityType: 'patient',
          entityId: patient.id,
          branchId,
          summary: `Quick-created patient ${patient.fullName} (${patient.pid})`,
          metadata: { ...requestAuditContext(req), pid: patient.pid, opCode: op.formatted },
        },
        tx,
      );
      return patient;
    });

    res.status(201).json({ patient: serializePatient(result) });
  },
);

/**
 * Register an OP visit. Runs as a single transaction: patient create/update,
 * visible IDs, visit, queue token, pending vitals, invoice and payments.
 */
registrationRouter.post(
  '/visits/register',
  authenticate,
  requireAuth,
  requireRole(...FRONT_DESK_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(registerVisitSchema, req.body ?? {});
    validatePatientRules(body.patient);

    const isOutpatient = body.visitType === 'Outpatient';
    if (!isOutpatient && body.reasonForVisit.trim().length === 0) {
      throw validationError({ reasonForVisit: 'Reason for visit is required.' });
    }
    if (isOutpatient && !body.outpatientPurpose) {
      throw validationError({ outpatientPurpose: 'Outpatient purpose is required.' });
    }
    const visitTypeKey = keyOf(VISIT_TYPE_INPUT, body.visitType)!;
    const outpatientKey = body.outpatientPurpose
      ? keyOf(OUTPATIENT_PURPOSE_INPUT, body.outpatientPurpose)!
      : undefined;
    const sourceKey = keyOf(VISIT_SOURCE_INPUT, body.source)!;

    const outcome = await prisma.$transaction(async (tx) => {
      const [department, doctor, nurses, appointment] = await Promise.all([
        tx.department.findFirst({ where: { id: body.departmentId, branchId } }),
        tx.staffUser.findFirst({
          where: {
            id: body.doctorId,
            role: 'doctor',
            active: true,
            OR: [{ defaultBranchId: branchId }, { allBranchesAccess: true }],
          },
        }),
        tx.staffUser.findMany({
          where: {
            role: 'nurse',
            active: true,
            OR: [{ defaultBranchId: branchId }, { allBranchesAccess: true }],
          },
          orderBy: { employeeCode: 'asc' },
        }),
        body.appointmentId
          ? tx.appointment.findFirst({ where: { id: body.appointmentId, branchId } })
          : Promise.resolve(null),
      ]);
      if (!department) {
        throw new AppError(404, 'DEPARTMENT_NOT_FOUND', 'Department not found in this branch.');
      }
      if (!doctor) {
        throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Doctor not available in this branch.');
      }
      let assignedNurseId = body.assignedNurseId ?? null;
      if (assignedNurseId) {
        if (!nurses.some((n) => n.id === assignedNurseId)) {
          throw new AppError(404, 'NURSE_NOT_FOUND', 'Nurse not available in this branch.');
        }
      } else {
        const visitCount = await tx.visit.count({ where: { branchId } });
        assignedNurseId =
          nurses.length > 0 ? nurses[visitCount % nurses.length]!.id : null;
      }

      if (body.appointmentId) {
        if (!appointment) {
          throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Appointment not found in this branch.');
        }
        if (!['booked', 'checked_in'].includes(appointment.status)) {
          throw new AppError(
            409,
            'APPOINTMENT_NOT_BOOKABLE',
            `Appointment ${appointment.aptCode} cannot be checked in (status: ${appointment.status}).`,
          );
        }
        if (
          body.existingPatientId &&
          appointment.patientId !== body.existingPatientId
        ) {
          throw new AppError(
            409,
            'APPOINTMENT_PATIENT_MISMATCH',
            'Appointment belongs to a different patient.',
          );
        }
        if (!body.existingPatientId) {
          throw new AppError(
            400,
            'APPOINTMENT_REQUIRES_EXISTING_PATIENT',
            'Check-in requires the booked patient.',
          );
        }
      }

      // Server-authoritative consultation fee from the doctor's fee schedule.
      const baseConsultFee = isOutpatient
        ? 0
        : body.visitType === 'Revisit'
          ? Number(doctor.consultFeeRevisit ?? 300)
          : body.visitType === 'Renewal'
            ? Number(doctor.consultFeeRenewal ?? 400)
            : Number(doctor.consultFeeNew ?? 500);
      const consultDiscount = isOutpatient ? 0 : body.charges.consultationDiscount;
      if (consultDiscount > baseConsultFee) {
        throw validationError({
          'charges.consultationDiscount': 'Consultation discount cannot exceed consultation fee.',
        });
      }
      const discountPct = baseConsultFee > 0 ? (consultDiscount / baseConsultFee) * 100 : 0;
      const hasCreditPayment = body.payments.some(
        (p) => p.method === 'credit_due' && p.amount > 0,
      );
      if ((discountPct > 20 || hasCreditPayment) && !optionalText(body.discountApprovedBy)) {
        throw new AppError(
          400,
          'AUTHORIZATION_REQUIRED',
          'Authorization is required for credit sale or discount above 20%.',
        );
      }

      let patient = body.existingPatientId
        ? await tx.patient.findFirst({
            where: { id: body.existingPatientId, deletedAt: null },
            include: patientInclude,
          })
        : null;
      if (body.existingPatientId) {
        if (!patient) {
          throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found.');
        }
        const [hasHome, hasVisit] = await Promise.all([
          Promise.resolve(patient.homeBranchId === branchId),
          tx.visit.count({ where: { patientId: patient.id, branchId } }).then((c) => c > 0),
        ]);
        if (!hasHome && !hasVisit) {
          throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found in this branch.');
        }
      } else {
        const duplicate = await tx.patient.findFirst({
          where: {
            deletedAt: null,
            mobile: body.patient.mobile,
            fullName: { equals: body.patient.fullName, mode: 'insensitive' },
          },
        });
        if (duplicate) {
          throw new AppError(
            409,
            'DUPLICATE_PATIENT',
            `Duplicate patient detected: ${duplicate.fullName} (${duplicate.pid}) already exists with this mobile.`,
          );
        }
      }

      // Supplier/patient soft-delete branch check happens above.
      const effectivePatientId = patient?.id ?? null;
      if (body.generateToken && effectivePatientId) {
        const activeToken = await tx.queueToken.findFirst({
          where: {
            branchId,
            visit: { patientId: effectivePatientId },
            status: { in: ['waiting', 'called', 'in_progress', 'on_hold'] },
          },
        });
        if (activeToken) {
          throw new AppError(
            409,
            'ACTIVE_TOKEN_EXISTS',
            `Patient already has an active token (${activeToken.tokenNumber}) in today's queue.`,
          );
        }
      }

      const now = new Date();
      const queueDate = dateFromIso(todayIso(now));
      const op = await allocateOpCode(tx, branchId, now);
      const visitIdCode = await allocateVisitCode(tx, branchId);
      const opCode = op.formatted;

      const scalar = patientScalarData(body.patient);
      if (patient) {
        patient = await tx.patient.update({
          where: { id: patient.id },
          data: { ...scalar, latestOpCode: opCode },
          include: patientInclude,
        });
        await replacePatientRelations(tx, patient.id, body.patient);
        patient = await tx.patient.findUniqueOrThrow({
          where: { id: patient.id },
          include: patientInclude,
        });
      } else {
        const pid = await allocatePatientPid(tx, branchId);
        patient = await tx.patient.create({
          data: {
            ...scalar,
            pid: pid.formatted,
            latestOpCode: opCode,
            homeBranchId: branchId,
            createdById: auth.staff.id,
            createdBy: auth.staff.fullName,
            assignedReceptionistId:
              auth.staff.role === 'receptionist' ? auth.staff.id : null,
            ...patientRelationCreates(body.patient),
          },
          include: patientInclude,
        });
      }

      const reasonForVisit =
        body.reasonForVisit.trim() ||
        (isOutpatient
          ? `Direct Outpatient (${body.outpatientPurpose ?? 'Laboratory'})`
          : 'OP Consultation');

      const visit = await tx.visit.create({
        data: {
          opCode,
          visitCode: visitIdCode.formatted,
          branchId,
          patientId: patient.id,
          appointmentId: appointment?.id ?? null,
          departmentId: department.id,
          doctorId: doctor.id,
          visitType: visitTypeKey,
          outpatientPurpose:
            isOutpatient && outpatientKey ? outpatientKey : null,
          source: sourceKey,
          reasonForVisit,
          status: 'active',
          triage: body.triage,
          registeredById: auth.staff.id,
          registeredBy: auth.staff.fullName,
          registeredByCode: auth.staff.employeeCode,
          assignedNurseId,
          registeredAt: now,
        },
      });

      let token = null;
      if (body.generateToken) {
        const tokenAlloc = await allocateTokenNumber(tx, branchId, queueDate);
        const firstLocation = isOutpatient
          ? body.outpatientPurpose === 'Laboratory'
            ? 'laboratory'
            : body.outpatientPurpose === 'Procedure / Dressing'
              ? 'procedure'
              : 'billing'
          : 'nurse_station';
        token = await tx.queueToken.create({
          data: {
            visitId: visit.id,
            branchId,
            queueDate,
            tokenNumber: tokenAlloc.formatted,
            currentLocation: firstLocation,
            status: 'waiting',
            priorityRank: triageRank(body.triage),
            issuedAt: now,
            stageEvents: {
              create: [
                {
                  location: 'reception',
                  enteredAt: now,
                  exitedAt: now,
                  handledBy: auth.staff.fullName,
                },
                { location: firstLocation, enteredAt: now },
              ],
            },
          },
          include: {
            notes: true,
            stageEvents: { orderBy: { enteredAt: 'asc' } },
          },
        });
        if (!isOutpatient) {
          await tx.vitalsRecord.create({
            data: {
              visitId: visit.id,
              patientId: patient.id,
              branchId,
              spo2OnOxygen: false,
              triage: body.triage,
              status: 'pending',
              assignedNurseId,
              startedAt: now,
            },
          });
        }
      }

      if (appointment) {
        await tx.appointment.update({
          where: { id: appointment.id },
          data: { status: 'checked_in' },
        });
      }

      // Build invoice lines server-side.
      const items: Array<{
        billingDept: 'doctor' | 'pharmacy' | 'laboratory' | 'procedure';
        description: string;
        qty: number;
        unitPrice: number;
        discount: number;
      }> = [];
      const approvedBy = optionalText(body.discountApprovedBy);
      if (!isOutpatient) {
        items.push({
          billingDept: 'doctor',
          description: `Consultation – ${doctor.fullName} (${body.visitType})${
            approvedBy ? ` [Disc Auth: ${approvedBy}]` : ''
          }`,
          qty: 1,
          unitPrice: baseConsultFee,
          discount: consultDiscount,
        });
      } else if (
        body.charges.pharmacyCharge === 0 &&
        body.charges.labCharge === 0 &&
        body.charges.procedureCharge === 0
      ) {
        const purposeDept =
          body.outpatientPurpose === 'Pharmacy'
            ? 'pharmacy'
            : body.outpatientPurpose === 'Procedure / Dressing'
              ? 'procedure'
              : 'laboratory';
        items.push({
          billingDept: purposeDept,
          description: `Outpatient Walk-in — ${body.outpatientPurpose ?? 'Laboratory'}`,
          qty: 1,
          unitPrice: 0,
          discount: 0,
        });
      }
      if (body.charges.pharmacyCharge > 0) {
        items.push({
          billingDept: 'pharmacy',
          description: 'Direct Pharmacy Charge',
          qty: 1,
          unitPrice: body.charges.pharmacyCharge,
          discount: 0,
        });
      }
      if (body.charges.labCharge > 0) {
        items.push({
          billingDept: 'laboratory',
          description: 'Direct Laboratory Charge',
          qty: 1,
          unitPrice: body.charges.labCharge,
          discount: 0,
        });
      }
      if (body.charges.procedureCharge > 0) {
        items.push({
          billingDept: 'procedure',
          description: 'Direct Procedure Charge',
          qty: 1,
          unitPrice: body.charges.procedureCharge,
          discount: 0,
        });
      }

      const payments = body.payments.filter((p) => p.amount > 0);
      const grossCents = items.reduce((s, i) => s + toCents(i.unitPrice) * i.qty, 0);
      const discountCents = items.reduce((s, i) => s + toCents(i.discount), 0);
      const netCents = Math.max(0, grossCents - discountCents);
      const paymentCents = payments.reduce(
        (s, p) => s + (p.method === 'credit_due' ? 0 : toCents(p.amount)),
        0,
      );
      if (paymentCents > netCents) {
        throw validationError({
          payments: 'Payments exceed the net payable amount.',
        });
      }
      const balanceCents = Math.max(0, netCents - paymentCents);
      const invoiceStatus =
        balanceCents === 0 ? 'paid' : paymentCents > 0 ? 'partial' : 'pending';

      const invoiceAlloc = await allocateInvoiceNo(tx, branchId, now);
      const invoice = await tx.invoice.create({
        data: {
          invoiceNo: invoiceAlloc.formatted,
          visitId: visit.id,
          patientId: patient.id,
          branchId,
          overallDiscount: 0,
          status: invoiceStatus,
          items: {
            create: items.map((item, index) => ({
              ...item,
              unitPrice: new Prisma.Decimal((item.unitPrice / 100).toFixed(2)),
              discount: new Prisma.Decimal((item.discount / 100).toFixed(2)),
              sortOrder: index,
            })),
          },
          payments: {
            create: payments.map((p) => ({
              method: p.method,
              amount: new Prisma.Decimal((toCents(p.amount) / 100).toFixed(2)),
              referenceNo: optionalText(p.referenceNo) ?? null,
              approvedBy:
                p.method === 'credit_due'
                  ? approvedBy ?? optionalText(p.approvedBy) ?? null
                  : optionalText(p.approvedBy) ?? null,
              approvedById: null,
              collectedBy: auth.staff.fullName,
              collectedById: auth.staff.id,
            })),
          },
        },
        include: {
          items: { orderBy: { sortOrder: 'asc' } },
          payments: { orderBy: { createdAt: 'asc' } },
          refunds: { orderBy: { createdAt: 'asc' } },
        },
      });

      // Arrival today completes any pending follow-up reminder due today.
      await tx.followUpTask.updateMany({
        where: {
          branchId,
          patientId: patient.id,
          dueDate: queueDate,
          status: 'Pending',
        },
        data: { status: 'Completed', outcome: 'Visited Clinic Today' },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: token ? 'GENERATE_TOKEN' : 'REGISTER_VISIT',
          entityType: 'visit',
          entityId: visit.id,
          branchId,
          summary: `${patient.fullName} registered (${opCode}${
            token ? `, Token ${token.tokenNumber}` : ''
          })`,
          metadata: {
            ...requestAuditContext(req),
            patientId: patient.id,
            visitId: visit.id,
            opCode,
            visitCode: visitIdCode.formatted,
            tokenNumber: token?.tokenNumber ?? null,
            invoiceNo: invoice.invoiceNo,
            invoiceStatus,
          },
        },
        tx,
      );

      return { patient, visit, token, invoice };
    });

    res.status(201).json({
      patient: serializePatient(outcome.patient),
      visit: serializeVisit(outcome.visit),
      token: outcome.token ? serializeQueueToken(outcome.token) : null,
      invoice: serializeInvoice(outcome.invoice),
      // Legacy convenience fields consumed by the existing client flow.
      patientId: outcome.patient.id,
      visitId: outcome.visit.id,
      tokenNumber: outcome.token?.tokenNumber,
      opCode: outcome.visit.opCode,
      visitCode: outcome.visit.visitCode,
      invoiceNo: outcome.invoice.invoiceNo,
    });
  },
);

// ---------------------------------------------------------------------------
// Registration drafts (owner-only, branch-scoped)
// ---------------------------------------------------------------------------

const draftDataSchema = z.record(z.string(), z.unknown());
const liveDraftSchema = z.object({
  data: draftDataSchema,
  label: z.string().trim().max(120).optional().nullable(),
});
const savedDraftSchema = z.object({
  data: draftDataSchema,
  label: z.string().trim().max(120).optional().nullable(),
});

function serializeDraft(d: {
  id: string;
  kind: string;
  label: string | null;
  data: unknown;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: d.id,
    kind: d.kind,
    label: d.label ?? undefined,
    data: d.data,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  };
}

registrationRouter.get(
  '/registration-drafts',
  authenticate,
  requireAuth,
  requireRole(...PATIENT_CREATE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const drafts = await prisma.registrationDraft.findMany({
      where: { staffId: auth.staff.id, branchId: auth.session.activeBranchId },
      orderBy: { updatedAt: 'desc' },
      take: 20,
    });
    res.status(200).json({ drafts: drafts.map(serializeDraft) });
  },
);

registrationRouter.put(
  '/registration-drafts/live',
  authenticate,
  requireAuth,
  requireRole(...PATIENT_CREATE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(liveDraftSchema, req.body ?? {});
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.registrationDraft.findFirst({
        where: { staffId: auth.staff.id, branchId, kind: 'live' },
        orderBy: { updatedAt: 'desc' },
      });
      const draft = existing
        ? await tx.registrationDraft.update({
            where: { id: existing.id },
            data: {
              data: body.data as Prisma.InputJsonValue,
              label: body.label ?? existing.label,
            },
          })
        : await tx.registrationDraft.create({
            data: {
              staffId: auth.staff.id,
              branchId,
              kind: 'live',
              label: body.label ?? null,
              data: body.data as Prisma.InputJsonValue,
            },
          });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'SAVE_REGISTRATION_DRAFT',
          entityType: 'registrationDraft',
          entityId: draft.id,
          branchId,
          summary: `Saved live OP registration draft`,
          metadata: { ...requestAuditContext(req), kind: 'live' },
        },
        tx,
      );
      return draft;
    });
    res.status(200).json({ draft: serializeDraft(result) });
  },
);

registrationRouter.delete(
  '/registration-drafts/live',
  authenticate,
  requireAuth,
  requireRole(...PATIENT_CREATE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const deleted = await prisma.$transaction(async (tx) => {
      const result = await tx.registrationDraft.deleteMany({
        where: { staffId: auth.staff.id, branchId, kind: 'live' },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'CLEAR_REGISTRATION_DRAFT',
          entityType: 'registrationDraft',
          branchId,
          summary: `Cleared live OP registration draft`,
          metadata: { ...requestAuditContext(req), kind: 'live', count: result.count },
        },
        tx,
      );
      return result;
    });
    res.status(200).json({ ok: true, deleted: deleted.count });
  },
);

registrationRouter.post(
  '/registration-drafts',
  authenticate,
  requireAuth,
  requireRole(...PATIENT_CREATE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(savedDraftSchema, req.body ?? {});
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.registrationDraft.findMany({
        where: { staffId: auth.staff.id, branchId, kind: 'saved' },
        orderBy: { updatedAt: 'desc' },
      });
      if (existing.length >= 10) {
        const overflow = existing.slice(9).map((d) => d.id);
        await tx.registrationDraft.deleteMany({ where: { id: { in: overflow } } });
      }
      const draft = await tx.registrationDraft.create({
        data: {
          staffId: auth.staff.id,
          branchId,
          kind: 'saved',
          label: body.label ?? null,
          data: body.data as Prisma.InputJsonValue,
        },
      });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'SAVE_REGISTRATION_DRAFT',
          entityType: 'registrationDraft',
          entityId: draft.id,
          branchId,
          summary: `Saved OP registration draft "${draft.label ?? 'Unnamed Draft'}"`,
          metadata: { ...requestAuditContext(req), kind: 'saved' },
        },
        tx,
      );
      return draft;
    });
    res.status(201).json({ draft: serializeDraft(result) });
  },
);

registrationRouter.delete(
  '/registration-drafts/:id',
  authenticate,
  requireAuth,
  requireRole(...PATIENT_CREATE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.registrationDraft.findFirst({
        where: { id, staffId: auth.staff.id, branchId, kind: 'saved' },
      });
      if (!existing) {
        throw new AppError(404, 'DRAFT_NOT_FOUND', 'Saved draft not found.');
      }
      await tx.registrationDraft.delete({ where: { id: existing.id } });
      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'DELETE_REGISTRATION_DRAFT',
          entityType: 'registrationDraft',
          entityId: existing.id,
          branchId,
          summary: `Deleted OP registration draft "${existing.label ?? 'Unnamed Draft'}"`,
          metadata: { ...requestAuditContext(req), kind: 'saved' },
        },
        tx,
      );
      return existing;
    });
    res.status(200).json({ ok: true, id: result.id });
  },
);

// ---------------------------------------------------------------------------
// Patient 360: detail read, profile edit, notes, soft delete, restore
// ---------------------------------------------------------------------------

// Test route to verify registration router is mounted
registrationRouter.get('/test-patient-360', authenticate, requireAuth, async (_req, res) => {
  res.status(200).json({ ok: true, message: 'Patient 360 routes are mounted' });
});

const patientEditSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  mobile: z.string().trim().regex(/^[6-9]\d{9}$/).optional(),
  sex: z.enum(SEX_VALUES).optional(),
  place: z.string().trim().min(2).max(120).optional(),
  bloodGroup: z.string().trim().max(10).optional().nullable(),
  allergies: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  noKnownAllergies: z.boolean().optional(),
  comorbidities: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  noKnownComorbidities: z.boolean().optional(),
});

const patientNoteSchema = z.object({
  category: z.enum(['Clinical_Alert', 'Nursing_Note', 'Front_Desk', 'Billing_Credit']),
  text: z.string().trim().min(1).max(500),
});

registrationRouter.get(
  '/patients/:id',
  authenticate,
  requireAuth,
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const patient = await prisma.patient.findFirst({
      where: {
        id,
        deletedAt: null,
        AND: [
          { OR: [{ homeBranchId: branchId }, { visits: { some: { branchId } } }] },
        ],
      },
      include: patientInclude,
    });
    if (!patient) {
      throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found in this branch.');
    }
    res.status(200).json({ patient: serializePatient(patient) });
  },
);

registrationRouter.patch(
  '/patients/:id',
  authenticate,
  requireAuth,
  requireRole(...PATIENT_CREATE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const amendmentReason = req.body.amendmentReason as string | undefined;
    if (!amendmentReason || amendmentReason.trim().length === 0) {
      throw validationError({ amendmentReason: 'Amendment reason is required.' });
    }
    const body = parseBody(patientEditSchema, req.body);
    const result = await prisma.$transaction(async (tx) => {
      const patient = await tx.patient.findFirst({
        where: {
          id,
          deletedAt: null,
          AND: [
            { OR: [{ homeBranchId: branchId }, { visits: { some: { branchId } } }] },
          ],
        },
        include: patientInclude,
      });
      if (!patient) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found in this branch.');
      }

      const updateData: Record<string, unknown> = {};
      if (body.fullName !== undefined) updateData.fullName = body.fullName;
      if (body.mobile !== undefined) updateData.mobile = body.mobile;
      if (body.sex !== undefined) updateData.sex = body.sex;
      if (body.place !== undefined) updateData.place = body.place;
      if (body.bloodGroup !== undefined) updateData.bloodGroup = optionalText(body.bloodGroup) ?? null;
      if (body.noKnownAllergies !== undefined) updateData.noKnownAllergies = body.noKnownAllergies;
      if (body.noKnownComorbidities !== undefined) updateData.noKnownComorbidities = body.noKnownComorbidities;

      await tx.patient.update({
        where: { id: patient.id },
        data: updateData,
      });

      if (body.allergies !== undefined || body.noKnownAllergies !== undefined) {
        await tx.patientAllergy.deleteMany({ where: { patientId: patient.id } });
        const allergiesToCreate = body.noKnownAllergies === false && body.allergies
          ? body.allergies.map((name) => ({ patientId: patient.id, name }))
          : [];
        if (allergiesToCreate.length > 0) {
          await tx.patientAllergy.createMany({ data: allergiesToCreate });
        }
      }

      if (body.comorbidities !== undefined || body.noKnownComorbidities !== undefined) {
        await tx.patientComorbidity.deleteMany({ where: { patientId: patient.id } });
        const comorbiditiesToCreate = body.noKnownComorbidities === false && body.comorbidities
          ? body.comorbidities.map((name) => ({ patientId: patient.id, name }))
          : [];
        if (comorbiditiesToCreate.length > 0) {
          await tx.patientComorbidity.createMany({ data: comorbiditiesToCreate });
        }
      }

      // Add amendment note
      await tx.patientNote.create({
        data: {
          patientId: patient.id,
          category: 'Front_Desk',
          text: `Profile Amendment (${amendmentReason.trim()}) — ${new Date().toISOString().slice(0, 10)}`,
          createdBy: auth.staff.fullName,
          createdById: auth.staff.id,
        },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'UPDATE_PATIENT_PROFILE',
          entityType: 'patient',
          entityId: patient.id,
          branchId,
          summary: `Updated profile for ${patient.fullName} (${patient.pid}): ${amendmentReason}`,
          metadata: { ...requestAuditContext(req), amendmentReason },
        },
        tx,
      );

      const refreshed = await tx.patient.findUniqueOrThrow({
        where: { id: patient.id },
        include: patientInclude,
      });
      return refreshed;
    });

    res.status(200).json({ patient: serializePatient(result) });
  },
);

registrationRouter.post(
  '/patients/:id/notes',
  authenticate,
  requireAuth,
  requireRole(...PATIENT_CREATE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const body = parseBody(patientNoteSchema, req.body);
    const note = await prisma.$transaction(async (tx) => {
      const patient = await tx.patient.findFirst({
        where: {
          id,
          deletedAt: null,
          AND: [
            { OR: [{ homeBranchId: branchId }, { visits: { some: { branchId } } }] },
          ],
        },
      });
      if (!patient) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found in this branch.');
      }

      const createdNote = await tx.patientNote.create({
        data: {
          patientId: patient.id,
          category: body.category,
          text: body.text,
          createdBy: auth.staff.fullName,
          createdById: auth.staff.id,
        },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'ADD_PATIENT_NOTE',
          entityType: 'patientNote',
          entityId: createdNote.id,
          branchId,
          summary: `Added [${body.category}] note for ${patient.fullName} (${patient.pid})`,
          metadata: { ...requestAuditContext(req), category: body.category },
        },
        tx,
      );

      return createdNote;
    });

    res.status(201).json({ note });
  },
);

registrationRouter.delete(
  '/patients/:id',
  authenticate,
  requireAuth,
  requireRole('super_admin'),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const reason = req.body.reason as string | undefined;
    const deleted = await prisma.$transaction(async (tx) => {
      const patient = await tx.patient.findFirst({
        where: {
          id,
          deletedAt: null,
          AND: [
            { OR: [{ homeBranchId: branchId }, { visits: { some: { branchId } } }] },
          ],
        },
      });
      if (!patient) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found in this branch.');
      }

      const updated = await tx.patient.update({
        where: { id: patient.id },
        data: { deletedAt: new Date() },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'ARCHIVE_PATIENT',
          entityType: 'patient',
          entityId: patient.id,
          branchId,
          summary: `Moved ${patient.fullName} (${patient.pid}) to Recycle Bin${reason ? `: ${reason}` : ''}`,
          metadata: { ...requestAuditContext(req), reason },
        },
        tx,
      );

      return updated;
    });

    res.status(200).json({ ok: true, patient: serializePatient(deleted) });
  },
);

registrationRouter.post(
  '/patients/:id/restore',
  authenticate,
  requireAuth,
  requireRole('super_admin'),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const restored = await prisma.$transaction(async (tx) => {
      const patient = await tx.patient.findFirst({
        where: {
          id,
          deletedAt: { not: null },
          AND: [
            { OR: [{ homeBranchId: branchId }, { visits: { some: { branchId } } }] },
          ],
        },
      });
      if (!patient) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Archived patient not found in this branch.');
      }

      const updated = await tx.patient.update({
        where: { id: patient.id },
        data: { deletedAt: null },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'RESTORE_PATIENT',
          entityType: 'patient',
          entityId: patient.id,
          branchId,
          summary: `Restored ${patient.fullName} (${patient.pid}) from Recycle Bin`,
          metadata: { ...requestAuditContext(req) },
        },
        tx,
      );

      return updated;
    });

    res.status(200).json({ ok: true, patient: serializePatient(restored) });
  },
);

// ---------------------------------------------------------------------------
// Patient document upload with multipart/form-data
// ---------------------------------------------------------------------------

const documentUploadSchema = z.object({
  docType: z.string().trim().min(1).max(100),
  title: z.string().trim().min(1).max(300),
  notes: z.string().trim().max(500).optional().nullable(),
});

registrationRouter.post(
  '/patients/:id/documents',
  authenticate,
  requireAuth,
  requireRole(...PATIENT_CREATE_ROLES),
  upload.single('file'),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');

    if (!req.file) {
      throw validationError({ file: 'No file uploaded.' });
    }

    const body = parseBody(documentUploadSchema, req.body);

    const file = req.file;
    if (!file) {
      throw validationError({ file: 'No file uploaded.' });
    }

    await prisma.$transaction(async (tx) => {
      const patient = await tx.patient.findFirst({
        where: {
          id,
          deletedAt: null,
          AND: [
            { OR: [{ homeBranchId: branchId }, { visits: { some: { branchId } } }] },
          ],
        },
      });
      if (!patient) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Patient not found in this branch.');
      }

      const uploadedDoc = await tx.patientDocument.create({
        data: {
          patientId: patient.id,
          docType: body.docType,
          title: body.title,
          uploadedAt: new Date(),
          uploadedBy: auth.staff.fullName,
          uploadedById: auth.staff.id,
          notes: body.notes || null,
          fileName: file.originalname,
          mimeType: file.mimetype,
          storageKey: file.filename,
          sizeBytes: file.size,
        },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'UPLOAD_PATIENT_DOCUMENT',
          entityType: 'patientDocument',
          entityId: uploadedDoc.id,
          branchId,
          summary: `Uploaded document "${body.title}" for ${patient.fullName} (${patient.pid})`,
          metadata: {
            ...requestAuditContext(req),
            docType: body.docType,
            fileName: file.originalname,
            fileSize: file.size,
          },
        },
        tx,
      );
    });

    res.status(201).json({ ok: true });
  },
);
