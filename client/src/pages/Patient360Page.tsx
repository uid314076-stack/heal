import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  Edit3,
  Eye,
  FileText,
  FlaskConical,
  Pill,
  Plus,
  Search,
  Stethoscope,
  Trash2,
  Upload,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useClinic } from '../context/clinicContextCore';
import { computeInvoiceTotals } from '../lib/billingUtils';
import { ROLE_HIERARCHY } from '../lib/rbac';
import { clearHandoverKeys, getHandoverContext, setHandoverContext } from '../lib/sessionDrafts';
import { useScopedData } from '../lib/useScopedData';
import { api } from '../lib/api';
import { TODAY_ISO } from '../data/seedData';
import type { Patient, PatientDocument, SexType } from '../types/clinic';

export const Patient360Page: React.FC = () => {
  const { db, currentUser, addPatientDocument, addPatientNote, updatePatientProfile, softDeletePatient, restorePatient, notify } = useClinic();
  const scoped = useScopedData();
  const navigate = useNavigate();

  const roleMeta = currentUser ? ROLE_HIERARCHY[currentUser.role] : ROLE_HIERARCHY.receptionist;
  const [searchMode, setSearchMode] = useState<'quick' | 'advanced'>('quick');
  const [query, setQuery] = useState('');
  const [sexFilter, setSexFilter] = useState<'all' | 'Male' | 'Female'>('all');
  const [onlyDues, setOnlyDues] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState(db.patients[0]?.id || '');

  // Pagination state for server-side search
  const [searchResults, setSearchResults] = useState<Patient[]>([]);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [useLocalSearch, setUseLocalSearch] = useState(true); // Default to local search for demo compatibility
  const [showRecycleBin, setShowRecycleBin] = useState(false);

  const [centerTab, setCenterTab] = useState<'appointments' | 'billing' | 'documents' | 'notes'>('appointments');
  const [rightTab, setRightTab] = useState<'timeline' | 'clinical' | 'labs' | 'rx'>('timeline');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] = useState('External Lab Report');
  const [previewDoc, setPreviewDoc] = useState<PatientDocument | null>(null);
  const [newNoteText, setNewNoteText] = useState('');
  const [newNoteCat, setNewNoteCat] = useState<'Clinical Alert' | 'Nursing Note' | 'Front Desk' | 'Billing / Credit'>('Clinical Alert');

  // Edit Profile Modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');
  const [editSex, setEditSex] = useState<SexType>('Female');
  const [editPlace, setEditPlace] = useState('');
  const [editBlood, setEditBlood] = useState('');
  const [editAllergiesText, setEditAllergiesText] = useState('');
  const [editComorbText, setEditComorbText] = useState('');
  const [amendmentReason, setAmendmentReason] = useState('');

  useEffect(() => {
    const h = getHandoverContext();
    if (h.selectedPatientId) {
      setSelectedPatientId(h.selectedPatientId);
      clearHandoverKeys(['selectedPatientId']);
    }
  }, []);

  // Fetch paginated search results when query changes
  useEffect(() => {
    const fetchPaginatedPatients = async () => {
      if (!useLocalSearch) {
        setIsSearching(true);
        try {
          const result = await api.searchPatientsPaginated(query, page, limit);
          setSearchResults(result.patients);
          setTotal(result.total);
          setTotalPages(result.totalPages);
        } catch (err) {
          console.error('Failed to fetch paginated patients:', err);
          // Fallback to local search on error
          setUseLocalSearch(true);
        } finally {
          setIsSearching(false);
        }
      }
    };

    const debounceTimer = setTimeout(() => {
      if (query.trim() || !useLocalSearch) {
        fetchPaginatedPatients();
      }
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [query, page, useLocalSearch, limit]);

  // Reset to page 1 when query changes
  useEffect(() => {
    setPage(1);
  }, [query]);

  const patientDues = (patId: string) =>
    db.invoices.filter((i) => i.patientId === patId).reduce((s, inv) => s + computeInvoiceTotals(inv).balanceDue, 0);

  const filteredPatients = useMemo(() => {
    const basePatients = useLocalSearch
      ? showRecycleBin
        ? (db.recycleBinPatients || [])
        : scoped.patients
      : searchResults;
    const q = query.trim().toLowerCase();
    return basePatients.filter((p) => {
      // If using local search, apply text filter locally
      const matchQ =
        useLocalSearch || !q
          ? true
          : p.fullName.toLowerCase().includes(q) ||
            p.mobile.includes(q) ||
            p.pid.toLowerCase().includes(q) ||
            p.latestOpCode.toLowerCase().includes(q);
      const matchSex = sexFilter === 'all' || p.sex === sexFilter;
      const matchDues = !onlyDues || patientDues(p.id) > 0;
      return matchQ && matchSex && matchDues;
    });
  }, [useLocalSearch, showRecycleBin, searchResults, scoped.patients, db.recycleBinPatients, db.invoices, query, sexFilter, onlyDues]);

  const patient = filteredPatients.find((p) => p.id === selectedPatientId) || filteredPatients[0] || scoped.patients[0];
  const patVisits = useMemo(
    () => db.visits.filter((v) => v.patientId === patient?.id).sort((a, b) => b.registeredAt.localeCompare(a.registeredAt)),
    [db.visits, patient?.id]
  );
  const patVitals = useMemo(
    () => db.vitals.filter((v) => v.patientId === patient?.id).sort((a, b) => (b.savedAt || b.startedAt).localeCompare(a.savedAt || a.startedAt)),
    [db.vitals, patient?.id]
  );
  const patConsults = useMemo(() => db.consultations.filter((c) => c.patientId === patient?.id), [db.consultations, patient?.id]);
  const patLabs = useMemo(() => db.labOrders.filter((l) => l.patientId === patient?.id), [db.labOrders, patient?.id]);
  const patApts = useMemo(() => db.appointments.filter((a) => a.patientId === patient?.id), [db.appointments, patient?.id]);
  const patInvoices = useMemo(() => db.invoices.filter((i) => i.patientId === patient?.id), [db.invoices, patient?.id]);
  const outstanding = patient ? patientDues(patient.id) : 0;

  const latestVitals = patVitals[0];
  const highBpAlert = latestVitals?.bpSystolic && (latestVitals.bpSystolic >= 140 || (latestVitals.bpDiastolic || 0) >= 90);

  const globalDues = scoped.invoices.reduce((s, inv) => s + computeInvoiceTotals(inv).balanceDue, 0);
  const todayVisitsCount = scoped.visits.filter((v) => v.registeredAt.startsWith(TODAY_ISO)).length;

  return (
    <AppShell
      title={showRecycleBin ? 'Patient Recycle Bin' : 'Patient Search & Profile (Patient 360° View)'}
      subtitle={showRecycleBin ? 'View and restore archived patients' : 'Find patients, view complete medical history, visits, bills and appointments'}
    >
      <div className="space-y-4">
        {/* Top KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-center">
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-blue-800">{scoped.isScoped ? 'My Clients' : 'Total Patients'}</div>
            <div className="text-xl font-extrabold text-blue-950">{scoped.patients.length}</div>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-emerald-800">Today's Visits</div>
            <div className="text-xl font-extrabold text-emerald-950">{todayVisitsCount}</div>
          </div>
          <div className="bg-violet-50 border border-violet-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-violet-800">Appointments</div>
            <div className="text-xl font-extrabold text-violet-950">{scoped.appointments.filter((a) => a.status === 'booked').length}</div>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-amber-800">Outstanding Dues</div>
            <div className="text-xl font-extrabold text-amber-950">₹ {globalDues.toLocaleString('en-IN')}</div>
          </div>
          <div className="bg-purple-50 border border-purple-200 rounded-xl p-3">
            <div className="text-[11px] font-semibold text-purple-800">Follow-ups Due</div>
            <div className="text-xl font-extrabold text-purple-950">{scoped.followUps.filter((f) => f.status === 'Pending').length}</div>
          </div>
          <button
            onClick={() => navigate('/op-registration')}
            className="h-full min-h-14 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> New Patient
          </button>
        </div>

        {/* 3-Column Patient 360 Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left 3 Cols: Search List */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900">Search Patient</span>
              {scoped.isSuperAdmin && (
                <button
                  onClick={() => setShowRecycleBin(!showRecycleBin)}
                  className={`text-xs font-semibold px-2 py-1 rounded cursor-pointer ${
                    showRecycleBin ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {showRecycleBin ? 'View Active' : 'Recycle Bin'}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg text-xs font-bold">
              <button onClick={() => setSearchMode('quick')} className={`py-1.5 rounded-md cursor-pointer ${searchMode === 'quick' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                Quick Search
              </button>
              <button onClick={() => setSearchMode('advanced')} className={`py-1.5 rounded-md cursor-pointer ${searchMode === 'advanced' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                Advanced
              </button>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Phone / PID / OP ID / Name"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            {searchMode === 'advanced' && (
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                <select value={sexFilter} onChange={(e) => setSexFilter(e.target.value as 'all' | 'Male' | 'Female')} className="w-full px-2 py-1 border rounded bg-white">
                  <option value="all">All Sexes</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                </select>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={onlyDues} onChange={(e) => setOnlyDues(e.target.checked)} />
                  Has Outstanding Dues Only
                </label>
              </div>
            )}

            <div className="space-y-2 max-h-[540px] overflow-y-auto">
              {isSearching ? (
                <div className="text-center text-slate-400 py-4 text-xs">Searching...</div>
              ) : filteredPatients.length === 0 ? (
                <div className="text-center text-slate-400 py-4 text-xs">No patients found.</div>
              ) : (
                filteredPatients.map((p) => {
                  const due = patientDues(p.id);
                  const active = patient?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => setSelectedPatientId(p.id)}
                      className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                        active ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-slate-900">{p.fullName}</span>
                        {due > 0 && roleMeta.canViewBilling && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Due ₹{due}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {p.ageValue} Y • {p.sex[0]} | {p.mobile}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                        PID: {p.pid} • {p.latestOpCode}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Pagination Controls */}
            {!useLocalSearch && totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <div className="text-[11px] text-slate-500">
                  {total} total • Page {page} of {totalPages}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-semibold px-2">{page}</span>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Center 5 Cols: Profile, Clinical Alert, Medical Summary, Tabs */}
          {patient && (
            <div className="lg:col-span-5 space-y-4">
              {/* Sticky Allergy / Vitals Clinical Alert Banner */}
              {(!patient.noKnownAllergies && patient.allergies.length > 0) || highBpAlert ? (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 flex items-start gap-2.5 text-xs text-rose-900">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold">Clinical Alert: </span>
                    {patient.allergies.length > 0 && <span>Allergy to <strong>{patient.allergies.join(', ')}</strong>. </span>}
                    {highBpAlert && (
                      <span>
                        Elevated BP recorded ({latestVitals?.bpSystolic}/{latestVitals?.bpDiastolic} mmHg).
                      </span>
                    )}
                  </div>
                </div>
              ) : null}

              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-extrabold text-slate-900">{patient.fullName}</h2>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Active</span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      PID: <strong>{patient.pid}</strong> | OP: <strong>{patient.latestOpCode}</strong>
                    </div>
                    <div className="text-xs text-slate-600 mt-1">
                      {patient.ageValue} {patient.ageUnit}, {patient.sex} • {patient.mobile} • {patient.place} • Blood: <strong>{patient.bloodGroup || '—'}</strong>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => {
                        setHandoverContext({ selectedPatientId: patient.id });
                        navigate('/appointments');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Calendar className="w-3.5 h-3.5" /> Book Visit
                    </button>
                    <button
                      onClick={() => {
                        setEditName(patient.fullName);
                        setEditMobile(patient.mobile);
                        setEditSex(patient.sex);
                        setEditPlace(patient.place);
                        setEditBlood(patient.bloodGroup || '');
                        setEditAllergiesText(patient.allergies.join(', '));
                        setEditComorbText(patient.comorbidities.join(', '));
                        setAmendmentReason('');
                        setShowEditModal(true);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit Profile
                    </button>
                    {scoped.isSuperAdmin && (
                      showRecycleBin ? (
                        <button
                          onClick={() => restorePatient(patient.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          title="Restore Patient"
                        >
                          Restore
                        </button>
                      ) : (
                        <button
                          onClick={() => softDeletePatient(patient.id, 'Archived from Patient 360°')}
                          className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          title="Move to Recycle Bin"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* 4 Stat Tiles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                  <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-100">
                    <div className="text-lg font-extrabold text-blue-900">{patVisits.length}</div>
                    <div className="text-[11px] text-blue-700">Total Visits</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100">
                    <div className="text-lg font-extrabold text-emerald-900">{patApts.filter((a) => a.status === 'booked').length}</div>
                    <div className="text-[11px] text-emerald-700">Upcoming Apts</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-100">
                    <div className="text-lg font-extrabold text-amber-900">
                      {roleMeta.canViewBilling ? `₹ ${outstanding}` : 'Restricted'}
                    </div>
                    <div className="text-[11px] text-amber-700">Outstanding Dues</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-100">
                    <div className="text-xs font-extrabold text-purple-900 mt-1">
                      {patVisits[0]?.registeredAt.slice(0, 10) || '—'}
                    </div>
                    <div className="text-[11px] text-purple-700 mt-1">Last Visit</div>
                  </div>
                </div>

                {/* Medical Summary */}
                <div className="rounded-xl border border-slate-200 overflow-hidden text-xs">
                  <div className="bg-emerald-50/70 px-3 py-2 font-bold text-slate-800 border-b">Medical Summary</div>
                  <div className="p-3 space-y-2">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-slate-600">Allergies:</span>
                      <span className="font-bold text-rose-700">
                        {patient.noKnownAllergies ? 'No Known Allergies' : patient.allergies.join(', ') || 'Not Recorded'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-slate-600">Chronic Conditions:</span>
                      <span className="text-slate-800 font-medium">
                        {patient.noKnownComorbidities ? 'None' : patient.comorbidities.join(', ') || 'None'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-slate-600">Current Medicines:</span>
                      <span className="text-slate-800 text-right">
                        {patient.currentMedicines.map((m) => `${m.medicineLabel} ${m.strength} (${m.frequency})`).join(', ') || 'None'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Tabs */}
                <div>
                  <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-lg text-xs font-bold">
                    <button onClick={() => setCenterTab('appointments')} className={`py-1.5 rounded-md cursor-pointer ${centerTab === 'appointments' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                      Apts ({patApts.length})
                    </button>
                    {roleMeta.canViewBilling && (
                      <button onClick={() => setCenterTab('billing')} className={`py-1.5 rounded-md cursor-pointer ${centerTab === 'billing' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                        Billing ({patInvoices.length})
                      </button>
                    )}
                    <button onClick={() => setCenterTab('documents')} className={`py-1.5 rounded-md cursor-pointer ${centerTab === 'documents' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                      Docs ({patient.documents.length})
                    </button>
                    <button onClick={() => setCenterTab('notes')} className={`py-1.5 rounded-md cursor-pointer ${centerTab === 'notes' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                      Notes ({patient.notes.length})
                    </button>
                  </div>

                  <div className="mt-3 text-xs space-y-2">
                    {centerTab === 'appointments' &&
                      (patApts.length === 0 ? (
                        <div className="text-slate-400 py-3 text-center">No appointments booked.</div>
                      ) : (
                        patApts.map((a) => {
                          const doc = db.staff.find((s) => s.id === a.doctorId);
                          return (
                            <div key={a.id} className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between">
                              <div>
                                <div className="font-bold">{a.slotDate} • {a.slotTime}</div>
                                <div className="text-slate-500">{doc?.fullName} • {a.visitType}</div>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 font-semibold capitalize">{a.status.replace('_', ' ')}</span>
                            </div>
                          );
                        })
                      ))}

                    {centerTab === 'billing' && roleMeta.canViewBilling &&
                      patInvoices.map((inv) => {
                        const tot = computeInvoiceTotals(inv);
                        return (
                          <div key={inv.id} className="p-2.5 rounded-lg border border-slate-200 flex items-center justify-between">
                            <div>
                              <div className="font-bold">{inv.invoiceNo}</div>
                              <div className="text-slate-500">Total ₹{tot.netPayable} • Paid ₹{tot.paid}</div>
                            </div>
                            <button
                              onClick={() => {
                                setHandoverContext({ activeVisitId: inv.visitId });
                                navigate('/billing');
                              }}
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold"
                            >
                              {tot.balanceDue > 0 ? `Pay ₹${tot.balanceDue}` : 'View'}
                            </button>
                          </div>
                        );
                      })}

                    {centerTab === 'documents' && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          <select value={newDocType} onChange={(e) => setNewDocType(e.target.value)} className="px-2 py-1.5 border rounded-lg bg-white">
                            <option>External Lab Report</option>
                            <option>Consent Form</option>
                            <option>Skin Scan / Pre-Treatment Photo</option>
                            <option>Discharge Summary</option>
                          </select>
                          <input value={newDocTitle} onChange={(e) => setNewDocTitle(e.target.value)} placeholder="Document title..." className="flex-1 min-w-32 px-2.5 py-1.5 border rounded-lg" />
                          <label className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-semibold cursor-pointer flex items-center gap-1">
                            <Upload className="w-3.5 h-3.5" /> File
                            <input
                              type="file"
                              accept="image/*,.pdf,.txt,.csv"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = () => {
                                  addPatientDocument(patient.id, newDocType, newDocTitle.trim() || file.name, {
                                    fileName: file.name,
                                    mimeType: file.type,
                                    dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
                                  });
                                  setNewDocTitle('');
                                };
                                reader.readAsDataURL(file);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <button
                            onClick={() => {
                              if (!newDocTitle.trim()) return;
                              addPatientDocument(patient.id, newDocType, newDocTitle.trim());
                              setNewDocTitle('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            + Add
                          </button>
                        </div>
                        {patient.documents.map((d) => (
                          <div key={d.id} className="p-2 rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                            <span className="font-semibold flex items-center gap-1.5 truncate">
                              <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              {d.title} {d.fileName && <span className="text-[10px] text-slate-400">({d.fileName})</span>}
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-slate-400">{d.docType}</span>
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(d)}
                                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" /> Preview
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {centerTab === 'notes' && (
                      <div className="space-y-2">
                        <div className="flex gap-1.5">
                          <select value={newNoteCat} onChange={(e) => setNewNoteCat(e.target.value as typeof newNoteCat)} className="px-2 py-1.5 border rounded-lg bg-white">
                            <option>Clinical Alert</option>
                            <option>Nursing Note</option>
                            <option>Front Desk</option>
                            <option>Billing / Credit</option>
                          </select>
                          <input value={newNoteText} onChange={(e) => setNewNoteText(e.target.value)} placeholder="Add note..." className="flex-1 px-2.5 py-1.5 border rounded-lg" />
                          <button
                            onClick={() => {
                              if (!newNoteText.trim()) return;
                              addPatientNote(patient.id, newNoteCat, newNoteText.trim());
                              setNewNoteText('');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                          >
                            Save
                          </button>
                        </div>
                        {patient.notes.map((n) => (
                          <div key={n.id} className="p-2 rounded-lg bg-amber-50/70 border border-amber-200">
                            <span className="font-bold text-amber-900">[{n.category}]</span> {n.text}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Right 4 Cols: Visit Timeline, Clinical Trends, Labs, Rx */}
          {patient && (
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 h-fit">
              <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-bold">
                <button onClick={() => setRightTab('timeline')} className={`py-1.5 rounded-md cursor-pointer ${rightTab === 'timeline' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                  Timeline
                </button>
                <button onClick={() => setRightTab('clinical')} className={`py-1.5 rounded-md cursor-pointer ${rightTab === 'clinical' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                  Vitals Trend
                </button>
                <button onClick={() => setRightTab('labs')} className={`py-1.5 rounded-md cursor-pointer ${rightTab === 'labs' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                  Labs ({patLabs.length})
                </button>
                <button onClick={() => setRightTab('rx')} className={`py-1.5 rounded-md cursor-pointer ${rightTab === 'rx' ? 'bg-emerald-700 text-white' : 'text-slate-600'}`}>
                  Rx History
                </button>
              </div>

              {rightTab === 'timeline' && (
                <div className="space-y-3 text-xs">
                  {patVisits.map((v) => {
                    const doc = db.staff.find((s) => s.id === v.doctorId);
                    const con = patConsults.find((c) => c.visitId === v.id);
                    const vit = patVitals.find((vt) => vt.visitId === v.id);
                    return (
                      <div key={v.id} className="p-3 rounded-xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-bold text-slate-900">{v.registeredAt.slice(0, 10)} — {doc?.fullName}</div>
                            <div className="text-[11px] text-slate-500">{v.opCode} • {v.visitType} • {v.reasonForVisit}</div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${v.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {v.status.replace('_', ' ')}
                          </span>
                        </div>

                        {vit?.bpSystolic && (
                          <div className="p-2 rounded-lg bg-blue-50 text-blue-900 text-[11px]">
                            <strong>Vitals:</strong> BP {vit.bpSystolic}/{vit.bpDiastolic}, Pulse {vit.pulseBpm}, BMI {vit.bmi}
                          </div>
                        )}

                        {roleMeta.canViewClinicalNotes && con?.diagnosisText && (
                          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-900 text-[11px]">
                            <strong>Diagnosis:</strong> {con.icd10Code} {con.diagnosisText}
                          </div>
                        )}

                        {v.status === 'active' && roleMeta.canSignEmr && (
                          <button
                            onClick={() => {
                              setHandoverContext({ activeVisitId: v.id });
                              navigate('/doctor-emr');
                            }}
                            className="w-full py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Stethoscope className="w-3.5 h-3.5" /> Resume Consultation (Doctor EMR)
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {rightTab === 'clinical' && (
                <div className="space-y-2 text-xs">
                  {patVitals.map((vt) => (
                    <div key={vt.id} className="p-2.5 rounded-lg border border-slate-200 flex justify-between">
                      <div>
                        <div className="font-bold">BP {vt.bpSystolic}/{vt.bpDiastolic} • Pulse {vt.pulseBpm}</div>
                        <div className="text-slate-500">BMI {vt.bmi} • Sugar {vt.bloodSugarMgdl || '—'} mg/dL</div>
                      </div>
                      <span className="text-slate-400">{(vt.savedAt || vt.startedAt).slice(0, 10)}</span>
                    </div>
                  ))}
                </div>
              )}

              {rightTab === 'labs' && (
                <div className="space-y-2 text-xs">
                  {patLabs.map((l) => (
                    <div key={l.id} className="p-2.5 rounded-lg border border-slate-200 space-y-1">
                      <div className="flex justify-between font-bold">
                        <span className="flex items-center gap-1"><FlaskConical className="w-3.5 h-3.5 text-blue-600" /> {l.testName}</span>
                        <span className={l.status === 'completed' ? 'text-emerald-700' : 'text-amber-700'}>{l.status}</span>
                      </div>
                      {l.resultSummary && <div className="text-slate-700">{l.resultSummary}</div>}
                    </div>
                  ))}
                </div>
              )}

              {rightTab === 'rx' && (
                <div className="space-y-2 text-xs">
                  {!roleMeta.canViewClinicalNotes ? (
                    <div className="text-slate-400 py-4 text-center">Clinical prescriptions restricted for your role.</div>
                  ) : (
                    patConsults.flatMap((c) => c.prescriptions).map((rx) => (
                      <div key={rx.id} className="p-2.5 rounded-lg border border-slate-200 flex justify-between">
                        <div>
                          <div className="font-bold flex items-center gap-1"><Pill className="w-3.5 h-3.5 text-purple-600" /> {rx.medicineName} {rx.strength}</div>
                          <div className="text-slate-500">{rx.dosagePattern} • {rx.frequency} × {rx.durationDays} days</div>
                        </div>
                        <button onClick={() => notify(`Copied ${rx.medicineName} Rx summary.`)} className="text-blue-600 font-semibold">Copy</button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Edit Patient Profile + Amendment Reason Modal */}
      {showEditModal && patient && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-extrabold text-slate-900">Edit Patient Profile — {patient.pid}</h3>
              <button type="button" onClick={() => setShowEditModal(false)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <input value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Mobile *</label>
                <input value={editMobile} onChange={(e) => setEditMobile(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Sex</label>
                <select value={editSex} onChange={(e) => setEditSex(e.target.value as SexType)} className="w-full px-2.5 py-2 border rounded-lg bg-white">
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">City / Locality</label>
                <input value={editPlace} onChange={(e) => setEditPlace(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Blood Group</label>
                <input value={editBlood} onChange={(e) => setEditBlood(e.target.value)} placeholder="O+, B+, AB-..." className="w-full px-2.5 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Allergies (comma separated)</label>
                <input value={editAllergiesText} onChange={(e) => setEditAllergiesText(e.target.value)} placeholder="Lidocaine, Sulfa..." className="w-full px-2.5 py-2 border rounded-lg" />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Comorbidities / Skin Conditions (comma separated)</label>
              <input value={editComorbText} onChange={(e) => setEditComorbText(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold text-rose-700 mb-1">Mandatory Amendment Reason (Logged to Audit) *</label>
              <input
                value={amendmentReason}
                onChange={(e) => setAmendmentReason(e.target.value)}
                placeholder="e.g. Updated patient phone & documented Lidocaine sensitivity"
                className="w-full px-2.5 py-2 border border-rose-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button type="button" onClick={() => setShowEditModal(false)} className="px-4 py-2 rounded-lg border font-bold cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!amendmentReason.trim()) {
                    notify('Please enter an Amendment Reason before saving.');
                    return;
                  }
                  const parsedAllergies = editAllergiesText.split(',').map((s) => s.trim()).filter(Boolean);
                  const parsedComorb = editComorbText.split(',').map((s) => s.trim()).filter(Boolean);
                  updatePatientProfile(
                    patient.id,
                    {
                      fullName: editName.trim() || patient.fullName,
                      mobile: editMobile.trim() || patient.mobile,
                      sex: editSex,
                      place: editPlace.trim() || patient.place,
                      bloodGroup: editBlood.trim() || undefined,
                      allergies: parsedAllergies,
                      noKnownAllergies: parsedAllergies.length === 0,
                      comorbidities: parsedComorb,
                      noKnownComorbidities: parsedComorb.length === 0,
                    },
                    amendmentReason.trim()
                  );
                  setShowEditModal(false);
                }}
                className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
              >
                Save Amendment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 space-y-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">{previewDoc.title}</h3>
                <p className="text-slate-500">{previewDoc.docType} • Uploaded {previewDoc.uploadedAt} by {previewDoc.uploadedBy}</p>
              </div>
              <button type="button" onClick={() => setPreviewDoc(null)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {previewDoc.dataUrl && previewDoc.mimeType?.startsWith('image/') ? (
              <img src={previewDoc.dataUrl} alt={previewDoc.title} className="max-h-96 mx-auto rounded-xl border object-contain" />
            ) : previewDoc.dataUrl ? (
              <iframe src={previewDoc.dataUrl} title={previewDoc.title} className="w-full h-80 rounded-xl border" />
            ) : (
              <div className="p-6 rounded-xl bg-slate-50 border text-center text-slate-600 space-y-1">
                <FileText className="w-8 h-8 text-blue-600 mx-auto" />
                <div className="font-bold">{previewDoc.title}</div>
                <div>Document metadata verified on file ({previewDoc.docType}).</div>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
};
