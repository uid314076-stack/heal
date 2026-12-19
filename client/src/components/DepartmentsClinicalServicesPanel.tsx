import React, { useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useClinic } from '../context/clinicContextCore';

type Branch = 'Kunnamangalam' | 'Beach Road (Calicut)' | 'Kuttikkatoor';
type DeptType = 'Specialty' | 'Non-Specialty';
type ClinicalCategory = 'Clinical' | 'Surgical' | 'Diagnostic' | 'Support' | 'Admin';
type DeptStatus = 'Active' | 'Inactive';
type QueueMode = 'Doctor-wise queue' | 'Department-wise queue' | 'Token-less';
type PriorityLogic = 'Seniors (60+) & emergencies first' | 'FIFO' | 'Emergency first only';
type GstOption = 'Exempt' | '5%' | '12%' | '18%';
type ConsentOption = 'None' | 'Written' | 'Verbal';

interface DeptDoctor {
  id: string;
  name: string;
  qualification: string;
  regNo: string | null;
  departments: Array<{ deptId: string; isPrimary: boolean }>;
  visibleInOpReg: boolean;
  visibleInQueue: boolean;
  visibleInCalendar: boolean;
  roomByDept: Record<string, string>;
  slotMinutesByDept: Record<string, number>;
  scheduleByDept: Record<string, string>;
  dailyCapByDept: Record<string, number>;
  issuedTodayByDept: Record<string, number>;
  queueLiveByDept: Record<string, boolean>;
}

interface DeptService {
  id: string;
  code: string;
  name: string;
  category: 'Procedure' | 'Consultation' | 'Diagnostic' | 'Therapy' | 'Nursing';
  consent: ConsentOption;
  baseRate: number;
  gst: GstOption;
  totalRate: number;
  linkedDeptIds: string[];
  inChargeMaster: boolean;
}

interface DepartmentRecord {
  id: string;
  name: string;
  code: string;
  queuePrefix: string;
  clinicalCategory: ClinicalCategory;
  type: DeptType;
  status: DeptStatus;
  hodDoctorId: string | null;
  description: string;
  branches: Branch[];
  startingTokenNo: number;
  dailyTokenCap: number;
  issuedToday: number;
  avgConsultMinutes: number;
  priorityLogic: PriorityLogic;
  queueMode: QueueMode;
  tokenSlipTitle: string;
  revisitValidityDays: number;
  defaultConsultFee: number;
  floorLocation: string;
  buildingLocation: string;
  revisitFee: number;
  secondaryConsultFeeSameDay: number;
  ledgerCategory: string;
  gst: GstOption;
  rooms: string[];
  showInOpReg: boolean;
  enableLiveQueue: boolean;
  allowCalendarBooking: boolean;
  pharmacyLabReferralSync: boolean;
  linkedOpdCounters: string[];
  nursingLeadName: string;
  triageLabel: string;
  connectedWorkstations: string[];
  isSupportOrAdmin: boolean;
}

const ALL_BRANCHES: Branch[] = ['Kunnamangalam', 'Beach Road (Calicut)', 'Kuttikkatoor'];
const ALL_ROOMS = ['Room 1', 'Room 2', 'Room 3'];

const pad2 = (n: number) => String(n).padStart(2, '0');
const tokenRange = (d: DepartmentRecord) =>
  `${d.queuePrefix}-${pad2(d.startingTokenNo)} to ${d.queuePrefix}-${pad2(
    d.startingTokenNo + Math.max(0, d.dailyTokenCap - 1)
  )}`;

export const DepartmentsClinicalServicesPanel: React.FC = () => {
  const { currentUser, refreshData } = useClinic();
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [doctors, setDoctors] = useState<DeptDoctor[]>([]);
  const [services, setServices] = useState<DeptService[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'doctors' | 'services' | 'staff' | 'queue' | 'subclinics'>('doctors');

  const [deptFilterId, setDeptFilterId] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [showSupportAdmin, setShowSupportAdmin] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // Modals
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editMode, setEditMode] = useState<'create' | 'edit'>('edit');
  const [formDept, setFormDept] = useState<DepartmentRecord | null>(null);
  const [deleteConfirmDept, setDeleteConfirmDept] = useState<DepartmentRecord | null>(null);
  const [deleteSuccessMsg, setDeleteSuccessMsg] = useState<string | null>(null);

  const [linkDocModalOpen, setLinkDocModalOpen] = useState(false);
  const [addSvcModalOpen, setAddSvcModalOpen] = useState(false);
  const [existingSvcId, setExistingSvcId] = useState('');
  const [svcCode, setSvcCode] = useState('');
  const [svcName, setSvcName] = useState('');
  const [svcCat, setSvcCat] = useState<DeptService['category']>('Procedure');
  const [svcConsent, setSvcConsent] = useState<ConsentOption>('None');
  const [svcBaseRate, setSvcBaseRate] = useState<number>(0);
  const [svcGst, setSvcGst] = useState<GstOption>('Exempt');
  const [svcLinkedDepts, setSvcLinkedDepts] = useState<string[]>([]);

  useEffect(() => {
    fetch('/api/departments')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.departments) {
          setDepartments(data.departments);
          setDoctors(data.doctors || []);
          setServices(data.services || []);
          setSelectedDeptId(data.departments[1]?.id || data.departments[0]?.id || null);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const kpis = useMemo(() => {
    const clinical = departments.filter((d) => !d.isSupportOrAdmin);
    const liveQueues = clinical.filter((d) => d.enableLiveQueue).length;
    const mappedDoctors = doctors.filter((d) => d.departments.length > 0).length;
    const activeNurses = new Set(clinical.map((d) => d.nursingLeadName).filter(Boolean)).size;
    const dailyCap = clinical.filter((d) => d.status === 'Active').reduce((s, d) => s + d.dailyTokenCap, 0);
    const issuedToday = clinical.reduce((s, d) => s + d.issuedToday, 0);
    const linkedSvcs = services.filter((s) => s.linkedDeptIds.length > 0).length;
    return {
      clinicalCount: clinical.length,
      liveQueues,
      mappedDoctors,
      activeNurses,
      dailyCap,
      issuedToday,
      linkedSvcs,
      totalSvcs: services.length,
    };
  }, [departments, doctors, services]);

  const filteredDepts = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return departments.filter((d) => {
      if (!showSupportAdmin && d.isSupportOrAdmin) return false;
      if (deptFilterId && d.id !== deptFilterId) return false;
      if (statusFilter !== 'All' && d.status !== statusFilter) return false;
      if (q && !`${d.name} ${d.code} ${d.queuePrefix} ${d.floorLocation}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [departments, showSupportAdmin, deptFilterId, statusFilter, searchQ]);

  const selectedDept = useMemo(
    () => departments.find((d) => d.id === selectedDeptId) || null,
    [departments, selectedDeptId]
  );

  const deptDoctors = useMemo(() => {
    if (!selectedDept) return [];
    return doctors.filter((doc) => doc.departments.some((x) => x.deptId === selectedDept.id));
  }, [doctors, selectedDept]);

  const unlinkedDoctors = useMemo(() => {
    if (!selectedDept) return [];
    return doctors.filter((doc) => !doc.departments.some((x) => x.deptId === selectedDept.id));
  }, [doctors, selectedDept]);

  const deptServices = useMemo(() => {
    if (!selectedDept) return [];
    return services.filter((s) => s.linkedDeptIds.includes(selectedDept.id));
  }, [services, selectedDept]);

  const openCreateDept = () => {
    setEditMode('create');
    setFormDept({
      id: '',
      name: '',
      code: '',
      queuePrefix: '',
      clinicalCategory: 'Clinical',
      type: 'Specialty',
      status: 'Active',
      hodDoctorId: null,
      description: '',
      branches: ['Kunnamangalam'],
      startingTokenNo: 1,
      dailyTokenCap: 100,
      issuedToday: 0,
      avgConsultMinutes: 10,
      priorityLogic: 'Seniors (60+) & emergencies first',
      queueMode: 'Doctor-wise queue',
      tokenSlipTitle: 'OPD TOKEN',
      revisitValidityDays: 15,
      defaultConsultFee: 500,
      floorLocation: 'Floor 1',
      buildingLocation: 'Main Block',
      revisitFee: 300,
      secondaryConsultFeeSameDay: 0,
      ledgerCategory: 'OP Consultation Income',
      gst: 'Exempt',
      rooms: ['Room 1'],
      showInOpReg: true,
      enableLiveQueue: true,
      allowCalendarBooking: true,
      pharmacyLabReferralSync: true,
      linkedOpdCounters: ['Counter 1 · Main Reception'],
      nursingLeadName: 'Sini Joseph',
      triageLabel: 'Triage 1 · Nurse Station',
      connectedWorkstations: ['Reception PC-01'],
      isSupportOrAdmin: false,
    });
    setEditModalOpen(true);
  };

  const openEditDept = (d: DepartmentRecord) => {
    setEditMode('edit');
    setFormDept({ ...d, branches: [...d.branches], rooms: [...d.rooms] });
    setEditModalOpen(true);
  };

  const handleSaveDept = async () => {
    if (!formDept || !formDept.name.trim() || !formDept.code.trim()) {
      return notify('Department name and code are required');
    }
    if (editMode === 'create') {
      const res = await fetch('/api/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formDept),
      });
      if (res.ok) {
        const data = await res.json();
        setDepartments((prev) => [...prev, data.department]);
        setSelectedDeptId(data.department.id);
        setEditModalOpen(false);
        notify('Department created');
        void refreshData();
      }
    } else {
      const res = await fetch(`/api/departments/${formDept.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formDept),
      });
      if (res.ok) {
        const data = await res.json();
        setDepartments((prev) => prev.map((d) => (d.id === formDept.id ? data.department : d)));
        setEditModalOpen(false);
        notify('Department saved');
        void refreshData();
      }
    }
  };

  const handlePatchDept = async (id: string, patch: Partial<DepartmentRecord>, msg: string) => {
    setDepartments((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    await fetch(`/api/departments/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    notify(msg);
  };

  const handleLinkDoctor = async (doctorId: string) => {
    if (!selectedDept) return;
    const res = await fetch(`/api/departments/${selectedDept.id}/link-doctor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ doctorId }),
    });
    if (res.ok) {
      const data = await res.json();
      setDoctors(data.doctors);
      setLinkDocModalOpen(false);
      notify(`Doctor linked to ${selectedDept.name}`);
    }
  };

  const handleUnlinkDoctor = async (doctorId: string) => {
    if (!selectedDept) return;
    const res = await fetch(`/api/departments/${selectedDept.id}/unlink-doctor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ doctorId }),
    });
    if (res.ok) {
      const data = await res.json();
      setDoctors(data.doctors);
      notify('Doctor unlinked');
    }
  };

  const handleSaveService = async (existingId?: string) => {
    if (!selectedDept) return;
    const res = await fetch(`/api/departments/${selectedDept.id}/services`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        existingId
          ? { existingServiceId: existingId }
          : {
              code: svcCode,
              name: svcName,
              category: svcCat,
              consent: svcConsent,
              baseRate: svcBaseRate,
              gst: svcGst,
              linkedDeptIds: svcLinkedDepts.length ? svcLinkedDepts : [selectedDept.id],
            }
      ),
    });
    if (res.ok) {
      const data = await res.json();
      setServices(data.services);
      setAddSvcModalOpen(false);
      setSvcCode('');
      setSvcName('');
      setSvcBaseRate(0);
      notify(existingId ? 'Service linked' : 'Service saved & synced to Charge Master');
    }
  };

  const computedTotalRate = useMemo(() => {
    const pct = svcGst === '5%' ? 0.05 : svcGst === '12%' ? 0.12 : svcGst === '18%' ? 0.18 : 0;
    return (svcBaseRate + svcBaseRate * pct).toFixed(2);
  }, [svcBaseRate, svcGst]);

  if (loading) {
    return <div className="p-6 text-xs text-slate-500">Loading Departments &amp; Clinical Services…</div>;
  }

  return (
    <div className="space-y-3">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2 rounded-lg bg-[#0A2540] text-white text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}

      {/* Sync Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2.5 shadow-sm">
        <span className="text-xs text-slate-600">
          Departments, doctors and service charges edited here update OP Registration, Token &amp; Queue, the
          Doctor Calendar and the Charge Master straight away.
        </span>
        <span className="text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full whitespace-nowrap">
          ✓ Two-Way Sync Active
        </span>
      </div>

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs font-bold text-slate-800">🏥 Clinical Departments</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.clinicalCount}</div>
          <div className="text-[11px] text-slate-500">{kpis.liveQueues} live OPD queues</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs font-bold text-slate-800">👨‍⚕️ Mapped Doctors</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.mappedDoctors}</div>
          <div className="text-[11px] text-slate-500">All doctors mapped</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs font-bold text-slate-800">👩‍⚕️ OPD Nursing Staff</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.activeNurses}</div>
          <div className="text-[11px] text-slate-500">assigned · {kpis.activeNurses} active nurse</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs font-bold text-slate-800">🎫 Daily Token Capacity</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.dailyCap}</div>
          <div className="text-[11px] text-slate-500">{kpis.issuedToday} issued today</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs font-bold text-slate-800">📇 Linked Service Charges</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{kpis.linkedSvcs}</div>
          <div className="text-[11px] text-slate-500">of {kpis.totalSvcs} in Charge Master</div>
        </div>
      </div>

      {/* Master-Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[285px_minmax(0,1fr)] gap-3.5 items-start">
        {/* Left List */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5">
          <div className="text-xs font-extrabold text-slate-900">Departments &amp; Specialities</div>
          <select
            value={deptFilterId}
            onChange={(e) => setDeptFilterId(e.target.value)}
            className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <div className="flex-1 flex items-center gap-1.5 border border-slate-200 rounded-lg px-2 py-1">
              <Search className="w-3.5 h-3.5 text-slate-400" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search"
                className="w-full text-xs focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-white"
            >
              <option value="All">All</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <div className="space-y-2 max-h-[520px] overflow-y-auto pr-0.5">
            {filteredDepts.map((d) => {
              const isSelected = d.id === selectedDeptId;
              const docCount = doctors.filter((doc) => doc.departments.some((x) => x.deptId === d.id)).length;
              return (
                <div
                  key={d.id}
                  onClick={() => setSelectedDeptId(d.id)}
                  className={`border rounded-lg p-2.5 cursor-pointer transition-colors ${
                    d.status === 'Inactive' ? 'opacity-60' : ''
                  } ${
                    isSelected
                      ? 'border-amber-700 bg-amber-50/70 shadow-[inset_3px_0_0_#b45309]'
                      : 'border-slate-200 bg-white hover:border-blue-400'
                  }`}
                >
                  <div className="text-[13px] font-bold text-slate-900">{d.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Code: {d.code} · Prefix: {d.queuePrefix} · {d.floorLocation}
                  </div>
                  <div className="mt-1.5 inline-block text-[11px] font-bold text-[#0A2540] bg-slate-100 rounded px-2 py-0.5">
                    {tokenRange(d)}
                  </div>
                  <div className="flex items-center gap-2.5 text-[11px] text-slate-500 mt-1.5">
                    <span>👨‍⚕️ {docCount} Dr</span>
                    <span>👩‍⚕️ 1 Nurse</span>
                    <span>Revisit {d.revisitValidityDays}d</span>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            onClick={openCreateDept}
            className="w-full py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            + Add department (full form)
          </button>

          <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showSupportAdmin}
              onChange={(e) => setShowSupportAdmin(e.target.checked)}
            />
            Show support &amp; admin departments (
            {departments.filter((d) => d.isSupportOrAdmin).length})
          </label>
        </div>

        {/* Right Detail Pane */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          {!selectedDept ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Select a department from the list to view details.
            </div>
          ) : (
            <>
              {/* Detail Header */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold text-slate-900">{selectedDept.name}</h2>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        selectedDept.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {selectedDept.status}
                    </span>
                    <span className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {selectedDept.type}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[11.5px] text-slate-500 mt-1.5">
                    <span>
                      Code <strong className="text-slate-800">{selectedDept.code}</strong>
                    </span>
                    <span>
                      Floor <strong className="text-slate-800">{selectedDept.floorLocation}</strong>
                    </span>
                    <span>
                      Queue prefix <strong className="text-slate-800">{selectedDept.queuePrefix}</strong>
                    </span>
                    <span>
                      Daily token cap <strong className="text-slate-800">{selectedDept.dailyTokenCap}</strong>
                    </span>
                    <span>
                      <strong className="text-slate-800">{selectedDept.issuedToday}</strong> used
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[11.5px] text-slate-500 mt-1">
                    <span>
                      Default consult fee{' '}
                      <strong className="text-slate-800">₹{selectedDept.defaultConsultFee.toFixed(2)}</strong>
                    </span>
                    <span>
                      Revisit <strong className="text-slate-800">{selectedDept.revisitValidityDays} days</strong> ·{' '}
                      <strong className="text-slate-800">₹{selectedDept.revisitFee.toFixed(2)}</strong>
                    </span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => openEditDept(selectedDept)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit Department
                  </button>
                  {currentUser?.role === 'super_admin' && (
                    <button
                      onClick={() => setDeleteConfirmDept(selectedDept)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                  <button
                    onClick={() => setLinkDocModalOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Link Doctor
                  </button>
                  <button
                    onClick={() => {
                      setSvcLinkedDepts([selectedDept.id]);
                      setAddSvcModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Service Charge
                  </button>
                  <button
                    onClick={() => setActiveTab('queue')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" /> Queue Rules
                  </button>
                </div>
              </div>

              {/* 5 Tabs */}
              <div className="flex gap-5 border-b border-slate-200 my-3 overflow-x-auto">
                {(
                  [
                    ['doctors', `Assigned Doctors & Schedules (${deptDoctors.length})`],
                    ['services', `Linked OPD Services & Charges (${deptServices.length})`],
                    ['staff', 'Assigned Staff & Counters'],
                    ['queue', 'Queue Rules & Room Mapping'],
                    ['subclinics', 'Sub-Clinics & Packages'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setActiveTab(k)}
                    className={`pb-2 text-xs font-bold whitespace-nowrap border-b-2 cursor-pointer ${
                      activeTab === k
                        ? 'text-amber-700 border-amber-700'
                        : 'text-slate-500 border-transparent hover:text-slate-800'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {/* Tab 1: Assigned Doctors & Schedules */}
              {activeTab === 'doctors' && (
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                    MAPPED CONSULTANTS &amp; OPD SCHEDULES
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-[11px] text-slate-500">
                          <th className="py-2 pr-2">Doctor name &amp; speciality</th>
                          <th className="py-2 px-2">Reg no</th>
                          <th className="py-2 px-2">Room</th>
                          <th className="py-2 px-2">Consultation fee + revisit fee</th>
                          <th className="py-2 px-2">OPD timings &amp; schedule</th>
                          <th className="py-2 px-2">Daily cap (tokens)</th>
                          <th className="py-2 px-2">Queue status</th>
                          <th className="py-2 pl-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {deptDoctors.map((doc) => {
                          const link = doc.departments.find((x) => x.deptId === selectedDept.id);
                          const otherDepts = doc.departments
                            .filter((x) => x.deptId !== selectedDept.id)
                            .map((x) => departments.find((d) => d.id === x.deptId)?.name)
                            .filter(Boolean);
                          return (
                            <tr key={doc.id}>
                              <td className="py-2.5 pr-2">
                                <div className="font-bold text-slate-900">{doc.name}</div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <span className="text-[11px] text-slate-500">{doc.qualification}</span>
                                  {link?.isPrimary && (
                                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 rounded-full">
                                      Primary
                                    </span>
                                  )}
                                </div>
                                {otherDepts.length > 0 && (
                                  <div className="text-[10.5px] text-slate-400">
                                    Also in {otherDepts.join(', ')}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-2 text-slate-500">{doc.regNo || 'Not set'}</td>
                              <td className="py-2.5 px-2 font-medium text-slate-800">
                                {doc.roomByDept[selectedDept.id] || 'Room 1'}
                              </td>
                              <td className="py-2.5 px-2">
                                <div className="font-semibold text-slate-900">
                                  ₹{selectedDept.defaultConsultFee.toFixed(2)}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  Revisit ₹{selectedDept.revisitFee.toFixed(2)}
                                </div>
                              </td>
                              <td className="py-2.5 px-2">
                                <div className="text-slate-800">
                                  {doc.scheduleByDept[selectedDept.id] || 'Mon–Sat 09:00–13:00'}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {doc.slotMinutesByDept[selectedDept.id] || 15} min slots
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-slate-700">
                                {doc.dailyCapByDept[selectedDept.id] || 40} ·{' '}
                                {doc.issuedTodayByDept[selectedDept.id] || 0} today
                              </td>
                              <td className="py-2.5 px-2">
                                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold">
                                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                  Live
                                </span>
                              </td>
                              <td className="py-2.5 pl-2">
                                <div className="flex gap-1">
                                  <button
                                    onClick={() => notify(`Editing ${doc.name}`)}
                                    className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] font-semibold"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    onClick={() => handleUnlinkDoctor(doc.id)}
                                    className="px-2 py-1 rounded border border-slate-200 bg-slate-50 text-[11px] font-semibold text-red-600"
                                  >
                                    Unlink
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 2: Linked OPD Services & Charges */}
              {activeTab === 'services' && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-left text-[11px] text-slate-500">
                        <th className="py-2 pr-2">Service name</th>
                        <th className="py-2 px-2">Category</th>
                        <th className="py-2 px-2">Consent</th>
                        <th className="py-2 px-2">Base rate ₹</th>
                        <th className="py-2 px-2">GST</th>
                        <th className="py-2 px-2">Total rate ₹</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {deptServices.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 pr-2">
                            <div className="font-bold text-slate-900">{s.name}</div>
                            <div className="text-[11px] text-slate-500">{s.code}</div>
                          </td>
                          <td className="py-2 px-2">
                            <span className="text-[11px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                              {s.category}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-slate-600">{s.consent}</td>
                          <td className="py-2 px-2">₹{s.baseRate.toFixed(2)}</td>
                          <td className="py-2 px-2">{s.gst}</td>
                          <td className="py-2 px-2 font-bold text-slate-900">₹{s.totalRate.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 3: Assigned Staff & Counters */}
              {activeTab === 'staff' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="border border-slate-200 rounded-lg p-3">
                    <div className="font-bold text-slate-800 mb-1">Nursing Lead</div>
                    <div className="text-slate-600">{selectedDept.nursingLeadName}</div>
                  </div>
                  <div className="border border-slate-200 rounded-lg p-3">
                    <div className="font-bold text-slate-800 mb-1">OPD Counters &amp; Triage</div>
                    <div className="text-slate-600">
                      {selectedDept.linkedOpdCounters.join(', ')} · {selectedDept.triageLabel}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: Queue Rules & Room Mapping */}
              {activeTab === 'queue' && (
                <div className="space-y-4 text-xs">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                      TOKEN &amp; QUEUE RULES
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                      <label className="flex flex-col gap-1 font-semibold text-slate-700">
                        Queue prefix *
                        <input
                          value={selectedDept.queuePrefix}
                          onChange={(e) =>
                            setDepartments((prev) =>
                              prev.map((d) =>
                                d.id === selectedDept.id ? { ...d, queuePrefix: e.target.value.toUpperCase() } : d
                              )
                            )
                          }
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold text-slate-700">
                        Starting token no. *
                        <input
                          type="number"
                          value={selectedDept.startingTokenNo}
                          onChange={(e) =>
                            setDepartments((prev) =>
                              prev.map((d) =>
                                d.id === selectedDept.id
                                  ? { ...d, startingTokenNo: Number(e.target.value) || 1 }
                                  : d
                              )
                            )
                          }
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold text-slate-700">
                        Max daily token capacity *
                        <input
                          type="number"
                          value={selectedDept.dailyTokenCap}
                          onChange={(e) =>
                            setDepartments((prev) =>
                              prev.map((d) =>
                                d.id === selectedDept.id
                                  ? { ...d, dailyTokenCap: Number(e.target.value) || 1 }
                                  : d
                              )
                            )
                          }
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold text-slate-700">
                        Avg consultation time (min) *
                        <input
                          type="number"
                          value={selectedDept.avgConsultMinutes}
                          onChange={(e) =>
                            setDepartments((prev) =>
                              prev.map((d) =>
                                d.id === selectedDept.id
                                  ? { ...d, avgConsultMinutes: Number(e.target.value) || 5 }
                                  : d
                              )
                            )
                          }
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 mt-3">
                      <button
                        onClick={() =>
                          handlePatchDept(
                            selectedDept.id,
                            {
                              queuePrefix: selectedDept.queuePrefix,
                              startingTokenNo: selectedDept.startingTokenNo,
                              dailyTokenCap: selectedDept.dailyTokenCap,
                              avgConsultMinutes: selectedDept.avgConsultMinutes,
                            },
                            'Queue rules saved'
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                      >
                        💾 Save Queue Rules
                      </button>
                      <span className="text-[11px] text-slate-500">
                        Today: {selectedDept.issuedToday} of {selectedDept.dailyTokenCap} tokens issued · range{' '}
                        {tokenRange(selectedDept)} · next {selectedDept.queuePrefix}-
                        {pad2(selectedDept.startingTokenNo + selectedDept.issuedToday)} · est. wait per patient ≈{' '}
                        {selectedDept.avgConsultMinutes} min
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                      ASSIGNED ROOMS / CUBICLES
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {ALL_ROOMS.map((rm) => {
                        const active = selectedDept.rooms.includes(rm);
                        return (
                          <button
                            key={rm}
                            onClick={() => {
                              const nextRooms = active
                                ? selectedDept.rooms.filter((r) => r !== rm)
                                : [...selectedDept.rooms, rm];
                              handlePatchDept(selectedDept.id, { rooms: nextRooms }, 'Room updated');
                            }}
                            className={`px-3 py-1.5 rounded-full border font-semibold cursor-pointer ${
                              active
                                ? 'bg-amber-50 border-amber-400 text-amber-900'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            🚪 {rm}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                      FRONTEND VISIBILITY
                    </div>
                    <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg px-3">
                      {(
                        [
                          ['showInOpReg', 'Show department in OP Registration', ''],
                          ['enableLiveQueue', 'Enable live token & queue', ''],
                          ['allowCalendarBooking', 'Allow appointment / calendar booking', ''],
                          [
                            'pharmacyLabReferralSync',
                            'Pharmacy & Lab referral sync',
                            'On: oral prescriptions go to OPD Billing Log → Sent to Pharmacy.',
                          ],
                        ] as const
                      ).map(([key, label, sub]) => (
                        <div key={key} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <div className="font-semibold text-slate-800">{label}</div>
                            {sub && <div className="text-[11px] text-slate-500">{sub}</div>}
                          </div>
                          <input
                            type="checkbox"
                            checked={selectedDept[key]}
                            onChange={(e) =>
                              handlePatchDept(selectedDept.id, { [key]: e.target.checked }, 'Visibility updated')
                            }
                            className="accent-emerald-600 w-4 h-4"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 5: Sub-Clinics & Packages */}
              {activeTab === 'subclinics' && (
                <div className="p-6 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                  No sub-clinics or packages configured for {selectedDept.name} yet.
                </div>
              )}

              {/* Footer 4 Info Boxes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 mt-4 pt-3 border-t border-slate-200 text-xs">
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    LINKED OPD COUNTERS
                  </span>
                  <strong className="text-slate-800">{selectedDept.linkedOpdCounters.join(', ')}</strong>
                </div>
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    ASSIGNED NURSING LEAD
                  </span>
                  <strong className="text-slate-800">{selectedDept.nursingLeadName}</strong>
                </div>
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    TRIAGE
                  </span>
                  <strong className="text-slate-800">{selectedDept.triageLabel}</strong>
                </div>
                <div className="bg-slate-50 rounded-lg p-2.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    CONNECTED WORKSTATIONS
                  </span>
                  <strong className="text-slate-800">{selectedDept.connectedWorkstations.join(', ')}</strong>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Edit / Add Department Modal */}
      {editModalOpen && formDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end">
          <div className="bg-white w-full max-w-5xl h-full flex flex-col shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {editMode === 'create' ? 'Add Department' : 'Edit Department'}
                </h3>
                <p className="text-xs text-slate-500">
                  {formDept.name || 'New Department'} · Saved changes sync to OP Registration, Token &amp; Queue,
                  Doctor Calendar and the Charge Master
                </p>
              </div>
              <button onClick={() => setEditModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5 text-xs">
              <div className="space-y-4">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  1 · BASIC INFORMATION
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 font-semibold">
                    Department name *
                    <input
                      value={formDept.name}
                      onChange={(e) => setFormDept({ ...formDept, name: e.target.value })}
                      className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                    />
                  </label>
                  <label className="flex flex-col gap-1 font-semibold">
                    Department code *
                    <div className="flex gap-1.5">
                      <input
                        value={formDept.code}
                        onChange={(e) => setFormDept({ ...formDept, code: e.target.value.toUpperCase() })}
                        className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setFormDept({
                            ...formDept,
                            code: formDept.name
                              .replace(/[^a-zA-Z0-9]/g, '')
                              .slice(0, 4)
                              .toUpperCase(),
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" /> Auto
                      </button>
                    </div>
                  </label>
                  <label className="flex flex-col gap-1 font-semibold">
                    Clinical category *
                    <select
                      value={formDept.clinicalCategory}
                      onChange={(e) => setFormDept({ ...formDept, clinicalCategory: e.target.value as ClinicalCategory })}
                      className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
                    >
                      <option value="Clinical">Clinical</option>
                      <option value="Surgical">Surgical</option>
                      <option value="Diagnostic">Diagnostic</option>
                      <option value="Support">Support</option>
                      <option value="Admin">Admin</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 font-semibold">
                    Type *
                    <select
                      value={formDept.type}
                      onChange={(e) => setFormDept({ ...formDept, type: e.target.value as DeptType })}
                      className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
                    >
                      <option value="Specialty">Specialty</option>
                      <option value="Non-Specialty">Non-Specialty</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 font-semibold">
                    Head of department (HOD)
                    <input
                      value={formDept.hodDoctorId ?? ''}
                      onChange={(e) => setFormDept({ ...formDept, hodDoctorId: e.target.value.trim() || null })}
                      placeholder="- None -"
                      className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                    />
                  </label>
                  <label className="flex items-center gap-2 font-semibold pt-4 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formDept.status === 'Active'}
                      onChange={(e) => setFormDept({ ...formDept, status: e.target.checked ? 'Active' : 'Inactive' })}
                    />
                    Active
                  </label>
                </div>
                <label className="flex flex-col gap-1 font-semibold">
                  Description
                  <textarea
                    rows={2}
                    value={formDept.description}
                    onChange={(e) => setFormDept({ ...formDept, description: e.target.value })}
                    placeholder="Services offered, location in the clinic..."
                    className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                  />
                </label>
                <div>
                  <div className="font-semibold mb-1.5">Branches * (select all that apply)</div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_BRANCHES.map((b) => {
                      const on = formDept.branches.includes(b);
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() =>
                            setFormDept({
                              ...formDept,
                              branches: on
                                ? formDept.branches.filter((x) => x !== b)
                                : [...formDept.branches, b],
                            })
                          }
                          className={`px-3 py-1 rounded-full border font-semibold cursor-pointer ${
                            on ? 'bg-[#0A2540] border-[#0A2540] text-white' : 'bg-white border-slate-200'
                          }`}
                        >
                          {on ? '✓ ' : ''}
                          {b}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    2 · TOKEN &amp; QUEUE MANAGEMENT RULES
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="flex flex-col gap-1 font-semibold">
                      Queue prefix *
                      <input
                        value={formDept.queuePrefix}
                        onChange={(e) => setFormDept({ ...formDept, queuePrefix: e.target.value.toUpperCase() })}
                        className="border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono uppercase"
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-semibold">
                      Starting token no. *
                      <input
                        type="number"
                        min={1}
                        value={formDept.startingTokenNo}
                        onChange={(e) => setFormDept({ ...formDept, startingTokenNo: Number(e.target.value) || 1 })}
                        className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-semibold">
                      Max daily token capacity *
                      <input
                        type="number"
                        min={1}
                        value={formDept.dailyTokenCap}
                        onChange={(e) => setFormDept({ ...formDept, dailyTokenCap: Number(e.target.value) || 100 })}
                        className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-semibold">
                      Avg consultation time (min) *
                      <input
                        type="number"
                        min={1}
                        value={formDept.avgConsultMinutes}
                        onChange={(e) => setFormDept({ ...formDept, avgConsultMinutes: Number(e.target.value) || 10 })}
                        className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                      />
                    </label>
                    <label className="flex flex-col gap-1 font-semibold">
                      Priority logic
                      <select
                        value={formDept.priorityLogic}
                        onChange={(e) => setFormDept({ ...formDept, priorityLogic: e.target.value as PriorityLogic })}
                        className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
                      >
                        <option value="Seniors (60+) & emergencies first">Seniors (60+) &amp; emergencies first</option>
                        <option value="Emergency first only">Emergency first only</option>
                        <option value="FIFO">FIFO</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1 font-semibold">
                      Queue mode
                      <select
                        value={formDept.queueMode}
                        onChange={(e) => setFormDept({ ...formDept, queueMode: e.target.value as QueueMode })}
                        className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
                      >
                        <option value="Doctor-wise queue">Doctor-wise queue</option>
                        <option value="Department-wise queue">Department-wise queue</option>
                        <option value="Token-less">Token-less</option>
                      </select>
                    </label>
                  </div>
                  <label className="flex flex-col gap-1 font-semibold">
                    Token slip title
                    <input
                      value={formDept.tokenSlipTitle}
                      onChange={(e) => setFormDept({ ...formDept, tokenSlipTitle: e.target.value })}
                      placeholder="Blank = OPD TOKEN · department name"
                      className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                    />
                  </label>
                </div>
              </div>

              {/* Live Summary Card */}
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50 space-y-2 h-fit">
                <div className="font-bold text-slate-800">📋 Department summary</div>
                <div className="flex items-center gap-2">
                  <div className="px-2 py-1 rounded bg-[#0A2540] text-white font-bold">
                    {formDept.code || 'CODE'}
                  </div>
                  <div className="font-bold text-slate-900">{formDept.name || 'New Department'}</div>
                </div>
                <div className="text-[11px] text-slate-600 space-y-1">
                  <div>
                    <strong>Branches:</strong> {formDept.branches.join(', ') || '—'}
                  </div>
                  <div>
                    <strong>Token range:</strong> {tokenRange(formDept)}
                  </div>
                  <div>
                    <strong>Fees:</strong> New ₹{formDept.defaultConsultFee.toFixed(2)} · Revisit ₹
                    {formDept.revisitFee.toFixed(2)} ({formDept.revisitValidityDays} days)
                  </div>
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setEditModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveDept}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
              >
                💾 Save Department
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Link Doctor Modal */}
      {linkDocModalOpen && selectedDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl p-5 space-y-3 text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Add / link doctor · {selectedDept.name}
                </h3>
                <p className="text-slate-500">Link an existing doctor or create a new one</p>
              </div>
              <button onClick={() => setLinkDocModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {unlinkedDoctors.map((doc) => (
                <div key={doc.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{doc.name}</div>
                    <div className="text-slate-500">{doc.qualification}</div>
                  </div>
                  <button
                    onClick={() => handleLinkDoctor(doc.id)}
                    className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold"
                  >
                    Link →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Add Service Charge Modal */}
      {addSvcModalOpen && selectedDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl p-5 space-y-3 text-xs">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Add service charge</h3>
                <p className="text-slate-500">
                  Link an existing service to {selectedDept.name} or create a new one
                </p>
              </div>
              <button onClick={() => setAddSvcModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="flex gap-2">
              <select
                value={existingSvcId}
                onChange={(e) => setExistingSvcId(e.target.value)}
                className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5"
              >
                <option value="">Choose from Charge Master…</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (₹{s.totalRate})
                  </option>
                ))}
              </select>
              <button
                disabled={!existingSvcId}
                onClick={() => handleSaveService(existingSvcId)}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-40"
              >
                Link
              </button>
            </div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 pt-2">
              OR CREATE A NEW SERVICE
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 font-semibold">
                Service code *
                <input
                  value={svcCode}
                  onChange={(e) => setSvcCode(e.target.value.toUpperCase())}
                  placeholder="AUTO IF BLANK"
                  className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                />
              </label>
              <label className="flex flex-col gap-1 font-semibold">
                Service name *
                <input
                  value={svcName}
                  onChange={(e) => setSvcName(e.target.value)}
                  placeholder="e.g. ECG (12-lead)"
                  className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                />
              </label>
              <label className="flex flex-col gap-1 font-semibold">
                Service category *
                <select
                  value={svcCat}
                  onChange={(e) => setSvcCat(e.target.value as any)}
                  className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                >
                  <option value="Procedure">Procedure</option>
                  <option value="Diagnostic">Diagnostic</option>
                  <option value="Consultation">Consultation</option>
                  <option value="Therapy">Therapy</option>
                  <option value="Nursing">Nursing</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 font-semibold">
                Consent
                <select
                  value={svcConsent}
                  onChange={(e) => setSvcConsent(e.target.value as any)}
                  className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                >
                  <option value="None">None</option>
                  <option value="Written">Written</option>
                  <option value="Verbal">Verbal</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 font-semibold">
                Base rate ₹ *
                <input
                  type="number"
                  value={svcBaseRate}
                  onChange={(e) => setSvcBaseRate(Number(e.target.value) || 0)}
                  className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                />
              </label>
              <label className="flex flex-col gap-1 font-semibold">
                GST
                <select
                  value={svcGst}
                  onChange={(e) => setSvcGst(e.target.value as any)}
                  className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                >
                  <option value="Exempt">Exempt</option>
                  <option value="5%">5%</option>
                  <option value="12%">12%</option>
                  <option value="18%">18%</option>
                </select>
              </label>
            </div>
            <div className="text-right font-bold text-slate-900">Total rate: ₹{computedTotalRate}</div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setAddSvcModalOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold"
              >
                Cancel
              </button>
              <button
                disabled={!svcName.trim()}
                onClick={() => handleSaveService()}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold disabled:opacity-40"
              >
                💾 Save &amp; Sync
              </button>
            </div>
          </div>
        </div>
      )}
      {deleteConfirmDept && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-rose-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-rose-700">Warning: Delete Department?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Are you sure you want to permanently delete <strong>{deleteConfirmDept.name}</strong> ({deleteConfirmDept.code})? This action cannot be undone.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmDept(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmDept(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = deleteConfirmDept;
                  setDeleteConfirmDept(null);
                  const res = await fetch(`/api/departments/${target.id}`, { method: 'DELETE' });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    return notify(data.error || 'Failed to delete department');
                  }
                  const remaining = departments.filter((d) => d.id !== target.id);
                  setDepartments(remaining);
                  setSelectedDeptId(remaining[0]?.id || null);
                  setDeleteSuccessMsg(`Department "${target.name}" (${target.code}) deleted.`);
                  setTimeout(() => setDeleteSuccessMsg(null), 4000);
                  void refreshData();
                }}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Delete Department
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteSuccessMsg && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold shadow-lg flex items-center gap-2">
          <Trash2 className="w-4 h-4" />
          <span>{deleteSuccessMsg}</span>
        </div>
      )}
    </div>
  );
};
