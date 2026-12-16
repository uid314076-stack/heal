import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRightLeft,
  BellRing,
  CheckCircle2,
  Clock,
  CreditCard,
  MessageSquarePlus,
  PauseCircle,
  Printer,
  Settings,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { computeInvoiceTotals } from '../lib/billingUtils';
import { ROLE_HIERARCHY } from '../lib/rbac';
import { setHandoverContext } from '../lib/sessionDrafts';
import { DEFAULT_QUEUE_PREFS, TODAY_ISO } from '../data/seedData';
import { useScopedData } from '../lib/useScopedData';
import type { QueueLocation, TriageLevel } from '../types/clinic';

const LOCATION_LABELS: Record<QueueLocation, string> = {
  reception: 'Reception',
  nurse_station: 'Nurse Station',
  doctor_room: 'Doctor Room',
  laboratory: 'Laboratory',
  procedure: 'Procedure',
  observation: 'Observation',
  pharmacy: 'Pharmacy',
  billing: 'Billing',
  completed: 'Completed',
};

export const TokenQueuePage: React.FC = () => {
  const {
    db,
    currentUser,
    queuePrefs,
    updateQueuePrefs,
    performQueueAction,
    notify,
  } = useClinic();
  const navigate = useNavigate();

  const roleMeta = currentUser ? ROLE_HIERARCHY[currentUser.role] : ROLE_HIERARCHY.receptionist;
  const [deptTab, setDeptTab] = useState('all');
  const [doctorFilter, setDoctorFilter] = useState('all');
  const [adminStaffFilter, setAdminStaffFilter] = useState('all');
  const scoped = useScopedData(adminStaffFilter);
  const [selectedTokenId, setSelectedTokenId] = useState<string>('');
  const [rightTab, setRightTab] = useState<'journey' | 'payments' | 'details'>('journey');
  const [showSettings, setShowSettings] = useState(false);
  const [tick, setTick] = useState(0);

  // Action Modals
  const [actionModal, setActionModal] = useState<null | { type: 'transfer' | 'hold' | 'cancel' | 'no_show' | 'prioritize' | 'note' }>(null);
  const [modalReason, setModalReason] = useState('');
  const [modalTargetLoc, setModalTargetLoc] = useState<QueueLocation>('doctor_room');
  const [modalTriage, setModalTriage] = useState<TriageLevel>('urgent');

  // Re-render live timers every 30s
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const branchTokens = useMemo(() => {
    return scoped.tokens
      .filter((t) => t.queueDate === TODAY_ISO)
      .sort((a, b) => a.priorityRank - b.priorityRank);
  }, [scoped.tokens, tick]);

  const filteredTokens = useMemo(() => {
    return branchTokens.filter((t) => {
      const visit = db.visits.find((v) => v.id === t.visitId);
      if (!visit) return false;
      const matchDept = deptTab === 'all' || visit.departmentId === deptTab;
      const matchDoc = doctorFilter === 'all' || visit.doctorId === doctorFilter;
      return matchDept && matchDoc;
    });
  }, [branchTokens, db.visits, deptTab, doctorFilter]);

  const selectedToken = filteredTokens.find((t) => t.id === selectedTokenId) || filteredTokens[0];
  const selectedVisit = selectedToken ? db.visits.find((v) => v.id === selectedToken.visitId) : undefined;
  const selectedPatient = selectedVisit ? db.patients.find((p) => p.id === selectedVisit.patientId) : undefined;
  const selectedInvoice = selectedVisit ? db.invoices.find((i) => i.visitId === selectedVisit.id) : undefined;
  const selectedInvTotals = selectedInvoice ? computeInvoiceTotals(selectedInvoice) : null;

  const minsSince = (iso: string, endIso?: string) => {
    const end = endIso ? new Date(endIso).getTime() : Date.now();
    return Math.max(1, Math.round((end - new Date(iso).getTime()) / 60_000));
  };

  const stationMinutes = (token: typeof branchTokens[number], loc: QueueLocation) => {
    const ev = token.stageEvents.filter((e) => e.location === loc);
    if (ev.length === 0) return null;
    return ev.reduce((s, e) => s + minsSince(e.enteredAt, e.exitedAt), 0);
  };

  // KPI Counters
  const activeTokens = branchTokens.filter((t) => !['completed', 'cancelled', 'no_show'].includes(t.status));
  const waitingCount = activeTokens.filter((t) => t.status === 'waiting').length;
  const inConsultCount = activeTokens.filter((t) => t.currentLocation === 'doctor_room').length;
  const atNurseCount = activeTokens.filter((t) => t.currentLocation === 'nurse_station' || t.currentLocation === 'observation').length;
  const atLabCount = activeTokens.filter((t) => t.currentLocation === 'laboratory').length;
  const atProcCount = activeTokens.filter((t) => t.currentLocation === 'procedure').length;
  const atPharmCount = activeTokens.filter((t) => t.currentLocation === 'pharmacy').length;
  const atBillCount = activeTokens.filter((t) => t.currentLocation === 'billing').length;
  const delayedCount = activeTokens.filter((t) => minsSince(t.issuedAt) > 30).length;

  const showPayDots = roleMeta.canViewQueuePaymentDots && queuePrefs.showPerAreaCollection;
  const showPayCol = roleMeta.canViewQueuePaymentDots && queuePrefs.showPaymentColumn;

  const openBillingForVisit = (visitId?: string) => {
    if (visitId) setHandoverContext({ activeVisitId: visitId });
    navigate('/billing');
  };

  const openPatient360 = (patientId?: string) => {
    if (patientId) setHandoverContext({ selectedPatientId: patientId });
    navigate('/patients');
  };

  return (
    <AppShell
      title="Token & Queue Management v2.1"
      subtitle="Real-time outpatient queue control, end-to-end patient journey and live wait-time tracking"
    >
      <div className="space-y-4">
        {/* Top 9 KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 xl:grid-cols-9 gap-2.5 text-center sm:text-left">
          {[
            ['Total Active', activeTokens.length, 'bg-emerald-50 border-emerald-200 text-emerald-900'],
            ['Waiting', waitingCount, 'bg-blue-50 border-blue-200 text-blue-900'],
            ['In Consultation', inConsultCount, 'bg-teal-50 border-teal-200 text-teal-900'],
            ['At Nurse', atNurseCount, 'bg-purple-50 border-purple-200 text-purple-900'],
            ['At Lab', atLabCount, 'bg-sky-50 border-sky-200 text-sky-900'],
            ['At Procedure', atProcCount, 'bg-amber-50 border-amber-200 text-amber-900'],
            ['At Pharmacy', atPharmCount, 'bg-green-50 border-green-200 text-green-900'],
            ['Billing', atBillCount, 'bg-orange-50 border-orange-200 text-orange-900'],
            ['Delayed (>30m)', delayedCount, 'bg-rose-50 border-rose-200 text-rose-900'],
          ].map(([label, val, cls]) => (
            <div key={String(label)} className={`rounded-xl border p-2.5 ${cls}`}>
              <div className="text-[11px] font-semibold opacity-80 truncate">{label}</div>
              <div className="text-xl font-extrabold mt-0.5">{val}</div>
            </div>
          ))}
        </div>

        {/* Dept Tabs & Filters */}
        <div className="bg-white rounded-xl border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setDeptTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                deptTab === 'all' ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              All ({branchTokens.length})
            </button>
            {db.departments.map((d) => {
              const cnt = branchTokens.filter((t) => db.visits.find((v) => v.id === t.visitId)?.departmentId === d.id).length;
              return (
                <button
                  key={d.id}
                  onClick={() => setDeptTab(d.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    deptTab === d.id ? 'bg-emerald-700 text-white' : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {d.name.replace(' (MBBS)', '')} ({cnt})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs w-full sm:w-auto">
            {scoped.isSuperAdmin && (
              <select
                value={adminStaffFilter}
                onChange={(e) => setAdminStaffFilter(e.target.value)}
                className="max-w-full px-2.5 py-1.5 rounded-lg border border-[#D8C5AA] bg-[#FAF4EA] font-semibold text-[#5C3A1B]"
              >
                <option value="all">All Receptionists &amp; Nurses</option>
                {db.staff
                  .filter((s) => s.role === 'receptionist' || s.role === 'nurse')
                  .map((st) => (
                    <option key={st.id} value={st.id}>{st.fullName}</option>
                  ))}
              </select>
            )}
            <select
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-medium"
            >
              <option value="all">All Doctors</option>
              {db.staff.filter((s) => s.role === 'doctor').map((doc) => (
                <option key={doc.id} value={doc.id}>{doc.fullName}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Center Queue Table + Right Patient Journey Drawer */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-9 bg-white rounded-2xl border border-slate-200 overflow-visible shadow-xs">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <h2 className="font-bold text-sm text-slate-900">Live Queue – Outpatient</h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Real-time
                </span>
              </div>

              <div className="relative">
                <button
                  onClick={() => setShowSettings((v) => !v)}
                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
                  title="Display & Tracking Settings"
                >
                  <Settings className="w-4 h-4" />
                </button>
                {showSettings && (
                  <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-2xl border border-slate-200 p-3.5 z-40 text-xs space-y-3">
                    <div className="flex justify-between items-center font-bold text-slate-900 border-b pb-2">
                      <span>Display &amp; Tracking Settings</span>
                      <button onClick={() => setShowSettings(false)}><X className="w-3.5 h-3.5" /></button>
                    </div>
                    <div className="space-y-1.5">
                      <div className="font-semibold text-slate-500 uppercase text-[10px]">Columns</div>
                      {(
                        [
                          ['visitType', 'Visit Type'],
                          ['location', 'Current Location'],
                          ['waitTime', 'Wait Time'],
                          ['timeBreakdown', 'Station Time Breakdown'],
                          ['totalTime', 'Total Time'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <label key={k} className="flex items-center justify-between cursor-pointer">
                          <span>{lbl}</span>
                          <input
                            type="checkbox"
                            checked={queuePrefs.visibleColumns[k]}
                            onChange={(e) =>
                              updateQueuePrefs({
                                ...queuePrefs,
                                visibleColumns: { ...queuePrefs.visibleColumns, [k]: e.target.checked },
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <div className="space-y-1.5 border-t pt-2">
                      <div className="font-semibold text-slate-500 uppercase text-[10px]">Payment Tracking</div>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span>Show Payment Column</span>
                        <input
                          type="checkbox"
                          checked={queuePrefs.showPaymentColumn}
                          onChange={(e) => updateQueuePrefs({ ...queuePrefs, showPaymentColumn: e.target.checked })}
                        />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span>Show Per-Area Dots</span>
                        <input
                          type="checkbox"
                          checked={queuePrefs.showPerAreaCollection}
                          onChange={(e) => updateQueuePrefs({ ...queuePrefs, showPerAreaCollection: e.target.checked })}
                        />
                      </label>
                    </div>
                    <div className="flex justify-between pt-2 border-t">
                      <button
                        onClick={() => updateQueuePrefs(DEFAULT_QUEUE_PREFS)}
                        className="text-slate-500 hover:text-slate-800 font-semibold"
                      >
                        Reset to Default
                      </button>
                      <button
                        onClick={() => setShowSettings(false)}
                        className="px-3 py-1 rounded bg-emerald-600 text-white font-bold"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Token</th>
                    <th className="px-3 py-2">Patient (Age/Sex)</th>
                    <th className="px-3 py-2">Dept / Doctor</th>
                    {queuePrefs.visibleColumns.visitType && <th className="px-3 py-2">Visit</th>}
                    {queuePrefs.visibleColumns.location && <th className="px-3 py-2">Location</th>}
                    {queuePrefs.visibleColumns.waitTime && <th className="px-3 py-2">Wait</th>}
                    {queuePrefs.visibleColumns.timeBreakdown && (
                      <th className="px-3 py-2 text-center">Nurse | Doc | Lab | Proc | Pharm</th>
                    )}
                    {queuePrefs.visibleColumns.totalTime && <th className="px-3 py-2">Total</th>}
                    {showPayDots && <th className="px-3 py-2">Area Pay</th>}
                    {showPayCol && <th className="px-3 py-2">Payment</th>}
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Next Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTokens.map((tok) => {
                    const visit = db.visits.find((v) => v.id === tok.visitId);
                    const pat = visit ? db.patients.find((p) => p.id === visit.patientId) : undefined;
                    const doc = visit ? db.staff.find((s) => s.id === visit.doctorId) : undefined;
                    const dept = visit ? db.departments.find((d) => d.id === visit.departmentId) : undefined;
                    const inv = visit ? db.invoices.find((i) => i.visitId === visit.id) : undefined;
                    const invTotals = inv ? computeInvoiceTotals(inv) : null;
                    const isSel = selectedToken?.id === tok.id;
                    const currentEvent = tok.stageEvents[tok.stageEvents.length - 1];
                    const waitMins = currentEvent ? minsSince(currentEvent.enteredAt, currentEvent.exitedAt) : 1;
                    const totalMins = minsSince(tok.issuedAt, visit?.completedAt);

                    return (
                      <tr
                        key={tok.id}
                        onClick={() => setSelectedTokenId(tok.id)}
                        className={`cursor-pointer transition-colors ${isSel ? 'bg-blue-50/80' : 'hover:bg-slate-50'}`}
                      >
                        <td className="px-3 py-2 font-extrabold text-slate-900">
                          <div>{tok.tokenNumber}</div>
                          {visit && visit.triage !== 'routine' && (
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded uppercase font-bold ${
                                visit.triage === 'emergency'
                                  ? 'bg-rose-600 text-white'
                                  : visit.triage === 'urgent'
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-purple-600 text-white'
                              }`}
                            >
                              {visit.triage}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-bold text-slate-900">{pat?.fullName}</div>
                          <div className="text-[11px] text-slate-500">
                            {pat?.ageValue} Y • {pat?.sex[0]}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-800">{dept?.name.replace(' (MBBS)', '')}</div>
                          <div className="text-[11px] text-slate-500">{doc?.fullName}</div>
                        </td>
                        {queuePrefs.visibleColumns.visitType && (
                          <td className="px-3 py-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${visit?.visitType === 'New Visit' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}`}>
                              {visit?.visitType === 'New Visit' ? 'New' : visit?.visitType}
                            </span>
                          </td>
                        )}
                        {queuePrefs.visibleColumns.location && (
                          <td className="px-3 py-2 font-semibold text-slate-700">
                            {LOCATION_LABELS[tok.currentLocation]}
                          </td>
                        )}
                        {queuePrefs.visibleColumns.waitTime && (
                          <td className="px-3 py-2 text-slate-600">{waitMins} min</td>
                        )}
                        {queuePrefs.visibleColumns.timeBreakdown && (
                          <td className="px-3 py-2 text-center font-mono text-[11px] text-slate-600">
                            {[
                              stationMinutes(tok, 'nurse_station'),
                              stationMinutes(tok, 'doctor_room'),
                              stationMinutes(tok, 'laboratory'),
                              stationMinutes(tok, 'procedure'),
                              stationMinutes(tok, 'pharmacy'),
                            ]
                              .map((m) => (m !== null ? `${m}m` : '–'))
                              .join(' | ')}
                          </td>
                        )}
                        {queuePrefs.visibleColumns.totalTime && (
                          <td className={`px-3 py-2 font-bold ${totalMins > 30 ? 'text-rose-600' : 'text-slate-800'}`}>
                            {totalMins} min
                          </td>
                        )}
                        {showPayDots && (
                          <td className="px-3 py-2">
                            <div className="flex items-center gap-1">
                              {(['doctor', 'laboratory', 'procedure', 'pharmacy'] as const).map((deptKey) => {
                                const hasItem = inv?.items.some((i) => i.billingDept === deptKey && !i.isCancelled);
                                if (!hasItem) return <span key={deptKey} className="w-2.5 h-2.5 rounded-full bg-slate-200 inline-block" title={`${deptKey}: N/A`} />;
                                const color =
                                  invTotals?.balanceDue === 0
                                    ? 'bg-emerald-500'
                                    : (invTotals?.paid || 0) > 0
                                    ? 'bg-amber-400'
                                    : 'bg-rose-500';
                                return <span key={deptKey} className={`w-2.5 h-2.5 rounded-full ${color} inline-block`} title={deptKey} />;
                              })}
                            </div>
                          </td>
                        )}
                        {showPayCol && (
                          <td className="px-3 py-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                invTotals?.balanceDue === 0
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : (invTotals?.paid || 0) > 0
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {invTotals?.balanceDue === 0 ? 'Collected' : (invTotals?.paid || 0) > 0 ? 'Partial' : 'Pending'}
                            </span>
                          </td>
                        )}
                        <td className="px-3 py-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                              tok.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-800'
                                : tok.status === 'on_hold'
                                ? 'bg-amber-100 text-amber-800'
                                : tok.status === 'cancelled' || tok.status === 'no_show'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {tok.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                          {tok.currentLocation === 'billing' ? (
                            <button
                              onClick={() => openBillingForVisit(visit?.id)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold text-[11px]"
                            >
                              Collect
                            </button>
                          ) : tok.currentLocation === 'procedure' ? (
                            <button
                              onClick={() => navigate('/nursing/procedures')}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px]"
                            >
                              Track Proc
                            </button>
                          ) : tok.currentLocation === 'nurse_station' ? (
                            <button
                              onClick={() => navigate('/nursing/vitals')}
                              className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold text-[11px]"
                            >
                              Open Vitals
                            </button>
                          ) : (
                            <button
                              onClick={() => openPatient360(pat?.id)}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px]"
                            >
                              View
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right 3 Cols: Patient Journey Panel */}
          <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 h-fit">
            {selectedToken && selectedPatient && selectedVisit ? (
              <>
                <div className="flex items-center justify-between border-b pb-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Patient Journey – Token: <span className="text-emerald-700">{selectedToken.tokenNumber}</span>
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5">{selectedPatient.fullName}</div>
                    <div className="text-[11px] text-slate-500">
                      {selectedPatient.ageValue} Y • {selectedPatient.sex[0]} | {selectedVisit.opCode}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-bold">
                  {(['journey', 'payments', 'details'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setRightTab(t)}
                      className={`py-1.5 rounded-md capitalize cursor-pointer ${
                        rightTab === t ? 'bg-emerald-700 text-white' : 'text-slate-600'
                      }`}
                    >
                      {t === 'journey' ? 'Journey & Time' : t}
                    </button>
                  ))}
                </div>

                {rightTab === 'journey' && (
                  <div className="space-y-3">
                    <div className="space-y-2 text-xs">
                      {selectedToken.stageEvents.map((ev, i) => (
                        <div key={`${ev.location}-${i}`} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100">
                          <div>
                            <div className="font-bold text-slate-800">{LOCATION_LABELS[ev.location]}</div>
                            <div className="text-[10px] text-slate-500">
                              {new Date(ev.enteredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              {ev.exitedAt
                                ? ` – ${new Date(ev.exitedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                : ' (In Progress)'}
                            </div>
                          </div>
                          <span className="font-bold text-emerald-700">{minsSince(ev.enteredAt, ev.exitedAt)} min</span>
                        </div>
                      ))}
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-800">Total Time in Clinic</span>
                      <span className="text-base font-extrabold text-emerald-900">
                        {minsSince(selectedToken.issuedAt, selectedVisit.completedAt)} min
                      </span>
                    </div>
                  </div>
                )}

                {rightTab === 'payments' && selectedInvTotals && (
                  <div className="space-y-3 text-xs">
                    {!roleMeta.canViewBilling ? (
                      <div className="p-3 rounded-xl bg-slate-50 text-slate-500">
                        Billing details are restricted to Reception / Billing roles.
                      </div>
                    ) : (
                      <>
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                          <div className="flex justify-between"><span>Total Charges:</span><strong>₹ {selectedInvTotals.netPayable.toFixed(2)}</strong></div>
                          <div className="flex justify-between text-emerald-700"><span>Received:</span><strong>₹ {selectedInvTotals.paid.toFixed(2)}</strong></div>
                          <div className="flex justify-between text-rose-700"><span>Balance Due:</span><strong>₹ {selectedInvTotals.balanceDue.toFixed(2)}</strong></div>
                        </div>
                        <button
                          onClick={() => openBillingForVisit(selectedVisit.id)}
                          className="w-full py-2 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          Collect Payment / Open Bill
                        </button>
                      </>
                    )}
                  </div>
                )}

                {rightTab === 'details' && (
                  <div className="space-y-2 text-xs">
                    <div><strong>Reason:</strong> {selectedVisit.reasonForVisit}</div>
                    <div><strong>Allergies:</strong> {selectedPatient.noKnownAllergies ? 'None' : selectedPatient.allergies.join(', ')}</div>
                    <div><strong>Notes:</strong> {selectedToken.notes.join(' • ') || 'None'}</div>
                    <button
                      onClick={() => openPatient360(selectedPatient.id)}
                      className="w-full py-2 rounded-lg bg-blue-600 text-white font-bold mt-2 cursor-pointer"
                    >
                      Open Patient 360°
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="text-xs text-slate-400 text-center py-6">Select a queue row to inspect journey.</div>
            )}
          </div>
        </div>

        {/* Quick Actions Bar */}
        {selectedToken && (
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5">
            <div className="text-xs font-bold text-slate-800 mb-2.5">
              Quick Actions <span className="text-emerald-700">(Selected: {selectedToken.tokenNumber} – {selectedPatient?.fullName})</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 xl:grid-cols-10 gap-2 text-[11px]">
              <button onClick={() => performQueueAction(selectedToken.id, 'call_next')} className="p-2 rounded-xl bg-emerald-700 text-white font-bold flex flex-col items-center gap-1 cursor-pointer">
                <BellRing className="w-4 h-4" /> Call Next
              </button>
              <button onClick={() => performQueueAction(selectedToken.id, 'mark_arrived')} className="p-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 font-semibold flex flex-col items-center gap-1 cursor-pointer">
                <CheckCircle2 className="w-4 h-4" /> Mark Arrived
              </button>
              <button onClick={() => setActionModal({ type: 'transfer' })} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold flex flex-col items-center gap-1 cursor-pointer">
                <ArrowRightLeft className="w-4 h-4 text-blue-600" /> Transfer
              </button>
              <button onClick={() => setActionModal({ type: 'hold' })} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold flex flex-col items-center gap-1 cursor-pointer">
                <PauseCircle className="w-4 h-4 text-amber-600" /> {selectedToken.status === 'on_hold' ? 'Resume' : 'Hold'}
              </button>
              <button onClick={() => setActionModal({ type: 'no_show' })} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold flex flex-col items-center gap-1 cursor-pointer">
                <Clock className="w-4 h-4 text-slate-600" /> No-show
              </button>
              <button onClick={() => setActionModal({ type: 'cancel' })} className="p-2 rounded-xl border border-rose-200 bg-rose-50/50 text-rose-700 font-semibold flex flex-col items-center gap-1 cursor-pointer">
                <XCircle className="w-4 h-4" /> Cancel
              </button>
              <button onClick={() => setActionModal({ type: 'prioritize' })} className="p-2 rounded-xl border border-amber-200 bg-amber-50/50 text-amber-800 font-semibold flex flex-col items-center gap-1 cursor-pointer">
                <Star className="w-4 h-4" /> Prioritize
              </button>
              {roleMeta.canViewBilling && (
                <button onClick={() => openBillingForVisit(selectedVisit?.id)} className="p-2 rounded-xl border border-emerald-200 bg-emerald-50/60 text-emerald-800 font-semibold flex flex-col items-center gap-1 cursor-pointer">
                  <CreditCard className="w-4 h-4" /> Update Pay
                </button>
              )}
              <button onClick={() => setActionModal({ type: 'note' })} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold flex flex-col items-center gap-1 cursor-pointer">
                <MessageSquarePlus className="w-4 h-4 text-indigo-600" /> Add Note
              </button>
              <button onClick={() => notify(`Token slip ${selectedToken.tokenNumber} sent to thermal printer.`)} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-semibold flex flex-col items-center gap-1 cursor-pointer">
                <Printer className="w-4 h-4 text-slate-700" /> Print Token
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Queue Action Modal */}
      {actionModal && selectedToken && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex justify-between items-center border-b pb-2">
              <h3 className="font-bold text-sm capitalize">{actionModal.type.replace('_', ' ')} — Token {selectedToken.tokenNumber}</h3>
              <button onClick={() => setActionModal(null)}><X className="w-4 h-4" /></button>
            </div>

            {actionModal.type === 'transfer' && (
              <div>
                <label className="block font-semibold mb-1">Target Location</label>
                <select value={modalTargetLoc} onChange={(e) => setModalTargetLoc(e.target.value as QueueLocation)} className="w-full px-3 py-2 border rounded-lg bg-white">
                  {Object.entries(LOCATION_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
              </div>
            )}

            {actionModal.type === 'prioritize' && (
              <div>
                <label className="block font-semibold mb-1">Priority Level</label>
                <select value={modalTriage} onChange={(e) => setModalTriage(e.target.value as TriageLevel)} className="w-full px-3 py-2 border rounded-lg bg-white">
                  <option value="emergency">Emergency (Red)</option>
                  <option value="urgent">Urgent (Yellow)</option>
                  <option value="vip">VIP (Priority)</option>
                  <option value="routine">Routine (Normal)</option>
                </select>
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">Reason / Note</label>
              <input
                value={modalReason}
                onChange={(e) => setModalReason(e.target.value)}
                placeholder="Enter reason or remark..."
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  if (actionModal.type === 'transfer') performQueueAction(selectedToken.id, 'transfer', { targetLocation: modalTargetLoc, reason: modalReason });
                  if (actionModal.type === 'hold') performQueueAction(selectedToken.id, 'hold_resume', { reason: modalReason });
                  if (actionModal.type === 'cancel') performQueueAction(selectedToken.id, 'cancel', { reason: modalReason });
                  if (actionModal.type === 'no_show') performQueueAction(selectedToken.id, 'no_show', { reason: modalReason });
                  if (actionModal.type === 'prioritize') performQueueAction(selectedToken.id, 'prioritize', { triage: modalTriage, reason: modalReason });
                  if (actionModal.type === 'note') performQueueAction(selectedToken.id, 'add_note', { note: modalReason });
                  setModalReason('');
                  setActionModal(null);
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white font-bold"
              >
                Confirm
              </button>
              <button onClick={() => setActionModal(null)} className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold">Close</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
