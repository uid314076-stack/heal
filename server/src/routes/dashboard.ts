import { Router, type Request, type Response } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import {
  authenticate,
  requireAuth,
} from '../middleware/auth.js';

export const dashboardRouter = Router();

function todaysRange(branchId: string): Prisma.QueueTokenWhereInput {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  return {
    branchId,
    queueDate: { gte: today, lt: tomorrow },
    status: { notIn: ['completed', 'cancelled', 'no_show'] as any[] },
  };
}

/**
 * Server-computed dashboard KPIs for the session's active branch.
 */
dashboardRouter.get(
  '/',
  authenticate,
  requireAuth,
  async (req: Request, res: Response) => {
    const auth = req.auth!;
    const branchId = auth.session.activeBranchId;
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(todayStart);
    todayEnd.setDate(todayEnd.getDate() + 1);

    const [
      totalPatients,
      totalVisits,
      activeQueue,
      todayBookings,
      pendingFollowUps,
      inObservation,
      invoices,
      refunds,
      cashHandovers,
    ] = await Promise.all([
      prisma.patient.count({ where: { homeBranchId: branchId, deletedAt: null } }),
      prisma.visit.count({ where: { branchId } }),
      prisma.queueToken.count({ where: todaysRange(branchId) }),
      prisma.appointment.count({
        where: { branchId, slotDate: { gte: todayStart, lt: todayEnd }, status: { not: 'cancelled' } },
      }),
      prisma.followUpTask.count({
        where: { branchId, status: 'Pending' },
      }),
      prisma.nursingObservation.count({
        where: { branchId, status: { not: 'completed' } },
      }),
      prisma.invoice.findMany({
        where: { branchId },
        include: { items: true, payments: true, refunds: true },
      }),
      prisma.refund.findMany({
        where: { invoice: { branchId } },
        select: { amount: true },
      }),
      prisma.cashHandover.findMany({
        where: { branchId },
        select: { variance: true, expectedDrawer: true, countedPhysical: true },
      }),
    ]);

    let grossCents = 0;
    let netPayableCents = 0;
    let collectedCents = 0;
    let balanceDueCents = 0;
    let refundedCents = 0;

    for (const inv of invoices) {
      const activeItems = inv.items.filter((i) => !i.isCancelled);
      grossCents += activeItems.reduce(
        (s, i) => s + Math.round(Number(i.unitPrice) * 100) * i.qty,
        0,
      );
      const itemDiscounts = activeItems.reduce(
        (s, i) => s + Math.round(Number(i.discount) * 100),
        0,
      );
      const totalDiscountCents = itemDiscounts + Math.round(Number(inv.overallDiscount) * 100);
      const netPayable = Math.max(0, grossCents - totalDiscountCents);
      netPayableCents += netPayable;

      const paid = inv.payments
        .filter((p) => p.method !== 'credit_due')
        .reduce((s, p) => s + Math.round(Number(p.amount) * 100), 0);
      const invRefunded = inv.refunds.reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0);
      const effectivePaid = Math.max(0, paid - invRefunded);
      collectedCents += effectivePaid;
      balanceDueCents += Math.max(0, netPayable - effectivePaid);
      refundedCents += invRefunded;
    }

    const totalRefundedCents = refunds.reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0);

    const totalVarianceCents = cashHandovers.reduce(
      (s, h) => s + Math.round(Number(h.countedPhysical) * 100) - Math.round(Number(h.expectedDrawer) * 100),
      0,
    );

    const totalExpectedDrawerCents = cashHandovers.reduce(
      (s, h) => s + Math.round(Number(h.expectedDrawer) * 100),
      0,
    );

    const totalCountedPhysicalCents = cashHandovers.reduce(
      (s, h) => s + Math.round(Number(h.countedPhysical) * 100),
      0,
    );

    res.status(200).json({
      branchId,
      kpis: {
        totalPatients,
        totalVisits,
        activeQueue,
        todayBookings,
        pendingFollowUps,
        inObservation,
      },
      financials: {
        grossCents,
        netPayableCents,
        collectedCents,
        balanceDueCents,
        refundedCents: totalRefundedCents,
        gross: grossCents / 100,
        netPayable: netPayableCents / 100,
        collected: collectedCents / 100,
        balanceDue: balanceDueCents / 100,
        refunded: totalRefundedCents / 100,
      },
      cash: {
        totalExpectedDrawer: totalExpectedDrawerCents / 100,
        totalCountedPhysical: totalCountedPhysicalCents / 100,
        totalVariance: totalVarianceCents / 100,
        handoverCount: cashHandovers.length,
      },
    });
  },
);
