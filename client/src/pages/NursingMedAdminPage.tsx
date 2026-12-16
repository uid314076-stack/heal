import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Droplets, Plus, Send, Syringe, Trash2, Wind } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { useScopedData } from '../lib/useScopedData';
import { NursingSubNav } from './NursingVitalsPage';
import type { NursingMedAdminOrder, ProcedureConsumableLine } from '../types/clinic';

export const NursingMedAdminPage: React.FC = () => {
  const { db, currentUser, administerNursingMed, pushNursingMedToBilling } = useClinic();
  const scoped = useScopedData();

  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'administered' | 'pushed_to_billing'>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [selectedConsumableId, setSelectedConsumableId] = useState(db.consumables[0]?.id || '');
  const [customBatch, setCustomBatch] = useState('');
  const [qty, setQty] = useState(1);
  const [consumables, setConsumables] = useState<ProcedureConsumableLine[]>([]);
  const [adminNotes, setAdminNotes] = useState('');

  const orders = useMemo(() => {
    return (scoped.nursingMedOrders || []).filter((o) => (filterStatus === 'all' ? true : o.status === filterStatus));
  }, [scoped.nursingMedOrders, filterStatus]);

  const activeOrder: NursingMedAdminOrder | undefined =
    orders.find((o) => o.id === selectedOrderId) || orders[0];

  const pat = activeOrder ? db.patients.find((p) => p.id === activeOrder.patientId) : undefined;
  const doc = activeOrder ? db.staff.find((s) => s.id === activeOrder.doctorId) : undefined;

  const selectOrder = (ord: NursingMedAdminOrder) => {
    setSelectedOrderId(ord.id);
    setConsumables(ord.consumablesUsed || []);
    setAdminNotes(ord.adminNotes || '');
  };

  const addConsumableUsed = () => {
    const master = db.consumables.find((c) => c.id === selectedConsumableId);
    if (!master) return;
    const usedQty = Math.max(1, Number(qty) || 1);
    setConsumables((prev) => [
      ...prev,
      {
        id: `nmc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        consumableId: master.id,
        itemName: master.name,
        batchNo: customBatch.trim() || master.batchNo,
        qty: usedQty,
        unit: master.unit,
        rate: master.defaultRate,
        amount: master.defaultRate * usedQty,
      },
    ]);
    setCustomBatch('');
    setQty(1);
  };

  const routeIcon = (route: NursingMedAdminOrder['route']) => {
    if (route === 'IVF') return <Droplets className="w-3.5 h-3.5 text-sky-600" />;
    if (route === 'Neb') return <Wind className="w-3.5 h-3.5 text-emerald-600" />;
    return <Syringe className="w-3.5 h-3.5 text-purple-600" />;
  };

  return (
    <AppShell
      title="Nursing Station – Medication Administration"
      subtitle="IV Fluids, Combined/Single Nebulization, Injections (Direct/Mixed/Diluted) & Suppositories • Item/Batch Tracking"
    >
      <div className="space-y-4">
        <NursingSubNav active="med-admin" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 4 Cols: Pending Doctor Medication Orders */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 h-fit text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-sm text-slate-900">Medication Orders ({orders.length})</span>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
                className="px-2 py-1 border rounded-lg bg-white font-semibold"
              >
                <option value="all">All Status</option>
                <option value="pending">Pending</option>
                <option value="administered">Administered (Unbilled)</option>
                <option value="pushed_to_billing">Pushed to Billing</option>
              </select>
            </div>

            {orders.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                No IVF / Neb / Injection / Suppository orders in this queue.
              </div>
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto">
                {orders.map((ord) => {
                  const p = db.patients.find((x) => x.id === ord.patientId);
                  const isSel = activeOrder?.id === ord.id;
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => selectOrder(ord)}
                      className={`w-full text-left p-3 rounded-xl border cursor-pointer transition ${
                        isSel ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                          {routeIcon(ord.route)}
                          {p?.fullName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            ord.status === 'pending'
                              ? 'bg-amber-100 text-amber-800'
                              : ord.status === 'administered'
                              ? 'bg-sky-100 text-sky-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {ord.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-slate-700 mt-1">{ord.route} • {ord.summary}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Ordered: {new Date(ord.orderedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right 8 Cols: Administration & Consumables Form */}
          <div className="lg:col-span-8 space-y-4 text-xs">
            {activeOrder && pat ? (
              <>
                {/* Patient & Order Card */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-extrabold text-slate-900">{pat.fullName}</h2>
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">{pat.pid}</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">{activeOrder.route}</span>
                      </div>
                      <p className="text-slate-500 mt-0.5">
                        Ordered by <strong>{doc?.fullName || 'Doctor'}</strong> • Nurse assigned:{' '}
                        <strong>{currentUser?.fullName}</strong>
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 font-bold uppercase text-[11px]">
                      {activeOrder.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {!pat.noKnownAllergies && pat.allergies.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      ALLERGY CHECK: {pat.allergies.join(', ')} — verify medication &amp; diluent before administration!
                    </div>
                  )}

                  {/* Detailed Clinical Order Specs */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="font-bold text-slate-900">{activeOrder.summary}</div>
                    {activeOrder.route === 'IVF' && (
                      <div className="text-slate-600">
                        Carrier: <strong>{activeOrder.medDetails.ivfFluid}</strong> ({activeOrder.medDetails.ivfVolumeMl} ml) • Rate:{' '}
                        <strong>{activeOrder.medDetails.flowRateMlHr} ml/hr</strong> • Add-ons:{' '}
                        <strong>{activeOrder.medDetails.ivfAddons || 'None'}</strong>
                      </div>
                    )}
                    {activeOrder.route === 'Neb' && activeOrder.medDetails.nebAgents && (
                      <div className="space-y-1 pt-1">
                        <div className="font-semibold text-emerald-800">
                          Mode: {activeOrder.medDetails.nebMode || 'Single'} Session
                        </div>
                        <ul className="list-disc pl-5 text-slate-700">
                          {activeOrder.medDetails.nebAgents.map((ag, idx) => (
                            <li key={idx}>
                              <strong>{ag.drugName}</strong> — {ag.dose} {ag.diluent ? `(${ag.diluent})` : ''}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {activeOrder.route === 'Inj' && (
                      <div className="text-slate-600">
                        Route: <strong>{activeOrder.medDetails.injRoute}</strong> • Mode:{' '}
                        <strong>{activeOrder.medDetails.adminMode}</strong>
                        {activeOrder.medDetails.adminFluid ? ` in ${activeOrder.medDetails.adminFluid}` : ''}
                      </div>
                    )}
                    {(activeOrder.medDetails.instructions || activeOrder.medDetails.adminNote) && (
                      <div className="text-amber-900 bg-amber-50 px-2.5 py-1.5 rounded-lg border border-amber-200 mt-1">
                        <strong>Doctor Note:</strong> {activeOrder.medDetails.instructions || activeOrder.medDetails.adminNote}
                      </div>
                    )}
                  </div>
                </div>

                {/* Consumables Used (Item / Batch / Qty — ZERO pricing in nursing UI) */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-sm text-slate-900">Items &amp; Consumables Actually Used</div>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">
                      Zero pre-pricing • Billing calculates charges when pushed
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <select
                      value={selectedConsumableId}
                      onChange={(e) => setSelectedConsumableId(e.target.value)}
                      className="sm:col-span-5 px-3 py-2 border rounded-lg bg-white"
                    >
                      {db.consumables.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.unit} • Stock: {c.qtyOnHand})
                        </option>
                      ))}
                    </select>
                    <input
                      value={customBatch}
                      onChange={(e) => setCustomBatch(e.target.value)}
                      placeholder="Batch # (optional override)"
                      className="sm:col-span-3 px-2.5 py-2 border rounded-lg"
                    />
                    <input
                      type="number"
                      min={1}
                      value={qty}
                      onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                      className="sm:col-span-2 px-2.5 py-2 border rounded-lg"
                      placeholder="Qty"
                    />
                    <button
                      type="button"
                      onClick={addConsumableUsed}
                      className="sm:col-span-2 px-3 py-2 rounded-lg bg-blue-600 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Item
                    </button>
                  </div>

                  {consumables.length > 0 && (
                    <div className="overflow-x-auto border rounded-xl">
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-[11px] text-slate-500 border-b">
                          <tr>
                            <th className="p-2">Consumable / Supply Item</th>
                            <th className="p-2">Batch No.</th>
                            <th className="p-2">Qty Used</th>
                            <th className="p-2" />
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {consumables.map((c) => (
                            <tr key={c.id}>
                              <td className="p-2 font-semibold">{c.itemName}</td>
                              <td className="p-2 font-mono">{c.batchNo}</td>
                              <td className="p-2 font-bold">
                                {c.qty} {c.unit}
                              </td>
                              <td className="p-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => setConsumables((p) => p.filter((x) => x.id !== c.id))}
                                  className="text-rose-500 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div>
                    <label className="block font-semibold mb-1">Nursing Administration Remarks (Site, Time, Patient Tolerance)</label>
                    <textarea
                      rows={2}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      placeholder="IV cannula 22G secured cleanly, tolerated infusion without chills or erythema..."
                      className="w-full px-3 py-2 border rounded-lg"
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-2 border-t">
                    <button
                      type="button"
                      disabled={activeOrder.status === 'pushed_to_billing'}
                      onClick={() => administerNursingMed(activeOrder.id, consumables, adminNotes, false)}
                      className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 font-bold text-slate-800 cursor-pointer"
                    >
                      Save Administered (Hold Billing)
                    </button>
                    {activeOrder.status === 'administered' ? (
                      <button
                        type="button"
                        onClick={() => pushNursingMedToBilling(activeOrder.id)}
                        className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-4 h-4" /> Push Consumables to Billing
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={activeOrder.status === 'pushed_to_billing'}
                        onClick={() => administerNursingMed(activeOrder.id, consumables, adminNotes, true)}
                        className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />{' '}
                        {activeOrder.status === 'pushed_to_billing' ? 'Already Pushed to Billing' : 'Administer & Push to Billing'}
                      </button>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
                Select a pending Doctor IV/Neb/Injection order on the left to record administration.
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
};
