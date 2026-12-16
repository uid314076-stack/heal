import type { ClinicDatabase } from '../types/clinic';

/** An empty wire database used until the authenticated bootstrap snapshot arrives. */
export function emptyDatabase(): ClinicDatabase {
  return {
    branches: [],
    departments: [],
    staff: [],
    services: [],
    consumables: [],
    medicines: [],
    allergiesMaster: [],
    comorbiditiesMaster: [],
    reasonsMaster: {},
    messageTemplates: [],
    patients: [],
    appointments: [],
    slotBlocks: [],
    visits: [],
    tokens: [],
    vitals: [],
    consultations: [],
    labOrders: [],
    pharmacyOrders: [],
    procedures: [],
    observations: [],
    nursingMedOrders: [],
    nursingAdvice: [],
    invoices: [],
    followUps: [],
    commLogs: [],
    feedbacks: [],
    auditLogs: [],
    deptAssignments: {},
    doctorDutyStatus: {},
    recycleBinPatients: [],
  };
}
