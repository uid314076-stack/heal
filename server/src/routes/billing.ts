import { Router, type Request, type Response } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requestAuditContext, writeAuditLog } from '../lib/audit.js';
import { AppError } from '../lib/errors.js';
import { parseBody, parseLimit, routeParam } from '../lib/validation.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
  requireRole,
} from '../middleware/auth.js';
import {
  serializeCashHandover,
  serializeInvoice,
} from '../services/serialize.js';

export const billingRouter = Router();

const BILLING_ROLES = ['super_admin', 'branch_manager', 'receptionist', 'cashier'] as const;

const paymentSchema = z.object({
  method: z.enum(['cash', 'upi', 'card', 'credit_due']),
  amount: z.number().finite().min(0).max(10_000_000),
  referenceNo: z.string().trim().max(80).optional().nullable(),
  approvedBy: z.string().trim().max(120).optional().nullable(),
});

const collectPaymentSchema = z.object({
  payments: z.array(paymentSchema).max(10),
  extraDiscount: z.number().finite().min(0).max(10_000_000).default(0),
  completeCheckout: z.boolean().default(false),
});

function toCents(value: number): number {
  return Math.round(value * 100);
}

/**
 * Billing worklist: pending invoices with server-calculated totals.
 * Supports pagination, status filter, and date range.
 */
billingRouter.get(
  '/worklist',
  authenticate,
  requireAuth,
  requireRole(...BILLING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const statusRaw = req.query.status;
    const pageRaw = req.query.page;
    const limit = parseLimit(req.query.limit, 20, 100);
    const page = pageRaw && typeof pageRaw === 'string' ? Math.max(1, parseInt(pageRaw, 10)) : 1;
    const skip = (page - 1) * limit;

    const statusFilter = statusRaw && typeof statusRaw === 'string' ? statusRaw.split(',') : undefined;
    const validStatuses = ['pending', 'partial', 'paid', 'refunded'];
    const whereStatus = statusFilter
      ? statusFilter.filter((s) => validStatuses.includes(s))
      : undefined;

    const where: Prisma.InvoiceWhereInput = {
      branchId,
      ...(whereStatus && whereStatus.length > 0 ? { status: { in: whereStatus as any[] } } : {}),
    };

    const [invoices, total] = await Promise.all([
      prisma.invoice.findMany({
        where,
        include: {
          items: { orderBy: { sortOrder: 'asc' } },
          payments: { orderBy: { createdAt: 'asc' } },
          refunds: { orderBy: { createdAt: 'asc' } },
          patient: true,
          visit: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.invoice.count({ where }),
    ]);

    // Calculate server totals by status
    const totalsByStatus = invoices.reduce((acc, inv) => {
      const status = inv.status;
      const totalAmount = inv.items.reduce((sum, item) => {
        if (item.isCancelled) return sum;
        return sum + Number(item.unitPrice) * item.qty - Number(item.discount);
      }, 0);
      acc[status] = (acc[status] || 0) + totalAmount;
      return acc;
    }, {} as Record<string, number>);

    const totalPages = Math.ceil(total / limit);

    res.status(200).json({
      invoices: invoices.map(serializeInvoice),
      page,
      limit,
      total,
      totalPages,
      totalsByStatus,
    });
  },
);

/**
 * Get a single invoice with full details for payment collection.
 */
billingRouter.get(
  '/invoices/:id',
  authenticate,
  requireAuth,
  requireRole(...BILLING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');

    const invoice = await prisma.invoice.findFirst({
      where: {
        id,
        branchId,
      },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
        payments: { orderBy: { createdAt: 'asc' } },
        refunds: { orderBy: { createdAt: 'asc' } },
        patient: true,
        visit: true,
      },
    });

    if (!invoice) {
      throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found in this branch.');
    }

    res.status(200).json({ invoice: serializeInvoice(invoice) });
  },
);

/**
 * Add payments to an invoice with overpayment rejection.
 */
billingRouter.post(
  '/invoices/:id/payments',
  authenticate,
  requireAuth,
  requireRole(...BILLING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const body = parseBody(collectPaymentSchema, req.body);

    await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id, branchId },
        include: {
          items: true,
          payments: true,
          refunds: true,
        },
      });

      if (!invoice) {
        throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found in this branch.');
      }

      // Calculate totals
      const grossCents = invoice.items.reduce((s, i) => {
        if (i.isCancelled) return s;
        return s + toCents(Number(i.unitPrice)) * i.qty;
      }, 0);
      const discountCents = invoice.items.reduce((s, i) => {
        if (i.isCancelled) return s;
        return s + toCents(Number(i.discount));
      }, 0);
      const extraDiscountCents = toCents(body.extraDiscount);
      const netCents = Math.max(0, grossCents - discountCents - extraDiscountCents);

      // Calculate existing payments (excluding credit_due which is not real money)
      const existingPaymentCents = invoice.payments.reduce((s, p) => {
        return s + (p.method === 'credit_due' ? 0 : toCents(Number(p.amount)));
      }, 0);

      // Calculate new payments
      const newPaymentCents = body.payments.reduce((s, p) => {
        return s + (p.method === 'credit_due' ? 0 : toCents(p.amount));
      }, 0);

      const totalPaymentCents = existingPaymentCents + newPaymentCents;

      // Reject overpayment
      if (totalPaymentCents > netCents) {
        throw new AppError(
          400,
          'OVERPAYMENT_REJECTED',
          `Payment amount (₹${(totalPaymentCents / 100).toFixed(2)}) exceeds the net payable amount (₹${(netCents / 100).toFixed(2)}). Please reduce the payment amount.`,
        );
      }

      // Add new payments
      await Promise.all(
        body.payments.map((p) =>
          tx.payment.create({
            data: {
              invoiceId: invoice.id,
              method: p.method,
              amount: new Prisma.Decimal((toCents(p.amount) / 100).toFixed(2)),
              referenceNo: p.referenceNo || null,
              approvedBy: p.approvedBy || null,
              approvedById: p.method === 'credit_due' ? auth.staff.id : null,
              collectedBy: auth.staff.fullName,
              collectedById: auth.staff.id,
            },
          }),
        ),
      );

      // Update overall discount
      if (body.extraDiscount > 0) {
        await tx.invoice.update({
          where: { id: invoice.id },
          data: {
            overallDiscount: new Prisma.Decimal(
              (Number(invoice.overallDiscount) + body.extraDiscount).toFixed(2),
            ),
          },
        });
      }

      // Update invoice status
      const balanceCents = Math.max(0, netCents - totalPaymentCents);
      const newStatus =
        balanceCents === 0 ? 'paid' : totalPaymentCents > 0 ? 'partial' : 'pending';

      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: newStatus as any },
      });

      // Complete checkout if requested
      if (body.completeCheckout && newStatus === 'paid' && invoice.visitId) {
        await tx.visit.update({
          where: { id: invoice.visitId },
          data: {
            status: 'completed',
            completedAt: new Date(),
          },
        });

        // Also complete the queue token if exists
        const token = await tx.queueToken.findFirst({
          where: { visitId: invoice.visitId },
        });
        if (token && token.status !== 'completed') {
          await tx.queueToken.update({
            where: { id: token.id },
            data: {
              status: 'completed',
              currentLocation: 'completed',
            },
          });
        }
      }

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'COLLECT_PAYMENT',
          entityType: 'invoice',
          entityId: invoice.id,
          branchId,
          summary: `Collected ₹${(newPaymentCents / 100).toFixed(2)} payment on invoice ${invoice.invoiceNo}`,
          metadata: {
            ...requestAuditContext(req),
            invoiceNo: invoice.invoiceNo,
            paymentAmount: newPaymentCents / 100,
            paymentMethods: body.payments.map((p) => p.method),
            completeCheckout: body.completeCheckout,
          },
        },
        tx,
      );
    });

    // Refresh invoice data
    const refreshedInvoice = await prisma.invoice.findFirst({
      where: { id },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
        payments: { orderBy: { createdAt: 'asc' } },
        refunds: { orderBy: { createdAt: 'asc' } },
        patient: true,
        visit: true,
      },
    });

    res.status(200).json({
      invoice: refreshedInvoice ? serializeInvoice(refreshedInvoice) : null,
      status: refreshedInvoice?.status,
    });
  },
);

/**
 * Add a manual charge item to an invoice.
 */
billingRouter.post(
  '/invoices/:id/items',
  authenticate,
  requireAuth,
  requireRole(...BILLING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');

    const itemSchema = z.object({
      billingDept: z.enum(['registration', 'doctor', 'laboratory', 'procedure', 'nursing', 'pharmacy']),
      description: z.string().trim().min(1).max(300),
      amount: z.number().finite().min(0).max(10_000_000),
    });

    const body = parseBody(itemSchema, req.body);

    await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id, branchId },
      });

      if (!invoice) {
        throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found in this branch.');
      }

      const maxSort = await tx.invoiceItem.aggregate({
        where: { invoiceId: id },
        _max: { sortOrder: true },
      });

      const item = await tx.invoiceItem.create({
        data: {
          invoiceId: id,
          billingDept: body.billingDept,
          description: body.description,
          qty: 1,
          unitPrice: new Prisma.Decimal(body.amount.toFixed(2)),
          discount: new Prisma.Decimal('0'),
          sortOrder: (maxSort._max.sortOrder || 0) + 1,
        },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'ADD_MANUAL_CHARGE',
          entityType: 'invoiceItem',
          entityId: item.id,
          branchId,
          summary: `Added manual charge ₹${body.amount.toFixed(2)} to invoice ${invoice.invoiceNo}`,
          metadata: {
            ...requestAuditContext(req),
            invoiceNo: invoice.invoiceNo,
            billingDept: body.billingDept,
            amount: body.amount,
          },
        },
        tx,
      );
    });

    // Refresh invoice
    const refreshedInvoice = await prisma.invoice.findFirst({
      where: { id },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
        payments: { orderBy: { createdAt: 'asc' } },
        refunds: { orderBy: { createdAt: 'asc' } },
        patient: true,
        visit: true,
      },
    });

    res.status(201).json({
      invoice: refreshedInvoice ? serializeInvoice(refreshedInvoice) : null,
    });
  },
);

/**
 * Cancel an invoice item.
 */
billingRouter.patch(
  '/invoices/:id/items/:itemId',
  authenticate,
  requireAuth,
  requireRole(...BILLING_ROLES),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');
    const itemId = routeParam(req, 'itemId');

    const cancelSchema = z.object({
      reason: z.string().trim().min(1).max(300),
    });

    const body = parseBody(cancelSchema, req.body);

    await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id, branchId },
        include: { items: true },
      });

      if (!invoice) {
        throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found in this branch.');
      }

      const item = invoice.items.find((i) => i.id === itemId);
      if (!item) {
        throw new AppError(404, 'ITEM_NOT_FOUND', 'Invoice item not found.');
      }

      if (item.isCancelled) {
        throw new AppError(400, 'ITEM_ALREADY_CANCELLED', 'Item is already cancelled.');
      }

      await tx.invoiceItem.update({
        where: { id: itemId },
        data: {
          isCancelled: true,
          cancelReason: body.reason,
        },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'CANCEL_INVOICE_ITEM',
          entityType: 'invoiceItem',
          entityId: itemId,
          branchId,
          summary: `Cancelled item on invoice ${invoice.invoiceNo}: ${body.reason}`,
          metadata: {
            ...requestAuditContext(req),
            invoiceNo: invoice.invoiceNo,
            reason: body.reason,
          },
        },
        tx,
      );
    });

    // Refresh invoice
    const refreshedInvoice = await prisma.invoice.findFirst({
      where: { id },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
        payments: { orderBy: { createdAt: 'asc' } },
        refunds: { orderBy: { createdAt: 'asc' } },
        patient: true,
        visit: true,
      },
    });

    res.status(200).json({
      invoice: refreshedInvoice ? serializeInvoice(refreshedInvoice) : null,
    });
  },
);

/**
 * Compute an invoice's financial position from its items, payments and refunds.
 * Returns cents for exact comparison.
 */
function invoiceFinancials(invoice: {
  items: Array<{ unitPrice: Prisma.Decimal; discount: Prisma.Decimal; qty: number; isCancelled: boolean }>;
  overallDiscount: Prisma.Decimal;
  payments: Array<{ method: string; amount: Prisma.Decimal }>;
  refunds: Array<{ amount: Prisma.Decimal }>;
}) {
  const toCents = (v: Prisma.Decimal | number): number => Math.round(Number(v) * 100);
  const grossCents = invoice.items.reduce((s, i) => {
    if (i.isCancelled) return s;
    return s + toCents(i.unitPrice) * i.qty;
  }, 0);
  const discountCents =
    invoice.items.reduce((s, i) => (i.isCancelled ? s : s + toCents(i.discount)), 0) +
    toCents(invoice.overallDiscount);
  const netCents = Math.max(0, grossCents - discountCents);
  const collectedCents = invoice.payments.reduce(
    (s, p) => s + (p.method === 'credit_due' ? 0 : toCents(p.amount)),
    0,
  );
  const refundedCents = invoice.refunds.reduce((s, r) => s + toCents(r.amount), 0);
  const netCollectedCents = Math.max(0, collectedCents - refundedCents);
  const balanceDueCents = Math.max(0, netCents - netCollectedCents);
  return { grossCents, discountCents, netCents, collectedCents, refundedCents, netCollectedCents, balanceDueCents };
}

function statusFromFinancials(netCents: number, netCollectedCents: number, refundedCents: number): string {
  const balanceDue = Math.max(0, netCents - netCollectedCents);
  if (balanceDue === 0 && netCollectedCents > 0) return 'paid';
  if (balanceDue > 0 && netCollectedCents > 0) return 'partial';
  if (netCollectedCents === 0 && refundedCents > 0) return 'refunded';
  return 'pending';
}

/**
 * Process a refund on an invoice (partial allowed). Only managers/super admins may approve.
 */
billingRouter.post(
  '/invoices/:id/refunds',
  authenticate,
  requireAuth,
  requireRole('super_admin', 'branch_manager'),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const id = routeParam(req, 'id');

    const refundSchema = z.object({
      method: z.enum(['cash', 'upi', 'card', 'credit_due']),
      amount: z.number().finite().min(0).max(10_000_000),
      reason: z.string().trim().min(1).max(500),
    });

    const body = parseBody(refundSchema, req.body);

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id, branchId },
        include: { items: true, payments: true, refunds: true },
      });
      if (!invoice) {
        throw new AppError(404, 'INVOICE_NOT_FOUND', 'Invoice not found in this branch.');
      }

      const { netCents, refundedCents, netCollectedCents, balanceDueCents } =
        invoiceFinancials(invoice);

      const maxRefundableCents = netCollectedCents;
      if (body.amount <= 0) {
        throw new AppError(400, 'REFUND_AMOUNT_INVALID', 'Refund amount must be greater than zero.');
      }
      if (toCents(body.amount) > maxRefundableCents) {
        throw new AppError(
          400,
          'REFUND_EXCEEDS_COLLECTED',
          `Refund amount ₹${(toCents(body.amount) / 100).toFixed(2)} exceeds the collectable amount ₹${(maxRefundableCents / 100).toFixed(2)} on this invoice.`,
        );
      }

      const refund = await tx.refund.create({
        data: {
          invoiceId: invoice.id,
          method: body.method,
          amount: new Prisma.Decimal((toCents(body.amount) / 100).toFixed(2)),
          referenceNo: null,
          reason: body.reason,
          approvedBy: auth.staff.fullName,
          approvedById: auth.staff.id,
          processedBy: auth.staff.fullName,
          processedById: auth.staff.id,
        },
      });

      const netCollectedNewCents = Math.max(0, netCollectedCents - toCents(body.amount));
      const newStatus = statusFromFinancials(netCents, netCollectedNewCents, refundedCents + toCents(body.amount));

      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: newStatus as any },
      });

      await writeAuditLog(
        {
          actorId: auth.staff.id,
          actorName: auth.staff.fullName,
          actorRole: auth.staff.role,
          action: 'PROCESS_REFUND',
          entityType: 'refund',
          entityId: refund.id,
          branchId,
          summary: `Refunded ₹${(toCents(body.amount) / 100).toFixed(2)} on invoice ${invoice.invoiceNo} (${body.reason})`,
          metadata: {
            ...requestAuditContext(req),
            invoiceNo: invoice.invoiceNo,
            refundAmount: toCents(body.amount) / 100,
            method: body.method,
            reason: body.reason,
            previousBalanceDue: balanceDueCents / 100,
            newStatus,
          },
        },
        tx,
      );

      return { invoice, refund, newStatus };
    });

    const refreshedInvoice = await prisma.invoice.findFirst({
      where: { id },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
        payments: { orderBy: { createdAt: 'asc' } },
        refunds: { orderBy: { createdAt: 'asc' } },
        patient: true,
        visit: true,
      },
    });

    res.status(201).json({
      refund: {
        id: result.refund.id,
        method: result.refund.method,
        amount: Number(result.refund.amount),
        reason: result.refund.reason,
        approvedBy: result.refund.approvedBy,
        processedBy: result.refund.processedBy,
        createdAt: result.refund.createdAt.toISOString(),
      },
      invoice: refreshedInvoice ? serializeInvoice(refreshedInvoice) : null,
      status: result.newStatus,
    });
  },
);

/**
 * End-of-shift cash handover. Records expected vs physical cash and variance.
 */
const cashHandoverSchema = z.object({
  openingFloat: z.number().finite().min(0).max(10_000_000).optional().default(0),
  denominations: z.record(z.string(), z.number()).optional().nullable(),
  handoverTo: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(1000).optional().nullable(),
  countedPhysical: z.number().finite().min(0).max(10_000_000),
});

billingRouter.post(
  '/cash-handover',
  authenticate,
  requireAuth,
  requireRole('super_admin', 'branch_manager', 'cashier', 'receptionist'),
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const body = parseBody(cashHandoverSchema, req.body);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [payments, refunds] = await Promise.all([
      prisma.payment.findMany({
        where: {
          invoice: { branchId },
          method: 'cash',
          createdAt: { gte: todayStart },
        },
        select: { amount: true },
      }),
      prisma.refund.findMany({
        where: {
          invoice: { branchId },
          method: 'cash',
          createdAt: { gte: todayStart },
        },
        select: { amount: true },
      }),
    ]);

    const toCents = (v: number | Prisma.Decimal): number => Math.round(Number(v) * 100);
    const shiftCashInCents = payments.reduce((s, p) => s + toCents(p.amount), 0);
    const shiftCashOutCents = refunds.reduce((s, r) => s + toCents(r.amount), 0);
    const openingCents = toCents(body.openingFloat);
    const expectedCents = openingCents + shiftCashInCents - shiftCashOutCents;
    const countedCents = toCents(body.countedPhysical);
    const varianceCents = countedCents - expectedCents;

    const handover = await prisma.cashHandover.create({
      data: {
        branchId,
        staffId: auth.staff.id,
        staffName: auth.staff.fullName,
        openingFloat: new Prisma.Decimal((openingCents / 100).toFixed(2)),
        expectedDrawer: new Prisma.Decimal((expectedCents / 100).toFixed(2)),
        countedPhysical: new Prisma.Decimal((countedCents / 100).toFixed(2)),
        variance: new Prisma.Decimal((varianceCents / 100).toFixed(2)),
        handoverTo: body.handoverTo,
        notes: body.notes || null,
        denominations: body.denominations == null ? Prisma.JsonNull : body.denominations,
      },
    });

    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'CASH_HANDOVER',
        entityType: 'cashHandover',
        entityId: handover.id,
        branchId,
        summary: `Cash handover recorded: counted ₹${(countedCents / 100).toFixed(2)} vs expected ₹${(expectedCents / 100).toFixed(2)} (variance ₹${(varianceCents / 100).toFixed(2)})`,
        metadata: {
          ...requestAuditContext(req),
          openingFloat: openingCents / 100,
          shiftCashIn: shiftCashInCents / 100,
          shiftCashOut: shiftCashOutCents / 100,
          expectedDrawer: expectedCents / 100,
          countedPhysical: countedCents / 100,
          variance: varianceCents / 100,
          handoverTo: body.handoverTo,
        },
      },
    );

    res.status(201).json({
      handover: serializeCashHandover(handover),
      shiftCashIn: shiftCashInCents / 100,
      shiftCashOut: shiftCashOutCents / 100,
      expectedDrawer: expectedCents / 100,
      variance: varianceCents / 100,
    });
  },
);
