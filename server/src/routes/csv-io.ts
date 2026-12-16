import { Router, type Request, type Response } from 'express';
import type { SexType, AgeUnit } from '@prisma/client';
import { writeAuditLog, requestAuditContext } from '../lib/audit.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { AppError } from '../lib/errors.js';
import { upload } from '../lib/upload.js';

export const csvIoRouter = Router();

const CSV_IO_ROLES = ['super_admin', 'branch_manager', 'receptionist'] as const;

function escapeCsv(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * GET /api/csv/export/patients - export active patients as CSV.
 */
csvIoRouter.get(
  '/export/patients',
  authenticate,
  requireAuth,
  requireRole(...CSV_IO_ROLES),
  async (_req: Request, res: Response) => {
    const auth = _req.auth!;
    const branchId = auth.session.activeBranchId;

    const patients = await prisma.patient.findMany({
      where: { homeBranchId: branchId, deletedAt: null },
      include: {
        allergies: true,
        comorbidities: true,
        medicines: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const header = [
      'PID',
      'LatestOP',
      'FullName',
      'Mobile',
      'AlternatePhone',
      'Place',
      'DOB',
      'AgeValue',
      'AgeUnit',
      'Sex',
      'BloodGroup',
      'IDProofType',
      'IDProofNo',
      'Address',
      'PinCode',
      'GuardianName',
      'GuardianRelationship',
      'GuardianMobile',
      'Allergies',
      'Comorbidities',
      'CurrentMedicines',
      'CreatedAt',
    ].join(',');

    const rows = patients.map((p) => [
      p.pid,
      p.latestOpCode,
      p.fullName,
      p.mobile,
      p.alternatePhone ?? '',
      p.place,
      p.dob.toISOString().slice(0, 10),
      p.ageValue,
      p.ageUnit,
      p.sex,
      p.bloodGroup ?? '',
      p.idProofType ?? '',
      p.idProofNo ?? '',
      p.address ?? '',
      p.pinCode ?? '',
      p.guardianName ?? '',
      p.guardianRelationship ?? '',
      p.guardianMobile ?? '',
      (p.allergies ?? []).map((a) => a.name).join('; '),
      (p.comorbidities ?? []).map((c) => c.name).join('; '),
      (p.medicines ?? []).map((m) => `${m.medicineLabel} ${m.strength} ${m.frequency}`).join('; '),
      p.createdAt.toISOString(),
    ].map(escapeCsv).join(','));

    const csv = [header, ...rows].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="heal-patients-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.status(200).send(csv);

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'EXPORT_PATIENTS_CSV',
        entityType: 'patient',
        entityId: null,
        branchId,
        summary: `Exported ${patients.length} patients to CSV`,
        metadata: { ...requestAuditContext(_req), count: patients.length },
      },
    );
  },
);

/**
 * POST /api/csv/import/patients - import patients from CSV (multipart file or text body).
 */
csvIoRouter.post(
  '/import/patients',
  authenticate,
  requireAuth,
  requireRole(...CSV_IO_ROLES),
  upload.single('file'),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;

    let csvText: string | undefined;

    if (req.file) {
      csvText = req.file.buffer.toString('utf-8');
    } else if (req.body && typeof req.body === 'string') {
      csvText = req.body as string;
    } else if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      csvText = (req.body as { csv?: string }).csv;
    }

    if (!csvText || csvText.trim().length === 0) {
      throw new AppError(400, 'CSV_REQUIRED', 'CSV content is required. Provide a file or csv text body.');
    }

    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) {
      throw new AppError(400, 'CSV_INVALID', 'Include a header row and at least 1 patient row.');
    }

    const header = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const requiredCols = ['fullname', 'mobile'];
    for (const col of requiredCols) {
      if (!header.includes(col)) {
        throw new AppError(400, 'CSV_INVALID_HEADER', `Missing required column: ${col}`);
      }
    }

    const colIndex = (name: string) => header.indexOf(name);
    const getCol = (parts: string[], name: string): string | undefined => {
      const idx = colIndex(name);
      return idx >= 0 ? parts[idx]?.trim() : undefined;
    };

    const created: Array<{ pid: string; fullName: string; mobile: string }> = [];
    const errors: Array<{ row: number; error: string }> = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      // Simple CSV split - handles quoted fields minimally
      const parts: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let j = 0; j < line.length; j++) {
        const ch = line[j];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          parts.push(current);
          current = '';
        } else {
          current += ch;
        }
      }
      parts.push(current);

      const fullName = getCol(parts, 'fullname');
      const mobile = getCol(parts, 'mobile');
      const ageStr = getCol(parts, 'agevalue') || getCol(parts, 'age');
      const sexStr = getCol(parts, 'sex') || 'Female';
      const place = getCol(parts, 'place') || '';

      if (!fullName || !mobile) {
        errors.push({ row: i + 1, error: 'FullName and Mobile are required.' });
        continue;
      }

      const ageValue = Math.max(1, Number(ageStr) || 25);
      const sex = sexStr.toLowerCase().startsWith('m') ? 'Male' as SexType : 'Female' as SexType;
      const dob = new Date();
      dob.setFullYear(dob.getFullYear() - ageValue);

      try {
        const patient = await prisma.patient.create({
          data: {
            homeBranchId: branchId,
            pid: `P${Date.now().toString().slice(-6)}${i}`,
            latestOpCode: `OP-${new Date().getFullYear()}-${String(i).padStart(4, '0')}`,
            fullName,
            mobile,
            place,
            dob,
            dobIsEstimated: true,
            ageValue,
            ageUnit: 'Years' as AgeUnit,
            sex,
            createdById: auth.staff.id,
            createdBy: auth.staff.fullName,
          },
        });
        created.push({ pid: patient.pid, fullName: patient.fullName, mobile: patient.mobile });
      } catch {
        errors.push({ row: i + 1, error: `Failed to create patient ${fullName} (${mobile}).` });
      }
    }

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'IMPORT_PATIENTS_CSV',
        entityType: 'patient',
        entityId: null,
        branchId,
        summary: `Imported ${created.length} patients from CSV (${errors.length} errors)`,
        metadata: { ...requestAuditContext(req), createdCount: created.length, errorCount: errors.length },
      },
    );

    res.status(200).json({
      created,
      errors,
      createdCount: created.length,
      errorCount: errors.length,
      totalRows: lines.length - 1,
    });
  },
);
