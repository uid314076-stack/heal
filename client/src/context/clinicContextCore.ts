import React, { createContext, useContext } from 'react';
import type {
  Appointment,
  BillingDept,
  ClinicDatabase,
  ConsultationComplaintItem,
  NursingAdviceNote,
  NursingObservation,
  NursingPrefs,
  NursingProcedure,
  ObservationVitalsEntry,
  Patient,
  PaymentMethod,
  OutpatientPurpose,
  PrescriptionLine,
  ProcedureConsumableLine,
  QueueDisplayPrefs,
  QueueLocation,
  StaffUser,
  TriageLevel,
  VisitSource,
  VisitType,
  VitalsRecord,
} from '../types/clinic';

export interface RegisterVisitPayload {
  existingPatientId?: string;
  appointmentId?: string;
  patient: Omit<Patient, 'id' | 'pid' | 'latestOpCode' | 'documents' | 'notes' | 'createdAt' | 'createdBy'>;
  visitType: VisitType;
  outpatientPurpose?: OutpatientPurpose;
  departmentId: string;
  doctorId: string;
  assignedNurseId?: string;
  source: VisitSource;
  reasonForVisit: string;
  triage?: TriageLevel;
  charges: {
    consultationFee: number;
    consultationDiscount: number;
    pharmacyCharge: number;
    labCharge: number;
    procedureCharge: number;
  };
  payments: { method: PaymentMethod; amount: number; referenceNo?: string; approvedBy?: string }[];
  discountApprovedBy?: string;
  generateToken: boolean;
}

export interface DemoPersona {
  id: string;
  employeeCode: string;
  fullName: string;
  role: StaffUser['role'];
  defaultBranchId: string;
}

export interface LoginResult {
  ok: boolean;
  error?: string;
  user?: StaffUser;
}

export interface ClinicContextValue {
  db: ClinicDatabase;
  currentUser: StaffUser | null;
  activeBranchId: string;
  queuePrefs: QueueDisplayPrefs;
  nursingPrefs: NursingPrefs;
  toast: string | null;
  sessionReady: boolean;
  demoMode: boolean;
  clearToast: () => void;
  notify: (msg: string) => void;
  login: (employeeCode: string, password: string, remember: boolean, branchId?: string) => Promise<LoginResult>;
  demoLogin: (employeeCode: string, remember?: boolean) => Promise<LoginResult>;
  loginAs: (staffId: string, branchId?: string, remember?: boolean) => void;
  logout: () => Promise<void>;
  switchBranch: (branchId: string) => Promise<void>;
  resetDemoDatabase: () => void;
  updateQueuePrefs: (next: QueueDisplayPrefs) => void;
  updateNursingPrefs: (next: NursingPrefs) => void;
  refreshData: () => Promise<void>;

  // Actions
  registerVisit: (payload: RegisterVisitPayload) => Promise<{ patientId: string; visitId: string; tokenNumber?: string }>;
  bookAppointment: (payload: Omit<Appointment, 'id' | 'aptCode' | 'status' | 'bookedBy' | 'createdAt'>) => Promise<{ ok: boolean; error?: string; apt?: Appointment }>;
  cancelAppointment: (aptId: string, reason?: string) => void;
  markAppointmentNoShow: (aptId: string) => void;
  toggleDoctorDuty: (doctorId: string) => void;
  blockDoctorSlots: (doctorId: string, blockDate: string, slotTime: string, blockType: 'Blocked' | 'Leave / Unavailable', reason: string) => void;
  quickCreatePatient: (fullName: string, mobile: string, ageValue: number, sex: Patient['sex'], place: string) => Promise<Patient>;

  saveVitals: (visitId: string, data: Partial<VitalsRecord>, moveToDoctor: boolean) => void;
  requestRepeatVitals: (visitId: string, reason?: string) => Promise<void>;
  signConsultation: (payload: {
    visitId: string;
    emrMode?: 'fast' | 'detailed';
    chiefComplaints: string;
    complaintList?: ConsultationComplaintItem[];
    hpi?: string;
    pastHistory?: string;
    examFindings?: string;
    clinicalNotes: string;
    icd10Code: string;
    diagnosisText: string;
    secondaryDiagnoses?: { code: string; description: string }[];
    adviceLines?: string[];
    allergyOverrideReason?: string;
    prescriptions: PrescriptionLine[];
    orderedLabServiceIds: string[];
    orderedProcedureServiceIds: string[];
    observationRequested: boolean;
    observationReason?: string;
    observationInstruction?: string;
    observationDurationMin?: number;
    followupDate?: string;
  }) => Promise<boolean>;
  sendTreatmentAdviceToNursing: (
    visitId: string,
    patientId: string,
    adviceText: string,
    source?: NursingAdviceNote['source'],
    priority?: NursingAdviceNote['priority']
  ) => Promise<void>;
  acknowledgeNursingAdvice: (adviceId: string) => void;
  administerNursingMed: (
    orderId: string,
    consumablesUsed: ProcedureConsumableLine[],
    adminNotes: string,
    pushToBilling: boolean
  ) => void;
  pushNursingMedToBilling: (orderId: string) => void;

  completeProcedure: (
    procIdOrNew: string | null,
    payload: Omit<NursingProcedure, 'id' | 'orderedAt' | 'status'>,
    nextStep: 'billing' | 'observation'
  ) => void;

  startObservation: (obsId: string, bayNo: string) => void;
  addObservationVitals: (obsId: string, entry: Omit<ObservationVitalsEntry, 'id' | 'time'>) => void;
  reportObservationAdverse: (obsId: string, details: string) => void;
  clearObservationByDoctor: (obsId: string) => Promise<void>;
  completeObservation: (obsId: string, updates: Partial<NursingObservation>) => void;

  publishLabResult: (labOrderId: string, resultSummary: string, abnormalFlag: boolean) => void;
  dispensePharmacyOrder: (orderId: string) => void;

  performQueueAction: (
    tokenId: string,
    action: 'call_next' | 'mark_arrived' | 'transfer' | 'hold_resume' | 'no_show' | 'cancel' | 'prioritize' | 'update_status' | 'add_note',
    meta?: { reason?: string; targetLocation?: QueueLocation; targetDeptId?: string; targetDoctorId?: string; triage?: TriageLevel; note?: string }
  ) => Promise<void>;
  updateDeptAssignment: (stationName: string, staffName: string) => void;

  collectInvoicePayment: (
    invoiceId: string,
    payments: { method: PaymentMethod; amount: number; referenceNo?: string; approvedBy?: string }[],
    extraDiscount: number,
    completeCheckout: boolean
  ) => void;
  addManualBillItem: (invoiceId: string, billingDept: BillingDept, description: string, amount: number) => void;
  cancelInvoiceItem: (invoiceId: string, itemId: string, reason: string) => void;
  processInvoiceRefund: (invoiceId: string, amount: number, method: PaymentMethod, reason: string) => void;

  sendFollowUpMessage: (taskIds: string[], channel: 'whatsapp' | 'sms', renderedMessage: string, templateName: string) => void;
  updateFollowUpStatus: (taskId: string, status: ClinicDatabase['followUps'][number]['status'], outcome?: string) => void;
  resolveFeedback: (feedbackId: string) => void;
  addPatientDocument: (
    patientId: string,
    docType: string,
    title: string,
    fileMeta?: { fileName?: string; mimeType?: string; dataUrl?: string }
  ) => void;
  addPatientNote: (patientId: string, category: Patient['notes'][number]['category'], text: string) => void;
  updatePatientProfile: (patientId: string, patch: Partial<Patient>, amendmentReason: string) => void;
  softDeletePatient: (patientId: string, reason?: string) => void;
  restorePatient: (patientId: string) => void;
  importDatabase: (nextDb: ClinicDatabase) => void;
  importPatientsBulk: (rows: { fullName: string; mobile: string; ageValue: number; sex: Patient['sex']; place: string }[]) => void;
}

const g = globalThis as unknown as { __HEAL_CLINIC_CTX__?: React.Context<ClinicContextValue | null> };
export const ClinicContext = (g.__HEAL_CLINIC_CTX__ ??= createContext<ClinicContextValue | null>(null));

export function useClinic(): ClinicContextValue {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used within ClinicProvider');
  return ctx;
}
