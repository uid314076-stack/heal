import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { writeAuditLog, requestAuditContext } from '../lib/audit.js';
import { parseLimit } from '../lib/validation.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { AppError } from '../lib/errors.js';
import { serializeMessageTemplate } from '../services/serialize.js';

export const messageTemplatesRouter = Router();

const TEMPLATE_ROLES = ['super_admin', 'branch_manager', 'doctor', 'nurse', 'pharmacist', 'receptionist', 'coordinator'] as const;
const TEMPLATE_WRITE_ROLES = ['super_admin', 'branch_manager'] as const;

const createTemplateSchema = z.object({
  code: z.string().trim().min(1).max(50),
  name: z.string().trim().min(1).max(100),
  source: z.enum(['doctor', 'pharmacy', 'laboratory', 'nursing', 'procedure', 'appointment', 'feedback']),
  channel: z.enum(['whatsapp', 'sms']),
  bodyTemplate: z.string().trim().min(1).max(2000),
  containsPhi: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

const updateTemplateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  source: z.enum(['doctor', 'pharmacy', 'laboratory', 'nursing', 'procedure', 'appointment', 'feedback']).optional(),
  channel: z.enum(['whatsapp', 'sms']).optional(),
  bodyTemplate: z.string().trim().min(1).max(2000).optional(),
  containsPhi: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

/**
 * GET /api/message-templates - list message templates for the branch.
 */
messageTemplatesRouter.get(
  '/',
  authenticate,
  requireAuth,
  requireRole(...TEMPLATE_ROLES),
  async (_req: Request, res: Response) => {
    const auth = _req.auth!;
    const branchId = auth.session.activeBranchId;
    const limit = parseLimit(_req.query.limit, 50, 200);

    const templates = await prisma.messageTemplate.findMany({
      where: { isActive: true },
      orderBy: [{ source: 'asc' }, { name: 'asc' }],
      take: limit,
    });

    res.status(200).json({
      templates: templates.map(serializeMessageTemplate),
      branchId,
    });
  },
);

/**
 * POST /api/message-templates - create a message template.
 */
messageTemplatesRouter.post(
  '/',
  authenticate,
  requireAuth,
  requireRole(...TEMPLATE_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBodySafe(createTemplateSchema, req.body);

    const existing = await prisma.messageTemplate.findUnique({ where: { code: body.code } });
    if (existing) {
      throw new AppError(409, 'TEMPLATE_CODE_EXISTS', `Template code '${body.code}' already exists.`);
    }

    const template = await prisma.messageTemplate.create({
      data: {
        code: body.code,
        name: body.name,
        source: body.source,
        channel: body.channel,
        bodyTemplate: body.bodyTemplate,
        containsPhi: body.containsPhi,
        isActive: body.isActive,
      },
    });

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'CREATE_MESSAGE_TEMPLATE',
        entityType: 'messageTemplate',
        entityId: template.id,
        branchId,
        summary: `Message template '${template.name}' (${template.code}) created`,
        metadata: { ...requestAuditContext(req), code: template.code, channel: template.channel },
      },
    );

    res.status(201).json({ template: serializeMessageTemplate(template) });
  },
);

/**
 * PATCH /api/message-templates/:id - update a message template.
 */
messageTemplatesRouter.patch(
  '/:id',
  authenticate,
  requireAuth,
  requireRole(...TEMPLATE_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = req.params.id;
    const templateId = typeof id === 'string' ? id : id?.[0] ?? '';
    const body = parseBodySafe(updateTemplateSchema, req.body);

    const existing = await prisma.messageTemplate.findFirst({ where: { id: templateId } });
    if (!existing) {
      throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Message template not found.');
    }

    const updated = await prisma.messageTemplate.update({
      where: { id: templateId },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.source !== undefined ? { source: body.source } : {}),
        ...(body.channel !== undefined ? { channel: body.channel } : {}),
        ...(body.bodyTemplate !== undefined ? { bodyTemplate: body.bodyTemplate } : {}),
        ...(body.containsPhi !== undefined ? { containsPhi: body.containsPhi } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
    });

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'UPDATE_MESSAGE_TEMPLATE',
        entityType: 'messageTemplate',
        entityId: templateId,
        branchId,
        summary: `Message template '${existing.name}' updated`,
        metadata: { ...requestAuditContext(req), code: existing.code },
      },
    );

    res.status(200).json({ template: serializeMessageTemplate(updated) });
  },
);

/**
 * DELETE /api/message-templates/:id - soft deactivate a message template.
 */
messageTemplatesRouter.delete(
  '/:id',
  authenticate,
  requireAuth,
  requireRole(...TEMPLATE_WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = req.params.id;
    const templateId = typeof id === 'string' ? id : id?.[0] ?? '';

    const existing = await prisma.messageTemplate.findFirst({ where: { id: templateId } });
    if (!existing) {
      throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Message template not found.');
    }

    const updated = await prisma.messageTemplate.update({
      where: { id: templateId },
      data: { isActive: false },
    });

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'DEACTIVATE_MESSAGE_TEMPLATE',
        entityType: 'messageTemplate',
        entityId: templateId,
        branchId,
        summary: `Message template '${existing.name}' deactivated`,
        metadata: { ...requestAuditContext(req), code: existing.code },
      },
    );

    res.status(200).json({ template: serializeMessageTemplate(updated) });
  },
);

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
