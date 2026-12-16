import type { Prisma } from '@prisma/client';

export interface VisibleIdSpec {
  branchId: string;
  key: string;
  period: string;
  floor: number;
  format: (value: number) => string;
  /** Existing numeric suffixes for this key/period, used to seed the counter above seeded data. */
  existing: () => Promise<number[]>;
}

function maxNumeric(values: number[]): number {
  return values.reduce((max, value) => (value > max ? value : max), 0);
}

/**
 * Allocate the next human-visible identifier inside the caller's transaction.
 * Upserting the counter row acquires a row lock, so concurrent transactions in
 * the same branch/key/period are serialized and cannot receive the same number.
 */
export async function allocateVisibleId(
  tx: Prisma.TransactionClient,
  spec: VisibleIdSpec,
): Promise<{ value: number; formatted: string }> {
  // Ensure the counter row exists (created at 0 = "nothing allocated yet").
  const counter = await tx.idCounter.upsert({
    where: {
      branchId_key_period: {
        branchId: spec.branchId,
        key: spec.key,
        period: spec.period,
      },
    },
    create: {
      branchId: spec.branchId,
      key: spec.key,
      period: spec.period,
      value: 0,
    },
    update: {},
  });

  // The next value must be strictly greater than every known value for this
  // key/period: the counter, the key's floor, and any pre-seeded rows.
  let knownMax = Math.max(counter.value, spec.floor);
  if (knownMax <= spec.floor) {
    const existingMax = maxNumeric(await spec.existing());
    knownMax = Math.max(knownMax, existingMax);
  }
  const value = knownMax + 1;

  await tx.idCounter.update({
    where: {
      branchId_key_period: {
        branchId: spec.branchId,
        key: spec.key,
        period: spec.period,
      },
    },
    data: { value },
  });

  return { value, formatted: spec.format(value) };
}

export function yyMm(date = new Date()): string {
  const yy = String(date.getUTCFullYear()).slice(-2);
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${yy}${mm}`;
}

export function yyyyMmDd(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function dayPeriod(date = new Date()): string {
  return yyyyMmDd(date).replace(/-/g, '');
}

export function parseTrailingInt(value: string): number {
  const match = /(\d+)$/.exec(value);
  return match ? Number(match[1]) : 0;
}

export function allocatePatientPid(
  tx: Prisma.TransactionClient,
  branchId: string,
): Promise<{ value: number; formatted: string }> {
  return allocateVisibleId(tx, {
    branchId,
    key: 'patient_pid',
    period: 'all',
    floor: 0,
    format: (n) => `P${1025600 + n}`,
    existing: async () => {
      const rows = await tx.patient.findMany({ select: { pid: true } });
      return rows.map((row) => Math.max(0, parseTrailingInt(row.pid) - 1025600));
    },
  });
}

export function allocateOpCode(
  tx: Prisma.TransactionClient,
  branchId: string,
  date = new Date(),
): Promise<{ value: number; formatted: string }> {
  const period = yyMm(date);
  const prefix = `OP-${period}-`;
  return allocateVisibleId(tx, {
    branchId,
    key: 'op_code',
    period,
    floor: 0,
    format: (n) => `${prefix}${String(n).padStart(4, '0')}`,
    existing: async () => {
      const rows = await tx.visit.findMany({
        where: { opCode: { startsWith: prefix } },
        select: { opCode: true },
      });
      return rows.map((row) => parseTrailingInt(row.opCode));
    },
  });
}

export function allocateVisitCode(
  tx: Prisma.TransactionClient,
  branchId: string,
): Promise<{ value: number; formatted: string }> {
  return allocateVisibleId(tx, {
    branchId,
    key: 'visit_code',
    period: 'all',
    floor: 6780,
    format: (n) => `VIS-${String(n).padStart(6, '0')}`,
    existing: async () => {
      const rows = await tx.visit.findMany({ select: { visitCode: true } });
      return rows.map((row) => parseTrailingInt(row.visitCode));
    },
  });
}

export function allocateTokenNumber(
  tx: Prisma.TransactionClient,
  branchId: string,
  queueDate: Date,
): Promise<{ value: number; formatted: string }> {
  const period = dayPeriod(queueDate);
  return allocateVisibleId(tx, {
    branchId,
    key: 'queue_token',
    period,
    floor: 0,
    format: (n) => `T${String(n).padStart(3, '0')}`,
    existing: async () => {
      const rows = await tx.queueToken.findMany({
        where: { branchId, queueDate },
        select: { tokenNumber: true },
      });
      return rows.map((row) => parseTrailingInt(row.tokenNumber));
    },
  });
}

export function allocateAptCode(
  tx: Prisma.TransactionClient,
  branchId: string,
  date = new Date(),
): Promise<{ value: number; formatted: string }> {
  const period = yyMm(date);
  const prefix = `APT-${period}-`;
  return allocateVisibleId(tx, {
    branchId,
    key: 'appointment_code',
    period,
    floor: 0,
    format: (n) => `${prefix}${String(n).padStart(2, '0')}`,
    existing: async () => {
      const rows = await tx.appointment.findMany({
        where: { aptCode: { startsWith: prefix } },
        select: { aptCode: true },
      });
      return rows.map((row) => parseTrailingInt(row.aptCode));
    },
  });
}

export function allocateInvoiceNo(
  tx: Prisma.TransactionClient,
  branchId: string,
  date = new Date(),
): Promise<{ value: number; formatted: string }> {
  const period = yyMm(date);
  const prefix = `INV-${period}-`;
  return allocateVisibleId(tx, {
    branchId,
    key: 'invoice_no',
    period,
    floor: 0,
    format: (n) => `${prefix}${String(n).padStart(4, '0')}`,
    existing: async () => {
      const rows = await tx.invoice.findMany({
        where: { invoiceNo: { startsWith: prefix } },
        select: { invoiceNo: true },
      });
      return rows.map((row) => parseTrailingInt(row.invoiceNo));
    },
  });
}
