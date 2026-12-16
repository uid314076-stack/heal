import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, CreditCard, Eye, Plus, Printer, RotateCcw, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { computeInvoiceTotals } from '../lib/billingUtils';
import { ROLE_HIERARCHY } from '../lib/rbac';
import { clearHandoverKeys, getHandoverContext, setHandoverContext } from '../lib/sessionDrafts';
import { useScopedData } from '../lib/useScopedData';
import type { BillingDept, PaymentMethod } from '../types/clinic';

export const BillingPage: React.FC = () => {
  const {
    db,
    currentUser,
    collectInvoicePayment,
    addManualBillItem,
    cancelInvoiceItem,
    processInvoiceRefund,
    notify,
  } = useClinic();
  const scoped = useScopedData();
  const navigate = useNavigate();
  const roleMeta = currentUser ? ROLE_HIERARCHY[currentUser.role] : ROLE_HIERARCHY.cashier;

  const [mainTab, setMainTab] = useState<'queue' | 'transactions' | 'receipts' | 'refunds' | 'handover'>('queue');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'partial' | 'paid'>('all');
  // End-of-Shift Cash Handover denominations
  const [openingFloat, setOpeningFloat] = useState('2000');
  const [denom500, setDenom500] = useState('0');
  const [denom200, setDenom200] = useState('0');
  const [denom100, setDenom100] = useState('0');
  const [denom50, setDenom50] = useState('0');
  const [denom20, setDenom20] = useState('0');
  const [denom10, setDenom10] = useState('0');
  const [denomCoins, setDenomCoins] = useState('0');
  const [handoverTo, setHandoverTo] = useState('Dr. Clinic Admin');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [handoverSavedAt, setHandoverSavedAt] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [detailTab, setDetailTab] = useState<'charges' | 'history' | 'dept_status'>('charges');

  // Payment Collection inputs
  const [cashAmt, setCashAmt] = useState('0');
  const [upiAmt, setUpiAmt] = useState('0');
  const [cardAmt, setCardAmt] = useState('0');
  const [creditAmt, setCreditAmt] = useState('0');
  const [extraDiscount, setExtraDiscount] = useState('0');

  // Modals
  const [showReceipt, setShowReceipt] = useState(false);
  const [showManualItem, setShowManualItem] = useState(false);
  const [manualDept, setManualDept] = useState<BillingDept>('procedure');
  const [manualDesc, setManualDesc] = useState('');
  const [manualAmt, setManualAmt] = useState('100');

  const [refundAmt, setRefundAmt] = useState('100');
  const [refundReason, setRefundReason] = useState('Service / Procedure not availed');

  const branchInvoices = scoped.invoices;

  useEffect(() => {
    const h = getHandoverContext();
    if (h.activeVisitId) {
      const match = branchInvoices.find((i) => i.visitId === h.activeVisitId);
      if (match) setSelectedInvoiceId(match.id);
      clearHandoverKeys(['activeVisitId']);
    }
  }, [branchInvoices]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchInvoices.filter((inv) => {
      const pat = db.patients.find((p) => p.id === inv.patientId);
      const visit = db.visits.find((v) => v.id === inv.visitId);
      const tok = visit ? db.tokens.find((t) => t.visitId === visit.id) : undefined;
      const matchStatus = statusFilter === 'all' || inv.status === statusFilter;
      const matchQ =
        !q ||
        pat?.fullName.toLowerCase().includes(q) ||
        pat?.pid.toLowerCase().includes(q) ||
        visit?.opCode.toLowerCase().includes(q) ||
        tok?.tokenNumber.toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [branchInvoices, db.patients, db.visits, db.tokens, statusFilter, search]);

  const selectedInv = filteredInvoices.find((i) => i.id === selectedInvoiceId) || filteredInvoices[0];
  const selectedTot = selectedInv ? computeInvoiceTotals(selectedInv) : null;
  const selPat = selectedInv ? db.patients.find((p) => p.id === selectedInv.patientId) : undefined;
  const selVisit = selectedInv ? db.visits.find((v) => v.id === selectedInv.visitId) : undefined;
  const selTok = selVisit ? db.tokens.find((t) => t.visitId === selVisit.id) : undefined;

  useEffect(() => {
    if (selectedTot) {
      setCashAmt(selectedTot.balanceDue > 0 ? String(selectedTot.balanceDue) : '0');
      setUpiAmt('0');
      setCardAmt('0');
      setCreditAmt('0');
      setExtraDiscount('0');
    }
  }, [selectedInv?.id, selectedTot?.balanceDue]);

  // Summary KPIs
  const totalBilling = branchInvoices.reduce((s, inv) => s + computeInvoiceTotals(inv).netPayable, 0);
  const totalOutstanding = branchInvoices.reduce((s, inv) => s + computeInvoiceTotals(inv).balanceDue, 0);
  const pendingCnt = branchInvoices.filter((i) => i.status === 'pending').length;
  const partialCnt = branchInvoices.filter((i) => i.status === 'partial').length;
  const paidCnt = branchInvoices.filter((i) => i.status === 'paid').length;

  const deptTotal = (inv: typeof branchInvoices[number], dept: BillingDept) =>
    inv.items.filter((i) => !i.isCancelled && i.billingDept === dept).reduce((s, i) => s + i.qty * i.unitPrice - i.discount, 0);

  const handleCollect = () => {
    if (!selectedInv || !selectedTot) return;
    const disc = Math.max(0, Number(extraDiscount) || 0);
    if (disc > roleMeta.maxDiscountAmount) {
      notify(`Discount ₹${disc} exceeds your role limit (₹${roleMeta.maxDiscountAmount}). Manager approval required.`);
      return;
    }
    const credit = Math.max(0, Number(creditAmt) || 0);
    if (credit > 0 && !roleMeta.canApproveCredit) {
      notify('Credit Sale requires Branch Manager / Admin authorization.');
      return;
    }
    const payments: { method: PaymentMethod; amount: number }[] = [
      { method: 'cash', amount: Number(cashAmt) || 0 },
      { method: 'upi', amount: Number(upiAmt) || 0 },
      { method: 'card', amount: Number(cardAmt) || 0 },
      { method: 'credit_due', amount: credit },
    ];
    collectInvoicePayment(selectedInv.id, payments, disc, true);
  };

  // Shift totals across Cash / UPI / Card
  const shiftMethodSum = (method: PaymentMethod) =>
    branchInvoices
      .flatMap((i) => i.transactions)
      .filter((t) => t.direction === 'payment' && t.method === method)
      .reduce((s, t) => s + t.amount, 0);

  return (
    <AppShell
      title="Billing & Payments – Patient Checkout & Transaction Management"
      subtitle="Unified Billing | Department-wise Charges | Collect Payments | Complete Checkout"
    >
      <div className="space-y-4">
        {/* Top Summaries */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-center sm:text-left">
            <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
              <div className="text-[11px] font-semibold text-indigo-800">Total Billing</div>
              <div className="text-lg font-extrabold text-indigo-950">₹ {totalBilling.toLocaleString('en-IN')}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-[11px] font-semibold text-amber-800">Pending</div>
              <div className="text-lg font-extrabold text-amber-950">{pendingCnt}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
              <div className="text-[11px] font-semibold text-blue-800">Partial</div>
              <div className="text-lg font-extrabold text-blue-950">{partialCnt}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-[11px] font-semibold text-rose-800">Outstanding</div>
              <div className="text-lg font-extrabold text-rose-950">₹ {totalOutstanding.toLocaleString('en-IN')}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[11px] font-semibold text-emerald-800">Completed</div>
              <div className="text-lg font-extrabold text-emerald-950">{paidCnt}</div>
            </div>
          </div>

          <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-3 grid grid-cols-4 gap-2 text-center">
            <div className="p-2 rounded-xl bg-slate-50 border">
              <div className="text-[10px] font-semibold text-slate-500">Cash Shift</div>
              <div className="text-sm font-extrabold text-slate-900">₹ {shiftMethodSum('cash')}</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border">
              <div className="text-[10px] font-semibold text-slate-500">UPI Shift</div>
              <div className="text-sm font-extrabold text-slate-900">₹ {shiftMethodSum('upi')}</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border">
              <div className="text-[10px] font-semibold text-slate-500">Card Shift</div>
              <div className="text-sm font-extrabold text-slate-900">₹ {shiftMethodSum('card')}</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border">
              <div className="text-[10px] font-semibold text-slate-500">Credit / Due</div>
              <div className="text-sm font-extrabold text-amber-700">₹ {shiftMethodSum('credit_due')}</div>
            </div>
          </div>
        </div>

        {/* Main Sub-Tabs */}
        <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5 text-xs font-bold">
            {(
              [
                ['queue', 'Patient Checkout Queue'],
                ['transactions', 'Transaction Register'],
                ['receipts', 'Receipts & Invoices'],
                ['refunds', 'Refunds & Adjustments'],
                ['handover', 'Cash Handover (Shift Close)'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setMainTab(k)}
                className={`px-3.5 py-2 rounded-lg cursor-pointer ${
                  mainTab === k ? 'bg-emerald-700 text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex gap-2 text-xs">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="px-2.5 py-1.5 border rounded-lg bg-white">
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
            </select>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Name / OP ID / Token"
              className="px-3 py-1.5 border rounded-lg w-52"
            />
          </div>
        </div>

        {mainTab === 'queue' && (
          <>
            {/* Checkout Queue Table */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 border-b">
                  <tr>
                    <th className="p-2.5">Token</th>
                    <th className="p-2.5">Patient Details</th>
                    <th className="p-2.5 text-right">Reg.</th>
                    <th className="p-2.5 text-right">Doctor</th>
                    <th className="p-2.5 text-right">Lab</th>
                    <th className="p-2.5 text-right">Proc.</th>
                    <th className="p-2.5 text-right">Nursing</th>
                    <th className="p-2.5 text-right">Pharm.</th>
                    <th className="p-2.5 text-right">Total (₹)</th>
                    <th className="p-2.5 text-right">Paid (₹)</th>
                    <th className="p-2.5 text-right">Balance (₹)</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredInvoices.map((inv) => {
                    const pat = db.patients.find((p) => p.id === inv.patientId);
                    const vis = db.visits.find((v) => v.id === inv.visitId);
                    const tok = vis ? db.tokens.find((t) => t.visitId === vis.id) : undefined;
                    const tot = computeInvoiceTotals(inv);
                    const isSel = selectedInv?.id === inv.id;

                    return (
                      <tr
                        key={inv.id}
                        onClick={() => setSelectedInvoiceId(inv.id)}
                        className={`cursor-pointer ${isSel ? 'bg-emerald-50/70' : 'hover:bg-slate-50'}`}
                      >
                        <td className="p-2.5 font-extrabold">{tok?.tokenNumber || '—'}</td>
                        <td className="p-2.5">
                          <div className="font-bold text-slate-900">{pat?.fullName}</div>
                          <div className="text-[10px] text-slate-500">{vis?.opCode || inv.invoiceNo} • {pat?.ageValue}Y/{pat?.sex[0]}</div>
                        </td>
                        <td className="p-2.5 text-right">{deptTotal(inv, 'registration') || '–'}</td>
                        <td className="p-2.5 text-right">{deptTotal(inv, 'doctor') || '–'}</td>
                        <td className="p-2.5 text-right">{deptTotal(inv, 'laboratory') || '–'}</td>
                        <td className="p-2.5 text-right">{deptTotal(inv, 'procedure') || '–'}</td>
                        <td className="p-2.5 text-right">{deptTotal(inv, 'nursing') || '–'}</td>
                        <td className="p-2.5 text-right">{deptTotal(inv, 'pharmacy') || '–'}</td>
                        <td className="p-2.5 text-right font-extrabold">{tot.netPayable}</td>
                        <td className="p-2.5 text-right font-bold text-emerald-700">{tot.paid}</td>
                        <td className={`p-2.5 text-right font-extrabold ${tot.balanceDue > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
                          {tot.balanceDue}
                        </td>
                        <td className="p-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                              inv.status === 'paid'
                                ? 'bg-emerald-100 text-emerald-800'
                                : inv.status === 'partial'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </td>
                        <td className="p-2.5 text-right">
                          <button className="p-1 rounded hover:bg-slate-100"><Eye className="w-3.5 h-3.5 text-blue-600" /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Bottom Patient Billing Details & Payment Collection */}
            {selectedInv && selectedTot && selPat && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900">Patient Billing Details – {selPat.fullName}</h3>
                    <span className="px-2.5 py-0.5 rounded bg-blue-600 text-white text-xs font-bold">
                      {selVisit?.opCode || selectedInv.invoiceNo} | {selVisit?.visitCode || ''} | Token: {selTok?.tokenNumber || '—'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 text-xs">
                  {/* Patient Mini Card */}
                  <div className="xl:col-span-3 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="font-bold text-sm text-slate-900">{selPat.fullName}</div>
                    <div className="text-slate-600">{selPat.ageValue} Years | {selPat.sex} • {selPat.mobile}</div>
                    <div className="text-slate-600">Visit Type: <strong>{selVisit?.visitType || 'OP'}</strong></div>
                    <button
                      onClick={() => {
                        setHandoverContext({ selectedPatientId: selPat.id });
                        navigate('/patients');
                      }}
                      className="w-full py-2 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-700 font-bold cursor-pointer"
                    >
                      View Patient History
                    </button>
                  </div>

                  {/* Center Itemized Charges / History / Dept Status */}
                  <div className="xl:col-span-5 space-y-2.5">
                    <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg font-bold">
                      <button onClick={() => setDetailTab('charges')} className={`py-1.5 rounded-md cursor-pointer ${detailTab === 'charges' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                        Bill &amp; Charges
                      </button>
                      <button onClick={() => setDetailTab('history')} className={`py-1.5 rounded-md cursor-pointer ${detailTab === 'history' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                        Payments ({selectedInv.transactions.length})
                      </button>
                      <button onClick={() => setDetailTab('dept_status')} className={`py-1.5 rounded-md cursor-pointer ${detailTab === 'dept_status' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                        Dept Status
                      </button>
                    </div>

                    {detailTab === 'charges' && (
                      <div className="space-y-2">
                        {selectedInv.items.map((it) => (
                          <div key={it.id} className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${it.isCancelled ? 'bg-slate-50 opacity-50 line-through' : 'bg-white'}`}>
                            <div>
                              <div className="font-bold capitalize text-slate-900">{it.billingDept} — {it.description}</div>
                              {it.cancelReason && <div className="text-[10px] text-rose-600">Cancelled: {it.cancelReason}</div>}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="font-extrabold">₹ {it.qty * it.unitPrice - it.discount}</span>
                              {!it.isCancelled && selectedTot.balanceDue > 0 && (
                                <button
                                  onClick={() => cancelInvoiceItem(selectedInv.id, it.id, 'Patient opted out at billing')}
                                  className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold cursor-pointer"
                                  title="Cancel unpaid item & notify department"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                        <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex justify-between font-extrabold text-sm text-emerald-900">
                          <span>Total Net Bill Amount</span>
                          <span>₹ {selectedTot.netPayable.toFixed(2)}</span>
                        </div>
                      </div>
                    )}

                    {detailTab === 'history' && (
                      <div className="space-y-1.5">
                        {selectedInv.transactions.length === 0 ? (
                          <div className="text-slate-400 py-4 text-center">No payments collected yet.</div>
                        ) : (
                          selectedInv.transactions.map((tx) => (
                            <div key={tx.id} className="p-2 rounded-lg border flex justify-between">
                              <span>
                                <strong className="uppercase">{tx.method}</strong> ({tx.direction}) by {tx.collectedBy}
                              </span>
                              <span className="font-bold">₹ {tx.amount.toFixed(2)}</span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {detailTab === 'dept_status' && (
                      <div className="space-y-1.5">
                        {(['vitals', 'consultation', 'laboratory', 'procedure', 'observation', 'pharmacy'] as const).map((st) => {
                          let statusTxt = 'Not Ordered';
                          if (st === 'vitals') statusTxt = db.vitals.find((v) => v.visitId === selectedInv.visitId)?.status || 'Pending';
                          if (st === 'consultation') statusTxt = db.consultations.find((c) => c.visitId === selectedInv.visitId)?.status || 'Pending';
                          if (st === 'laboratory') statusTxt = db.labOrders.find((l) => l.visitId === selectedInv.visitId)?.status || 'Not Ordered';
                          if (st === 'procedure') statusTxt = db.procedures.find((p) => p.visitId === selectedInv.visitId)?.status || 'Not Ordered';
                          if (st === 'observation') statusTxt = db.observations.find((o) => o.visitId === selectedInv.visitId)?.status || 'Not Ordered';
                          if (st === 'pharmacy') statusTxt = db.pharmacyOrders.find((p) => p.visitId === selectedInv.visitId)?.status || 'Not Ordered';
                          return (
                            <div key={st} className="p-2 rounded-lg border flex justify-between capitalize">
                              <span className="font-semibold">{st}</span>
                              <span className="font-bold text-emerald-700">{statusTxt.replace('_', ' ')}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Right Payment Collection + Quick Actions */}
                  <div className="xl:col-span-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-blue-600" /> Payment Collection
                      </div>
                      <div className="flex justify-between"><span>Total Bill</span><strong>₹ {selectedTot.netPayable.toFixed(2)}</strong></div>
                      <div className="flex justify-between text-emerald-700"><span>Amount Paid</span><strong>₹ {selectedTot.paid.toFixed(2)}</strong></div>
                      <div className="flex justify-between bg-rose-50 px-2 py-1 rounded text-rose-700 font-bold">
                        <span>Balance to Collect</span><span>₹ {selectedTot.balanceDue.toFixed(2)}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <div><label className="text-[10px] font-semibold">Cash (₹)</label><input type="number" value={cashAmt} onChange={(e) => setCashAmt(e.target.value)} className="w-full px-2 py-1 border rounded bg-white font-bold" /></div>
                        <div><label className="text-[10px] font-semibold">UPI (₹)</label><input type="number" value={upiAmt} onChange={(e) => setUpiAmt(e.target.value)} className="w-full px-2 py-1 border rounded bg-white font-bold" /></div>
                        <div><label className="text-[10px] font-semibold">Card (₹)</label><input type="number" value={cardAmt} onChange={(e) => setCardAmt(e.target.value)} className="w-full px-2 py-1 border rounded bg-white font-bold" /></div>
                        <div><label className="text-[10px] font-semibold">Credit / Due (₹)</label><input type="number" value={creditAmt} onChange={(e) => setCreditAmt(e.target.value)} className="w-full px-2 py-1 border rounded bg-white font-bold" /></div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[10px] font-semibold">Extra Discount (₹)</label>
                        <input type="number" min={0} value={extraDiscount} onChange={(e) => setExtraDiscount(e.target.value)} className="w-24 px-2 py-1 border rounded bg-white text-right" />
                      </div>

                      <button
                        onClick={handleCollect}
                        className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Collect Payment &amp; Complete Checkout
                      </button>
                    </div>

                    <div className="space-y-2">
                      <div className="font-bold text-slate-800">Quick Actions</div>
                      <button onClick={() => setShowManualItem(true)} className="w-full py-2 px-2.5 rounded-lg border bg-white hover:bg-slate-50 font-semibold flex items-center gap-1.5 cursor-pointer">
                        <Plus className="w-3.5 h-3.5 text-emerald-600" /> Add Charge
                      </button>
                      <button onClick={() => setShowReceipt(true)} className="w-full py-2 px-2.5 rounded-lg border bg-white hover:bg-slate-50 font-semibold flex items-center gap-1.5 cursor-pointer">
                        <Printer className="w-3.5 h-3.5 text-blue-600" /> Print Receipt
                      </button>
                      <button onClick={() => navigate('/reports')} className="w-full py-2 px-2.5 rounded-lg border bg-white hover:bg-slate-50 font-semibold flex items-center gap-1.5 cursor-pointer">
                        View Reports
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {mainTab === 'transactions' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b text-slate-500">
                <tr><th className="p-2">Invoice</th><th className="p-2">Patient</th><th className="p-2">Method</th><th className="p-2">Direction</th><th className="p-2">Collected By</th><th className="p-2 text-right">Amount</th></tr>
              </thead>
              <tbody className="divide-y">
                {branchInvoices.flatMap((inv) => {
                  const pat = db.patients.find((p) => p.id === inv.patientId);
                  return inv.transactions.map((t) => (
                    <tr key={t.id}>
                      <td className="p-2 font-mono">{inv.invoiceNo}</td>
                      <td className="p-2 font-semibold">{pat?.fullName}</td>
                      <td className="p-2 uppercase font-bold">{t.method}</td>
                      <td className="p-2 capitalize">{t.direction}</td>
                      <td className="p-2">{t.collectedBy}</td>
                      <td className="p-2 text-right font-bold">₹ {t.amount.toFixed(2)}</td>
                    </tr>
                  ));
                })}
              </tbody>
            </table>
          </div>
        )}

        {mainTab === 'receipts' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
            {branchInvoices.map((inv) => {
              const pat = db.patients.find((p) => p.id === inv.patientId);
              const tot = computeInvoiceTotals(inv);
              return (
                <div key={inv.id} className="p-3 rounded-xl border flex items-center justify-between">
                  <div>
                    <div className="font-bold">{inv.invoiceNo} — {pat?.fullName}</div>
                    <div className="text-slate-500">Net: ₹{tot.netPayable} • Paid: ₹{tot.paid} • Status: {inv.status}</div>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedInvoiceId(inv.id);
                      setShowReceipt(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" /> Receipt
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {mainTab === 'refunds' && selectedInv && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs max-w-xl">
            <div className="font-bold text-sm">Process Refund / Adjustment ({selectedInv.invoiceNo} — {selPat?.fullName})</div>
            {!roleMeta.canApproveRefund && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                Note: Only Branch Manager / Super Admin can authorize Refunds. Switch role above to test!
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={refundAmt} onChange={(e) => setRefundAmt(e.target.value)} placeholder="Refund Amount ₹" className="px-3 py-2 border rounded-lg" />
              <input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Reason *" className="px-3 py-2 border rounded-lg" />
            </div>
            <button
              disabled={!roleMeta.canApproveRefund}
              onClick={() => processInvoiceRefund(selectedInv.id, Number(refundAmt) || 0, 'cash', refundReason)}
              className="px-4 py-2 rounded-lg bg-rose-600 disabled:bg-slate-300 text-white font-bold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Approve &amp; Issue Refund
            </button>
          </div>
        )}

        {mainTab === 'handover' && (() => {
          const shiftCashIn = shiftMethodSum('cash');
          const shiftCashOut = branchInvoices
            .flatMap((i) => i.transactions)
            .filter((t) => t.direction === 'refund' && t.method === 'cash')
            .reduce((s, t) => s + t.amount, 0);
          const expectedDrawer = (Number(openingFloat) || 0) + shiftCashIn - shiftCashOut;
          const countedPhysical =
            (Number(denom500) || 0) * 500 +
            (Number(denom200) || 0) * 200 +
            (Number(denom100) || 0) * 100 +
            (Number(denom50) || 0) * 50 +
            (Number(denom20) || 0) * 20 +
            (Number(denom10) || 0) * 10 +
            (Number(denomCoins) || 0);
          const variance = countedPhysical - expectedDrawer;

          return (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="font-bold text-sm text-slate-900">End-of-Shift Cash Denomination Counter</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Opening Float (₹)</label>
                    <input type="number" min={0} value={openingFloat} onChange={(e) => setOpeningFloat(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg font-bold" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">₹ 500 Notes</label>
                    <input type="number" min={0} value={denom500} onChange={(e) => setDenom500(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">₹ 200 Notes</label>
                    <input type="number" min={0} value={denom200} onChange={(e) => setDenom200(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">₹ 100 Notes</label>
                    <input type="number" min={0} value={denom100} onChange={(e) => setDenom100(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">₹ 50 Notes</label>
                    <input type="number" min={0} value={denom50} onChange={(e) => setDenom50(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">₹ 20 Notes</label>
                    <input type="number" min={0} value={denom20} onChange={(e) => setDenom20(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">₹ 10 Notes</label>
                    <input type="number" min={0} value={denom10} onChange={(e) => setDenom10(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Coins / Loose (₹)</label>
                    <input type="number" min={0} value={denomCoins} onChange={(e) => setDenomCoins(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Handover To (Supervisor / Next Shift)</label>
                    <input value={handoverTo} onChange={(e) => setHandoverTo(e.target.value)} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">Shift Remarks</label>
                    <input value={handoverNotes} onChange={(e) => setHandoverNotes(e.target.value)} placeholder="Sealed cash bag / variance note..." className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="font-bold text-sm text-slate-900 border-b pb-2">Shift Reconciliation Summary</div>
                <div className="space-y-1.5">
                  <div className="flex justify-between"><span>Opening Drawer Float:</span><strong>₹ {(Number(openingFloat) || 0).toFixed(2)}</strong></div>
                  <div className="flex justify-between text-emerald-700"><span>(+) Shift Cash Collected:</span><strong>₹ {shiftCashIn.toFixed(2)}</strong></div>
                  <div className="flex justify-between text-rose-700"><span>(-) Cash Refunds Issued:</span><strong>₹ {shiftCashOut.toFixed(2)}</strong></div>
                  <div className="flex justify-between pt-2 border-t font-extrabold text-sm">
                    <span>Expected Cash in Drawer:</span>
                    <span>₹ {expectedDrawer.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between font-extrabold text-sm text-blue-700">
                    <span>Physical Counted Cash:</span>
                    <span>₹ {countedPhysical.toFixed(2)}</span>
                  </div>
                  <div
                    className={`p-2.5 rounded-xl font-extrabold flex justify-between ${
                      variance === 0
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : variance > 0
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    <span>Variance ({variance === 0 ? 'Balanced' : variance > 0 ? 'Excess' : 'Shortage'}):</span>
                    <span>₹ {variance.toFixed(2)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    localStorage.setItem(
                      'heal_last_cash_handover',
                      JSON.stringify({ expectedDrawer, countedPhysical, variance, handoverTo, by: currentUser?.fullName, at: new Date().toISOString() })
                    );
                    setHandoverSavedAt(ts);
                    notify(`Shift cash handover (₹${countedPhysical}) recorded to ${handoverTo}.`);
                  }}
                  className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold cursor-pointer"
                >
                  Record &amp; Lock Shift Handover
                </button>
                {handoverSavedAt && (
                  <div className="text-[11px] text-emerald-700 font-semibold text-center">
                    ✓ Shift handover recorded at {handoverSavedAt} to {handoverTo}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Add Manual Charge Modal */}
      {showManualItem && selectedInv && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="font-bold text-sm">Add Manual Charge</h3>
              <button onClick={() => setShowManualItem(false)}><X className="w-4 h-4" /></button>
            </div>
            <select value={manualDept} onChange={(e) => setManualDept(e.target.value as BillingDept)} className="w-full px-3 py-2 border rounded-lg bg-white">
              <option value="procedure">Procedure</option>
              <option value="laboratory">Laboratory</option>
              <option value="nursing">Nursing</option>
              <option value="pharmacy">Pharmacy</option>
              <option value="doctor">Doctor</option>
            </select>
            <input value={manualDesc} onChange={(e) => setManualDesc(e.target.value)} placeholder="Description (e.g. ECG 12-Lead)" className="w-full px-3 py-2 border rounded-lg" />
            <input type="number" value={manualAmt} onChange={(e) => setManualAmt(e.target.value)} placeholder="Amount ₹" className="w-full px-3 py-2 border rounded-lg" />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  if (!manualDesc.trim()) return;
                  addManualBillItem(selectedInv.id, manualDept, manualDesc.trim(), Number(manualAmt) || 0);
                  setManualDesc('');
                  setShowManualItem(false);
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold"
              >
                Add to Bill
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {showReceipt && selectedInv && selectedTot && selPat && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-3 text-xs">
            <div className="flex justify-between items-start border-b pb-3">
              <div>
                <div className="text-base font-extrabold">HEAL Clinic Core — Receipt</div>
                <div className="text-slate-500">{selectedInv.invoiceNo} • {selPat.fullName} ({selPat.pid})</div>
              </div>
              <button onClick={() => setShowReceipt(false)} className="no-print"><X className="w-4 h-4" /></button>
            </div>
            <div className="divide-y">
              {selectedInv.items.filter((i) => !i.isCancelled).map((i) => (
                <div key={i.id} className="py-1.5 flex justify-between">
                  <span>{i.description}</span>
                  <strong>₹ {(i.qty * i.unitPrice - i.discount).toFixed(2)}</strong>
                </div>
              ))}
            </div>
            <div className="border-t pt-2 space-y-1">
              <div className="flex justify-between font-bold"><span>Net Payable</span><span>₹ {selectedTot.netPayable.toFixed(2)}</span></div>
              <div className="flex justify-between text-emerald-700 font-bold"><span>Total Paid</span><span>₹ {selectedTot.paid.toFixed(2)}</span></div>
              <div className="flex justify-between text-rose-700 font-bold"><span>Balance Due</span><span>₹ {selectedTot.balanceDue.toFixed(2)}</span></div>
            </div>
            <div className="no-print flex justify-end gap-2 pt-2">
              <button onClick={() => window.print()} className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1">
                <Printer className="w-3.5 h-3.5" /> Print
              </button>
              <button onClick={() => setShowReceipt(false)} className="px-4 py-2 rounded-lg bg-slate-100 font-semibold">Close</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
