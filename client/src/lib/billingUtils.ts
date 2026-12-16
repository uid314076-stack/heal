import type { Invoice } from '../types/clinic';

export function computeInvoiceTotals(inv: Invoice) {
  const activeItems = inv.items.filter((i) => !i.isCancelled);
  const gross = activeItems.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  const itemDiscounts = activeItems.reduce((s, i) => s + i.discount, 0);
  const totalDiscount = itemDiscounts + inv.overallDiscount;
  const netPayable = Math.max(0, gross - totalDiscount);
  const paid = inv.transactions
    .filter((t) => t.direction === 'payment' && t.method !== 'credit_due')
    .reduce((s, t) => s + t.amount, 0);
  const creditAuthorized = inv.transactions
    .filter((t) => t.direction === 'payment' && t.method === 'credit_due')
    .reduce((s, t) => s + t.amount, 0);
  const refunded = inv.transactions
    .filter((t) => t.direction === 'refund')
    .reduce((s, t) => s + t.amount, 0);
  const effectivePaid = Math.max(0, paid - refunded);
  const balanceDue = Math.max(0, netPayable - effectivePaid);
  return { gross, totalDiscount, netPayable, paid: effectivePaid, creditAuthorized, refunded, balanceDue };
}
