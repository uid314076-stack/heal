import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requestAuditContext, writeAuditLog } from '../lib/audit.js';
import { parseBody, parseLimit } from '../lib/validation.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import { serializeFollowUp, serializeMessageLog, serializeFeedback } from '../services/serialize.js';

export const followUpsRouter = Router();

const LIST_ROLES = ['super_admin', 'branch_manager', 'doctor', 'nurse', 'pharmacist', 'receptionist', 'lab_tech', 'cashier', 'coordinator'] as const;
const WRITE_ROLES = ['super_admin', 'branch_manager', 'doctor', 'nurse', 'pharmacist', 'lab_tech', 'coordinator'] as const;

const FOLLOW_UP_SOURCES = ['doctor', 'pharmacy', 'laboratory', 'nursing', 'procedure', 'appointment', 'feedback'] as const;
const FOLLOW_UP_STATUSES = ['Pending', 'Scheduled', 'Sent', 'Completed', 'No_Answer'] as const;
const FOLLOW_UP_PRIORITIES = ['Low', 'Medium', 'High'] as const;

/**
 * List follow-up tasks with optional filters.
 */
followUpsRouter.get(
  '/',
  authenticate,
  requireAuth,
  requireRole(...LIST_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const limit = parseLimit(req.query.limit, 20, 100);
    const pageRaw = req.query.page;
    const page = pageRaw && typeof pageRaw === 'string' ? Math.max(1, parseInt(pageRaw, 10)) : 1;
    const skip = (page - 1) * limit;

    const statusRaw = req.query.status;
    const sourceRaw = req.query.source;
    const patientIdRaw = req.query.patientId;
    const overdueRaw = req.query.overdue;

    const where: Prisma.FollowUpTaskWhereInput = { branchId };

    if (statusRaw && typeof statusRaw === 'string' && FOLLOW_UP_STATUSES.includes(statusRaw as any)) {
      where.status = statusRaw as any;
    }
    if (sourceRaw && typeof sourceRaw === 'string' && FOLLOW_UP_SOURCES.includes(sourceRaw as any)) {
      where.source = sourceRaw as any;
    }
    if (patientIdRaw && typeof patientIdRaw === 'string') {
      where.patientId = patientIdRaw;
    }

    if (overdueRaw === 'true') {
      where.status = 'Pending';
      where.dueDate = { lt: new Date() };
    } else if (overdueRaw === 'false') {
      where.status = { not: 'Pending' };
    }

    const [tasks, total] = await Promise.all([
      prisma.followUpTask.findMany({
        where,
        include: { patient: true, assignedToStaff: true },
        orderBy: { dueDate: 'asc' },
        skip,
        take: limit,
      }),
      prisma.followUpTask.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      tasks: tasks.map(serializeFollowUp),
      page,
      limit,
      total,
      totalPages,
    });
  },
);

/**
 * Create a follow-up task.
 */
const createTaskSchema = z.object({
  patientId: z.string().trim().min(1),
  visitId: z.string().trim().min(1).optional(),
  source: z.enum(FOLLOW_UP_SOURCES).default('doctor'),
  reasonDetails: z.string().trim().min(1).max(2000),
  dueDate: z.string().optional(),
  priority: z.enum(FOLLOW_UP_PRIORITIES).default('Medium'),
  assignedTo: z.string().trim().min(1).optional(),
});

followUpsRouter.post(
  '/',
  authenticate,
  requireAuth,
  requireRole(...WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(createTaskSchema, req.body);
    const now = new Date();

    const task = await prisma.$transaction(async (tx) => {
      const created = await tx.followUpTask.create({
        data: {
          patientId: body.patientId,
          visitId: body.visitId ?? null,
          branchId,
          source: body.source,
          reasonDetails: body.reasonDetails,
          dueDate: body.dueDate ? new Date(body.dueDate) : now,
          priority: body.priority,
          assignedTo: body.assignedTo ?? auth.staff.fullName,
          assignedToStaffId: auth.staff.id,
          status: 'Pending',
        },
        include: { patient: true, assignedToStaff: true },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'CREATE_FOLLOW_UP_TASK',
          entityType: 'followUpTask',
          entityId: created.id,
          branchId,
          summary: `Follow-up task created for patient ${created.patientId}`,
          metadata: { ...requestAuditContext(req) },
        },
        tx,
      );

      return created;
    });

    res.status(201).json({ task: serializeFollowUp(task) });
  },
);

/**
 * Update task status + outcome.
 */
const updateStatusSchema = z.object({
  status: z.enum(FOLLOW_UP_STATUSES),
  outcome: z.string().trim().max(1000).optional(),
});

followUpsRouter.patch(
  '/:id/status',
  authenticate,
  requireAuth,
  requireRole(...WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = req.params.id;
    const taskId = typeof id === 'string' ? id : id?.[0] ?? '';
    const body = parseBody(updateStatusSchema, req.body);

    const task = await prisma.$transaction(async (tx) => {
      const existing = await tx.followUpTask.findFirst({
        where: { id: taskId, branchId },
        include: { patient: true },
      });
      if (!existing) {
        throw new AppError(404, 'FOLLOW_UP_NOT_FOUND', 'Follow-up task not found in this branch.');
      }

      const updated = await tx.followUpTask.update({
        where: { id: taskId },
        data: {
          status: body.status,
          outcome: body.outcome ?? existing.outcome,
          lastContact: body.status === 'Completed' ? new Date() : existing.lastContact,
        },
        include: { patient: true, assignedToStaff: true },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'UPDATE_FOLLOW_UP_STATUS',
          entityType: 'followUpTask',
          entityId: taskId,
          branchId,
          summary: `Follow-up task status set to ${body.status}`,
          metadata: { ...requestAuditContext(req), previousStatus: existing.status },
        },
        tx,
      );

      return updated;
    });

    res.status(200).json({ task: serializeFollowUp(task) });
  },
);

/**
 * Send a simulated message on a task (Sent status via MessageLog).
 */
const sendMessageSchema = z.object({
  channel: z.enum(['whatsapp', 'sms', 'call'] as const),
  templateName: z.string().trim().max(200).optional(),
  messageBody: z.string().trim().min(1).max(4000),
});

followUpsRouter.post(
  '/:id/messages',
  authenticate,
  requireAuth,
  requireRole(...WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = req.params.id;
    const taskId = typeof id === 'string' ? id : id?.[0] ?? '';
    const body = parseBody(sendMessageSchema, req.body);
    const now = new Date();

    const task = await prisma.followUpTask.findFirst({
      where: { id: taskId, branchId },
      include: { patient: true },
    });
    if (!task) {
      throw new AppError(404, 'FOLLOW_UP_NOT_FOUND', 'Follow-up task not found in this branch.');
    }

    const message = await prisma.messageLog.create({
      data: {
        taskId,
        patientId: task.patientId,
        branchId,
        channel: body.channel,
        templateName: body.templateName ?? 'Manual',
        messageBody: body.messageBody,
        status: 'Sent',
        sentBy: auth.staff.fullName,
        sentById: auth.staff.id,
        sentAt: now,
      },
    });

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'SEND_FOLLOW_UP_MESSAGE',
        entityType: 'messageLog',
        entityId: message.id,
        branchId,
        summary: `Sent ${body.channel} message to patient ${task.patientId}`,
        metadata: { ...requestAuditContext(req), taskId },
      },
    );

    res.status(201).json({ message: serializeMessageLog(message) });
  },
);

/**
 * List messages on a task.
 */
followUpsRouter.get(
  '/:id/messages',
  authenticate,
  requireAuth,
  requireRole(...LIST_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = req.params.id;
    const taskId = typeof id === 'string' ? id : id?.[0] ?? '';
    const limit = parseLimit(req.query.limit, 20, 100);
    const pageRaw = req.query.page;
    const page = pageRaw && typeof pageRaw === 'string' ? Math.max(1, parseInt(pageRaw, 10)) : 1;
    const skip = (page - 1) * limit;

    const task = await prisma.followUpTask.findFirst({
      where: { id: taskId, branchId },
    });
    if (!task) {
      throw new AppError(404, 'FOLLOW_UP_NOT_FOUND', 'Follow-up task not found in this branch.');
    }

    const [messages, total] = await Promise.all([
      prisma.messageLog.findMany({
        where: { taskId, branchId },
        orderBy: { sentAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.messageLog.count({ where: { taskId, branchId } }),
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      messages: messages.map(serializeMessageLog),
      page,
      limit,
      total,
      totalPages,
    });
  },
);

/**
 * Create feedback.
 */
const createFeedbackSchema = z.object({
  visitId: z.string().trim().min(1),
  patientId: z.string().trim().min(1),
  doctorName: z.string().trim().min(1).max(200),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

followUpsRouter.post(
  '/feedback',
  authenticate,
  requireAuth,
  requireRole(...WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(createFeedbackSchema, req.body);
    const now = new Date();

    const feedback = await prisma.$transaction(async (tx) => {
      const created = await tx.feedbackItem.create({
        data: {
          visitId: body.visitId,
          patientId: body.patientId,
          branchId,
          doctorName: body.doctorName,
          rating: body.rating,
          comment: body.comment ?? '',
          resolved: false,
          submittedAt: now,
        },
        include: { patient: true },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'CREATE_FEEDBACK',
          entityType: 'feedbackItem',
          entityId: created.id,
          branchId,
          summary: `Feedback created: ${body.doctorName} rated ${body.rating}/5`,
          metadata: { ...requestAuditContext(req) },
        },
        tx,
      );

      return created;
    });

    res.status(201).json({ feedback: serializeFeedback(feedback) });
  },
);

/**
 * Resolve feedback.
 */
followUpsRouter.patch(
  '/feedback/:id/resolve',
  authenticate,
  requireAuth,
  requireRole(...WRITE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = req.params.id;
    const feedbackId = typeof id === 'string' ? id : id?.[0] ?? '';
    const now = new Date();

    const feedback = await prisma.$transaction(async (tx) => {
      const existing = await tx.feedbackItem.findFirst({
        where: { id: feedbackId, branchId },
      });
      if (!existing) {
        throw new AppError(404, 'FEEDBACK_NOT_FOUND', 'Feedback item not found in this branch.');
      }

      const updated = await tx.feedbackItem.update({
        where: { id: feedbackId },
        data: {
          resolved: true,
          resolvedAt: now,
          resolvedById: auth.staff.id,
        },
        include: { patient: true },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'RESOLVE_FEEDBACK',
          entityType: 'feedbackItem',
          entityId: feedbackId,
          branchId,
          summary: `Feedback ${feedbackId} resolved`,
          metadata: { ...requestAuditContext(req) },
        },
        tx,
      );

      return updated;
    });

    res.status(200).json({ feedback: serializeFeedback(feedback) });
  },
);
