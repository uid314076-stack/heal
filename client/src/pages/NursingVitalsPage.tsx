import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, AlertTriangle, ArrowRight, BellRing, CheckCircle2, ClipboardCheck, Droplets, Printer, RotateCcw, Settings, Syringe, X } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { useScopedData } from '../lib/useScopedData';
import type { TriageLevel } from '../types/clinic';

export const NursingSubNav: React.FC<{
  active: 'vitals' | 'med-admin' | 'advice' | 'procedures' | 'observation';
  extra?: React.ReactNode;
}> = ({ active, extra }) => {
  const navigate = useNavigate();
  const scoped = useScopedData();
  const pendingMedCount = (scoped.nursingMedOrders || []).filter((o) => o.status === 'pending').length;
  const unreadAdviceCount = (scoped.nursingAdvice || []).filter((n) => !n.acknowledgedAt).length;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap gap-1.5 text-xs font-bold">
        <button
          onClick={() => navigate('/nursing/vitals')}
          className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
            active === 'vitals' ? 'bg-emerald-700 text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Activity className="w-4 h-4" /> Vitals &amp; Triage
        </button>
        <button
          onClick={() => navigate('/nursing/med-admin')}
          className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
            active === 'med-admin' ? 'bg-emerald-700 text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Droplets className="w-4 h-4" /> Medication Admin
          {pendingMedCount > 0 && (
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active === 'med-admin' ? 'bg-white text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
              {pendingMedCount}
            </span>
          )}
        </button>
        <button
          onClick={() => navigate('/nursing/advice')}
          className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
            active === 'advice' ? 'bg-emerald-700 text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <BellRing className="w-4 h-4" /> Treatment &amp; Advice
          {unreadAdviceCount > 0 && (
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active === 'advice' ? 'bg-white text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
              {unreadAdviceCount}
            </span>
          )}
        </button>
        <button
          onClick={() => navigate('/nursing/procedures')}
          className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
            active === 'procedures' ? 'bg-emerald-700 text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Syringe className="w-4 h-4" /> Procedure &amp; Dressing
        </button>
        <button
          onClick={() => navigate('/nursing/observation')}
          className={`px-3.5 py-2 rounded-lg flex items-center gap-1.5 cursor-pointer ${
            active === 'observation' ? 'bg-emerald-700 text-white shadow-xs' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" /> Observation
        </button>
      </div>
      {extra}
    </div>
  );
};

export const NursingVitalsPage: React.FC = () => {
  const { db, currentUser, nursingPrefs, updateNursingPrefs, saveVitals, notify } = useClinic();
  const scoped = useScopedData();

  const [queueFilter, setQueueFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [centerTab, setCenterTab] = useState<'vitals' | 'previous' | 'notes'>('vitals');

  const nursingQueue = useMemo(() => {
    return scoped.vitals
      .filter((v) => (queueFilter === 'all' ? true : v.status === queueFilter))
      .filter((v) => {
        if (!search.trim()) return true;
        const pat = db.patients.find((p) => p.id === v.patientId);
        const tok = db.tokens.find((t) => t.visitId === v.visitId);
        const q = search.toLowerCase();
        return pat?.fullName.toLowerCase().includes(q) || tok?.tokenNumber.toLowerCase().includes(q) || pat?.pid.toLowerCase().includes(q);
      });
  }, [scoped.vitals, db.patients, db.tokens, queueFilter, search]);

  const [selectedVisitId, setSelectedVisitId] = useState(() => {
    const pending = scoped.vitals.find((v) => v.status === 'pending');
    return pending?.visitId || scoped.vitals[0]?.visitId || '';
  });

  const activeRecord = scoped.vitals.find((v) => v.visitId === selectedVisitId) || nursingQueue[0];
  const visit = activeRecord ? db.visits.find((v) => v.id === activeRecord.visitId) : undefined;
  const patient = activeRecord ? db.patients.find((p) => p.id === activeRecord.patientId) : undefined;
  const token = activeRecord ? db.tokens.find((t) => t.visitId === activeRecord.visitId) : undefined;

  // Form States
  const [bpSys, setBpSys] = useState('128');
  const [bpDia, setBpDia] = useState('80');
  const [pulse, setPulse] = useState('78');
  const [tempDisplay, setTempDisplay] = useState('98.6');
  const [spo2, setSpo2] = useState('98');
  const [onO2, setOnO2] = useState(false);
  const [respRate, setRespRate] = useState('18');
  const [weight, setWeight] = useState('68');
  const [height, setHeight] = useState('168');
  const [sugarType, setSugarType] = useState<'RBS' | 'FBS' | 'PPBS' | 'GRBS'>('RBS');
  const [sugarVal, setSugarVal] = useState('112');
  const [pain, setPain] = useState('2');
  const [gcsE, setGcsE] = useState('4');
  const [gcsV, setGcsV] = useState('5');
  const [gcsM, setGcsM] = useState('6');
  const [fallRisk, setFallRisk] = useState<'Low' | 'Moderate' | 'High'>('Low');
  const [triage, setTriage] = useState<TriageLevel>('routine');
  const [remarks, setRemarks] = useState('');

  const loadRecordIntoForm = (rec: typeof activeRecord) => {
    if (!rec) return;
    setBpSys(rec.bpSystolic ? String(rec.bpSystolic) : '');
    setBpDia(rec.bpDiastolic ? String(rec.bpDiastolic) : '');
    setPulse(rec.pulseBpm ? String(rec.pulseBpm) : '');
    if (rec.tempC) {
      setTempDisplay(
        nursingPrefs.tempUnit === 'F' ? ((rec.tempC * 9) / 5 + 32).toFixed(1) : rec.tempC.toFixed(1)
      );
    } else {
      setTempDisplay('');
    }
    setSpo2(rec.spo2Pct ? String(rec.spo2Pct) : '');
    setOnO2(rec.spo2OnOxygen);
    setRespRate(rec.respRate ? String(rec.respRate) : '');
    setWeight(rec.weightKg ? String(rec.weightKg) : '');
    setHeight(rec.heightCm ? String(rec.heightCm) : '');
    setSugarType(rec.bloodSugarType || 'RBS');
    setSugarVal(rec.bloodSugarMgdl ? String(rec.bloodSugarMgdl) : '');
    setPain(rec.painScore !== undefined ? String(rec.painScore) : '0');
    setFallRisk(rec.fallRisk || 'Low');
    setTriage(rec.triage);
    setRemarks(rec.remarks || '');
  };

  const bmiCalc = useMemo(() => {
    const w = parseFloat(weight);
    const h = parseFloat(height);
    if (!w || !h || h <= 0) return '—';
    return (w / Math.pow(h / 100, 2)).toFixed(1);
  }, [weight, height]);

  const criticalWarning =
    (Number(spo2) > 0 && Number(spo2) < 92) || Number(bpSys) >= 180 || Number(bpDia) >= 120;

  const handleSave = (moveToDoctor: boolean) => {
    if (!activeRecord) return;
    if (criticalWarning && triage === 'routine') {
      notify('Warning: Critical vitals detected (SpO2 < 92% or BP >= 180/120). Consider Urgent/Emergency Triage!');
    }
    const rawTemp = parseFloat(tempDisplay);
    const tempC = !isNaN(rawTemp)
      ? nursingPrefs.tempUnit === 'F'
        ? Number((((rawTemp - 32) * 5) / 9).toFixed(2))
        : rawTemp
      : undefined;

    saveVitals(
      activeRecord.visitId,
      {
        bpSystolic: bpSys ? Number(bpSys) : undefined,
        bpDiastolic: bpDia ? Number(bpDia) : undefined,
        pulseBpm: pulse ? Number(pulse) : undefined,
        tempC,
        spo2Pct: spo2 ? Number(spo2) : undefined,
        spo2OnOxygen: onO2,
        respRate: respRate ? Number(respRate) : undefined,
        weightKg: weight ? Number(weight) : undefined,
        heightCm: height ? Number(height) : undefined,
        bloodSugarType: sugarType,
        bloodSugarMgdl: sugarVal ? Number(sugarVal) : undefined,
        painScore: pain ? Number(pain) : 0,
        gcsEye: Number(gcsE),
        gcsVerbal: Number(gcsV),
        gcsMotor: Number(gcsM),
        fallRisk,
        triage,
        remarks,
      },
      moveToDoctor
    );
  };

  const prevVitals = db.vitals.filter(
    (v) => v.patientId === patient?.id && v.visitId !== activeRecord?.visitId && v.status === 'completed'
  );

  return (
    <AppShell
      title="Nursing Station – Vitals & Triage"
      subtitle="Initial Assessment | Vital Signs | Triage Classification | Nursing Notes"
    >
      <div className="space-y-4">
        <NursingSubNav
          active="vitals"
          extra={
            <button
              onClick={() => setShowSettings((v) => !v)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-slate-600" /> Nursing Settings
            </button>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 3 Cols: Nursing Patient Queue */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900">Patient Queue (Nursing)</span>
              <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-xs font-bold">{nursingQueue.length}</span>
            </div>

            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-bold">
              {(['all', 'pending', 'completed'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setQueueFilter(f)}
                  className={`py-1 rounded capitalize cursor-pointer ${queueFilter === f ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}
                >
                  {f}
                </button>
              ))}
            </div>

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Patient / Token / PID"
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
            />

            <div className="space-y-2 max-h-[480px] overflow-y-auto">
              {nursingQueue.map((rec) => {
                const p = db.patients.find((x) => x.id === rec.patientId);
                const tok = db.tokens.find((t) => t.visitId === rec.visitId);
                const active = activeRecord?.visitId === rec.visitId;
                return (
                  <button
                    key={rec.id}
                    onClick={() => {
                      setSelectedVisitId(rec.visitId);
                      loadRecordIntoForm(rec);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border flex items-center justify-between cursor-pointer ${
                      active ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        <span className="text-emerald-700 mr-1.5">{tok?.tokenNumber || '—'}</span>
                        {p?.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500">{p?.ageValue} Y • {p?.sex[0]}</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${
                        rec.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {rec.status}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center Vitals Form */}
          <div className={`${showSettings ? 'lg:col-span-6' : 'lg:col-span-9'} bg-white rounded-2xl border border-slate-200 p-4 space-y-4`}>
            {patient && activeRecord ? (
              <>
                {/* Patient Header + Complaint & Allergy Safety Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-extrabold text-slate-900">{patient.fullName}</span>
                      <span className="px-2 py-0.5 rounded bg-blue-600 text-white text-xs font-bold">
                        Token: {token?.tokenNumber || '—'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-semibold">
                        {visit?.visitType}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {visit?.opCode} • {patient.ageValue} {patient.ageUnit} • {patient.sex} •{' '}
                      <strong className="text-slate-700">Complaint: {visit?.reasonForVisit}</strong>
                    </div>
                  </div>
                </div>

                {/* Allergy Banner */}
                {!patient.noKnownAllergies && patient.allergies.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-900 font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    Known Allergies: {patient.allergies.join(', ')}
                  </div>
                )}

                <div className="flex gap-2 border-b text-xs font-bold">
                  {(['vitals', 'previous', 'notes'] as const).map((t) => (
                    <button
                      key={t}
                      onClick={() => setCenterTab(t)}
                      className={`px-3 py-2 border-b-2 capitalize cursor-pointer ${
                        centerTab === t ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500'
                      }`}
                    >
                      {t === 'vitals' ? 'Vitals & Triage' : t === 'previous' ? `Previous Vitals (${prevVitals.length})` : 'Nursing History'}
                    </button>
                  ))}
                </div>

                {centerTab === 'vitals' && (
                  <div className="space-y-4 text-xs">
                    {/* A. Primary Vitals */}
                    <div>
                      <div className="font-bold text-slate-800 mb-2">A. Vital Signs (Primary)</div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        {nursingPrefs.showFields.bp && (
                          <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                            <label className="block font-semibold text-slate-600 mb-1">BP (mmHg)</label>
                            <div className="flex items-center gap-1">
                              <input type="number" value={bpSys} onChange={(e) => setBpSys(e.target.value)} className="w-14 px-1.5 py-1 border rounded bg-white text-center font-bold" />
                              <span>/</span>
                              <input type="number" value={bpDia} onChange={(e) => setBpDia(e.target.value)} className="w-14 px-1.5 py-1 border rounded bg-white text-center font-bold" />
                            </div>
                          </div>
                        )}
                        {nursingPrefs.showFields.pulse && (
                          <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                            <label className="block font-semibold text-slate-600 mb-1">Pulse (bpm)</label>
                            <input type="number" value={pulse} onChange={(e) => setPulse(e.target.value)} className="w-full px-2 py-1 border rounded bg-white font-bold text-center" />
                          </div>
                        )}
                        {nursingPrefs.showFields.temp && (
                          <div className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/70">
                            <label className="block font-semibold text-slate-600 mb-1">Temp (°{nursingPrefs.tempUnit})</label>
                            <input type="number" step="0.1" value={tempDisplay} onChange={(e) => setTempDisplay(e.target.value)} className="w-full px-2 py-1 border rounded bg-white font-bold text-center" />
                          </div>
                        )}
                        {nursingPrefs.showFields.spo2 && (
                          <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                            <div className="flex justify-between items-center mb-1">
                              <label className="font-semibold text-slate-600">SpO2 (%)</label>
                              <button type="button" onClick={() => setOnO2((v) => !v)} className="text-[10px] text-blue-700 font-bold">
                                {onO2 ? 'On O2' : 'Room Air'}
                              </button>
                            </div>
                            <input type="number" value={spo2} onChange={(e) => setSpo2(e.target.value)} className="w-full px-2 py-1 border rounded bg-white font-bold text-center" />
                          </div>
                        )}
                        {nursingPrefs.showFields.respRate && (
                          <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50">
                            <label className="block font-semibold text-slate-600 mb-1">Resp. Rate (/min)</label>
                            <input type="number" value={respRate} onChange={(e) => setRespRate(e.target.value)} className="w-full px-2 py-1 border rounded bg-white font-bold text-center" />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* B. Anthropometry */}
                    {nursingPrefs.showFields.bmi && (
                      <div>
                        <div className="font-bold text-slate-800 mb-2">B. Anthropometry</div>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="p-2.5 rounded-xl border border-slate-200">
                            <label className="block font-semibold text-slate-600 mb-1">Weight (kg)</label>
                            <input type="number" step="0.1" value={weight} onChange={(e) => setWeight(e.target.value)} className="w-full px-2 py-1 border rounded font-bold text-center" />
                          </div>
                          <div className="p-2.5 rounded-xl border border-slate-200">
                            <label className="block font-semibold text-slate-600 mb-1">Height (cm)</label>
                            <input type="number" value={height} onChange={(e) => setHeight(e.target.value)} className="w-full px-2 py-1 border rounded font-bold text-center" />
                          </div>
                          <div className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-center">
                            <div className="font-semibold text-emerald-800 mb-1">BMI (Auto)</div>
                            <div className="text-lg font-extrabold text-emerald-900">{bmiCalc}</div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* C. Clinical Assessment */}
                    <div>
                      <div className="font-bold text-slate-800 mb-2">C. Clinical Assessment</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {nursingPrefs.showFields.bloodSugar && (
                          <div className="p-2.5 rounded-xl border border-slate-200">
                            <label className="block font-semibold text-slate-600 mb-1">Blood Sugar (mg/dL)</label>
                            <div className="flex gap-1">
                              <select value={sugarType} onChange={(e) => setSugarType(e.target.value as typeof sugarType)} className="px-1.5 py-1 border rounded bg-white">
                                <option>RBS</option><option>FBS</option><option>PPBS</option><option>GRBS</option>
                              </select>
                              <input type="number" value={sugarVal} onChange={(e) => setSugarVal(e.target.value)} className="w-full px-2 py-1 border rounded font-bold" />
                            </div>
                          </div>
                        )}
                        {nursingPrefs.showFields.painScore && (
                          <div className="p-2.5 rounded-xl border border-slate-200">
                            <label className="block font-semibold text-slate-600 mb-1">Pain Score (0–10)</label>
                            <select value={pain} onChange={(e) => setPain(e.target.value)} className="w-full px-2 py-1 border rounded bg-white font-bold">
                              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                                <option key={n} value={n}>{n} {n === 0 ? '(None)' : n <= 3 ? '(Mild)' : n <= 6 ? '(Moderate)' : '(Severe)'}</option>
                              ))}
                            </select>
                          </div>
                        )}
                        {(nursingPrefs.showFields.gcs || triage === 'urgent' || triage === 'emergency') && (
                          <div className="p-2.5 rounded-xl border border-slate-200">
                            <label className="block font-semibold text-slate-600 mb-1">
                              GCS = {Number(gcsE) + Number(gcsV) + Number(gcsM)}
                            </label>
                            <div className="flex gap-1">
                              <select value={gcsE} onChange={(e) => setGcsE(e.target.value)} className="px-1 py-1 border rounded bg-white"><option value="4">E4</option><option value="3">E3</option><option value="2">E2</option><option value="1">E1</option></select>
                              <select value={gcsV} onChange={(e) => setGcsV(e.target.value)} className="px-1 py-1 border rounded bg-white"><option value="5">V5</option><option value="4">V4</option><option value="3">V3</option><option value="2">V2</option><option value="1">V1</option></select>
                              <select value={gcsM} onChange={(e) => setGcsM(e.target.value)} className="px-1 py-1 border rounded bg-white"><option value="6">M6</option><option value="5">M5</option><option value="4">M4</option><option value="3">M3</option><option value="2">M2</option><option value="1">M1</option></select>
                            </div>
                          </div>
                        )}
                        {nursingPrefs.showFields.fallRisk && (
                          <div className="p-2.5 rounded-xl border border-slate-200">
                            <label className="block font-semibold text-slate-600 mb-1">Fall Risk</label>
                            <select value={fallRisk} onChange={(e) => setFallRisk(e.target.value as typeof fallRisk)} className="w-full px-2 py-1 border rounded bg-white font-semibold">
                              <option value="Low">Low</option>
                              <option value="Moderate">Moderate</option>
                              <option value="High">High</option>
                            </select>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* D. Triage Classification */}
                    <div>
                      <div className="font-bold text-slate-800 mb-2">D. Triage Classification</div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(
                          [
                            ['routine', 'Routine (Green)', 'bg-emerald-50 border-emerald-500 text-emerald-900'],
                            ['urgent', 'Urgent (Yellow)', 'bg-amber-50 border-amber-500 text-amber-900'],
                            ['emergency', 'Emergency (Red)', 'bg-rose-50 border-rose-600 text-rose-900'],
                            ['vip', 'VIP (Priority)', 'bg-purple-50 border-purple-500 text-purple-900'],
                          ] as [TriageLevel, string, string][]
                        ).map(([lvl, label, activeCls]) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setTriage(lvl)}
                            className={`p-2.5 rounded-xl border font-bold text-center cursor-pointer ${
                              triage === lvl ? activeCls : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* E. Nursing Remarks */}
                    <div>
                      <div className="font-bold text-slate-800 mb-1">E. Nursing Assessment / Remarks</div>
                      <textarea
                        rows={2}
                        value={remarks}
                        onChange={(e) => setRemarks(e.target.value)}
                        placeholder="Patient conscious, stable vitals..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
                      <button
                        type="button"
                        onClick={() => handleSave(true)}
                        className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Save &amp; Move to Doctor <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSave(false)}
                        className="px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold cursor-pointer"
                      >
                        Save Vitals Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => loadRecordIntoForm(activeRecord)}
                        className="px-3 py-2.5 rounded-xl border border-slate-300 text-slate-600 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="px-3 py-2.5 rounded-xl border border-slate-300 text-slate-600 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print
                      </button>
                    </div>
                  </div>
                )}

                {centerTab === 'previous' && (
                  <div className="space-y-2 text-xs">
                    {prevVitals.length === 0 ? (
                      <div className="text-slate-400 py-6 text-center">No prior vitals recorded for {patient.fullName}.</div>
                    ) : (
                      prevVitals.map((pv) => (
                        <div key={pv.id} className="p-3 rounded-xl border border-slate-200 flex justify-between">
                          <div>
                            <div className="font-bold">BP {pv.bpSystolic}/{pv.bpDiastolic} • Pulse {pv.pulseBpm} • SpO2 {pv.spo2Pct}%</div>
                            <div className="text-slate-500">BMI {pv.bmi} • Sugar {pv.bloodSugarMgdl || '—'} • {pv.remarks}</div>
                          </div>
                          <span className="text-slate-400">{(pv.savedAt || pv.startedAt).slice(0, 10)}</span>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {centerTab === 'notes' && (
                  <div className="text-xs text-slate-600 py-4">
                    Recorded by: <strong>{activeRecord.recordedBy || currentUser?.fullName}</strong> • Status: <strong>{activeRecord.status}</strong>
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-10 text-sm text-slate-400">Select a patient from the Nursing Queue.</div>
            )}
          </div>

          {/* Right Slide-Over Nursing Settings */}
          {showSettings && (
            <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 space-y-4 text-xs h-fit">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="font-bold text-sm text-slate-900">Nursing Settings</span>
                <button onClick={() => setShowSettings(false)}><X className="w-4 h-4" /></button>
              </div>
              <div>
                <div className="font-bold text-slate-700 mb-1.5">Temperature Unit</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => updateNursingPrefs({ ...nursingPrefs, tempUnit: 'C' })}
                    className={`py-1.5 rounded-lg border font-bold ${nursingPrefs.tempUnit === 'C' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white'}`}
                  >
                    °C Celsius
                  </button>
                  <button
                    onClick={() => updateNursingPrefs({ ...nursingPrefs, tempUnit: 'F' })}
                    className={`py-1.5 rounded-lg border font-bold ${nursingPrefs.tempUnit === 'F' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white'}`}
                  >
                    °F Fahrenheit
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-bold text-slate-700">Vitals Fields (Show / Hide)</div>
                {(
                  [
                    ['bp', 'Blood Pressure (BP)'],
                    ['pulse', 'Pulse Rate'],
                    ['temp', 'Temperature'],
                    ['spo2', 'SpO2'],
                    ['respRate', 'Respiratory Rate'],
                    ['bmi', 'Weight / Height / BMI'],
                    ['bloodSugar', 'Blood Sugar'],
                    ['painScore', 'Pain Score (0–10)'],
                    ['gcs', 'GCS (Glasgow Coma Scale)'],
                    ['fallRisk', 'Fall Risk Assessment'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="flex items-center justify-between cursor-pointer py-0.5">
                    <span>{lbl}</span>
                    <input
                      type="checkbox"
                      checked={nursingPrefs.showFields[k]}
                      onChange={(e) =>
                        updateNursingPrefs({
                          ...nursingPrefs,
                          showFields: { ...nursingPrefs.showFields, [k]: e.target.checked },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Audit Strip */}
        <div className="bg-white rounded-xl border border-emerald-200 px-4 py-2.5 flex flex-wrap justify-between text-xs text-slate-600">
          <div>
            <strong>Nursing Staff (Responsible):</strong> {currentUser?.fullName} | Login ID: {currentUser?.employeeCode} | Station: Nursing Station – OP
          </div>
          <div>Auto-saved to localStorage</div>
        </div>
      </div>
    </AppShell>
  );
};
