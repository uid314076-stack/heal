import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { writeAuditLog, requestAuditContext } from '../lib/audit.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { AppError } from '../lib/errors.js';

export const settingsRouter = Router();

const SETTING_WRITE_ROLES = ['super_admin', 'branch_manager'] as const;

const clinicSettingsPatchSchema = z.object({
  clinicName: z.string().trim().min(1).max(200).optional(),
  tagline: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(50).optional(),
  address: z.string().trim().max(300).optional(),
  gstin: z.string().trim().max(50).optional(),
  planName: z.string().trim().max(100).optional(),
  morningSession: z.string().trim().max(100).optional(),
  eveningSession: z.string().trim().max(100).optional(),
  holidaysNote: z.string().trim().max(200).optional(),
  walkinReservedPerSession: z.number().int().min(0).max(50).optional(),
  enforceOneApptPerDay: z.boolean().optional(),
  discountAuthThresholdPct: z.number().int().min(0).max(100).optional(),
  requireGuardianUnder18: z.boolean().optional(),
  enforceDuplicatePhoneCheck: z.boolean().optional(),
  skipVitalsForOutpatient: z.boolean().optional(),
  pidPrefix: z.string().trim().max(20).optional(),
  opCodePrefix: z.string().trim().max(20).optional(),
  invoicePrefix: z.string().trim().max(20).optional(),
  receiptFooter: z.string().trim().max(500).optional(),
  rxFooter: z.string().trim().max(500).optional(),
  autoLockMinutes: z.number().int().min(1).max(480).optional(),
  enabledModules: z
    .object({
      pharmacy: z.boolean().optional(),
      laboratory: z.boolean().optional(),
      observation: z.boolean().optional(),
      followUp: z.boolean().optional(),
      cashHandover: z.boolean().optional(),
    })
    .optional(),
  commChannels: z
    .object({
      whatsapp: z.boolean().optional(),
      sms: z.boolean().optional(),
      email: z.boolean().optional(),
      privacySafeDefault: z.boolean().optional(),
    })
    .optional(),
  privacyPhiMasking: z.boolean().optional(),
});

const systemSettingSchema = z.object({
  key: z.string().trim().min(1).max(100),
  value: z.any(),
  description: z.string().trim().max(300).optional(),
});

function asJson(value: unknown): Prisma.InputJsonValue {
  if (value === null || value === undefined) return null as unknown as Prisma.InputJsonValue;
  return value as Prisma.InputJsonValue;
}

function parseBodySafe<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.length > 0 ? issue.path.map(String).join('.') : 'body';
      if (!fields[path]) fields[path] = issue.message;
    }
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the submitted fields.', fields);
  }
  return result.data;
}

/**
 * GET /api/settings - return clinic settings + system settings.
 */
settingsRouter.get(
  '/',
  authenticate,
  requireAuth,
  async (_req: Request, res: Response) => {
    const [clinic, system] = await Promise.all([
      prisma.clinicSettings.findFirst(),
      prisma.systemSetting.findMany(),
    ]);

    const systemMap: Record<string, unknown> = {};
    for (const s of system) {
      systemMap[s.key] = s.value;
    }

    res.status(200).json({
      clinic,
      system: systemMap,
    });
  },
);

/**
 * PATCH /api/settings/clinic - update clinic configuration (policy switches).
 */
settingsRouter.patch(
  '/clinic',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBodySafe(clinicSettingsPatchSchema, req.body);

    const existing = await prisma.clinicSettings.findFirst();
    if (!existing) {
      throw new AppError(404, 'CLINIC_SETTINGS_NOT_FOUND', 'Clinic settings not initialized.');
    }

    const updateData: Prisma.ClinicSettingsUpdateInput = {};
    const changedKeys: string[] = [];

    const entries = Object.entries(body) as Array<[string, string | number | boolean | object | undefined]>;
    for (const [key, value] of entries) {
      if (value === undefined) continue;
      switch (key) {
        case 'clinicName': updateData.clinicName = value as string; break;
        case 'tagline': updateData.tagline = value as string; break;
        case 'phone': updateData.phone = value as string; break;
        case 'address': updateData.address = value as string; break;
        case 'gstin': updateData.gstin = value as string; break;
        case 'planName': updateData.planName = value as string; break;
        case 'morningSession': updateData.morningSession = value as string; break;
        case 'eveningSession': updateData.eveningSession = value as string; break;
        case 'holidaysNote': updateData.holidaysNote = value as string; break;
        case 'walkinReservedPerSession': updateData.walkinReservedPerSession = value as number; break;
        case 'enforceOneApptPerDay': updateData.enforceOneApptPerDay = value as boolean; break;
        case 'discountAuthThresholdPct': updateData.discountAuthThresholdPct = value as number; break;
        case 'requireGuardianUnder18': updateData.requireGuardianUnder18 = value as boolean; break;
        case 'enforceDuplicatePhoneCheck': updateData.enforceDuplicatePhoneCheck = value as boolean; break;
        case 'skipVitalsForOutpatient': updateData.skipVitalsForOutpatient = value as boolean; break;
        case 'pidPrefix': updateData.pidPrefix = value as string; break;
        case 'opCodePrefix': updateData.opCodePrefix = value as string; break;
        case 'invoicePrefix': updateData.invoicePrefix = value as string; break;
        case 'receiptFooter': updateData.receiptFooter = value as string; break;
        case 'rxFooter': updateData.rxFooter = value as string; break;
        case 'autoLockMinutes': updateData.autoLockMinutes = value as number; break;
        case 'enabledModules': updateData.enabledModules = asJson(value); break;
        case 'commChannels': updateData.commChannels = asJson(value); break;
        case 'privacyPhiMasking': updateData.privacyPhiMasking = value as boolean; break;
      }
      changedKeys.push(key);
    }

    if (changedKeys.length === 0) {
      throw new AppError(400, 'NO_CHANGES', 'No settings fields provided to update.');
    }

    const updated = await prisma.clinicSettings.update({
      where: { id: existing.id },
      data: updateData,
    });

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'UPDATE_CLINIC_SETTINGS',
        entityType: 'clinicSettings',
        entityId: existing.id,
        branchId,
        summary: `Clinic settings updated: ${changedKeys.join(', ')}`,
        metadata: { ...requestAuditContext(req), changedKeys },
      },
    );

    res.status(200).json({ clinic: updated });
  },
);

/**
 * GET /api/settings/system/:key - read a single system setting.
 */
settingsRouter.get(
  '/system/:key',
  authenticate,
  requireAuth,
  async (req: Request, res: Response) => {
    const key = req.params.key;
    const settingKey = typeof key === 'string' ? key : key?.[0] ?? '';

    const setting = await prisma.systemSetting.findUnique({ where: { key: settingKey } });
    if (!setting) {
      throw new AppError(404, 'SETTING_NOT_FOUND', `System setting '${settingKey}' not found.`);
    }

    res.status(200).json({ key: setting.key, value: setting.value, description: setting.description });
  },
);

/**
 * PATCH /api/settings/system/:key - update a single system setting.
 */
settingsRouter.patch(
  '/system/:key',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const key = req.params.key;
    const settingKey = typeof key === 'string' ? key : key?.[0] ?? '';
    const body = parseBodySafe(systemSettingSchema, req.body);

    const existing = await prisma.systemSetting.findUnique({ where: { key: settingKey } });
    const updated = await prisma.systemSetting.upsert({
      where: { key: settingKey },
      update: {
        value: asJson(body.value),
        ...(body.description !== undefined ? { description: body.description } : {}),
      },
      create: {
        key: settingKey,
        value: asJson(body.value),
        description: body.description ?? null,
      },
    });

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: existing ? 'UPDATE_SYSTEM_SETTING' : 'CREATE_SYSTEM_SETTING',
        entityType: 'systemSetting',
        entityId: settingKey,
        branchId,
        summary: `System setting '${settingKey}' ${existing ? 'updated' : 'created'}`,
        metadata: { ...requestAuditContext(req), key: settingKey, value: body.value },
      },
    );

    res.status(200).json({ systemSetting: updated });
  },
);
