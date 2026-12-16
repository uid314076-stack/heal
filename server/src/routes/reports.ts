import { Router, type Request, type Response } from 'express';
import type { Prisma } from '@prisma/client';
import { parseDateQuery } from '../lib/validation.js';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
} from '../middleware/auth.js';

export const reportsRouter = Router();

/**
 * Server-computed financial reports for the session's active branch.
 * Supports optional date range filtering (from, to as YYYY-MM-DD).
 */
reportsRouter.get(
  '/',
  authenticate,
  requireAuth,
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;

    const from = parseDateQuery(req.query.from, 'from');
    const to = parseDateQuery(req.query.to, 'to');

    const invoiceDateFilter: Prisma.DateTimeFilter | undefined = (() => {
      if (!from && !to) return undefined;
      const gte = from ? new Date(`${from}T00:00:00.000Z`) : undefined;
      const lt = to ? new Date(`${to}T00:00:00.000Z`) : undefined;
      return { gte, lt };
    })();

    const invoiceWhere: Prisma.InvoiceWhereInput = {
      branchId,
      ...(invoiceDateFilter ? { createdAt: invoiceDateFilter } : {}),
    };

    // InvoiceItem groupBy needs to filter via the invoice relation
    const itemWhere: Prisma.InvoiceItemWhereInput = {
      invoice: invoiceWhere,
    };

    const [invoices, departments] = await Promise.all([
      prisma.invoice.findMany({
        where: invoiceWhere,
        include: { items: true, payments: true, refunds: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.invoiceItem.groupBy({
        by: ['billingDept'],
        where: itemWhere,
        _count: { id: true },
      }),
    ]);

    let grossCents = 0;
    let netPayableCents = 0;
    let collectedCents = 0;
    let balanceDueCents = 0;
    let refundedCents = 0;

    const deptMap: Record<string, { gross: number; net: number; collected: number; count: number }> = {};

    for (const inv of invoices) {
      const activeItems = inv.items.filter((i) => !i.isCancelled);
      const invoiceGross = activeItems.reduce(
        (s, i) => s + Math.round(Number(i.unitPrice) * 100) * i.qty,
        0,
      );
      const itemDiscounts = activeItems.reduce(
        (s, i) => s + Math.round(Number(i.discount) * 100),
        0,
      );
      const totalDiscountCents = itemDiscounts + Math.round(Number(inv.overallDiscount) * 100);
      const netPayable = Math.max(0, invoiceGross - totalDiscountCents);

      grossCents += invoiceGross;
      netPayableCents += netPayable;

      const paid = inv.payments
        .filter((p) => p.method !== 'credit_due')
        .reduce((s, p) => s + Math.round(Number(p.amount) * 100), 0);
      const invRefunded = inv.refunds.reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0);
      const effectivePaid = Math.max(0, paid - invRefunded);
      collectedCents += effectivePaid;
      balanceDueCents += Math.max(0, netPayable - effectivePaid);
      refundedCents += invRefunded;

      // Department breakdown by billingDept
      for (const item of activeItems) {
        const dept = item.billingDept;
        if (!deptMap[dept]) {
          deptMap[dept] = { gross: 0, net: 0, collected: 0, count: 0 };
        }
        deptMap[dept].gross += Math.round(Number(item.unitPrice) * 100) * item.qty;
        deptMap[dept].count += 1;
      }
    }

    // Merge groupBy results into deptMap
    for (const dept of departments) {
      const key = dept.billingDept;
      if (!deptMap[key]) {
        deptMap[key] = { gross: 0, net: 0, collected: 0, count: 0 };
      }
      deptMap[key].count = typeof dept._count === 'number' ? dept._count : (dept._count as { id?: number }).id ?? 0;
    }

    const departmentBreakdown = Object.entries(deptMap).map(([billingDept, d]) => ({
      billingDept,
      gross: d.gross / 100,
      net: d.net / 100,
      collected: d.collected / 100,
      count: d.count,
    }));

    const totalInvoiceCount = invoices.length;
    const paidCount = invoices.filter((i) => i.status === 'paid').length;
    const pendingCount = invoices.filter((i) => i.status === 'pending').length;
    const partialCount = invoices.filter((i) => i.status === 'partial').length;
    const refundedCount = invoices.filter((i) => i.status === 'refunded').length;

    res.status(200).json({
      branchId,
      from: from ?? null,
      to: to ?? null,
      summary: {
        invoiceCount: totalInvoiceCount,
        paidCount,
        pendingCount,
        partialCount,
        refundedCount,
        gross: grossCents / 100,
        netPayable: netPayableCents / 100,
        collected: collectedCents / 100,
        balanceDue: balanceDueCents / 100,
        refunded: refundedCents / 100,
        grossCents,
        netPayableCents,
        collectedCents,
        balanceDueCents,
        refundedCents,
      },
      departmentBreakdown,
      invoices: invoices.map((inv) => ({
        id: inv.id,
        invoiceNo: inv.invoiceNo,
        patientId: inv.patientId,
        visitId: inv.visitId ?? undefined,
        status: inv.status,
        overallDiscount: Number(inv.overallDiscount),
        createdAt: inv.createdAt.toISOString(),
      })),
    });
  },
);
