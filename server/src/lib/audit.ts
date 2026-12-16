import type { AuditLog, Prisma, StaffRole } from '@prisma/client';
import { prisma } from './prisma.js';

/** Either the root client or an interactive transaction client. */
type AuditDb = Prisma.TransactionClient | typeof prisma;

export interface AuditEntry {
  actorId?: string | null;
  actorName: string;
  actorRole?: StaffRole | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  branchId?: string | null;
  summary: string;
  metadata?: Prisma.InputJsonValue;
  timestamp?: Date;
}

/**
 * Append-only audit writer. This module deliberately exposes no update or
 * delete helpers; rows are only created.
 */
export async function writeAuditLog(
  entry: AuditEntry,
  db: AuditDb = prisma,
): Promise<AuditLog> {
  return db.auditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      actorName: entry.actorName,
      actorRole: entry.actorRole ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      branchId: entry.branchId ?? null,
      summary: entry.summary,
      ...(entry.metadata !== undefined ? { metadata: entry.metadata } : {}),
      ...(entry.timestamp ? { timestamp: entry.timestamp } : {}),
    },
  });
}

/** Request metadata that is safe to keep in the audit trail. */
export function requestAuditContext(req: {
  ip?: string;
  get(name: string): string | undefined;
}): Prisma.InputJsonObject {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
  };
}
