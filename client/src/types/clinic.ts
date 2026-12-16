export type StaffRole =
  | 'super_admin'
  | 'branch_manager'
  | 'receptionist'
  | 'nurse'
  | 'doctor'
  | 'lab_tech'
  | 'pharmacist'
  | 'cashier'
  | 'coordinator';

export type SexType = 'Male' | 'Female' | 'Other';
export type AgeUnit = 'Years' | 'Months' | 'Days';
export type VisitType = 'New Visit' | 'Revisit' | 'Renewal' | 'Outpatient';
export type OutpatientPurpose = 'Laboratory' | 'Pharmacy' | 'Procedure / Dressing';
export type VisitSource =
  | 'Walk-in'
  | 'Appointment'
  | 'Phone Booking'
  | 'WhatsApp Booking'
  | 'Emergency'
  | 'Doctor Referral'
  | 'Health Camp';

export type TriageLevel = 'routine' | 'urgent' | 'emergency' | 'vip';

export type QueueLocation =
  | 'reception'
  | 'nurse_station'
  | 'doctor_room'
  | 'laboratory'
  | 'procedure'
  | 'observation'
  | 'pharmacy'
  | 'billing'
  | 'completed';

export type QueueStatus =
  | 'waiting'
  | 'called'
  | 'in_progress'
  | 'on_hold'
  | 'completed'
  | 'cancelled'
  | 'no_show';

export type BillingDept =
  | 'registration'
  | 'doctor'
  | 'laboratory'
  | 'procedure'
  | 'nursing'
  | 'pharmacy';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'credit_due';

export type FollowUpSource =
  | 'doctor'
  | 'pharmacy'
  | 'laboratory'
  | 'nursing'
  | 'procedure'
  | 'appointment'
  | 'feedback';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  phone: string;
  address: string;
  patientAccessMode: 'own_doctor_only' | 'branch_care_team';
}

export interface Department {
  id: string;
  code: string;
  name: string;
  revisitWindowDays: number;
}

export interface StaffUser {
  id: string;
  employeeCode: string;
  fullName: string;
  role: StaffRole;
  phone: string;
  defaultBranchId: string;
  allBranchesAccess: boolean;
  isSupervisor: boolean;
  departmentId?: string;
  qualification?: string;
  slotDurationMin?: number;
  consultFeeNew?: number;
  consultFeeRevisit?: number;
  consultFeeRenewal?: number;
}

export interface ServiceMaster {
  id: string;
  code: string;
  name: string;
  billingDept: BillingDept;
  procedureType?: string;
  defaultRate: number;
  consentRequired: 'type_1' | 'type_2';
  defaultDurationMin?: number;
}

export interface ConsumableMaster {
  id: string;
  sku: string;
  name: string;
  unit: string;
  defaultRate: number;
  requiresBatchExpiry: boolean;
  batchNo: string;
  expiryDate: string;
  qtyOnHand: number;
}

export interface MedicineBatch {
  batchNo: string;
  expiryDate: string;
  qtyAvailable: number;
}

export interface MedicineMaster {
  id: string;
  name: string;
  form: string;
  displayName: string;
  defaultStrength: string;
  defaultFrequency: string;
  isChronicRefillable: boolean;
  requiresObservation: boolean;
  unitPrice: number;
  batches?: MedicineBatch[];
}

export interface MessageTemplate {
  id: string;
  code: string;
  name: string;
  source: FollowUpSource;
  channel: 'whatsapp' | 'sms';
  bodyTemplate: string;
  containsPhi: boolean;
}

export interface PatientMedicineEntry {
  id: string;
  medicineLabel: string;
  strength: string;
  frequency: string;
  sourceKind: 'patient_reported' | 'clinic_rx' | 'external_rx';
}

export interface PatientDocument {
  id: string;
  docType: string;
  title: string;
  uploadedAt: string;
  uploadedBy: string;
  notes?: string;
  fileName?: string;
  mimeType?: string;
  dataUrl?: string;
}

export interface PatientNote {
  id: string;
  category: 'Clinical Alert' | 'Nursing Note' | 'Front Desk' | 'Billing / Credit';
  text: string;
  createdBy: string;
  createdAt: string;
}

export interface Patient {
  id: string;
  pid: string;
  latestOpCode: string;
  fullName: string;
  mobile: string;
  alternatePhone?: string;
  place: string;
  dob: string; // YYYY-MM-DD
  dobIsEstimated: boolean;
  ageValue: number;
  ageUnit: AgeUnit;
  sex: SexType;
  bloodGroup?: string;
  idProofType?: string;
  idProofNo?: string;
  address?: string;
  pinCode?: string;
  guardianName?: string;
  guardianRelationship?: string;
  guardianMobile?: string;
  noKnownAllergies: boolean;
  allergies: string[];
  noKnownComorbidities: boolean;
  comorbidities: string[];
  noCurrentMedicines: boolean;
  currentMedicines: PatientMedicineEntry[];
  clinicalInfoVerified: boolean;
  whatsappOptIn: boolean;
  documents: PatientDocument[];
  notes: PatientNote[];
  createdAt: string;
  createdBy: string;
  assignedReceptionistId?: string;
}

export interface Appointment {
  id: string;
  aptCode: string;
  branchId: string;
  patientId: string;
  departmentId: string;
  doctorId: string;
  slotDate: string; // YYYY-MM-DD
  session: 'morning' | 'evening';
  slotTime: string; // e.g. '09:45 AM'
  visitType: VisitType | 'Follow-up' | 'Procedure';
  status: 'booked' | 'checked_in' | 'completed' | 'cancelled' | 'no_show';
  notes?: string;
  bookedBy: string;
  bookedById?: string;
  createdAt: string;
}

export interface DoctorSlotBlock {
  id: string;
  branchId: string;
  doctorId: string;
  blockDate: string;
  slotTime: string; // 'ALL_DAY' | 'MORNING' | 'EVENING' | '11:30 AM'
  blockType: 'Blocked' | 'Leave / Unavailable';
  reason: string;
}

export interface StageEvent {
  location: QueueLocation;
  enteredAt: string;
  exitedAt?: string;
  handledBy?: string;
}

export interface Visit {
  id: string;
  opCode: string;
  visitCode: string;
  branchId: string;
  patientId: string;
  appointmentId?: string;
  departmentId: string;
  doctorId: string;
  visitType: VisitType;
  outpatientPurpose?: OutpatientPurpose;
  source: VisitSource;
  reasonForVisit: string;
  status: 'draft' | 'active' | 'in_checkout' | 'completed' | 'cancelled' | 'no_show';
  triage: TriageLevel;
  registeredBy: string;
  registeredById?: string;
  registeredByCode: string;
  assignedNurseId?: string;
  registeredAt: string;
  lastModifiedAt?: string;
  completedAt?: string;
}

export interface QueueToken {
  id: string;
  visitId: string;
  branchId: string;
  queueDate: string;
  tokenNumber: string;
  currentLocation: QueueLocation;
  status: QueueStatus;
  priorityRank: number; // 1=Emergency, 10=Urgent, 20=VIP, 100=Routine
  holdReason?: string;
  cancelReason?: string;
  notes: string[];
  stageEvents: StageEvent[];
  issuedAt: string;
}

export interface VitalsRecord {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  bpSystolic?: number;
  bpDiastolic?: number;
  pulseBpm?: number;
  tempC?: number;
  spo2Pct?: number;
  spo2OnOxygen: boolean;
  respRate?: number;
  weightKg?: number;
  heightCm?: number;
  bmi?: number;
  bloodSugarType?: 'RBS' | 'FBS' | 'PPBS' | 'GRBS';
  bloodSugarMgdl?: number;
  painScore?: number;
  gcsEye?: number;
  gcsVerbal?: number;
  gcsMotor?: number;
  fallRisk?: 'Low' | 'Moderate' | 'High';
  triage: TriageLevel;
  remarks?: string;
  status: 'pending' | 'in_progress' | 'completed';
  assignedNurseId?: string;
  recordedBy?: string;
  recordedByCode?: string;
  startedAt: string;
  savedAt?: string;
}

export type MedicationRoute = 'Oral' | 'Topical' | 'Inhaler' | 'IVF' | 'Neb' | 'Inj' | 'Suppository';

export interface NebAgentLine {
  drugName: string;
  dose: string;
  diluent?: string;
}

export interface PrescriptionLine {
  id: string;
  route?: MedicationRoute;
  form?: string;
  medicineName: string;
  strength: string;
  dosagePattern: string; // e.g. 1-0-1
  frequency: string;
  durationDays: number;
  qty: number;
  isChronicRefillable: boolean;
  instructions?: string;
  // IVF / Infusion fields
  ivfFluid?: string;
  ivfVolumeMl?: number;
  flowRateMlHr?: number;
  ivfAddons?: string;
  bottles?: number;
  // Nebulization fields
  nebMode?: 'Single' | 'Combined';
  nebAgents?: NebAgentLine[];
  // Injection / Suppository fields
  injRoute?: 'IM' | 'IV' | 'SC' | 'ID';
  adminMode?: 'Direct' | 'Mixed' | 'Diluted';
  adminFluid?: string;
  adminNote?: string;
}

export interface ConsultationComplaintItem {
  complaint: string;
  duration?: string;
  severity?: 'Mild' | 'Moderate' | 'Severe';
}

export interface ConsultationRecord {
  id: string;
  visitId: string;
  patientId: string;
  doctorId: string;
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
  status: 'pending' | 'in_progress' | 'completed';
  signedAt?: string;
}

export interface NursingMedAdminOrder {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  doctorId: string;
  route: 'IVF' | 'Neb' | 'Inj' | 'Suppository';
  summary: string;
  medDetails: PrescriptionLine;
  consumablesUsed: ProcedureConsumableLine[];
  status: 'pending' | 'administered' | 'pushed_to_billing';
  assignedNurseId?: string;
  administeredBy?: string;
  administeredAt?: string;
  adminNotes?: string;
  pushedToBilling?: boolean;
  orderedAt: string;
}

export interface NursingAdviceNote {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  doctorId?: string;
  doctorName: string;
  source: 'EMR Advice' | 'Vitals Alert' | 'Post-Procedure' | 'Consultation';
  adviceText: string;
  priority: 'Routine' | 'Important' | 'Stat';
  sentAt: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface LabOrder {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  doctorId: string;
  serviceId: string;
  testName: string;
  status: 'pending' | 'sample_collected' | 'completed' | 'cancelled';
  resultSummary?: string;
  abnormalFlag?: boolean;
  completedBy?: string;
  orderedAt: string;
  completedAt?: string;
}

export interface PharmacyOrder {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  doctorId: string;
  items: PrescriptionLine[];
  totalAmount: number;
  status: 'pending' | 'dispensed' | 'cancelled';
  dispensedBy?: string;
  orderedAt: string;
  dispensedAt?: string;
}

export interface ProcedureConsumableLine {
  id: string;
  consumableId: string;
  itemName: string;
  batchNo: string;
  qty: number;
  unit: string;
  rate: number;
  amount: number;
}

export interface NursingProcedure {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  orderSource: 'doctor_emr' | 'nurse_initiated';
  orderedByDoctorId?: string;
  nurseInitiatedReason?: string;
  instruction?: string;
  procedureType: string;
  serviceId: string;
  serviceName: string;
  procedureRoom: string;
  reason: string;
  clinicalDiagnosis: string;
  consentType: 'type_1' | 'type_2';
  consentAcknowledged: boolean;
  consentSignerName?: string;
  preCondition: string;
  postCondition: string;
  consumables: ProcedureConsumableLine[];
  remarks: string;
  procedureFee: number;
  consumablesTotal: number;
  nextReviewDate?: string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  assignedNurseId?: string;
  performedBy?: string;
  performedByCode?: string;
  orderedAt: string;
  completedAt?: string;
}

export interface ObservationVitalsEntry {
  id: string;
  time: string;
  bp: string;
  pulse: number;
  spo2: number;
  tempC: number;
  respRate?: number;
  painScore?: number;
  remarks: string;
}

export interface NursingObservation {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  sourceAuth: 'Doctor Referral' | 'Nursing Initiated' | 'Post Procedure' | 'Emergency / Other';
  referredByDoctorId?: string;
  bayNo: string;
  reason: string;
  clinicalDiagnosis: string;
  doctorInstruction: string;
  medicationOrProcedure: string;
  doseRouteFreq: string;
  consentType: 'type_1' | 'type_2';
  consentAcknowledged: boolean;
  expectedDurationMin: number;
  startedAt?: string;
  nextReviewAt?: string;
  endedAt?: string;
  initialVitals: {
    bp: string;
    pulse: number;
    tempC: number;
    spo2: number;
    respRate: number;
    painScore: number;
  };
  repeatObservations: ObservationVitalsEntry[];
  adverseReaction: boolean;
  adverseDetails: string;
  finalCondition: string;
  complications: string;
  doctorReviewStatus: 'Not Required' | 'Pending Doctor Review' | 'Reviewed & Cleared by Doctor';
  disposition?: string;
  observationFee: number;
  status: 'waiting' | 'in_observation' | 'completed';
  assignedNurseId?: string;
  recordedBy?: string;
  recordedByCode?: string;
}

export interface InvoiceItem {
  id: string;
  billingDept: BillingDept;
  description: string;
  qty: number;
  unitPrice: number;
  discount: number;
  isCancelled: boolean;
  cancelReason?: string;
}

export interface PaymentTransaction {
  id: string;
  direction: 'payment' | 'refund';
  method: PaymentMethod;
  amount: number;
  referenceNo?: string;
  approvedBy?: string;
  reason?: string;
  collectedBy: string;
  createdAt: string;
}

export interface Invoice {
  id: string;
  invoiceNo: string;
  visitId?: string;
  patientId: string;
  branchId: string;
  items: InvoiceItem[];
  transactions: PaymentTransaction[];
  overallDiscount: number;
  status: 'pending' | 'partial' | 'paid' | 'refunded';
  createdAt: string;
}

export interface FollowUpTask {
  id: string;
  branchId: string;
  patientId: string;
  visitId?: string;
  source: FollowUpSource;
  reasonDetails: string;
  dueDate: string; // YYYY-MM-DD
  priority: 'Low' | 'Medium' | 'High';
  assignedTo: string;
  status: 'Pending' | 'Scheduled' | 'Sent' | 'Completed' | 'No Answer';
  outcome?: string;
  lastContact?: string;
}

export interface CommunicationLog {
  id: string;
  taskId?: string;
  patientId: string;
  branchId: string;
  channel: 'whatsapp' | 'sms' | 'call';
  templateName: string;
  messageBody: string;
  status: 'Delivered' | 'Sent';
  sentBy: string;
  sentAt: string;
}

export interface FeedbackRecord {
  id: string;
  visitId: string;
  patientId: string;
  branchId: string;
  doctorName: string;
  rating: number; // 1..5
  comment: string;
  resolved: boolean;
  submittedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: StaffRole;
  action: string;
  entityType: string;
  summary: string;
  timestamp: string;
}

export interface QueueDisplayPrefs {
  showPaymentColumn: boolean;
  showPerAreaCollection: boolean;
  colorIndicator: boolean;
  visibleColumns: {
    visitType: boolean;
    location: boolean;
    waitTime: boolean;
    timeBreakdown: boolean;
    totalTime: boolean;
  };
}

export interface NursingPrefs {
  tempUnit: 'C' | 'F';
  showTriage: {
    routine: boolean;
    urgent: boolean;
    emergency: boolean;
    vip: boolean;
  };
  showFields: {
    bp: boolean;
    pulse: boolean;
    temp: boolean;
    spo2: boolean;
    respRate: boolean;
    bmi: boolean;
    bloodSugar: boolean;
    painScore: boolean;
    gcs: boolean;
    fallRisk: boolean;
  };
}

export interface ClinicDatabase {
  branches: Branch[];
  departments: Department[];
  staff: StaffUser[];
  services: ServiceMaster[];
  consumables: ConsumableMaster[];
  medicines: MedicineMaster[];
  allergiesMaster: string[];
  comorbiditiesMaster: string[];
  reasonsMaster: Record<string, string[]>;
  messageTemplates: MessageTemplate[];
  patients: Patient[];
  appointments: Appointment[];
  slotBlocks: DoctorSlotBlock[];
  visits: Visit[];
  tokens: QueueToken[];
  vitals: VitalsRecord[];
  consultations: ConsultationRecord[];
  labOrders: LabOrder[];
  pharmacyOrders: PharmacyOrder[];
  procedures: NursingProcedure[];
  observations: NursingObservation[];
  nursingMedOrders: NursingMedAdminOrder[];
  nursingAdvice: NursingAdviceNote[];
  invoices: Invoice[];
  followUps: FollowUpTask[];
  commLogs: CommunicationLog[];
  feedbacks: FeedbackRecord[];
  auditLogs: AuditLogEntry[];
  deptAssignments: Record<string, Record<string, string>>; // branchId -> station -> staffName
  doctorDutyStatus: Record<string, 'Available' | 'Break'>; // doctorId -> status
  recycleBinPatients?: Patient[];
}
