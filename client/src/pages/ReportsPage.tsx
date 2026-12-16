import React from 'react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { computeInvoiceTotals } from '../lib/billingUtils';

export const ReportsPage: React.FC = () => {
  const { db, activeBranchId } = useClinic();
  const branchInvoices = db.invoices.filter((i) => i.branchId === activeBranchId);
  const gross = branchInvoices.reduce((s, inv) => s + computeInvoiceTotals(inv).gross, 0);
  const net = branchInvoices.reduce((s, inv) => s + computeInvoiceTotals(inv).netPayable, 0);
  const collected = branchInvoices.reduce((s, inv) => s + computeInvoiceTotals(inv).paid, 0);

  return (
    <AppShell title="Reports & Finance Control" subtitle="Branch Revenue, Department Breakdown & System Audit Log">
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white rounded-xl border p-4"><div className="text-slate-500">Gross Billed</div><div className="text-2xl font-extrabold">₹ {gross.toFixed(2)}</div></div>
          <div className="bg-white rounded-xl border p-4"><div className="text-slate-500">Net Payable</div><div className="text-2xl font-extrabold text-blue-700">₹ {net.toFixed(2)}</div></div>
          <div className="bg-white rounded-xl border p-4"><div className="text-slate-500">Total Collected</div><div className="text-2xl font-extrabold text-emerald-700">₹ {collected.toFixed(2)}</div></div>
        </div>

        <div className="bg-white rounded-2xl border p-4">
          <div className="font-bold text-sm mb-3">Full System Audit Log</div>
          <div className="space-y-1.5 max-h-96 overflow-y-auto">
            {db.auditLogs.map((l) => (
              <div key={l.id} className="p-2 rounded-lg bg-slate-50 border flex justify-between">
                <span><strong>{l.actorName}</strong> ({l.actorRole}) — [{l.action}] {l.summary}</span>
                <span className="text-slate-400">{new Date(l.timestamp).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
};
