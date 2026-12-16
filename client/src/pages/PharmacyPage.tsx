import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, PackageCheck, Pill, Send } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import type { MedicineBatch } from '../types/clinic';

export const PharmacyPage: React.FC = () => {
  const { db, activeBranchId, dispensePharmacyOrder, pushNursingMedToBilling } = useClinic();
  const [tab, setTab] = useState<'dispense' | 'nursing_pushed'>('dispense');
  const [selectedBatches, setSelectedBatches] = useState<Record<string, string>>({});

  const orders = db.pharmacyOrders.filter((p) => p.branchId === activeBranchId);
  const nursingAdminOrders = (db.nursingMedOrders || []).filter(
    (m) => m.branchId === activeBranchId && m.status !== 'pending'
  );
  const nursingProcsWithItems = db.procedures.filter(
    (p) => p.branchId === activeBranchId && p.consumables.length > 0
  );

  // Build FEFO sorted batches helper for a prescribed medicine
  const getFefoBatches = (medicineName: string): MedicineBatch[] => {
    const med = db.medicines.find(
      (m) => medicineName.toLowerCase().startsWith(m.name.toLowerCase()) || m.displayName.toLowerCase() === medicineName.toLowerCase()
    );
    const list = med?.batches?.length
      ? [...med.batches]
      : [{ batchNo: 'FEFO-STD-01', expiryDate: '2027-06-30', qtyAvailable: 50 }];
    return list.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  };

  const pendingDispenseCount = useMemo(() => orders.filter((o) => o.status === 'pending').length, [orders]);

  return (
    <AppShell
      title="Pharmacy – FEFO Dispensing & Billing Handover"
      subtitle="First-Expired-First-Out (FEFO) Batch Picking • Allergy Check • Nursing Consumed Items Pricing Queue"
    >
      <div className="space-y-4">
        {/* Sub-Tabs */}
        <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTab('dispense')}
              className={`px-4 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                tab === 'dispense' ? 'bg-emerald-700 text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Pill className="w-4 h-4" /> Prescription Dispensing ({pendingDispenseCount} pending)
            </button>
            <button
              type="button"
              onClick={() => setTab('nursing_pushed')}
              className={`px-4 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                tab === 'nursing_pushed' ? 'bg-emerald-700 text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <PackageCheck className="w-4 h-4" /> Sent from Nursing ({nursingAdminOrders.length + nursingProcsWithItems.length})
            </button>
          </div>
          <span className="text-[11px] text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 flex items-center gap-1">
            <CalendarClock className="w-3.5 h-3.5" /> FEFO Auto-Sort Active (Earliest Expiry First)
          </span>
        </div>

        {tab === 'dispense' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <Pill className="w-4 h-4 text-emerald-600" /> Prescription Orders ({orders.length})
            </div>

            {orders.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No pharmacy prescriptions yet.</div>
            ) : (
              <div className="space-y-3">
                {orders.map((ord) => {
                  const pat = db.patients.find((p) => p.id === ord.patientId);
                  const doc = db.staff.find((s) => s.id === ord.doctorId);
                  return (
                    <div key={ord.id} className="p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-slate-900">
                            {pat?.fullName} ({pat?.ageValue} Y / {pat?.sex[0]})
                          </div>
                          <div className="text-slate-500">
                            Prescribed by {doc?.fullName} • Total: <strong>₹ {ord.totalAmount.toFixed(2)}</strong>
                          </div>
                        </div>
                        {ord.status === 'pending' ? (
                          <button
                            type="button"
                            onClick={() => dispensePharmacyOrder(ord.id)}
                            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            Dispense (FEFO) &amp; Push to Billing
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Dispensed by {ord.dispensedBy}
                          </span>
                        )}
                      </div>

                      {pat && !pat.noKnownAllergies && pat.allergies.length > 0 && (
                        <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 font-semibold flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" /> Known Allergies: {pat.allergies.join(', ')}
                        </div>
                      )}

                      <div className="bg-slate-50 rounded-xl p-2.5 divide-y divide-slate-200">
                        {ord.items.map((it) => {
                          const fefoBatches = getFefoBatches(it.medicineName);
                          const chosenBatch = selectedBatches[it.id] || fefoBatches[0]?.batchNo;
                          return (
                            <div key={it.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-bold text-[10px] mr-1.5">
                                  {it.route || 'Oral'}
                                </span>
                                <strong>{it.medicineName}</strong> {it.strength} — {it.dosagePattern} ({it.durationDays}d) • Qty: <strong>{it.qty}</strong>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                                  FEFO Pick
                                </span>
                                <select
                                  disabled={ord.status !== 'pending'}
                                  value={chosenBatch}
                                  onChange={(e) => setSelectedBatches((p) => ({ ...p, [it.id]: e.target.value }))}
                                  className="px-2 py-1 border rounded-lg bg-white text-[11px] font-mono"
                                >
                                  {fefoBatches.map((b, idx) => (
                                    <option key={b.batchNo} value={b.batchNo}>
                                      {idx === 0 ? '★ ' : ''}Batch {b.batchNo} • Exp {b.expiryDate} ({b.qtyAvailable} left)
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'nursing_pushed' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 text-xs">
            <div className="font-bold text-sm text-slate-900">
              Nursing Administered Consumables &amp; Procedure Materials Queue
            </div>

            {nursingAdminOrders.length === 0 && nursingProcsWithItems.length === 0 ? (
              <div className="py-8 text-center text-slate-400">No items sent from Nursing yet.</div>
            ) : (
              <div className="space-y-3">
                {nursingAdminOrders.map((nm) => {
                  const pat = db.patients.find((p) => p.id === nm.patientId);
                  return (
                    <div key={nm.id} className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{pat?.fullName} — {nm.route}: {nm.summary}</div>
                          <div className="text-slate-500">Administered by {nm.administeredBy || 'Nurse'}</div>
                        </div>
                        {nm.status === 'administered' ? (
                          <button
                            type="button"
                            onClick={() => pushNursingMedToBilling(nm.id)}
                            className="px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5" /> Confirm Price &amp; Push to Billing
                          </button>
                        ) : (
                          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                            ✓ Synced to Billing Invoice
                          </span>
                        )}
                      </div>
                      {nm.consumablesUsed.length > 0 && (
                        <div className="bg-slate-50 p-2 rounded-lg divide-y">
                          {nm.consumablesUsed.map((c) => (
                            <div key={c.id} className="py-1 flex justify-between">
                              <span>{c.itemName} (Batch {c.batchNo}) × {c.qty} {c.unit}</span>
                              <strong>₹ {c.amount.toFixed(2)}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {nursingProcsWithItems.map((pr) => {
                  const pat = db.patients.find((p) => p.id === pr.patientId);
                  return (
                    <div key={pr.id} className="p-3.5 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{pat?.fullName} — Procedure: {pr.serviceName}</div>
                          <div className="text-slate-500">Status: {pr.status} • Performed by {pr.performedBy || 'Assigned Nurse'}</div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 font-bold">
                          Consumables ₹{pr.consumablesTotal.toFixed(2)}
                        </span>
                      </div>
                      <div className="bg-slate-50 p-2 rounded-lg divide-y">
                        {pr.consumables.map((c) => (
                          <div key={c.id} className="py-1 flex justify-between">
                            <span>{c.itemName} (Batch {c.batchNo}) × {c.qty} {c.unit}</span>
                            <strong>₹ {c.amount.toFixed(2)}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
};
