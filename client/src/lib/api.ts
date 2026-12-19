import type {
  Appointment,
  Branch,
  ClinicDatabase,
  ConsultationRecord,
  Invoice,
  NursingAdviceNote,
  NursingPrefs,
  Patient,
  QueueDisplayPrefs,
  QueueToken,
  StaffUser,
  Visit,
} from '../types/clinic';

export interface ApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(status: number, code: string, message: string, fields?: Record<string, string>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.fields && Object.keys(error.fields).length > 0) {
      const first = Object.values(error.fields)[0];
      return first ? `${error.message} ${first}` : error.message;
    }
    return error.message;
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      headers,
      body,
      credentials: 'include',
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Cannot reach the clinic server. Check that the API is running.',
    );
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text.length > 0) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const container = payload as { error?: Partial<ApiErrorBody> } | null;
    const error = container?.error;
    // 401 Unauthorized: redirect to login page (skip if already on /login)
    if (response.status === 401) {
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
      throw new ApiError(
        response.status,
        error?.code ?? 'UNAUTHORIZED',
        error?.message ?? 'Session expired. Please sign in again.',
        error?.fields,
      );
    }
    throw new ApiError(
      response.status,
      error?.code ?? 'REQUEST_FAILED',
      error?.message ?? `Request failed (${response.status}).`,
      error?.fields,
    );
  }

  return payload as T;
}

export interface AuthSessionPayload {
  user: StaffUser & { active?: boolean; lastLoginAt?: string | null };
  activeBranch: Branch;
  branches: Branch[];
  permissions: unknown;
  session: {
    activeBranchId: string;
    rememberMe: boolean;
    expiresAt: string;
    lastSeenAt?: string;
  };
}

export interface PublicConfigPayload {
  demoMode: boolean;
}

export interface DemoPersonasPayload {
  personas: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    role: StaffUser['role'];
    defaultBranchId: string;
    departmentId: string | null;
    departmentName: string | null;
  }>;
  branch: { id: string; name: string; city: string } | null;
}

export interface BootstrapPayload {
  db: ClinicDatabase;
  activeBranchId: string;
  queuePrefs: QueueDisplayPrefs;
  nursingPrefs: NursingPrefs;
  serverTime: string;
}

export interface RegisterVisitResult {
  patient: Patient;
  visit: Visit;
  token: QueueToken | null;
  patientId: string;
  visitId: string;
  tokenNumber?: string;
  opCode: string;
  visitCode: string;
  invoiceNo: string;
}

export interface BookAppointmentResult {
  appointment: Appointment;
  apt: Appointment;
}

export const api = {
  config: () => apiRequest<PublicConfigPayload>('/api/config'),
  demoPersonas: () => apiRequest<DemoPersonasPayload>('/api/auth/demo-personas'),
  me: () => apiRequest<AuthSessionPayload>('/api/auth/me'),
  login: (employeeCode: string, password: string, rememberMe: boolean, branchId?: string) =>
    apiRequest<AuthSessionPayload>('/api/auth/login', {
      method: 'POST',
      body: { employeeCode, password, rememberMe, ...(branchId ? { branchId } : {}) },
    }),
  demoLogin: (employeeCode: string, rememberMe = true) =>
    apiRequest<AuthSessionPayload>('/api/auth/demo-login', {
      method: 'POST',
      body: { employeeCode, rememberMe },
    }),
  logout: () => apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  switchBranch: (branchId: string) =>
    apiRequest<AuthSessionPayload>('/api/auth/switch-branch', {
      method: 'POST',
      body: { branchId },
    }),
  bootstrap: () => apiRequest<BootstrapPayload>('/api/bootstrap'),
  searchPatients: (query: string, limit = 10) =>
    apiRequest<{ patients: Patient[]; query: string; limit: number }>(
      `/api/patients/search?q=${encodeURIComponent(query)}&limit=${limit}`,
    ),
  searchPatientsPaginated: (query: string, page = 1, limit = 20) =>
    apiRequest<{ patients: Patient[]; query: string; page: number; limit: number; total: number; totalPages: number }>(
      `/api/patients/paginated?q=${encodeURIComponent(query)}&page=${page}&limit=${limit}`,
    ),
  quickCreatePatient: (payload: {
    fullName: string;
    mobile: string;
    ageValue: number;
    sex: Patient['sex'];
    place: string;
  }) => apiRequest<{ patient: Patient }>('/api/patients', { method: 'POST', body: payload }),
  registerVisit: (payload: unknown) =>
    apiRequest<RegisterVisitResult>('/api/visits/register', { method: 'POST', body: payload }),
  bookAppointment: (payload: unknown) =>
    apiRequest<BookAppointmentResult>('/api/appointments', { method: 'POST', body: payload }),
  patchAppointment: (id: string, payload: { status: string; reason?: string }) =>
    apiRequest<{ appointment: Appointment }>(`/api/appointments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    }),
  toggleDoctorDuty: (doctorId: string) =>
    apiRequest<{ ok: boolean; doctorId: string; status: 'Available' | 'Break' }>(
      `/api/appointments/doctor-duty/${encodeURIComponent(doctorId)}`,
      { method: 'PUT', body: {} },
    ),
  createSlotBlock: (payload: {
    doctorId: string;
    blockDate: string;
    slotTime: string;
    blockType: 'Blocked' | 'Leave / Unavailable';
    reason: string;
  }) => apiRequest<{ slotBlock: unknown }>('/api/appointments/slot-blocks', { method: 'POST', body: payload }),
  queueAction: (
    tokenId: string,
    payload: {
      action: string;
      reason?: string;
      targetLocation?: string;
      targetDeptId?: string;
      targetDoctorId?: string;
      triage?: string;
      note?: string;
    },
  ) =>
    apiRequest<{ ok: boolean; token: QueueToken; visit: Visit }>(
      `/api/queue/${encodeURIComponent(tokenId)}/actions`,
      { method: 'POST', body: payload },
    ),
  saveQueuePrefs: (queuePrefs: QueueDisplayPrefs) =>
    apiRequest<{ queuePrefs: QueueDisplayPrefs }>('/api/me/preferences/queue', {
      method: 'PUT',
      body: queuePrefs,
    }),
  saveNursingPrefs: (nursingPrefs: NursingPrefs) =>
    apiRequest<{ nursingPrefs: NursingPrefs }>('/api/me/preferences/nursing', {
      method: 'PUT',
      body: nursingPrefs,
    }),
  saveConsultationDraft: (visitId: string, payload: unknown) =>
    apiRequest<{ consultation: ConsultationRecord }>(
      `/api/visits/${encodeURIComponent(visitId)}/consultation`,
      { method: 'PUT', body: payload },
    ),
  signConsultation: (visitId: string, payload: unknown) =>
    apiRequest<{
      ok: boolean;
      consultation: ConsultationRecord;
      followUpId: string | null;
      nextLocation: string;
    }>(`/api/visits/${encodeURIComponent(visitId)}/consultation/sign`, {
      method: 'POST',
      body: payload,
    }),
  addConsultationAddendum: (visitId: string, text: string) =>
    apiRequest<{ addendum: unknown }>(
      `/api/visits/${encodeURIComponent(visitId)}/consultation/addenda`,
      { method: 'POST', body: { text } },
    ),
  sendAdvice: (
    visitId: string,
    payload: { adviceText: string; source?: string; priority?: string },
  ) =>
    apiRequest<{ advice: NursingAdviceNote }>(`/api/visits/${encodeURIComponent(visitId)}/advice`, {
      method: 'POST',
      body: payload,
    }),
  requestRepeatVitals: (visitId: string, reason?: string) =>
    apiRequest<{ advice: NursingAdviceNote }>(
      `/api/visits/${encodeURIComponent(visitId)}/repeat-vitals`,
      { method: 'POST', body: { reason } },
    ),
  clearAdverseObservation: (visitId: string, observationId: string) =>
    apiRequest<{ observation: unknown }>(
      `/api/visits/${encodeURIComponent(visitId)}/adverse-clear`,
      { method: 'POST', body: { observationId } },
    ),
  listRegistrationDrafts: () =>
    apiRequest<{
      drafts: Array<{
        id: string;
        kind: 'live' | 'saved';
        label: string | null;
        data: unknown;
        createdAt: string;
        updatedAt: string;
      }>;
    }>('/api/registration-drafts'),
  upsertLiveRegistrationDraft: (payload: { data: Record<string, unknown>; label?: string }) =>
    apiRequest<{
      draft: {
        id: string;
        kind: 'live';
        label: string | null;
        data: unknown;
        createdAt: string;
        updatedAt: string;
      };
    }>('/api/registration-drafts/live', { method: 'PUT', body: payload }),
  saveRegistrationDraft: (payload: { data: Record<string, unknown>; label?: string }) =>
    apiRequest<{
      draft: {
        id: string;
        kind: 'saved';
        label: string | null;
        data: unknown;
        createdAt: string;
        updatedAt: string;
      };
    }>('/api/registration-drafts', { method: 'POST', body: payload }),
  deleteRegistrationDraft: (id: string) =>
    apiRequest<{ ok: boolean; id: string }>(`/api/registration-drafts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getPatient: (id: string) =>
    apiRequest<{ patient: Patient }>(`/api/patients/${encodeURIComponent(id)}`),
  updatePatientProfile: (id: string, patch: Partial<Patient>, amendmentReason: string) =>
    apiRequest<{ patient: Patient }>(`/api/patients/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: { ...patch, amendmentReason },
    }),
  addPatientNote: (id: string, category: string, text: string) =>
    apiRequest<{ note: unknown }>(`/api/patients/${encodeURIComponent(id)}/notes`, {
      method: 'POST',
      body: { category, text },
    }),
  softDeletePatient: (id: string, reason?: string) =>
    apiRequest<{ ok: boolean; patient: Patient }>(`/api/patients/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: reason ? { reason } : undefined,
    }),
  restorePatient: (id: string) =>
    apiRequest<{ ok: boolean; patient: Patient }>(`/api/patients/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
    }),
  uploadPatientDocument: (id: string, file: File, docType: string, title: string, notes?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('docType', docType);
    formData.append('title', title);
    if (notes) formData.append('notes', notes);

    return fetch(`/api/patients/${encodeURIComponent(id)}/documents`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    }).then(async (res) => {
      if (!res.ok) {
        const text = await res.text();
        const error = text ? JSON.parse(text) : { error: { message: 'Upload failed' } };
        throw new ApiError(res.status, error.error?.code || 'UPLOAD_FAILED', error.error?.message || 'Upload failed');
      }
      return res.json();
    });
  },
  getBillingWorklist: (status?: string, page = 1, limit = 20) =>
    apiRequest<{
      invoices: Invoice[];
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      totalsByStatus: Record<string, number>;
    }>(`/api/billing/worklist?status=${status || ''}&page=${page}&limit=${limit}`),
  getInvoice: (id: string) =>
    apiRequest<{ invoice: Invoice }>(`/api/billing/invoices/${encodeURIComponent(id)}`),
  collectInvoicePayment: (id: string, payments: { method: string; amount: number; referenceNo?: string; approvedBy?: string }[], extraDiscount = 0, completeCheckout = false) =>
    apiRequest<{ invoice: Invoice; status: string }>(`/api/billing/invoices/${encodeURIComponent(id)}/payments`, {
      method: 'POST',
      body: { payments, extraDiscount, completeCheckout },
    }),
  addInvoiceItem: (id: string, billingDept: string, description: string, amount: number) =>
    apiRequest<{ invoice: Invoice }>(`/api/billing/invoices/${encodeURIComponent(id)}/items`, {
      method: 'POST',
      body: { billingDept, description, amount },
    }),
  cancelInvoiceItem: (id: string, itemId: string, reason: string) =>
    apiRequest<{ invoice: Invoice }>(`/api/billing/invoices/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      body: { reason },
    }),

  // Nursing Station REST API
  saveNursingVitals: (payload: Record<string, unknown>) =>
    apiRequest<{ vitals: unknown }>('/api/nursing/vitals', {
      method: 'POST',
      body: payload,
    }),
  administerNursingMed: (
    orderId: string,
    payload: { consumablesUsed: unknown[]; adminNotes?: string; pushToBilling: boolean },
  ) =>
    apiRequest<{ order: unknown }>(`/api/nursing/med-admin/${encodeURIComponent(orderId)}/administer`, {
      method: 'POST',
      body: payload,
    }),
  sendNursingAdvice: (payload: { visitId: string; adviceText: string; source?: string; priority?: string }) =>
    apiRequest<{ advice: NursingAdviceNote }>('/api/nursing/advice', {
      method: 'POST',
      body: payload,
    }),
  acknowledgeNursingAdvice: (adviceId: string) =>
    apiRequest<{ advice: NursingAdviceNote }>(`/api/nursing/advice/${encodeURIComponent(adviceId)}/acknowledge`, {
      method: 'PATCH',
    }),
  createNursingProcedure: (payload: Record<string, unknown>) =>
    apiRequest<{ procedure: unknown }>('/api/nursing/procedures', {
      method: 'POST',
      body: payload,
    }),
  completeNursingProcedure: (procId: string, payload: Record<string, unknown>) =>
    apiRequest<{ procedure: unknown }>(`/api/nursing/procedures/${encodeURIComponent(procId)}/complete`, {
      method: 'PATCH',
      body: payload,
    }),
  createNursingObservation: (payload: Record<string, unknown>) =>
    apiRequest<{ observation: unknown }>('/api/nursing/observations', {
      method: 'POST',
      body: payload,
    }),
  startNursingObservation: (obsId: string, bayNo: string) =>
    apiRequest<{ observation: unknown }>(`/api/nursing/observations/${encodeURIComponent(obsId)}/start`, {
      method: 'PATCH',
      body: { bayNo },
    }),
  addNursingObservationVitals: (obsId: string, entry: Record<string, unknown>) =>
    apiRequest<{ observation: unknown }>(`/api/nursing/observations/${encodeURIComponent(obsId)}/vitals`, {
      method: 'POST',
      body: entry,
    }),
  reportNursingObservationAdverse: (obsId: string, adverseDetails: string) =>
    apiRequest<{ observation: unknown }>(`/api/nursing/observations/${encodeURIComponent(obsId)}/adverse`, {
      method: 'PATCH',
      body: { adverseDetails },
    }),
  completeNursingObservation: (obsId: string, updates: Record<string, unknown>) =>
    apiRequest<{ observation: unknown }>(`/api/nursing/observations/${encodeURIComponent(obsId)}/complete`, {
      method: 'PATCH',
      body: updates,
    }),

  // Settings -> Users & Staff + Doctors CRUD
  createStaffProfile: (payload: Record<string, unknown>) =>
    apiRequest<{ staff: StaffUser }>('/api/settings/staff', {
      method: 'POST',
      body: payload,
    }),
  updateStaffProfile: (staffId: string, payload: Record<string, unknown>) =>
    apiRequest<{ staff: StaffUser }>(`/api/settings/staff/${encodeURIComponent(staffId)}`, {
      method: 'PATCH',
      body: payload,
    }),
  deleteStaffProfile: (staffId: string) =>
    apiRequest<{ ok: boolean }>(`/api/settings/staff/${encodeURIComponent(staffId)}`, {
      method: 'DELETE',
    }),

  // Settings -> Allergies & Comorbidities Masters
  addAllergyMaster: (name: string) =>
    apiRequest<{ allergy: { id: string; name: string } }>('/api/settings/masters/allergies', {
      method: 'POST',
      body: { name },
    }),
  deleteAllergyMaster: (name: string) =>
    apiRequest<{ ok: boolean }>(`/api/settings/masters/allergies/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    }),
  addComorbidityMaster: (name: string) =>
    apiRequest<{ comorbidity: { id: string; name: string } }>('/api/settings/masters/comorbidities', {
      method: 'POST',
      body: { name },
    }),
  deleteComorbidityMaster: (name: string) =>
    apiRequest<{ ok: boolean }>(`/api/settings/masters/comorbidities/${encodeURIComponent(name)}`, {
      method: 'DELETE',
    }),
  createDepartment: (payload: { name: string; code: string; revisitWindowDays?: number }) =>
    apiRequest<{ department: { id: string; name: string; code: string; revisitWindowDays: number } }>('/api/settings/departments', {
      method: 'POST',
      body: payload,
    }),
  deleteDepartment: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/settings/departments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  resetDatabase: () =>
    apiRequest<{ ok: boolean }>('/api/settings/reset-database', {
      method: 'POST',
    }),
};
