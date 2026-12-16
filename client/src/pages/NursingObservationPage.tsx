import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BedDouble, CheckCircle2, Clock, Plus, Printer, ShieldAlert } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { NursingSubNav } from './NursingVitalsPage';
import { useClinic } from '../context/clinicContextCore';
import { setHandoverContext } from '../lib/sessionDrafts';
import { useScopedData } from '../lib/useScopedData';

export const NursingObservationPage: React.FC = () => {
  const {
    db,
    currentUser,
    nursingPrefs,
    startObservation,
    addObservationVitals,
    reportObservationAdverse,
    completeObservation,
    notify,
  } = useClinic();
  const scoped = useScopedData();
  const navigate = useNavigate();

  const branchObs = scoped.observations;

  const [selectedObsId, setSelectedObsId] = useState(branchObs[0]?.id || '');
  const obs = branchObs.find((o) => o.id === selectedObsId) || branchObs[0];
  const pat = obs ? db.patients.find((p) => p.id === obs.patientId) : undefined;
  const doc = obs?.referredByDoctorId ? db.staff.find((s) => s.id === obs.referredByDoctorId) : undefined;

  // Repeat Observation inputs
  const [repBp, setRepBp] = useState('124 / 80');
  const [repPulse, setRepPulse] = useState('76');
  const [repSpo2, setRepSpo2] = useState('98');
  const [repTemp, setRepTemp] = useState('37.0');
  const [repResp, setRepResp] = useState('18');
  const [repPain, setRepPain] = useState('2');
  const [repRemarks, setRepRemarks] = useState('Stable, no adverse reaction');

  // Adverse & Completion inputs
  const [adverseInput, setAdverseInput] = useState('');
  const [finalCondition, setFinalCondition] = useState('Stable');
  const [disposition, setDisposition] = useState('Discharged from Observation');

  const waitingCount = branchObs.filter((o) => o.status === 'waiting').length;
  const inObsCount = branchObs.filter((o) => o.status === 'in_observation').length;
  const reviewDueCount = branchObs.filter(
    (o) => o.status === 'in_observation' && o.nextReviewAt && new Date(o.nextReviewAt).getTime() <= Date.now()
  ).length;
  const completedCount = branchObs.filter((o) => o.status === 'completed').length;

  const tempDisplay = (tempC: number) =>
    nursingPrefs.tempUnit === 'F' ? `${((tempC * 9) / 5 + 32).toFixed(1)} °F` : `${tempC.toFixed(1)} °C`;

  const dischargeBlocked = obs?.adverseReaction && obs.doctorReviewStatus === 'Pending Doctor Review';

  return (
    <AppShell
      title="Nursing Station – Observation"
      subtitle="Patient Monitoring | Post-Procedure Care | Medication Observation | Short Stay Care"
    >
      <div className="space-y-4">
        <NursingSubNav active="observation" />

        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-amber-800">Waiting</div>
            <div className="text-2xl font-extrabold text-amber-950">{waitingCount}</div>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-emerald-800">In Observation</div>
            <div className="text-2xl font-extrabold text-emerald-950">{inObsCount}</div>
          </div>
          <div className="bg-orange-50 border border-orange-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-orange-800">Review Due</div>
            <div className="text-2xl font-extrabold text-orange-950">{reviewDueCount}</div>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-blue-800">Completed Today</div>
            <div className="text-2xl font-extrabold text-blue-950">{completedCount}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left 3 Cols: Active Observation Bed Queue (Addresses Figma validation gap!) */}
          <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5 h-fit">
            <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <BedDouble className="w-4 h-4 text-emerald-600" /> Observation Bays ({branchObs.length})
            </div>
            {branchObs.map((o) => {
              const p = db.patients.find((x) => x.id === o.patientId);
              const isDue = o.status === 'in_observation' && o.nextReviewAt && new Date(o.nextReviewAt).getTime() <= Date.now();
              const active = obs?.id === o.id;
              return (
                <button
                  key={o.id}
                  onClick={() => setSelectedObsId(o.id)}
                  className={`w-full text-left p-2.5 rounded-xl border cursor-pointer ${
                    active ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs text-slate-900">{o.bayNo} • {p?.fullName}</span>
                    {isDue && <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-bold">Review Due</span>}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{o.medicationOrProcedure} • {o.expectedDurationMin}m</div>
                  <div className="text-[10px] font-semibold mt-1 capitalize text-emerald-700">{o.status.replace('_', ' ')}</div>
                </button>
              );
            })}
          </div>

          {/* Center 6 Cols: 8-Step Observation Monitoring Form */}
          {obs && pat ? (
            <div className="xl:col-span-6 space-y-4 text-xs">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900">{pat.fullName} ({obs.bayNo})</h2>
                    <div className="text-slate-500">{pat.pid} • {pat.ageValue} Y • {pat.sex} • Referred by {doc?.fullName || 'Doctor'}</div>
                  </div>
                  <div className="flex gap-1.5">
                    {obs.status === 'waiting' && (
                      <button
                        onClick={() => startObservation(obs.id, obs.bayNo)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        Start Observation Timer
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setHandoverContext({ selectedPatientId: pat.id });
                        navigate('/patients');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold cursor-pointer"
                    >
                      Patient History
                    </button>
                  </div>
                </div>

                {/* Doctor Instruction */}
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-950">
                  <div className="font-bold mb-0.5">Order / Instruction ({obs.sourceAuth}):</div>
                  <div>{obs.doctorInstruction}</div>
                </div>

                {/* Timer Strip */}
                <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 p-2.5 rounded-xl border">
                  <div>
                    <div className="text-slate-500">Expected</div>
                    <div className="font-bold">{obs.expectedDurationMin} min</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Started</div>
                    <div className="font-bold">
                      {obs.startedAt ? new Date(obs.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not Started'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Next Review</div>
                    <div className="font-bold text-amber-700">
                      {obs.nextReviewAt ? new Date(obs.nextReviewAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                    </div>
                  </div>
                </div>

                {/* Initial & Repeat Observation Monitoring */}
                <div className="space-y-2">
                  <div className="font-bold text-sm text-slate-900">6. Nursing Observation &amp; Monitoring</div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-center">
                    <div><div className="text-[10px] text-slate-500">BP</div><strong>{obs.initialVitals.bp}</strong></div>
                    <div><div className="text-[10px] text-slate-500">Pulse</div><strong>{obs.initialVitals.pulse}</strong></div>
                    <div><div className="text-[10px] text-slate-500">Temp</div><strong>{tempDisplay(obs.initialVitals.tempC)}</strong></div>
                    <div><div className="text-[10px] text-slate-500">SpO2</div><strong>{obs.initialVitals.spo2}%</strong></div>
                    <div><div className="text-[10px] text-slate-500">RR</div><strong>{obs.initialVitals.respRate}</strong></div>
                    <div><div className="text-[10px] text-slate-500">Pain</div><strong>{obs.initialVitals.painScore}/10</strong></div>
                  </div>

                  {obs.repeatObservations.length > 0 && (
                    <table className="w-full text-left border rounded-lg overflow-hidden">
                      <thead className="bg-slate-50 text-[10px] text-slate-500">
                        <tr>
                          <th className="p-1.5">Time</th>
                          <th className="p-1.5">BP</th>
                          <th className="p-1.5">Pulse</th>
                          <th className="p-1.5">SpO2</th>
                          <th className="p-1.5">RR / Pain</th>
                          <th className="p-1.5">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {obs.repeatObservations.map((r) => (
                          <tr key={r.id}>
                            <td className="p-1.5 font-mono">{r.time}</td>
                            <td className="p-1.5 font-bold">{r.bp}</td>
                            <td className="p-1.5">{r.pulse}</td>
                            <td className="p-1.5">{r.spo2}%</td>
                            <td className="p-1.5">{r.respRate || '—'} / {r.painScore ?? '—'}</td>
                            <td className="p-1.5">{r.remarks}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {obs.status !== 'completed' && (
                    <div className="p-2.5 rounded-xl border border-blue-200 bg-blue-50/40 space-y-2">
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                        <input value={repBp} onChange={(e) => setRepBp(e.target.value)} placeholder="BP" className="px-2 py-1 border rounded bg-white" />
                        <input value={repPulse} onChange={(e) => setRepPulse(e.target.value)} placeholder="Pulse" className="px-2 py-1 border rounded bg-white" />
                        <input value={repSpo2} onChange={(e) => setRepSpo2(e.target.value)} placeholder="SpO2" className="px-2 py-1 border rounded bg-white" />
                        <input value={repTemp} onChange={(e) => setRepTemp(e.target.value)} placeholder="Temp °C" className="px-2 py-1 border rounded bg-white" />
                        <input value={repResp} onChange={(e) => setRepResp(e.target.value)} placeholder="RR" className="px-2 py-1 border rounded bg-white" />
                        <input value={repPain} onChange={(e) => setRepPain(e.target.value)} placeholder="Pain" className="px-2 py-1 border rounded bg-white" />
                      </div>
                      <div className="flex gap-2">
                        <input value={repRemarks} onChange={(e) => setRepRemarks(e.target.value)} placeholder="Remarks..." className="flex-1 px-2.5 py-1 border rounded bg-white" />
                        <button
                          type="button"
                          onClick={() =>
                            addObservationVitals(obs.id, {
                              bp: repBp,
                              pulse: Number(repPulse) || 76,
                              spo2: Number(repSpo2) || 98,
                              tempC: Number(repTemp) || 37,
                              respRate: Number(repResp) || 18,
                              painScore: Number(repPain) || 0,
                              remarks: repRemarks,
                            })
                          }
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Observation
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 7. Adverse Event + 8. Completion Guardrail */}
                <div className="pt-2 border-t space-y-3">
                  <div className="font-bold text-sm text-slate-900">7. Adverse Event &amp; 8. Completion Handover</div>
                  {obs.adverseReaction && (
                    <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 font-semibold flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-rose-600" />
                      <span>
                        Adverse Event: {obs.adverseDetails} • Doctor Review: <strong>{obs.doctorReviewStatus}</strong>
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold mb-1">Final Condition *</label>
                      <select value={finalCondition} onChange={(e) => setFinalCondition(e.target.value)} className="w-full px-2.5 py-1.5 border rounded-lg bg-white">
                        <option>Stable</option><option>Improved</option><option>Unchanged</option><option>Worsened / Critical</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Disposition *</label>
                      <select value={disposition} onChange={(e) => setDisposition(e.target.value)} className="w-full px-2.5 py-1.5 border rounded-lg bg-white">
                        <option>Discharged from Observation</option>
                        <option>Sent Back to Doctor</option>
                        <option>Extended Observation</option>
                        <option>Referred to Higher Center / ER</option>
                      </select>
                    </div>
                  </div>

                  {obs.status !== 'completed' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!!dischargeBlocked}
                        onClick={() => completeObservation(obs.id, { finalCondition, disposition })}
                        className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {dischargeBlocked ? 'Blocked: Awaiting Doctor Review' : 'Complete & Push to Billing'}
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3 py-2.5 rounded-xl border border-slate-300 font-semibold flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="xl:col-span-6 bg-white rounded-2xl border p-8 text-center text-slate-400">No active observation patients.</div>
          )}

          {/* Right 3 Cols: Clinical Alerts & Escalation Quick Actions */}
          {obs && (
            <div className="xl:col-span-3 space-y-4 text-xs">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-sm text-slate-900 border-b pb-2">Clinical Alerts</div>
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-900 font-semibold">
                  Known Allergy: {pat?.noKnownAllergies ? 'Not Reported' : pat?.allergies.join(', ')}
                </div>
                <div className="p-2 rounded-lg bg-amber-50 text-amber-900">
                  <Clock className="w-3.5 h-3.5 inline mr-1" />
                  Doctor Review: <strong>{obs.doctorReviewStatus}</strong>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                <div className="font-bold text-sm text-slate-900 border-b pb-2">Escalation Quick Actions</div>
                <input
                  value={adverseInput}
                  onChange={(e) => setAdverseInput(e.target.value)}
                  placeholder="Describe adverse reaction (if any)..."
                  className="w-full px-2.5 py-1.5 border rounded-lg"
                />
                <button
                  onClick={() => {
                    reportObservationAdverse(obs.id, adverseInput || 'Dizziness / BP drop observed during monitoring');
                    setAdverseInput('');
                  }}
                  className="w-full py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Record Adverse &amp; Notify Doctor
                </button>
                <button
                  onClick={() => notify(`Doctor notification sent for ${pat?.fullName} (${obs.bayNo}).`)}
                  className="w-full py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold cursor-pointer"
                >
                  Request Doctor Review
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
                <div className="font-bold text-slate-800">Staff / Responsibility</div>
                <div>Recorded By: <strong>{currentUser?.fullName}</strong></div>
                <div>Login ID: <strong>{currentUser?.employeeCode}</strong></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
};
