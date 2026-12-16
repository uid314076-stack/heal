/**
 * HEAL Aesthetic Clinic - demo seed
 *
 * Reuses the existing browser-app fixtures in client/src/data/seedData.ts so the
 * SQL demo has exactly the same people, records and "relative to today" dates.
 *
 * Usage:
 *   npm run db:seed    -> seed only when the database is empty
 *   npm run db:reset   -> wipe all app tables, then seed again
 */
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import {
  createInitialDatabase,
  DEFAULT_NURSING_PREFS,
  DEFAULT_QUEUE_PREFS,
} from '../../client/src/data/seedData.ts';

// Load the single root .env before constructing PrismaClient.
dotenv.config({
  path: fileURLToPath(new URL('../../.env', import.meta.url)),
  quiet: true,
});

const prisma = new PrismaClient();
const resetRequested = process.argv.includes('--reset');
const now = new Date();

// Legacy label -> Prisma enum key mappings (labels with spaces are @map'd in SQL).
const visitTypeMap: Record<string, string> = {
  'New Visit': 'New_Visit',
  Revisit: 'Revisit',
  Renewal: 'Renewal',
  Outpatient: 'Outpatient',
};
const appointmentVisitTypeMap: Record<string, string> = {
  ...visitTypeMap,
  'Follow-up': 'Follow_up',
  Procedure: 'Procedure',
};
const outpatientPurposeMap: Record<string, string> = {
  Laboratory: 'Laboratory',
  Pharmacy: 'Pharmacy',
  'Procedure / Dressing': 'Procedure_Dressing',
};
const visitSourceMap: Record<string, string> = {
  'Walk-in': 'Walk_in',
  Appointment: 'Appointment',
  'Phone Booking': 'Phone_Booking',
  'WhatsApp Booking': 'WhatsApp_Booking',
  Emergency: 'Emergency',
  'Doctor Referral': 'Doctor_Referral',
  'Health Camp': 'Health_Camp',
};
const slotBlockTypeMap: Record<string, string> = {
  Blocked: 'Blocked',
  'Leave / Unavailable': 'Leave_Unavailable',
};
const nursingAdviceSourceMap: Record<string, string> = {
  'EMR Advice': 'EMR_Advice',
  'Vitals Alert': 'Vitals_Alert',
  'Post-Procedure': 'Post_Procedure',
  Consultation: 'Consultation',
};
const observationSourceMap: Record<string, string> = {
  'Doctor Referral': 'Doctor_Referral',
  'Nursing Initiated': 'Nursing_Initiated',
  'Post Procedure': 'Post_Procedure',
  'Emergency / Other': 'Emergency_Other',
};
const doctorReviewMap: Record<string, string> = {
  'Not Required': 'Not_Required',
  'Pending Doctor Review': 'Pending_Doctor_Review',
  'Reviewed & Cleared by Doctor': 'Reviewed_Cleared',
};
const noteCategoryMap: Record<string, string> = {
  'Clinical Alert': 'Clinical_Alert',
  'Nursing Note': 'Nursing_Note',
  'Front Desk': 'Front_Desk',
  'Billing / Credit': 'Billing_Credit',
};
const followUpStatusMap: Record<string, string> = {
  Pending: 'Pending',
  Scheduled: 'Scheduled',
  Sent: 'Sent',
  Completed: 'Completed',
  'No Answer': 'No_Answer',
};

/** Parse both "YYYY-MM-DD" and full ISO timestamps into a Date. */
function toDate(value: string | null | undefined, field: string): Date | null {
  if (!value) return null;
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00.000Z`)
    : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date for ${field}: ${value}`);
  }
  return parsed;
}

function requiredDate(value: string | null | undefined, field: string): Date {
  const parsed = toDate(value, field);
  if (!parsed) throw new Error(`Missing required date for ${field}`);
  return parsed;
}

/** Legacy observation repeat entries stored only a clock time ("01:05 PM"). */
function timeOnDate(value: string, base: Date, field: string): Date {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value);
  if (!match) return requiredDate(value, field);
  let hours = Number(match[1]) % 12;
  if (match[3].toUpperCase() === 'PM') hours += 12;
  const result = new Date(base);
  result.setUTCHours(hours, Number(match[2]), 0, 0);
  return result;
}

function lookup<T extends string>(map: Record<string, T>, value: string, field: string): T {
  const mapped = map[value];
  if (!mapped) throw new Error(`Unknown ${field} value: ${value}`);
  return mapped;
}

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${name} must be a number`);
  return value;
}

async function wipeDatabase(): Promise<void> {
  const tables = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length === 0) return;
  const list = tables.map(({ tablename }) => `"public"."${tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is missing. Copy .env.example to .env and fill it in.');
  }
  const demoPassword = process.env.DEMO_STAFF_PASSWORD;
  if (!demoPassword) {
    throw new Error('DEMO_STAFF_PASSWORD is missing in .env');
  }
  const bcryptCost = envNumber('BCRYPT_COST', 12);
  if (!Number.isInteger(bcryptCost) || bcryptCost < 4 || bcryptCost > 31) {
    throw new Error('BCRYPT_COST must be an integer between 4 and 31');
  }

  const existingBranches = await prisma.branch.count();
  if (existingBranches > 0 && !resetRequested) {
    throw new Error(
      'Database already contains data. Run "npm run db:reset" to wipe and reseed.',
    );
  }
  if (resetRequested) {
    await wipeDatabase();
    console.log('Existing data wiped (--reset).');
  }

  const db = createInitialDatabase() as any;
  const mainBranchId: string = db.branches[0].id;
  const passwordHash = await bcrypt.hash(demoPassword, bcryptCost);
  const meta = { createdAt: now, updatedAt: now };

  // --- Organization / masters ------------------------------------------------
  const branches = db.branches.map((b: any) => ({ ...b, ...meta }));
  const departments = db.departments.map((d: any) => ({
    ...d,
    branchId: mainBranchId,
    ...meta,
  }));
  const staff = db.staff.map((s: any) => ({
    ...s,
    departmentId: s.departmentId ?? null,
    qualification: s.qualification ?? null,
    slotDurationMin: s.slotDurationMin ?? null,
    consultFeeNew: s.consultFeeNew ?? null,
    consultFeeRevisit: s.consultFeeRevisit ?? null,
    consultFeeRenewal: s.consultFeeRenewal ?? null,
    passwordHash,
    lockPinHash: null,
    active: true,
    lastLoginAt: null,
    ...meta,
  }));
  const doctorDutyStatuses = Object.entries(db.doctorDutyStatus).map(
    ([doctorId, status]) => ({ doctorId, status: status as string, ...meta }),
  );
  const deptAssignments = Object.entries(
    db.deptAssignments as Record<string, Record<string, string>>,
  ).flatMap(([branchId, stations]) =>
    Object.entries(stations).map(([stationName, staffName]) => ({
      branchId,
      stationName,
      staffName,
      ...meta,
    })),
  );
  const services = db.services.map((s: any) => ({
    ...s,
    procedureType: s.procedureType ?? null,
    defaultDurationMin: s.defaultDurationMin ?? null,
    isActive: true,
    ...meta,
  }));
  const consumables = db.consumables.map((c: any) => ({
    ...c,
    expiryDate: requiredDate(c.expiryDate, `consumable ${c.id}.expiryDate`),
    ...meta,
  }));
  const medicineMasters: any[] = [];
  const medicineBatches: any[] = [];
  for (const m of db.medicines) {
    const { batches, ...rest } = m;
    medicineMasters.push({ ...rest, isActive: true, ...meta });
    for (const batch of batches ?? []) {
      medicineBatches.push({
        medicineId: m.id,
        batchNo: batch.batchNo,
        expiryDate: requiredDate(batch.expiryDate, `medicine ${m.id} batch expiry`),
        qtyAvailable: batch.qtyAvailable,
        ...meta,
      });
    }
  }
  const allergies = db.allergiesMaster.map((name: string) => ({ name, ...meta }));
  const comorbidities = db.comorbiditiesMaster.map((name: string) => ({ name, ...meta }));
  const reasons = Object.entries(db.reasonsMaster as Record<string, string[]>).flatMap(
    ([category, values]) =>
      values.map((value, index) => ({ category, value, sortOrder: index, ...meta })),
  );
  const messageTemplates = db.messageTemplates.map((t: any) => ({
    ...t,
    isActive: true,
    ...meta,
  }));

  // --- Patients ---------------------------------------------------------------
  const patients = db.patients.map((p: any) => {
    // Nested arrays are stored in their own tables below.
    const {
      allergies: _allergies,
      comorbidities: _comorbidities,
      currentMedicines: _currentMedicines,
      documents: _documents,
      notes: _notes,
      ...patient
    } = p;
    return {
      ...patient,
      homeBranchId: mainBranchId,
      createdById: null,
      alternatePhone: p.alternatePhone ?? null,
      bloodGroup: p.bloodGroup ?? null,
      idProofType: p.idProofType ?? null,
      idProofNo: p.idProofNo ?? null,
      address: p.address ?? null,
      pinCode: p.pinCode ?? null,
      guardianName: p.guardianName ?? null,
      guardianRelationship: p.guardianRelationship ?? null,
      guardianMobile: p.guardianMobile ?? null,
      assignedReceptionistId: p.assignedReceptionistId ?? null,
      deletedAt: null,
      deletedBy: null,
      deletionReason: null,
      dob: requiredDate(p.dob, `patient ${p.id}.dob`),
      createdAt: requiredDate(p.createdAt, `patient ${p.id}.createdAt`),
      updatedAt: requiredDate(p.createdAt, `patient ${p.id}.createdAt`),
    };
  });
  const patientAllergies = db.patients.flatMap((p: any) =>
    (p.allergies ?? []).map((name: string) => ({ patientId: p.id, name, ...meta })),
  );
  const patientComorbidities = db.patients.flatMap((p: any) =>
    (p.comorbidities ?? []).map((name: string) => ({ patientId: p.id, name, ...meta })),
  );
  const patientMedicines = db.patients.flatMap((p: any) =>
    (p.currentMedicines ?? []).map((m: any, index: number) => ({
      id: m.id,
      patientId: p.id,
      medicineLabel: m.medicineLabel,
      strength: m.strength,
      frequency: m.frequency,
      sourceKind: m.sourceKind,
      sortOrder: index,
      ...meta,
    })),
  );
  const patientDocuments = db.patients.flatMap((p: any) =>
    (p.documents ?? []).map((doc: any) => ({
      id: doc.id,
      patientId: p.id,
      docType: doc.docType,
      title: doc.title,
      uploadedAt: requiredDate(doc.uploadedAt, `document ${doc.id}.uploadedAt`),
      uploadedById: null,
      uploadedBy: doc.uploadedBy,
      notes: doc.notes ?? null,
      fileName: doc.fileName ?? null,
      mimeType: doc.mimeType ?? null,
      dataUrl: doc.dataUrl ?? null,
      storageKey: null,
      sizeBytes: null,
      ...meta,
    })),
  );
  const patientNotes = db.patients.flatMap((p: any) =>
    (p.notes ?? []).map((note: any) => ({
      id: note.id,
      patientId: p.id,
      category: lookup(noteCategoryMap, note.category, 'patient note category'),
      text: note.text,
      createdById: null,
      createdBy: note.createdBy,
      createdAt: requiredDate(note.createdAt, `note ${note.id}.createdAt`),
      updatedAt: requiredDate(note.createdAt, `note ${note.id}.createdAt`),
    })),
  );

  // --- Appointments, visits, queue, vitals ------------------------------------
  const appointments = db.appointments.map((a: any) => ({
    ...a,
    visitType: lookup(appointmentVisitTypeMap, a.visitType, 'appointment visitType'),
    slotDate: requiredDate(a.slotDate, `appointment ${a.id}.slotDate`),
    bookedById: a.bookedById ?? null,
    notes: a.notes ?? null,
    createdAt: requiredDate(a.createdAt, `appointment ${a.id}.createdAt`),
    updatedAt: requiredDate(a.createdAt, `appointment ${a.id}.createdAt`),
  }));
  const slotBlocks = db.slotBlocks.map((b: any) => ({
    ...b,
    blockDate: requiredDate(b.blockDate, `slot block ${b.id}.blockDate`),
    blockType: lookup(slotBlockTypeMap, b.blockType, 'slot block type'),
    ...meta,
  }));
  const visits = db.visits.map((v: any) => ({
    ...v,
    appointmentId: v.appointmentId ?? null,
    visitType: lookup(visitTypeMap, v.visitType, 'visit visitType'),
    outpatientPurpose: v.outpatientPurpose
      ? lookup(outpatientPurposeMap, v.outpatientPurpose, 'outpatient purpose')
      : null,
    source: lookup(visitSourceMap, v.source, 'visit source'),
    registeredById: v.registeredById ?? null,
    assignedNurseId: v.assignedNurseId ?? null,
    registeredAt: requiredDate(v.registeredAt, `visit ${v.id}.registeredAt`),
    lastModifiedAt: toDate(v.lastModifiedAt, `visit ${v.id}.lastModifiedAt`),
    completedAt: toDate(v.completedAt, `visit ${v.id}.completedAt`),
    createdAt: requiredDate(v.registeredAt, `visit ${v.id}.registeredAt`),
    updatedAt:
      toDate(v.lastModifiedAt, `visit ${v.id}.lastModifiedAt`) ??
      requiredDate(v.registeredAt, `visit ${v.id}.registeredAt`),
  }));
  const visitBranch = new Map<string, string>(
    visits.map((v: any) => [v.id, v.branchId] as [string, string]),
  );
  const visitDoctor = new Map<string, string>(
    visits.map((v: any) => [v.id, v.doctorId] as [string, string]),
  );
  const tokens = db.tokens.map((t: any) => ({
    id: t.id,
    visitId: t.visitId,
    branchId: t.branchId,
    queueDate: requiredDate(t.queueDate, `token ${t.id}.queueDate`),
    tokenNumber: t.tokenNumber,
    currentLocation: t.currentLocation,
    status: t.status,
    priorityRank: t.priorityRank,
    holdReason: t.holdReason ?? null,
    cancelReason: t.cancelReason ?? null,
    issuedAt: requiredDate(t.issuedAt, `token ${t.id}.issuedAt`),
    createdAt: requiredDate(t.issuedAt, `token ${t.id}.issuedAt`),
    updatedAt: requiredDate(t.issuedAt, `token ${t.id}.issuedAt`),
  }));
  const tokenNotes = db.tokens.flatMap((t: any) =>
    (t.notes ?? []).map((note: string) => ({
      tokenId: t.id,
      note,
      createdById: null,
      ...meta,
    })),
  );
  const tokenStageEvents = db.tokens.flatMap((t: any) =>
    (t.stageEvents ?? []).map((event: any) => ({
      tokenId: t.id,
      location: event.location,
      enteredAt: requiredDate(event.enteredAt, `token ${t.id} stage enteredAt`),
      exitedAt: toDate(event.exitedAt, `token ${t.id} stage exitedAt`),
      handledBy: event.handledBy ?? null,
      ...meta,
    })),
  );
  const vitals = db.vitals.map((v: any) => ({
    ...v,
    recordedById: null,
    assignedNurseId: v.assignedNurseId ?? null,
    recordedBy: v.recordedBy ?? null,
    recordedByCode: v.recordedByCode ?? null,
    tempC: v.tempC ?? null,
    weightKg: v.weightKg ?? null,
    heightCm: v.heightCm ?? null,
    bmi: v.bmi ?? null,
    bloodSugarType: v.bloodSugarType ?? null,
    fallRisk: v.fallRisk ?? null,
    startedAt: requiredDate(v.startedAt, `vitals ${v.id}.startedAt`),
    savedAt: toDate(v.savedAt, `vitals ${v.id}.savedAt`),
    createdAt: requiredDate(v.startedAt, `vitals ${v.id}.startedAt`),
    updatedAt:
      toDate(v.savedAt, `vitals ${v.id}.savedAt`) ??
      requiredDate(v.startedAt, `vitals ${v.id}.startedAt`),
  }));

  // --- EMR, prescriptions, pharmacy, nursing ----------------------------------
  const prescriptionLines: any[] = [];
  const consultations = db.consultations.map((c: any) => {
    for (const [index, line] of (c.prescriptions ?? []).entries()) {
      prescriptionLines.push({
        id: line.id,
        consultationId: c.id,
        pharmacyOrderId: null,
        route: line.route ?? null,
        form: line.form ?? null,
        medicineName: line.medicineName,
        strength: line.strength,
        dosagePattern: line.dosagePattern,
        frequency: line.frequency,
        durationDays: line.durationDays,
        qty: line.qty,
        isChronicRefillable: line.isChronicRefillable ?? false,
        instructions: line.instructions ?? null,
        ivfFluid: line.ivfFluid ?? null,
        ivfVolumeMl: line.ivfVolumeMl ?? null,
        flowRateMlHr: line.flowRateMlHr ?? null,
        ivfAddons: line.ivfAddons ?? null,
        bottles: line.bottles ?? null,
        nebMode: line.nebMode ?? null,
        nebAgents: line.nebAgents ?? undefined,
        injRoute: line.injRoute ?? null,
        adminMode: line.adminMode ?? null,
        adminFluid: line.adminFluid ?? null,
        adminNote: line.adminNote ?? null,
        sortOrder: index,
        ...meta,
      });
    }
    const created = toDate(c.signedAt, `consultation ${c.id}.signedAt`) ?? now;
    return {
      id: c.id,
      branchId: visitBranch.get(c.visitId),
      visitId: c.visitId,
      patientId: c.patientId,
      doctorId: c.doctorId,
      emrMode: c.emrMode ?? null,
      chiefComplaints: c.chiefComplaints,
      complaintList: c.complaintList ?? undefined,
      hpi: c.hpi ?? null,
      pastHistory: c.pastHistory ?? null,
      examFindings: c.examFindings ?? null,
      clinicalNotes: c.clinicalNotes,
      icd10Code: c.icd10Code,
      diagnosisText: c.diagnosisText,
      secondaryDiagnoses: c.secondaryDiagnoses ?? undefined,
      adviceLines: c.adviceLines ?? undefined,
      allergyOverrideReason: c.allergyOverrideReason ?? null,
      orderedLabServiceIds: c.orderedLabServiceIds ?? [],
      orderedProcedureServiceIds: c.orderedProcedureServiceIds ?? [],
      observationRequested: c.observationRequested ?? false,
      observationReason: c.observationReason ?? null,
      observationInstruction: c.observationInstruction ?? null,
      observationDurationMin: c.observationDurationMin ?? null,
      followupDate: toDate(c.followupDate, `consultation ${c.id}.followupDate`),
      status: c.status,
      signedAt: toDate(c.signedAt, `consultation ${c.id}.signedAt`),
      isSigned: Boolean(c.signedAt),
      createdAt: created,
      updatedAt: created,
    };
  });

  const pharmacyOrders = db.pharmacyOrders.map((p: any) => {
    for (const [index, line] of (p.items ?? []).entries()) {
      prescriptionLines.push({
        id: line.id,
        consultationId: null,
        pharmacyOrderId: p.id,
        route: line.route ?? null,
        form: line.form ?? null,
        medicineName: line.medicineName,
        strength: line.strength,
        dosagePattern: line.dosagePattern,
        frequency: line.frequency,
        durationDays: line.durationDays,
        qty: line.qty,
        isChronicRefillable: line.isChronicRefillable ?? false,
        instructions: line.instructions ?? null,
        ivfFluid: line.ivfFluid ?? null,
        ivfVolumeMl: line.ivfVolumeMl ?? null,
        flowRateMlHr: line.flowRateMlHr ?? null,
        ivfAddons: line.ivfAddons ?? null,
        bottles: line.bottles ?? null,
        nebMode: line.nebMode ?? null,
        nebAgents: line.nebAgents ?? undefined,
        injRoute: line.injRoute ?? null,
        adminMode: line.adminMode ?? null,
        adminFluid: line.adminFluid ?? null,
        adminNote: line.adminNote ?? null,
        sortOrder: index,
        ...meta,
      });
    }
    const orderedAt = requiredDate(p.orderedAt, `pharmacy order ${p.id}.orderedAt`);
    return {
      id: p.id,
      visitId: p.visitId,
      patientId: p.patientId,
      branchId: p.branchId,
      doctorId: p.doctorId,
      totalAmount: p.totalAmount,
      status: p.status,
      dispensedById: null,
      dispensedBy: p.dispensedBy ?? null,
      orderedAt,
      dispensedAt: toDate(p.dispensedAt, `pharmacy order ${p.id}.dispensedAt`),
      createdAt: orderedAt,
      updatedAt: toDate(p.dispensedAt, `pharmacy order ${p.id}.dispensedAt`) ?? orderedAt,
    };
  });

  const nursingMedOrders = db.nursingMedOrders.map((o: any) => {
    const orderedAt = requiredDate(o.orderedAt, `nursing med order ${o.id}.orderedAt`);
    return {
      id: o.id,
      visitId: o.visitId,
      patientId: o.patientId,
      branchId: o.branchId,
      doctorId: o.doctorId,
      route: o.route,
      summary: o.summary,
      prescriptionLineId: null,
      medDetails: o.medDetails,
      status: o.status,
      assignedNurseId: o.assignedNurseId ?? null,
      administeredById: null,
      administeredBy: o.administeredBy ?? null,
      administeredAt: toDate(o.administeredAt, `nursing med order ${o.id}.administeredAt`),
      adminNotes: o.adminNotes ?? null,
      pushedToBilling: o.pushedToBilling ?? false,
      orderedAt,
      createdAt: orderedAt,
      updatedAt: orderedAt,
    };
  });
  const nursingMedConsumables = db.nursingMedOrders.flatMap((o: any) =>
    (o.consumablesUsed ?? []).map((c: any) => ({
      id: c.id,
      nursingMedOrderId: o.id,
      consumableId: c.consumableId,
      itemName: c.itemName,
      batchNo: c.batchNo,
      qty: c.qty,
      unit: c.unit,
      rate: c.rate,
      amount: c.amount,
      ...meta,
    })),
  );
  const nursingAdvice = db.nursingAdvice.map((a: any) => {
    const sentAt = requiredDate(a.sentAt, `nursing advice ${a.id}.sentAt`);
    return {
      id: a.id,
      visitId: a.visitId,
      patientId: a.patientId,
      branchId: a.branchId,
      doctorId: a.doctorId ?? null,
      doctorName: a.doctorName,
      source: lookup(nursingAdviceSourceMap, a.source, 'nursing advice source'),
      adviceText: a.adviceText,
      priority: a.priority,
      sentAt,
      acknowledgedById: null,
      acknowledgedBy: a.acknowledgedBy ?? null,
      acknowledgedAt: toDate(a.acknowledgedAt, `nursing advice ${a.id}.acknowledgedAt`),
      createdAt: sentAt,
      updatedAt: toDate(a.acknowledgedAt, `nursing advice ${a.id}.acknowledgedAt`) ?? sentAt,
    };
  });
  const labOrders = db.labOrders.map((l: any) => {
    const orderedAt = requiredDate(l.orderedAt, `lab order ${l.id}.orderedAt`);
    return {
      id: l.id,
      visitId: l.visitId,
      patientId: l.patientId,
      branchId: l.branchId,
      doctorId: l.doctorId,
      serviceId: l.serviceId,
      testName: l.testName,
      status: l.status,
      resultSummary: l.resultSummary ?? null,
      abnormalFlag: l.abnormalFlag ?? null,
      completedById: null,
      completedBy: l.completedBy ?? null,
      orderedAt,
      completedAt: toDate(l.completedAt, `lab order ${l.id}.completedAt`),
      createdAt: orderedAt,
      updatedAt: toDate(l.completedAt, `lab order ${l.id}.completedAt`) ?? orderedAt,
    };
  });

  const procedures = db.procedures.map((p: any) => {
    const orderedAt = requiredDate(p.orderedAt, `procedure ${p.id}.orderedAt`);
    return {
      id: p.id,
      visitId: p.visitId,
      patientId: p.patientId,
      branchId: p.branchId,
      orderSource: p.orderSource,
      orderedByDoctorId: p.orderedByDoctorId ?? null,
      nurseInitiatedReason: p.nurseInitiatedReason ?? null,
      instruction: p.instruction ?? null,
      procedureType: p.procedureType,
      serviceId: p.serviceId,
      serviceName: p.serviceName,
      procedureRoom: p.procedureRoom,
      reason: p.reason,
      clinicalDiagnosis: p.clinicalDiagnosis,
      consentType: p.consentType,
      consentAcknowledged: p.consentAcknowledged ?? false,
      consentSignerName: p.consentSignerName ?? null,
      preCondition: p.preCondition,
      postCondition: p.postCondition,
      remarks: p.remarks,
      procedureFee: p.procedureFee,
      consumablesTotal: p.consumablesTotal,
      nextReviewDate: toDate(p.nextReviewDate, `procedure ${p.id}.nextReviewDate`),
      status: p.status,
      assignedNurseId: p.assignedNurseId ?? null,
      performedById: null,
      performedBy: p.performedBy ?? null,
      performedByCode: p.performedByCode ?? null,
      orderedAt,
      completedAt: toDate(p.completedAt, `procedure ${p.id}.completedAt`),
      createdAt: orderedAt,
      updatedAt: toDate(p.completedAt, `procedure ${p.id}.completedAt`) ?? orderedAt,
    };
  });
  const procedureConsumables = db.procedures.flatMap((p: any) =>
    (p.consumables ?? []).map((c: any) => ({
      id: c.id,
      procedureId: p.id,
      consumableId: c.consumableId,
      itemName: c.itemName,
      batchNo: c.batchNo,
      qty: c.qty,
      unit: c.unit,
      rate: c.rate,
      amount: c.amount,
      ...meta,
    })),
  );

  const observationVitals: any[] = [];
  const observations = db.observations.map((o: any) => {
    const observationStartedAt = toDate(o.startedAt, `observation ${o.id}.startedAt`) ?? now;
    for (const entry of o.repeatObservations ?? []) {
      observationVitals.push({
        id: entry.id,
        observationId: o.id,
        time: timeOnDate(entry.time, observationStartedAt, `observation ${o.id} repeat time`),
        bp: entry.bp,
        pulse: entry.pulse,
        spo2: entry.spo2,
        tempC: entry.tempC,
        respRate: entry.respRate ?? null,
        painScore: entry.painScore ?? null,
        remarks: entry.remarks,
        ...meta,
      });
    }
    const startedAt = toDate(o.startedAt, `observation ${o.id}.startedAt`) ?? now;
    return {
      id: o.id,
      visitId: o.visitId,
      patientId: o.patientId,
      branchId: o.branchId,
      sourceAuth: lookup(observationSourceMap, o.sourceAuth, 'observation source'),
      referredByDoctorId: o.referredByDoctorId ?? null,
      bayNo: o.bayNo,
      reason: o.reason,
      clinicalDiagnosis: o.clinicalDiagnosis,
      doctorInstruction: o.doctorInstruction,
      medicationOrProcedure: o.medicationOrProcedure,
      doseRouteFreq: o.doseRouteFreq,
      consentType: o.consentType,
      consentAcknowledged: o.consentAcknowledged ?? false,
      expectedDurationMin: o.expectedDurationMin,
      startedAt: toDate(o.startedAt, `observation ${o.id}.startedAt`),
      nextReviewAt: toDate(o.nextReviewAt, `observation ${o.id}.nextReviewAt`),
      endedAt: toDate(o.endedAt, `observation ${o.id}.endedAt`),
      initialBp: o.initialVitals.bp,
      initialPulse: o.initialVitals.pulse,
      initialTempC: o.initialVitals.tempC,
      initialSpo2: o.initialVitals.spo2,
      initialRespRate: o.initialVitals.respRate,
      initialPainScore: o.initialVitals.painScore,
      adverseReaction: o.adverseReaction ?? false,
      adverseDetails: o.adverseDetails ?? null,
      finalCondition: o.finalCondition,
      complications: o.complications,
      doctorReviewStatus: lookup(
        doctorReviewMap,
        o.doctorReviewStatus,
        'observation doctor review',
      ),
      disposition: o.disposition ?? null,
      observationFee: o.observationFee,
      status: o.status,
      assignedNurseId: o.assignedNurseId ?? null,
      recordedById: null,
      recordedBy: o.recordedBy ?? null,
      recordedByCode: o.recordedByCode ?? null,
      createdAt: startedAt,
      updatedAt: toDate(o.endedAt, `observation ${o.id}.endedAt`) ?? startedAt,
    };
  });

  // --- Billing ----------------------------------------------------------------
  const invoiceItems: any[] = [];
  const payments: any[] = [];
  const refunds: any[] = [];
  const invoices = db.invoices.map((inv: any) => {
    const createdAt = requiredDate(inv.createdAt, `invoice ${inv.id}.createdAt`);
    for (const [index, item] of (inv.items ?? []).entries()) {
      invoiceItems.push({
        id: item.id,
        invoiceId: inv.id,
        billingDept: item.billingDept,
        description: item.description,
        qty: item.qty,
        unitPrice: item.unitPrice,
        discount: item.discount ?? 0,
        isCancelled: item.isCancelled ?? false,
        cancelReason: item.cancelReason ?? null,
        sortOrder: index,
        ...meta,
      });
    }
    for (const t of inv.transactions ?? []) {
      const txAt = requiredDate(t.createdAt, `transaction ${t.id}.createdAt`);
      if (t.direction === 'refund') {
        refunds.push({
          id: t.id,
          invoiceId: inv.id,
          method: t.method,
          amount: t.amount,
          referenceNo: t.referenceNo ?? null,
          reason: t.reason ?? null,
          approvedBy: t.approvedBy ?? null,
          approvedById: null,
          processedBy: t.collectedBy,
          processedById: null,
          createdAt: txAt,
          updatedAt: txAt,
        });
      } else {
        payments.push({
          id: t.id,
          invoiceId: inv.id,
          method: t.method,
          amount: t.amount,
          referenceNo: t.referenceNo ?? null,
          approvedBy: t.approvedBy ?? null,
          approvedById: null,
          collectedBy: t.collectedBy,
          collectedById: null,
          createdAt: txAt,
          updatedAt: txAt,
        });
      }
    }
    return {
      id: inv.id,
      invoiceNo: inv.invoiceNo,
      visitId: inv.visitId ?? null,
      patientId: inv.patientId,
      branchId: inv.branchId,
      overallDiscount: inv.overallDiscount ?? 0,
      status: inv.status,
      createdAt,
      updatedAt: createdAt,
    };
  });

  // --- Follow-ups, messages, feedback, audit ----------------------------------
  const followUpTasks = db.followUps.map((f: any) => {
    const created = toDate(f.lastContact, `follow-up ${f.id}.lastContact`) ?? now;
    return {
      id: f.id,
      branchId: f.branchId,
      patientId: f.patientId,
      visitId: f.visitId ?? null,
      source: f.source,
      reasonDetails: f.reasonDetails,
      dueDate: requiredDate(f.dueDate, `follow-up ${f.id}.dueDate`),
      priority: f.priority,
      assignedTo: f.assignedTo,
      assignedToStaffId: null,
      status: lookup(followUpStatusMap, f.status, 'follow-up status'),
      outcome: f.outcome ?? null,
      lastContact: toDate(f.lastContact, `follow-up ${f.id}.lastContact`),
      createdAt: created,
      updatedAt: created,
    };
  });
  const messageLogs = db.commLogs.map((log: any) => {
    const sentAt = requiredDate(log.sentAt, `message log ${log.id}.sentAt`);
    return {
      id: log.id,
      taskId: log.taskId ?? null,
      patientId: log.patientId,
      branchId: log.branchId,
      channel: log.channel,
      templateName: log.templateName,
      messageBody: log.messageBody,
      status: log.status,
      sentById: null,
      sentBy: log.sentBy,
      sentAt,
      createdAt: sentAt,
      updatedAt: sentAt,
    };
  });
  const feedbackItems = db.feedbacks.map((f: any) => {
    const submittedAt = requiredDate(f.submittedAt, `feedback ${f.id}.submittedAt`);
    return {
      id: f.id,
      visitId: f.visitId,
      patientId: f.patientId,
      branchId: f.branchId,
      doctorName: f.doctorName,
      rating: f.rating,
      comment: f.comment,
      resolved: f.resolved ?? false,
      submittedAt,
      resolvedAt: f.resolved ? submittedAt : null,
      resolvedById: null,
      createdAt: submittedAt,
      updatedAt: submittedAt,
    };
  });
  const auditLogs = db.auditLogs.map((a: any) => {
    const timestamp = requiredDate(a.timestamp, `audit ${a.id}.timestamp`);
    const actor = db.staff.find((s: any) => s.fullName === a.actorName);
    return {
      id: a.id,
      actorId: actor?.id ?? null,
      actorName: a.actorName,
      actorRole: a.actorRole,
      action: a.action,
      entityType: a.entityType,
      entityId: null,
      branchId: mainBranchId,
      summary: a.summary,
      metadata: undefined,
      timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  });

  const systemSettings = [
    {
      key: 'queue_prefs',
      value: DEFAULT_QUEUE_PREFS,
      description: 'Default queue display preferences (legacy browser-global default)',
      ...meta,
    },
    {
      key: 'nursing_prefs',
      value: DEFAULT_NURSING_PREFS,
      description: 'Default nursing display preferences (legacy browser-global default)',
      ...meta,
    },
  ];

  await prisma.$transaction(
    async (tx) => {
      if (branches.length > 0) await tx.branch.createMany({ data: branches });
      if (departments.length > 0) await tx.department.createMany({ data: departments });
      if (staff.length > 0) await tx.staffUser.createMany({ data: staff });
      if (doctorDutyStatuses.length > 0) await tx.doctorDutyStatus.createMany({ data: doctorDutyStatuses });
      if (deptAssignments.length > 0) await tx.deptAssignment.createMany({ data: deptAssignments });
      if (services.length > 0) await tx.serviceMaster.createMany({ data: services });
      if (consumables.length > 0) await tx.consumableMaster.createMany({ data: consumables });
      if (medicineMasters.length > 0) await tx.medicineMaster.createMany({ data: medicineMasters });
      if (medicineBatches.length > 0) await tx.medicineBatch.createMany({ data: medicineBatches });
      if (allergies.length > 0) await tx.allergyMaster.createMany({ data: allergies });
      if (comorbidities.length > 0) await tx.comorbidityMaster.createMany({ data: comorbidities });
      if (reasons.length > 0) await tx.reasonOption.createMany({ data: reasons });
      if (messageTemplates.length > 0) await tx.messageTemplate.createMany({ data: messageTemplates });

      if (patients.length > 0) await tx.patient.createMany({ data: patients });
      if (patientAllergies.length > 0) await tx.patientAllergy.createMany({ data: patientAllergies });
      if (patientComorbidities.length > 0) await tx.patientComorbidity.createMany({ data: patientComorbidities });
      if (patientMedicines.length > 0) await tx.patientMedicine.createMany({ data: patientMedicines });
      if (patientDocuments.length > 0) await tx.patientDocument.createMany({ data: patientDocuments });
      if (patientNotes.length > 0) await tx.patientNote.createMany({ data: patientNotes });

      if (appointments.length > 0) await tx.appointment.createMany({ data: appointments });
      if (slotBlocks.length > 0) await tx.doctorSlotBlock.createMany({ data: slotBlocks });
      if (visits.length > 0) await tx.visit.createMany({ data: visits });
      if (tokens.length > 0) await tx.queueToken.createMany({ data: tokens });
      if (tokenNotes.length > 0) await tx.tokenNote.createMany({ data: tokenNotes });
      if (tokenStageEvents.length > 0) await tx.tokenStageEvent.createMany({ data: tokenStageEvents });
      if (vitals.length > 0) await tx.vitalsRecord.createMany({ data: vitals });

      if (consultations.length > 0) await tx.consultation.createMany({ data: consultations });
      if (pharmacyOrders.length > 0) await tx.pharmacyOrder.createMany({ data: pharmacyOrders });
      if (prescriptionLines.length > 0) await tx.prescriptionLine.createMany({ data: prescriptionLines });
      if (nursingMedOrders.length > 0) await tx.nursingMedAdminOrder.createMany({ data: nursingMedOrders });
      if (nursingMedConsumables.length > 0) await tx.nursingMedConsumable.createMany({ data: nursingMedConsumables });
      if (nursingAdvice.length > 0) await tx.nursingAdviceNote.createMany({ data: nursingAdvice });
      if (labOrders.length > 0) await tx.labOrder.createMany({ data: labOrders });
      if (procedures.length > 0) await tx.nursingProcedure.createMany({ data: procedures });
      if (procedureConsumables.length > 0) await tx.procedureConsumable.createMany({ data: procedureConsumables });
      if (observations.length > 0) await tx.nursingObservation.createMany({ data: observations });
      if (observationVitals.length > 0) await tx.observationVitalsEntry.createMany({ data: observationVitals });

      if (invoices.length > 0) await tx.invoice.createMany({ data: invoices });
      if (invoiceItems.length > 0) await tx.invoiceItem.createMany({ data: invoiceItems });
      if (payments.length > 0) await tx.payment.createMany({ data: payments });
      if (refunds.length > 0) await tx.refund.createMany({ data: refunds });

      if (followUpTasks.length > 0) await tx.followUpTask.createMany({ data: followUpTasks });
      if (messageLogs.length > 0) await tx.messageLog.createMany({ data: messageLogs });
      if (feedbackItems.length > 0) await tx.feedbackItem.createMany({ data: feedbackItems });
      if (auditLogs.length > 0) await tx.auditLog.createMany({ data: auditLogs });
      if (systemSettings.length > 0) await tx.systemSetting.createMany({ data: systemSettings });
    },
    { timeout: 120_000 },
  );

  console.log('\nSeed complete. Row counts per table:');
  const counts: Array<[string, number]> = [
    ['Branch', await prisma.branch.count()],
    ['Department', await prisma.department.count()],
    ['StaffUser', await prisma.staffUser.count()],
    ['DoctorDutyStatus', await prisma.doctorDutyStatus.count()],
    ['DeptAssignment', await prisma.deptAssignment.count()],
    ['ServiceMaster', await prisma.serviceMaster.count()],
    ['ConsumableMaster', await prisma.consumableMaster.count()],
    ['MedicineMaster', await prisma.medicineMaster.count()],
    ['MedicineBatch', await prisma.medicineBatch.count()],
    ['AllergyMaster', await prisma.allergyMaster.count()],
    ['ComorbidityMaster', await prisma.comorbidityMaster.count()],
    ['ReasonOption', await prisma.reasonOption.count()],
    ['MessageTemplate', await prisma.messageTemplate.count()],
    ['Patient', await prisma.patient.count()],
    ['PatientAllergy', await prisma.patientAllergy.count()],
    ['PatientComorbidity', await prisma.patientComorbidity.count()],
    ['PatientMedicine', await prisma.patientMedicine.count()],
    ['PatientDocument', await prisma.patientDocument.count()],
    ['PatientNote', await prisma.patientNote.count()],
    ['Appointment', await prisma.appointment.count()],
    ['DoctorSlotBlock', await prisma.doctorSlotBlock.count()],
    ['Visit', await prisma.visit.count()],
    ['QueueToken', await prisma.queueToken.count()],
    ['TokenStageEvent', await prisma.tokenStageEvent.count()],
    ['TokenNote', await prisma.tokenNote.count()],
    ['VitalsRecord', await prisma.vitalsRecord.count()],
    ['Consultation', await prisma.consultation.count()],
    ['ConsultationAddendum', await prisma.consultationAddendum.count()],
    ['PrescriptionLine', await prisma.prescriptionLine.count()],
    ['PharmacyOrder', await prisma.pharmacyOrder.count()],
    ['NursingMedAdminOrder', await prisma.nursingMedAdminOrder.count()],
    ['NursingMedConsumable', await prisma.nursingMedConsumable.count()],
    ['NursingAdviceNote', await prisma.nursingAdviceNote.count()],
    ['LabOrder', await prisma.labOrder.count()],
    ['NursingProcedure', await prisma.nursingProcedure.count()],
    ['ProcedureConsumable', await prisma.procedureConsumable.count()],
    ['NursingObservation', await prisma.nursingObservation.count()],
    ['ObservationVitalsEntry', await prisma.observationVitalsEntry.count()],
    ['Invoice', await prisma.invoice.count()],
    ['InvoiceItem', await prisma.invoiceItem.count()],
    ['Payment', await prisma.payment.count()],
    ['Refund', await prisma.refund.count()],
    ['CashHandover', await prisma.cashHandover.count()],
    ['FollowUpTask', await prisma.followUpTask.count()],
    ['MessageLog', await prisma.messageLog.count()],
    ['FeedbackItem', await prisma.feedbackItem.count()],
    ['AuditLog', await prisma.auditLog.count()],
    ['Session', await prisma.session.count()],
    ['UserPreference', await prisma.userPreference.count()],
    ['SystemSetting', await prisma.systemSetting.count()],
    ['ClinicSettings', await prisma.clinicSettings.count()],
    ['RegistrationDraft', await prisma.registrationDraft.count()],
  ];
  for (const [table, count] of counts) {
    console.log(`  ${table.padEnd(24)} ${count}`);
  }
}

main()
  .catch((error) => {
    console.error('\nSeed failed:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
