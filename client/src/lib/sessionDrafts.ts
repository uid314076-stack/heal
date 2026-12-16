// SessionStorage manager for in-progress drafts and cross-page handover state

export interface NavHandoverContext {
  selectedPatientId?: string;
  activeVisitId?: string;
  activeToken?: string;
  checkinAppointmentId?: string;
  preselectedDoctorId?: string;
  preselectedSlot?: {
    date: string;
    session: 'morning' | 'evening';
    slotTime: string;
  };
  toastMessage?: string;
}

const SESSION_KEYS = {
  HANDOVER: 'heal_nav_handover',
  OP_REG_DRAFT: 'heal_op_reg_draft',
  OP_REG_SAVED_DRAFTS: 'heal_op_reg_saved_drafts',
  NURSING_DRAFT: 'heal_nursing_draft',
} as const;

export function getHandoverContext(): NavHandoverContext {
  try {
    const raw = sessionStorage.getItem(SESSION_KEYS.HANDOVER);
    return raw ? (JSON.parse(raw) as NavHandoverContext) : {};
  } catch {
    return {};
  }
}

export function setHandoverContext(patch: Partial<NavHandoverContext>): void {
  const current = getHandoverContext();
  sessionStorage.setItem(SESSION_KEYS.HANDOVER, JSON.stringify({ ...current, ...patch }));
}

export function clearHandoverKeys(keys: (keyof NavHandoverContext)[]): void {
  const current = getHandoverContext();
  for (const k of keys) {
    delete current[k];
  }
  sessionStorage.setItem(SESSION_KEYS.HANDOVER, JSON.stringify(current));
}

export function saveSessionItem<T>(key: string, value: T): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors in demo
  }
}

export function loadSessionItem<T>(key: string, fallback: T): T {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export { SESSION_KEYS };
