/** Default display preferences, mirroring the legacy seed defaults. */

export const DEFAULT_QUEUE_PREFS = {
  showPaymentColumn: true,
  showPerAreaCollection: true,
  colorIndicator: true,
  visibleColumns: {
    visitType: true,
    location: true,
    waitTime: true,
    timeBreakdown: true,
    totalTime: true,
  },
} as const;

export const DEFAULT_NURSING_PREFS = {
  tempUnit: 'F',
  showTriage: {
    routine: true,
    urgent: true,
    emergency: true,
    vip: true,
  },
  showFields: {
    bp: true,
    pulse: true,
    temp: true,
    spo2: true,
    respRate: true,
    bmi: true,
    bloodSugar: false,
    painScore: true,
    gcs: false,
    fallRisk: false,
  },
} as const;

export function todayIso(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function dateFromIso(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = dateFromIso(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
