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
import { serializePharmacyOrder } from '../services/serialize.js';

export const pharmacyRouter = Router();

const WORKLIST_ROLES = ['super_admin', 'branch_manager', 'pharmacist', 'nurse', 'doctor', 'receptionist'] as const;
const DISPENSE_ROLES = ['super_admin', 'branch_manager', 'pharmacist'] as const;

const dispenseItemSchema = z.object({
  prescriptionLineId: z.string().trim().min(1),
  batchId: z.string().trim().min(1),
  quantity: z.number().int().positive(),
});

const dispenseSchema = z.object({
  items: z.array(dispenseItemSchema).min(1),
  dispensedAt: z.string().optional(),
  notes: z.string().trim().max(1000).optional(),
  createRefillTask: z.boolean().default(false),
});

function todaysMidnight(date: Date = new Date()): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Pharmacy worklist: pending orders ready for dispensing for the branch.
 */
pharmacyRouter.get(
  '/worklist',
  authenticate,
  requireAuth,
  requireRole(...WORKLIST_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const limit = parseLimit(req.query.limit, 20, 100);
    const pageRaw = req.query.page;
    const page = pageRaw && typeof pageRaw === 'string' ? Math.max(1, parseInt(pageRaw, 10)) : 1;
    const skip = (page - 1) * limit;

    const where: Prisma.PharmacyOrderWhereInput = {
      branchId,
      status: 'pending',
    };

    const [orders, total] = await Promise.all([
      prisma.pharmacyOrder.findMany({
        where,
        include: { patient: true, visit: true, doctor: true, items: true },
        orderBy: { orderedAt: 'asc' },
        skip,
        take: limit,
      }),
      prisma.pharmacyOrder.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      pharmacyOrders: orders.map(serializePharmacyOrder),
      page,
      limit,
      total,
      totalPages,
    });
  },
);

/**
 * Dispense a pharmacy order against FEFO batches, deduct stock, and push charges to the invoice.
 */
pharmacyRouter.post(
  '/:id/dispense',
  authenticate,
  requireAuth,
  requireRole(...DISPENSE_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = req.params.id;
    const pharmacyOrderId = typeof id === 'string' ? id : id?.[0] ?? '';
    const body = parseBody(dispenseSchema, req.body);
    const dispensedAt = body.dispensedAt ? new Date(body.dispensedAt) : new Date();
    const today = todaysMidnight(dispensedAt);

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.pharmacyOrder.findFirst({
        where: { id: pharmacyOrderId, branchId },
        include: { patient: true, visit: true, items: true },
      });
      if (!order) {
        throw new AppError(404, 'PHARMACY_ORDER_NOT_FOUND', 'Pharmacy order not found in this branch.');
      }
      if (order.status !== 'pending') {
        throw new AppError(409, 'PHARMACY_ORDER_ALREADY_DISPENSED', 'Pharmacy order already dispensed.');
      }

      const lineById = new Map(order.items.map((l) => [l.id, l]));
      const createdItems: Array<{
        invoiceId: string;
        billingDept: 'pharmacy';
        description: string;
        qty: number;
        unitPrice: Prisma.Decimal;
        discount: Prisma.Decimal;
        isCancelled: boolean;
      }> = [];

      let totalDispensedAmount = new Prisma.Decimal(0);

      for (const item of body.items) {
        const line = lineById.get(item.prescriptionLineId);
        if (!line) {
          throw new AppError(
            400,
            'PRESCRIPTION_LINE_NOT_FOUND',
            `Prescription line ${item.prescriptionLineId} is not part of this order.`,
          );
        }

        const medicine = await tx.medicineMaster.findFirst({
          where: { name: line.medicineName, isActive: true },
        });
        if (!medicine) {
          throw new AppError(
            404,
            'MEDICINE_NOT_FOUND',
            `Medicine ${line.medicineName} not found in master data.`,
          );
        }

        const batch = await tx.medicineBatch.findFirst({
          where: { id: item.batchId, medicineId: medicine.id, branchId },
        });
        if (!batch) {
          throw new AppError(
            404,
            'BATCH_NOT_FOUND',
            `Batch ${item.batchId} not found for medicine ${line.medicineName} in this branch.`,
          );
        }

        if (batch.expiryDate <= today) {
          throw new AppError(
            403,
            'BATCH_EXPIRED',
            `Batch ${batch.batchNo} for ${line.medicineName} is expired and cannot be dispensed.`,
          );
        }

        if (batch.qtyAvailable < item.quantity) {
          throw new AppError(
            409,
            'INSUFFICIENT_STOCK',
            `Only ${batch.qtyAvailable} unit(s) available in batch ${batch.batchNo}.`,
          );
        }

        const unitPrice = medicine.unitPrice;
        const amount = unitPrice.times(item.quantity);
        totalDispensedAmount = totalDispensedAmount.plus(amount);

        await tx.medicineBatch.update({
          where: { id: batch.id },
          data: { qtyAvailable: { decrement: item.quantity } },
        });

        createdItems.push({
          invoiceId: '', // filled below once the invoice is resolved
          billingDept: 'pharmacy',
          description: `PHARM:${medicine.id} ${medicine.displayName || medicine.name}`,
          qty: item.quantity,
          unitPrice,
          discount: new Prisma.Decimal(0),
          isCancelled: false,
        });
      }

      // Resolve the invoice for this visit.
      const invoice = await tx.invoice.findFirst({
        where: { visitId: order.visitId, branchId },
        orderBy: { createdAt: 'desc' },
      });
      if (!invoice) {
        throw new AppError(404, 'INVOICE_NOT_FOUND', 'No invoice found for this visit to push pharmacy charges to.');
      }

      for (const item of createdItems) {
        item.invoiceId = invoice.id;
        await tx.invoiceItem.create({
          data: {
            invoiceId: item.invoiceId,
            billingDept: item.billingDept,
            description: item.description,
            qty: item.qty,
            unitPrice: item.unitPrice,
            discount: item.discount,
            isCancelled: item.isCancelled,
          },
        });
      }

      const updatedOrder = await tx.pharmacyOrder.update({
        where: { id: pharmacyOrderId },
        data: {
          status: 'dispensed',
          dispensedById: auth.staff.id,
          dispensedBy: auth.staff.fullName,
          dispensedAt,
          totalAmount: totalDispensedAmount,
        },
      });

      if (body.createRefillTask) {
        const nextRefill = new Date(dispensedAt);
        nextRefill.setDate(nextRefill.getDate() + 7);
        await tx.followUpTask.create({
          data: {
            branchId,
            patientId: order.patientId,
            visitId: order.visitId,
            source: 'pharmacy',
            reasonDetails: `Refill reminder for pharmacy order ${order.id}`,
            dueDate: nextRefill,
            priority: 'Medium',
            assignedTo: auth.staff.id,
            status: 'Pending',
          },
        });
      }

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'DISPENSE_PHARMACY_ORDER',
          entityType: 'pharmacyOrder',
          entityId: pharmacyOrderId,
          branchId,
          summary: `Dispensed pharmacy order ${order.id} with ${body.items.length} line(s)`,
          metadata: {
            ...requestAuditContext(req),
            visitId: order.visitId,
            patientId: order.patientId,
            invoiceId: invoice.id,
            totalAmount: totalDispensedAmount.toString(),
            items: body.items,
          },
        },
        tx,
      );

      return updatedOrder;
    });

    res.status(200).json({ pharmacyOrder: serializePharmacyOrder(result) });
  },
);
