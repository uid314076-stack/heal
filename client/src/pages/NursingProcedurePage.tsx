import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Plus, Printer, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { NursingSubNav } from './NursingVitalsPage';
import { useClinic } from '../context/clinicContextCore';
import { TODAY_ISO } from '../data/seedData';
import { useScopedData } from '../lib/useScopedData';
import type { ProcedureConsumableLine } from '../types/clinic';

export const NursingProcedurePage: React.FC = () => {
  const { db, currentUser, activeBranchId, completeProcedure, notify } = useClinic();
  const scoped = useScopedData();
  const navigate = useNavigate();

  const pendingOrders = useMemo(
    () => scoped.procedures.filter((p) => p.status !== 'completed' && p.status !== 'cancelled'),
    [scoped.procedures]
  );

  const [selectedOrderId, setSelectedOrderId] = useState<string>(pendingOrders[0]?.id || '');
  const [orderSource, setOrderSource] = useState<'doctor_emr' | 'nurse_initiated'>('doctor_emr');
  const [quickInjectionMode, setQuickInjectionMode] = useState(false);

  const activeOrder = pendingOrders.find((p) => p.id === selectedOrderId) || pendingOrders[0];

  const [patientId, setPatientId] = useState(activeOrder?.patientId || db.patients[0]?.id || '');
  const [nurseReason, setNurseReason] = useState('Scheduled Repeat Dressing');
  const [consentType, setConsentType] = useState<'type_1' | 'type_2'>(activeOrder?.consentType || 'type_1');
  const [consentAck, setConsentAck] = useState(activeOrder?.consentAcknowledged ?? true);
  const [consentSigner, setConsentSigner] = useState('');
  const [procedureType, setProcedureType] = useState(activeOrder?.procedureType || 'Medi-Facial');
  const [serviceId, setServiceId] = useState(activeOrder?.serviceId || 'srv-hydra');
  const [room, setRoom] = useState(activeOrder?.procedureRoom || 'Laser Suite 1');
  const [reason, setReason] = useState(activeOrder?.reason || 'Acne Scar Remodeling');
  const [diagnosis, setDiagnosis] = useState(activeOrder?.clinicalDiagnosis || 'Post-Acne Atrophic Scars');
  const [preCond, setPreCond] = useState(activeOrder?.preCondition || '');
  const [postCond, setPostCond] = useState(activeOrder?.postCondition || '');
  const [consumables, setConsumables] = useState<ProcedureConsumableLine[]>(activeOrder?.consumables || []);
  const [selectedConsumableId, setSelectedConsumableId] = useState(db.consumables[0]?.id || '');
  const [remarks, setRemarks] = useState(activeOrder?.remarks || '');
  const [nextReviewDate, setNextReviewDate] = useState('');

  const selectPendingOrder = (ord: typeof activeOrder) => {
    if (!ord) return;
    setSelectedOrderId(ord.id);
    setOrderSource('doctor_emr');
    setPatientId(ord.patientId);
    setConsentType(ord.consentType);
    setConsentAck(ord.consentAcknowledged);
    setProcedureType(ord.procedureType);
    setServiceId(ord.serviceId);
    setRoom(ord.procedureRoom);
    setReason(ord.reason);
    setDiagnosis(ord.clinicalDiagnosis);
    setPreCond(ord.preCondition);
    setPostCond(ord.postCondition);
    setConsumables(ord.consumables);
    setRemarks(ord.remarks);
    setQuickInjectionMode(ord.procedureType.includes('Injection'));
  };

  const pat = db.patients.find((p) => p.id === (orderSource === 'doctor_emr' && activeOrder ? activeOrder.patientId : patientId));
  const srv = db.services.find((s) => s.id === serviceId);
  const procedureFee = srv?.defaultRate ?? 500;
  const consumablesTotal = consumables.reduce((s, c) => s + c.amount, 0);

  const addConsumable = () => {
    const master = db.consumables.find((c) => c.id === selectedConsumableId);
    if (!master) return;
    setConsumables((prev) => [
      ...prev,
      {
        id: `pc-${Date.now()}`,
        consumableId: master.id,
        itemName: master.name,
        batchNo: master.batchNo,
        qty: 1,
        unit: master.unit,
        rate: master.defaultRate,
        amount: master.defaultRate,
      },
    ]);
  };

  const handleComplete = (nextStep: 'billing' | 'observation') => {
    if (!pat) return;
    if (!consentAck) {
      notify('Please record Patient Consent acknowledgement before completing.');
      return;
    }
    const visit =
      (activeOrder && db.visits.find((v) => v.id === activeOrder.visitId)) ||
      db.visits.find((v) => v.patientId === pat.id && v.branchId === activeBranchId && v.status === 'active') ||
      db.visits[0];

    completeProcedure(
      orderSource === 'doctor_emr' && activeOrder ? activeOrder.id : null,
      {
        visitId: visit.id,
        patientId: pat.id,
        branchId: activeBranchId,
        orderSource,
        orderedByDoctorId: activeOrder?.orderedByDoctorId,
        assignedNurseId: activeOrder?.assignedNurseId || (currentUser?.role === 'nurse' ? currentUser.id : 'st-nur-1'),
        nurseInitiatedReason: orderSource === 'nurse_initiated' ? nurseReason : undefined,
        instruction: activeOrder?.instruction,
        procedureType,
        serviceId,
        serviceName: srv?.name || 'Procedure',
        procedureRoom: room,
        reason,
        clinicalDiagnosis: diagnosis,
        consentType,
        consentAcknowledged: consentAck,
        consentSignerName: consentSigner || undefined,
        preCondition: preCond,
        postCondition: postCond,
        consumables,
        remarks,
        procedureFee,
        consumablesTotal,
        nextReviewDate: nextReviewDate || undefined,
      },
      nextStep
    );

    if (nextStep === 'observation') navigate('/nursing/observation');
  };

  return (
    <AppShell
      title="Nursing Station – Procedure & Dressing"
      subtitle="Doctor-Ordered Procedures | Nurse Initiated | Dressing & Wound Care | Consumables | Billing"
    >
      <div className="space-y-4">
        <NursingSubNav
          active="procedures"
          extra={
            <label className="flex items-center gap-2 text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 cursor-pointer">
              <input type="checkbox" checked={quickInjectionMode} onChange={(e) => setQuickInjectionMode(e.target.checked)} />
              Quick Injection / Nebulization Mode
            </label>
          }
        />

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left 9 Cols */}
          <div className="xl:col-span-9 space-y-4">
            {/* 1. Order Source & Pending Doctor Orders */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
              <div className="font-bold text-sm text-slate-900">1. Select Order / Source</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setOrderSource('doctor_emr')}
                  className={`p-3 rounded-xl border text-left cursor-pointer ${
                    orderSource === 'doctor_emr' ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="font-bold text-slate-900">Doctor Order (From EMR)</div>
                  <div className="text-[11px] text-slate-500">Select a procedure order sent by doctor</div>
                </button>
                <button
                  type="button"
                  onClick={() => setOrderSource('nurse_initiated')}
                  className={`p-3 rounded-xl border text-left cursor-pointer ${
                    orderSource === 'nurse_initiated' ? 'bg-blue-50 border-blue-500' : 'bg-white border-slate-200'
                  }`}
                >
                  <div className="font-bold text-slate-900">Nurse Initiated</div>
                  <div className="text-[11px] text-slate-500">Initiate procedure without doctor order (with reason)</div>
                </button>
              </div>

              {orderSource === 'doctor_emr' ? (
                <div className="overflow-x-auto border rounded-xl">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-[11px] text-slate-500 border-b">
                      <tr>
                        <th className="p-2">Patient</th>
                        <th className="p-2">Doctor</th>
                        <th className="p-2">Ordered Procedure</th>
                        <th className="p-2">Instruction</th>
                        <th className="p-2 text-right">Select</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {pendingOrders.map((ord) => {
                        const p = db.patients.find((x) => x.id === ord.patientId);
                        const d = db.staff.find((x) => x.id === ord.orderedByDoctorId);
                        const isSel = activeOrder?.id === ord.id;
                        return (
                          <tr key={ord.id} className={isSel ? 'bg-emerald-50/70' : ''}>
                            <td className="p-2 font-bold">{p?.fullName}</td>
                            <td className="p-2">{d?.fullName || 'Doctor'}</td>
                            <td className="p-2 font-semibold">{ord.serviceName}</td>
                            <td className="p-2 text-slate-600">{ord.instruction}</td>
                            <td className="p-2 text-right">
                              <button
                                onClick={() => selectPendingOrder(ord)}
                                className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                                  isSel ? 'bg-emerald-600 text-white' : 'bg-blue-50 text-blue-700 border border-blue-200'
                                }`}
                              >
                                {isSel ? '✓ Selected' : 'Select'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1">Patient *</label>
                    <select value={patientId} onChange={(e) => setPatientId(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white">
                      {scoped.patients.map((p) => <option key={p.id} value={p.id}>{p.fullName} ({p.pid})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Nurse-Initiated Reason *</label>
                    <select value={nurseReason} onChange={(e) => setNurseReason(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white">
                      <option>Scheduled Repeat Dressing</option>
                      <option>Emergency First Aid</option>
                      <option>Verbal Doctor Order (To Co-sign)</option>
                    </select>
                  </div>
                </div>
              )}

              {pat && !pat.noKnownAllergies && pat.allergies.length > 0 && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  ALLERGY SAFETY CHECK: {pat.fullName} is allergic to <strong>{pat.allergies.join(', ')}</strong>!
                </div>
              )}
            </div>

            {/* 2. Patient Consent */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
              <div className="font-bold text-sm text-slate-900">2. Patient Consent</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setConsentType('type_1')}
                  className={`p-3 rounded-xl border text-left cursor-pointer ${consentType === 'type_1' ? 'bg-emerald-50 border-emerald-500' : 'border-slate-200'}`}
                >
                  <div className="font-bold">Type 1 – Procedure Information &amp; Acknowledgement</div>
                  <div className="text-[11px] text-slate-500">Routine / low-risk procedures</div>
                </button>
                <button
                  type="button"
                  onClick={() => setConsentType('type_2')}
                  className={`p-3 rounded-xl border text-left cursor-pointer ${consentType === 'type_2' ? 'bg-rose-50 border-rose-400' : 'border-slate-200'}`}
                >
                  <div className="font-bold">Type 2 – Formal Informed Consent</div>
                  <div className="text-[11px] text-slate-500">Major / high-risk procedures (Signature required)</div>
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border">
                {consentType === 'type_2' && (
                  <input
                    value={consentSigner}
                    onChange={(e) => setConsentSigner(e.target.value)}
                    placeholder="Patient / Guardian e-Sign Name..."
                    className="px-3 py-1.5 border rounded-lg bg-white"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setConsentAck((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    consentAck ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}
                >
                  {consentAck ? '✓ Acknowledged (Recorded by Staff)' : 'Record Acknowledgement'}
                </button>
              </div>
            </div>

            {/* 3. Procedure Details */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
              <div className="font-bold text-sm text-slate-900">3. Procedure &amp; Clinical Details</div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Procedure Type *</label>
                  <select value={procedureType} onChange={(e) => setProcedureType(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg bg-white">
                    {['Medi-Facial', 'Laser Session', 'Laser / RF', 'PRP / Hair', 'Chemical Peel', 'IV Infusion'].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Procedure / Service *</label>
                  <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg bg-white">
                    {db.services.filter((s) => s.billingDept === 'procedure').map((s) => (
                      <option key={s.id} value={s.id}>{s.name} (₹{s.defaultRate})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Amount (₹)</label>
                  <input readOnly value={procedureFee.toFixed(2)} className="w-full px-2.5 py-2 border rounded-lg bg-slate-50 font-bold" />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Room / Area</label>
                  <select value={room} onChange={(e) => setRoom(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg bg-white">
                    {['Laser Suite 1', 'HydraFacial Room', 'Procedure Room 2', 'Glow Infusion Lounge'].map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </div>
              </div>
              {!quickInjectionMode && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for procedure" className="px-3 py-2 border rounded-lg" />
                  <input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="Clinical diagnosis / indication" className="px-3 py-2 border rounded-lg" />
                </div>
              )}
            </div>

            {/* 4. Pre & Post Condition (hidden in Quick Injection Mode) */}
            {!quickInjectionMode && (
              <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold mb-1">4A. Pre-Procedure Condition</label>
                  <textarea rows={2} value={preCond} onChange={(e) => setPreCond(e.target.value)} className="w-full px-3 py-2 border rounded-lg" placeholder="Wound size, discharge, vitals..." />
                </div>
                <div>
                  <label className="block font-bold mb-1">4B. Post-Procedure Condition</label>
                  <textarea rows={2} value={postCond} onChange={(e) => setPostCond(e.target.value)} className="w-full px-3 py-2 border rounded-lg" placeholder="Dressing applied, no immediate complications..." />
                </div>
              </div>
            )}

            {/* 5. Consumables + 6. Remarks */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
              <div className="md:col-span-8 bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                <div className="font-bold text-sm text-slate-900">5. Consumables / Items Used</div>
                {consumables.length > 0 && (
                  <table className="w-full text-left border rounded-lg overflow-hidden">
                    <thead className="bg-slate-50 text-[11px] text-slate-500">
                      <tr>
                        <th className="p-2">Item</th>
                        <th className="p-2">Batch</th>
                        <th className="p-2">Qty</th>
                        <th className="p-2">Unit</th>
                        <th className="p-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {consumables.map((c) => (
                        <tr key={c.id}>
                          <td className="p-2 font-semibold">{c.itemName}</td>
                          <td className="p-2 font-mono">{c.batchNo}</td>
                          <td className="p-2">
                            <input
                              type="number"
                              min={1}
                              value={c.qty}
                              onChange={(e) => {
                                const q = Math.max(1, Number(e.target.value) || 1);
                                setConsumables((prev) =>
                                  prev.map((x) => (x.id === c.id ? { ...x, qty: q, amount: q * x.rate } : x))
                                );
                              }}
                              className="w-16 px-1.5 py-0.5 border rounded text-center"
                            />
                          </td>
                          <td className="p-2 text-slate-600">{c.unit}</td>
                          <td className="p-2">
                            <button onClick={() => setConsumables((p) => p.filter((x) => x.id !== c.id))} className="text-rose-500">
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <div className="flex gap-2">
                  <select value={selectedConsumableId} onChange={(e) => setSelectedConsumableId(e.target.value)} className="flex-1 px-3 py-1.5 border rounded-lg bg-white">
                    {db.consumables.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} ({c.unit} • Stock: {c.qtyOnHand})</option>
                    ))}
                  </select>
                  <button type="button" onClick={addConsumable} className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold flex items-center gap-1 cursor-pointer">
                    <Plus className="w-3.5 h-3.5" /> Add Item
                  </button>
                </div>
              </div>

              <div className="md:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-sm text-slate-900">6. Remarks &amp; Review</div>
                <textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Procedure notes..." className="w-full px-3 py-2 border rounded-lg" />
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Schedule Next Review (Follow-Up)</label>
                  <input type="date" min={TODAY_ISO} value={nextReviewDate} onChange={(e) => setNextReviewDate(e.target.value)} className="w-full px-2.5 py-1.5 border rounded-lg" />
                </div>
              </div>
            </div>
          </div>

          {/* Right 3 Cols: Order Summary, Billing Summary, Actions */}
          <div className="xl:col-span-3 space-y-4 text-xs">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <div className="font-bold text-sm text-slate-900 border-b pb-2">Order Summary</div>
              <div className="flex justify-between"><span>Patient:</span><strong>{pat?.fullName}</strong></div>
              <div className="flex justify-between"><span>Source:</span><strong>{orderSource === 'doctor_emr' ? 'Doctor Order' : 'Nurse Initiated'}</strong></div>
              <div className="flex justify-between"><span>Service:</span><strong>{srv?.name}</strong></div>
              <div className="flex justify-between"><span>Consent:</span><strong className="text-emerald-700">{consentAck ? 'Acknowledged' : 'Pending'}</strong></div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <div className="font-bold text-sm text-slate-900 border-b pb-2">Consumables Handover</div>
              <div className="flex justify-between"><span>Items Logged:</span><strong>{consumables.length} item(s)</strong></div>
              <div className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg">
                Zero pre-pricing at Nursing desk. Pharmacy / Billing calculates batch rates when pushed.
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
              <div className="font-bold text-sm text-slate-900 mb-1">Action Buttons</div>
              <button
                type="button"
                onClick={() => handleComplete('billing')}
                className="w-full py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" /> Complete &amp; Push to Billing
              </button>
              <button
                type="button"
                onClick={() => handleComplete('observation')}
                className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4" /> Complete &amp; Start Observation
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="w-full py-2 rounded-xl border border-slate-300 text-slate-700 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Procedure Note
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
              <div className="font-bold text-slate-800">Staff / Responsibility</div>
              <div>Performed By: <strong>{currentUser?.fullName}</strong></div>
              <div>Login ID: <strong>{currentUser?.employeeCode}</strong></div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
};
