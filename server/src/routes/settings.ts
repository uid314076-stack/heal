import { Router, type Request, type Response } from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';

const execFileAsync = promisify(execFile);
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

// ---------------------------------------------------------------------------
// Staff & Doctors CRUD (Users & Staff)
// ---------------------------------------------------------------------------

const staffRoleEnum = z.enum([
  'super_admin',
  'branch_manager',
  'receptionist',
  'nurse',
  'doctor',
  'lab_tech',
  'pharmacist',
  'cashier',
  'coordinator',
]);

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  employeeCode: z.string().trim().min(2).max(40),
  role: staffRoleEnum,
  phone: z.string().trim().min(5).max(20).optional().default('9847000000'),
  departmentId: z.string().trim().optional().nullable(),
  qualification: z.string().trim().max(120).optional().nullable(),
  consultFeeNew: z.number().min(0).max(50000).optional().nullable(),
  consultFeeRevisit: z.number().min(0).max(50000).optional().nullable(),
  consultFeeRenewal: z.number().min(0).max(50000).optional().nullable(),
  active: z.boolean().optional().default(true),
  pin: z.string().trim().min(4).max(6).optional(),
});

const updateStaffSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  employeeCode: z.string().trim().min(2).max(40).optional(),
  role: staffRoleEnum.optional(),
  phone: z.string().trim().min(5).max(20).optional(),
  departmentId: z.string().trim().optional().nullable(),
  qualification: z.string().trim().max(120).optional().nullable(),
  consultFeeNew: z.number().min(0).max(50000).optional().nullable(),
  consultFeeRevisit: z.number().min(0).max(50000).optional().nullable(),
  consultFeeRenewal: z.number().min(0).max(50000).optional().nullable(),
  active: z.boolean().optional(),
  pin: z.string().trim().min(4).max(6).optional(),
});

settingsRouter.post(
  '/staff',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const parsed = createStaffSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid staff profile payload.');
    }
    const body = parsed.data;

    const existing = await prisma.staffUser.findUnique({ where: { employeeCode: body.employeeCode } });
    if (existing) {
      throw new AppError(409, 'DUPLICATE_EMP_CODE', `Employee code ${body.employeeCode} already exists.`);
    }

    const defaultPwd = process.env.DEMO_STAFF_PASSWORD || 'Heal@123';
    const passwordHash = await bcrypt.hash(defaultPwd, 10);
    const lockPinHash = body.pin ? await bcrypt.hash(body.pin, 10) : null;

    const created = await prisma.staffUser.create({
      data: {
        fullName: body.fullName,
        employeeCode: body.employeeCode,
        role: body.role,
        phone: body.phone,
        defaultBranchId: branchId,
        departmentId: body.departmentId || null,
        qualification: body.qualification || null,
        slotDurationMin: body.role === 'doctor' ? 15 : null,
        consultFeeNew: body.role === 'doctor' ? (body.consultFeeNew ?? 600) : null,
        consultFeeRevisit: body.role === 'doctor' ? (body.consultFeeRevisit ?? 350) : null,
        consultFeeRenewal: body.role === 'doctor' ? (body.consultFeeRenewal ?? 450) : null,
        passwordHash,
        lockPinHash,
        active: body.active,
      },
    });

    if (body.role === 'doctor') {
      await prisma.doctorDutyStatus.upsert({
        where: { doctorId: created.id },
        update: {},
        create: { doctorId: created.id, status: 'Available' },
      });
    }

    await writeAuditLog({
      actorId: auth.staff.id,
      actorName: auth.staff.fullName,
      actorRole: auth.staff.role,
      action: 'CREATE_STAFF_PROFILE',
      entityType: 'staffUser',
      entityId: created.id,
      branchId,
      summary: `Created ${created.role} profile: ${created.fullName} (${created.employeeCode})`,
      metadata: { ...requestAuditContext(req) },
    });

    res.status(201).json({
      staff: {
        id: created.id,
        employeeCode: created.employeeCode,
        fullName: created.fullName,
        role: created.role,
        phone: created.phone,
        defaultBranchId: created.defaultBranchId,
        allBranchesAccess: created.allBranchesAccess,
        isSupervisor: created.isSupervisor,
        departmentId: created.departmentId,
        qualification: created.qualification,
        slotDurationMin: created.slotDurationMin,
        consultFeeNew: created.consultFeeNew,
        consultFeeRevisit: created.consultFeeRevisit,
        consultFeeRenewal: created.consultFeeRenewal,
        active: created.active,
        pinConfigured: Boolean(created.lockPinHash),
      },
    });
  },
);

settingsRouter.patch(
  '/staff/:id',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const staffId = String(req.params.id || '');
    const parsed = updateStaffSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid staff update payload.');
    }
    const body = parsed.data;

    const target = await prisma.staffUser.findUnique({ where: { id: staffId } });
    if (!target) {
      throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff user not found.');
    }

    const lockPinHash = body.pin ? await bcrypt.hash(body.pin, 10) : undefined;

    const updated = await prisma.staffUser.update({
      where: { id: staffId },
      data: {
        ...(body.fullName !== undefined ? { fullName: body.fullName } : {}),
        ...(body.employeeCode !== undefined ? { employeeCode: body.employeeCode } : {}),
        ...(body.role !== undefined ? { role: body.role } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.departmentId !== undefined ? { departmentId: body.departmentId } : {}),
        ...(body.qualification !== undefined ? { qualification: body.qualification } : {}),
        ...(body.consultFeeNew !== undefined ? { consultFeeNew: body.consultFeeNew } : {}),
        ...(body.consultFeeRevisit !== undefined ? { consultFeeRevisit: body.consultFeeRevisit } : {}),
        ...(body.consultFeeRenewal !== undefined ? { consultFeeRenewal: body.consultFeeRenewal } : {}),
        ...(body.active !== undefined ? { active: body.active } : {}),
        ...(lockPinHash !== undefined ? { lockPinHash } : {}),
      },
    });

    await writeAuditLog({
      actorId: auth.staff.id,
      actorName: auth.staff.fullName,
      actorRole: auth.staff.role,
      action: body.pin ? 'SET_STAFF_PIN' : 'UPDATE_STAFF_PROFILE',
      entityType: 'staffUser',
      entityId: updated.id,
      branchId: auth.session.activeBranchId,
      summary: body.pin
        ? `Updated PIN for ${updated.fullName} (${updated.employeeCode})`
        : `Updated profile for ${updated.fullName} (${updated.employeeCode})`,
      metadata: { ...requestAuditContext(req) },
    });

    res.status(200).json({
      staff: {
        id: updated.id,
        employeeCode: updated.employeeCode,
        fullName: updated.fullName,
        role: updated.role,
        phone: updated.phone,
        defaultBranchId: updated.defaultBranchId,
        allBranchesAccess: updated.allBranchesAccess,
        isSupervisor: updated.isSupervisor,
        departmentId: updated.departmentId,
        qualification: updated.qualification,
        slotDurationMin: updated.slotDurationMin,
        consultFeeNew: updated.consultFeeNew,
        consultFeeRevisit: updated.consultFeeRevisit,
        consultFeeRenewal: updated.consultFeeRenewal,
        active: updated.active,
        pinConfigured: Boolean(updated.lockPinHash),
      },
    });
  },
);

settingsRouter.delete(
  '/staff/:id',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const staffId = String(req.params.id || '');
    if (staffId === auth.staff.id) {
      throw new AppError(400, 'CANNOT_DELETE_SELF', 'Cannot delete the currently signed-in user.');
    }

    const target = await prisma.staffUser.findUnique({ where: { id: staffId } });
    if (!target) {
      throw new AppError(404, 'STAFF_NOT_FOUND', 'Staff user not found.');
    }

    if (target.role === 'super_admin') {
      const adminCount = await prisma.staffUser.count({ where: { role: 'super_admin', active: true } });
      if (adminCount <= 1) {
        throw new AppError(400, 'LAST_ADMIN_GUARD', 'Cannot delete the last active Super Admin.');
      }
    }

    await prisma.staffUser.delete({ where: { id: staffId } });

    await writeAuditLog({
      actorId: auth.staff.id,
      actorName: auth.staff.fullName,
      actorRole: auth.staff.role,
      action: 'DELETE_STAFF_PROFILE',
      entityType: 'staffUser',
      entityId: staffId,
      branchId: auth.session.activeBranchId,
      summary: `Deleted staff profile ${target.fullName} (${target.employeeCode})`,
      metadata: { ...requestAuditContext(req) },
    });

    res.status(200).json({ ok: true });
  },
);

// ---------------------------------------------------------------------------
// Clinical Masters: Allergies & Comorbidities
// ---------------------------------------------------------------------------

const masterNameSchema = z.object({
  name: z.string().trim().min(2).max(120),
});

settingsRouter.post(
  '/masters/allergies',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const parsed = masterNameSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Allergy name is required.');
    const existing = await prisma.allergyMaster.findUnique({ where: { name: parsed.data.name } });
    if (existing) {
      res.status(200).json({ allergy: existing });
      return;
    }
    const created = await prisma.allergyMaster.create({ data: { name: parsed.data.name } });
    res.status(201).json({ allergy: created });
  },
);

settingsRouter.delete(
  '/masters/allergies/:name',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const name = decodeURIComponent(String(req.params.name || '')).trim();
    if (!name) throw new AppError(400, 'VALIDATION_ERROR', 'Allergy name is required.');
    await prisma.allergyMaster.deleteMany({ where: { name } });
    res.status(200).json({ ok: true });
  },
);

settingsRouter.post(
  '/masters/comorbidities',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const parsed = masterNameSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Condition name is required.');
    const existing = await prisma.comorbidityMaster.findUnique({ where: { name: parsed.data.name } });
    if (existing) {
      res.status(200).json({ comorbidity: existing });
      return;
    }
    const created = await prisma.comorbidityMaster.create({ data: { name: parsed.data.name } });
    res.status(201).json({ comorbidity: created });
  },
);

settingsRouter.delete(
  '/masters/comorbidities/:name',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const name = decodeURIComponent(String(req.params.name || '')).trim();
    if (!name) throw new AppError(400, 'VALIDATION_ERROR', 'Condition name is required.');
    await prisma.comorbidityMaster.deleteMany({ where: { name } });
    res.status(200).json({ ok: true });
  },
);

settingsRouter.post(
  '/departments',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const schema = z.object({
      name: z.string().trim().min(2).max(120),
      code: z.string().trim().min(2).max(30),
      revisitWindowDays: z.number().int().min(0).max(365).optional().default(15),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid department payload.');
    const created = await prisma.department.create({
      data: {
        branchId,
        name: parsed.data.name,
        code: parsed.data.code.toUpperCase(),
        revisitWindowDays: parsed.data.revisitWindowDays,
      },
    });
    res.status(201).json({ department: created });
  },
);

settingsRouter.delete(
  '/departments/:id',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    await prisma.department.delete({ where: { id } });
    res.status(200).json({ ok: true });
  },
);

settingsRouter.post(
  '/reset-database',
  authenticate,
  requireAuth,
  requireRole(...SETTING_WRITE_ROLES),
  async (_req: Request, res: Response) => {
    await execFileAsync('npx', ['tsx', 'prisma/seed.ts', '--reset'], {
      cwd: process.cwd(),
      shell: process.platform === 'win32',
    });
    res.status(200).json({ ok: true });
  },
);
