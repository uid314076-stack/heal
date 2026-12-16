import { z } from 'zod';
import { validationError } from './errors.js';

/** Parse a request body with zod and convert issues into the API error shape. */
export function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.length > 0 ? issue.path.map(String).join('.') : 'body';
      if (!fields[path]) fields[path] = issue.message;
    }
    throw validationError(fields);
  }
  return result.data;
}

/** Express 5 types params as string | string[]; routes only declare single params. */
export function routeParam(
  req: { params: Record<string, string | string[] | undefined> },
  name: string,
): string {
  const value = req.params[name];
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value[0] ?? '';
  return '';
}

export function bodyObject(req: { body?: unknown }): Record<string, unknown> {
  const body: unknown = req.body;
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return {};
  }
  return body as Record<string, unknown>;
}

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be a YYYY-MM-DD date.')
  .refine(
    (value) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    },
    'Must be a valid calendar date.',
  );

export const optionalTrimmedString = (max: number) =>
  z
    .string()
    .max(max, `Must be at most ${max} characters.`)
    .optional();

export function optionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function parseLimit(raw: unknown, fallback: number, max: number): number {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw !== 'string') {
    throw validationError({ limit: 'Limit must be a single number.' });
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
    throw validationError({ limit: `Limit must be an integer from 1 to ${max}.` });
  }
  return parsed;
}

export function parseDateQuery(raw: unknown, field: string): string | undefined {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string') {
    throw validationError({ [field]: `${field} must be a single string.` });
  }
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const result = isoDateSchema.safeParse(trimmed);
  if (!result.success) {
    throw validationError({ [field]: `${field} must be a valid YYYY-MM-DD date.` });
  }
  return trimmed;
}

// ---------------------------------------------------------------------------
// Legacy display label -> Prisma enum key maps (input direction)
// ---------------------------------------------------------------------------

export const VISIT_TYPE_INPUT = {
  'New Visit': 'New_Visit',
  Revisit: 'Revisit',
  Renewal: 'Renewal',
  Outpatient: 'Outpatient',
} as const;

export const APPOINTMENT_VISIT_TYPE_INPUT = {
  ...VISIT_TYPE_INPUT,
  'Follow-up': 'Follow_up',
  Procedure: 'Procedure',
} as const;

export const OUTPATIENT_PURPOSE_INPUT = {
  Laboratory: 'Laboratory',
  Pharmacy: 'Pharmacy',
  'Procedure / Dressing': 'Procedure_Dressing',
} as const;

export const VISIT_SOURCE_INPUT = {
  'Walk-in': 'Walk_in',
  Appointment: 'Appointment',
  'Phone Booking': 'Phone_Booking',
  'WhatsApp Booking': 'WhatsApp_Booking',
  Emergency: 'Emergency',
  'Doctor Referral': 'Doctor_Referral',
  'Health Camp': 'Health_Camp',
} as const;

export const SLOT_BLOCK_TYPE_INPUT = {
  Blocked: 'Blocked',
  'Leave / Unavailable': 'Leave_Unavailable',
} as const;

export const NURSING_ADVICE_SOURCE_INPUT = {
  'EMR Advice': 'EMR_Advice',
  'Vitals Alert': 'Vitals_Alert',
  'Post-Procedure': 'Post_Procedure',
  'Post Procedure': 'Post_Procedure',
  Consultation: 'Consultation',
} as const;

export const ADVICE_PRIORITY_INPUT = {
  Routine: 'Routine',
  Important: 'Important',
  Stat: 'Stat',
} as const;

export const PAYMENT_METHODS = ['cash', 'upi', 'card', 'credit_due'] as const;
export const TRIAGE_LEVELS = ['routine', 'urgent', 'emergency', 'vip'] as const;
export const QUEUE_LOCATIONS = [
  'reception',
  'nurse_station',
  'doctor_room',
  'laboratory',
  'procedure',
  'observation',
  'pharmacy',
  'billing',
  'completed',
] as const;
export const SEX_VALUES = ['Male', 'Female', 'Other'] as const;
export const AGE_UNITS = ['Years', 'Months', 'Days'] as const;
export const PATIENT_MEDICINE_SOURCES = [
  'patient_reported',
  'clinic_rx',
  'external_rx',
] as const;
export const MEDICATION_ROUTES = [
  'Oral',
  'Topical',
  'Inhaler',
  'IVF',
  'Neb',
  'Inj',
  'Suppository',
] as const;

export function keyOf<T extends Record<string, string>>(
  map: T,
  label: unknown,
): T[keyof T] | undefined {
  if (typeof label !== 'string') return undefined;
  return map[label as keyof T];
}

export function triageRank(triage: string): number {
  if (triage === 'emergency') return 1;
  if (triage === 'urgent') return 10;
  if (triage === 'vip') return 20;
  return 100;
}
