import type { Prisma, StaffUser } from '@prisma/client';
import { ROLE_POLICIES } from '../config/roles.js';
import { DEFAULT_NURSING_PREFS, DEFAULT_QUEUE_PREFS } from '../lib/defaults.js';
import { prisma } from '../lib/prisma.js';
import {
  serializeAppointment,
  serializeAudit,
  serializeBranch,
  serializeConsumable,
  serializeConsultation,
  serializeDepartment,
  serializeFeedback,
  serializeFollowUp,
  serializeInvoice,
  serializeLabOrder,
  serializeMedicine,
  serializeMessageLog,
  serializeMessageTemplate,
  serializeNursingAdvice,
  serializeNursingMedOrder,
  serializeObservation,
  serializePatient,
  serializePharmacyOrder,
  serializeProcedure,
  serializeQueueToken,
  serializeService,
  serializeSlotBlock,
  serializeStaff,
  serializeVitals,
  serializeVisit,
} from './serialize.js';

function asObject(value: unknown): Record<string, unknown> | null {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function mergePrefs<T extends object>(fallback: T, ...candidates: unknown[]): T {
  let result = { ...fallback } as Record<string, unknown>;
  for (const candidate of candidates) {
    const obj = asObject(candidate);
    if (!obj) continue;
    const nested: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj)) {
      const existing = result[key];
      if (asObject(existing) && asObject(value)) {
        result[key] = { ...(existing as object), ...(value as object) };
      } else if (value !== undefined) {
        nested[key] = value;
        result[key] = value;
      }
    }
    result = { ...result, ...nested };
  }
  return result as T;
}

async function accessibleBranchIds(staff: StaffUser, activeBranchId: string): Promise<string[]> {
  const policy = ROLE_POLICIES[staff.role];
  if (staff.allBranchesAccess && policy.branchScope === 'all_branches') {
    const branches = await prisma.branch.findMany({ select: { id: true } });
    return branches.map((b) => b.id);
  }
  return [staff.defaultBranchId].includes(activeBranchId)
    ? [staff.defaultBranchId]
    : [staff.defaultBranchId, activeBranchId];
}

export async function loadPreferences(staffId: string): Promise<{
  queuePrefs: unknown;
  nursingPrefs: unknown;
}> {
  const [systemSettings, userPrefs] = await Promise.all([
    prisma.systemSetting.findMany({
      where: { key: { in: ['queue_prefs', 'nursing_prefs'] } },
    }),
    prisma.userPreference.findUnique({ where: { staffId } }),
  ]);
  const byKey = new Map(systemSettings.map((s) => [s.key, s.value]));
  const queuePrefs = mergePrefs(
    DEFAULT_QUEUE_PREFS,
    byKey.get('queue_prefs'),
    userPrefs?.queuePrefs,
  );
  const nursingPrefs = mergePrefs(
    DEFAULT_NURSING_PREFS,
    byKey.get('nursing_prefs'),
    userPrefs?.nursingPrefs,
  );
  return { queuePrefs, nursingPrefs };
}

/**
 * Builds the branch-scoped bootstrap snapshot consumed by the React client.
 * Master data is global, clinical/operational data is strictly limited to the
 * session's active branch and no credential hashes or sessions are included.
 */
export async function buildBootstrap(staff: StaffUser, activeBranchId: string) {
  const branchIds = await accessibleBranchIds(staff, activeBranchId);
  const branch = branchIds.includes(activeBranchId) ? activeBranchId : staff.defaultBranchId;

  const staffWhere: Prisma.StaffUserWhereInput = {
    active: true,
    OR: [{ defaultBranchId: branch }, { allBranchesAccess: true }],
  };

  const patientBranchFilter: Prisma.PatientWhereInput = {
    OR: [{ homeBranchId: branch }, { visits: { some: { branchId: branch } } }],
  };

  const patientInclude = {
    allergies: true,
    comorbidities: true,
    medicines: { orderBy: { sortOrder: 'asc' as const } },
    documents: { orderBy: { uploadedAt: 'desc' as const } },
    notes: { orderBy: { createdAt: 'desc' as const } },
  };

  const [
    branches,
    departments,
    staffRows,
    services,
    consumables,
    medicines,
    allergyRows,
    comorbidityRows,
    reasonRows,
    templateRows,
    patientRows,
    deletedPatientRows,
    appointments,
    slotBlocks,
    visits,
    tokens,
    vitals,
    consultations,
    labOrders,
    pharmacyOrders,
    procedures,
    observations,
    nursingMedOrders,
    nursingAdvice,
    invoices,
    followUps,
    commLogs,
    feedbacks,
    auditLogs,
    deptAssignmentRows,
    dutyRows,
    preferences,
  ] = await Promise.all([
    prisma.branch.findMany({ where: { id: { in: branchIds } }, orderBy: { code: 'asc' } }),
    prisma.department.findMany({ where: { branchId: branch }, orderBy: { code: 'asc' } }),
    prisma.staffUser.findMany({ where: staffWhere, orderBy: { employeeCode: 'asc' } }),
    prisma.serviceMaster.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.consumableMaster.findMany({ orderBy: { sku: 'asc' } }),
    prisma.medicineMaster.findMany({
      where: { isActive: true },
      include: { batches: { orderBy: { expiryDate: 'asc' } } },
      orderBy: { name: 'asc' },
    }),
    prisma.allergyMaster.findMany({ orderBy: { name: 'asc' } }),
    prisma.comorbidityMaster.findMany({ orderBy: { name: 'asc' } }),
    prisma.reasonOption.findMany({ orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }] }),
    prisma.messageTemplate.findMany({ where: { isActive: true }, orderBy: { code: 'asc' } }),
    prisma.patient.findMany({
      where: { deletedAt: null, ...patientBranchFilter },
      include: patientInclude,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.patient.findMany({
      where: { deletedAt: { not: null }, ...patientBranchFilter },
      include: patientInclude,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.appointment.findMany({ where: { branchId: branch }, orderBy: { createdAt: 'desc' } }),
    prisma.doctorSlotBlock.findMany({ where: { branchId: branch }, orderBy: { blockDate: 'asc' } }),
    prisma.visit.findMany({ where: { branchId: branch }, orderBy: { registeredAt: 'desc' } }),
    prisma.queueToken.findMany({
      where: { branchId: branch },
      include: {
        notes: { orderBy: { createdAt: 'asc' } },
        stageEvents: { orderBy: { enteredAt: 'asc' } },
      },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.vitalsRecord.findMany({ where: { branchId: branch }, orderBy: { startedAt: 'desc' } }),
    prisma.consultation.findMany({
      where: { branchId: branch },
      include: {
        prescriptions: { orderBy: { sortOrder: 'asc' } },
        addenda: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.labOrder.findMany({ where: { branchId: branch }, orderBy: { orderedAt: 'desc' } }),
    prisma.pharmacyOrder.findMany({
      where: { branchId: branch },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { orderedAt: 'desc' },
    }),
    prisma.nursingProcedure.findMany({
      where: { branchId: branch },
      include: { consumables: true },
      orderBy: { orderedAt: 'desc' },
    }),
    prisma.nursingObservation.findMany({
      where: { branchId: branch },
      include: { repeatObservations: { orderBy: { time: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.nursingMedAdminOrder.findMany({
      where: { branchId: branch },
      include: { consumablesUsed: true },
      orderBy: { orderedAt: 'desc' },
    }),
    prisma.nursingAdviceNote.findMany({ where: { branchId: branch }, orderBy: { sentAt: 'desc' } }),
    prisma.invoice.findMany({
      where: { branchId: branch },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
        payments: { orderBy: { createdAt: 'asc' } },
        refunds: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.followUpTask.findMany({ where: { branchId: branch }, orderBy: { createdAt: 'desc' } }),
    prisma.messageLog.findMany({ where: { branchId: branch }, orderBy: { sentAt: 'desc' } }),
    prisma.feedbackItem.findMany({ where: { branchId: branch }, orderBy: { submittedAt: 'desc' } }),
    prisma.auditLog.findMany({
      where: { branchId: branch },
      orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
      take: 200,
    }),
    prisma.deptAssignment.findMany({ where: { branchId: branch } }),
    prisma.doctorDutyStatus.findMany({
      where: { doctor: { OR: [{ defaultBranchId: branch }, { allBranchesAccess: true }] } },
    }),
    loadPreferences(staff.id),
  ]);

  const reasonsMaster: Record<string, string[]> = {};
  for (const row of reasonRows) {
    if (!reasonsMaster[row.category]) reasonsMaster[row.category] = [];
    reasonsMaster[row.category].push(row.value);
  }

  const deptAssignments: Record<string, Record<string, string>> = { [branch]: {} };
  for (const row of deptAssignmentRows) {
    deptAssignments[branch][row.stationName] = row.staffName;
  }

  const doctorDutyStatus: Record<string, 'Available' | 'Break'> = {};
  for (const row of dutyRows) {
    doctorDutyStatus[row.doctorId] = row.status;
  }

  const db = {
    branches: branches.map(serializeBranch),
    departments: departments.map(serializeDepartment),
    staff: staffRows.map(serializeStaff),
    services: services.map(serializeService),
    consumables: consumables.map(serializeConsumable),
    medicines: medicines.map(serializeMedicine),
    allergiesMaster: allergyRows.map((a) => a.name),
    comorbiditiesMaster: comorbidityRows.map((c) => c.name),
    reasonsMaster,
    messageTemplates: templateRows.map(serializeMessageTemplate),
    patients: patientRows.map(serializePatient),
    appointments: appointments.map(serializeAppointment),
    slotBlocks: slotBlocks.map(serializeSlotBlock),
    visits: visits.map(serializeVisit),
    tokens: tokens.map(serializeQueueToken),
    vitals: vitals.map(serializeVitals),
    consultations: consultations.map(serializeConsultation),
    labOrders: labOrders.map(serializeLabOrder),
    pharmacyOrders: pharmacyOrders.map(serializePharmacyOrder),
    procedures: procedures.map(serializeProcedure),
    observations: observations.map(serializeObservation),
    nursingMedOrders: nursingMedOrders.map(serializeNursingMedOrder),
    nursingAdvice: nursingAdvice.map(serializeNursingAdvice),
    invoices: invoices.map(serializeInvoice),
    followUps: followUps.map(serializeFollowUp),
    commLogs: commLogs.map(serializeMessageLog),
    feedbacks: feedbacks.map(serializeFeedback),
    auditLogs: auditLogs.map(serializeAudit),
    deptAssignments,
    doctorDutyStatus,
    recycleBinPatients: deletedPatientRows.map(serializePatient),
  };

  return {
    db,
    activeBranchId: branch,
    queuePrefs: preferences.queuePrefs,
    nursingPrefs: preferences.nursingPrefs,
    serverTime: new Date().toISOString(),
  };
}
