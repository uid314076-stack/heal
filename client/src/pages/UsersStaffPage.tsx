import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell';
import {
  ArrowLeftRight,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  X,
  Zap,
} from 'lucide-react';

type StaffRoleName = string;

interface PermDef {
  k: string;
  l: string;
}

interface CustomRole {
  name: string;
  codePrefix: string;
  defaultPerms: Record<string, boolean>;
}

interface StaffUser {
  id: string;
  name: string;
  qualification?: string;
  role: StaffRoleName;
  dept: string;
  branch: string;
  mobile: string;
  email: string;
  emp: string;
  username?: string;
  assignedRoom?: string;
  queuePrefix?: string;
  opdSlots?: number;
  disabled: boolean;
  locked: boolean;
  mustChg: boolean;
  pinSet: boolean;
  pwdSet: boolean;
  twofa: boolean;
  roleDefault: boolean;
  perms?: Record<string, boolean>;
  linkedDoctor?: string | null;
  sessions: number;
  invited: boolean;
  isMe?: boolean;
}

interface LoginEvent {
  id: string;
  uid: string;
  ts: number;
  action: string;
  detail: string;
}

interface AuditEvent {
  id: string;
  ts: number;
  type: string;
  activity: string;
  byName: string;
  target: string;
}

const MODULES: PermDef[] = [
  { k: 'op', l: 'OP Registration' },
  { k: 'queue', l: 'Token & Queue' },
  { k: 'calendar', l: 'Doctor Calendar' },
  { k: 'patients', l: 'Patient Search' },
  { k: 'followup', l: 'Follow-up' },
  { k: 'nurse', l: 'Nursing' },
  { k: 'emr', l: 'Clinical EMR' },
  { k: 'billing', l: 'OPD Billing Log' },
  { k: 'reports', l: 'Reports' },
  { k: 'settings', l: 'System Settings' },
];

const ROLE_DEFAULTS: Record<string, Record<string, boolean>> = {
  Doctor: { op: true, queue: true, calendar: true, patients: true, followup: true, nurse: true, emr: true, billing: false, reports: true, settings: false },
  Nurse: { op: true, queue: true, calendar: false, patients: true, followup: true, nurse: true, emr: false, billing: false, reports: false, settings: false },
  Receptionist: { op: true, queue: true, calendar: true, patients: true, followup: true, nurse: false, emr: false, billing: true, reports: true, settings: false },
  Accountant: { op: false, queue: false, calendar: false, patients: true, followup: false, nurse: false, emr: false, billing: true, reports: true, settings: false },
  Admin: Object.fromEntries(MODULES.map((m) => [m.k, true])),
};

const ROLE_PREFIX: Record<string, string> = {
  Doctor: 'EMP-DOC',
  Nurse: 'EMP-NUR',
  Receptionist: 'EMP-REC',
  Accountant: 'EMP-ACC',
  Admin: 'EMP-ADM',
};

const DEPT_PREFIX: Record<string, string> = {
  'General RMO (MBBS)': 'RM',
  'General Medicine': 'GM',
  Orthopaedics: 'OR',
  Pulmonology: 'PL',
  Aesthetic: 'AE',
};

const DEPTS = ['General RMO (MBBS)', 'General Medicine', 'Orthopaedics', 'Pulmonology', 'Aesthetic', 'Administration'];
const BRANCHES = ['Kunnamangalam', 'Beach Road (Calicut)', 'Kuttikkatoor'];
const ROOMS = ['Room 1', 'Room 2', 'Room 3'];

const now = Date.now();
const INITIAL_USERS: StaffUser[] = [
  {
    id: 'u_rec_14',
    name: 'Anjali P',
    role: 'Receptionist',
    dept: '',
    branch: 'Kunnamangalam',
    mobile: '',
    email: '',
    emp: 'EMP-REC-014',
    username: '',
    disabled: false,
    locked: false,
    mustChg: false,
    pinSet: false,
    pwdSet: false,
    twofa: false,
    roleDefault: true,
    sessions: 0,
    invited: true,
    isMe: true,
  },
  {
    id: 'u_doc_03',
    name: 'Dr. Ananya Nair',
    qualification: 'MBBS',
    role: 'Doctor',
    dept: 'General RMO (MBBS)',
    branch: 'Kunnamangalam',
    mobile: '9876543210',
    email: '',
    emp: 'EMP-DOC-003',
    assignedRoom: 'Room 1',
    queuePrefix: 'RM',
    opdSlots: 32,
    disabled: false,
    locked: false,
    mustChg: false,
    pinSet: false,
    pwdSet: false,
    twofa: false,
    roleDefault: true,
    sessions: 0,
    invited: true,
  },
  {
    id: 'u_doc_05',
    name: 'Dr. Arjun Krishnan',
    qualification: 'MD',
    role: 'Doctor',
    dept: 'Pulmonology',
    branch: 'Kunnamangalam',
    mobile: '9847011223',
    email: '',
    emp: 'EMP-DOC-005',
    assignedRoom: 'Room 2',
    queuePrefix: 'PL',
    opdSlots: 32,
    disabled: false,
    locked: false,
    mustChg: false,
    pinSet: false,
    pwdSet: false,
    twofa: false,
    roleDefault: true,
    sessions: 0,
    invited: true,
  },
  {
    id: 'u_doc_04',
    name: 'Dr. Kavya Suresh',
    qualification: 'MS',
    role: 'Doctor',
    dept: 'Orthopaedics',
    branch: 'Kunnamangalam',
    mobile: '9895122334',
    email: '',
    emp: 'EMP-DOC-004',
    assignedRoom: 'Room 3',
    queuePrefix: 'OR',
    opdSlots: 32,
    disabled: false,
    locked: false,
    mustChg: false,
    pinSet: false,
    pwdSet: false,
    twofa: false,
    roleDefault: true,
    sessions: 0,
    invited: true,
  },
  {
    id: 'u_doc_02',
    name: 'Dr. Rahul Menon',
    qualification: 'MD',
    role: 'Doctor',
    dept: 'General Medicine',
    branch: 'Kunnamangalam',
    mobile: '9745088990',
    email: '',
    emp: 'EMP-DOC-002',
    assignedRoom: 'Room 2',
    queuePrefix: 'GM',
    opdSlots: 32,
    disabled: false,
    locked: false,
    mustChg: false,
    pinSet: false,
    pwdSet: false,
    twofa: false,
    roleDefault: true,
    sessions: 0,
    invited: true,
  },
];

const INITIAL_LOGINS: LoginEvent[] = [
  { id: 'lg_1', uid: 'u_rec_14', ts: now - 3600_000, action: 'Signed In', detail: 'Session started' },
  { id: 'lg_2', uid: 'u_rec_14', ts: now - 7200_000, action: 'Unlocked', detail: 'Screen unlocked' },
  { id: 'lg_3', uid: 'u_rec_14', ts: now - 10800_000, action: 'Locked', detail: 'Auto-locked after 5 min idle' },
  { id: 'lg_4', uid: 'u_rec_14', ts: now - 14400_000, action: 'Signed In', detail: 'Shift SH-002 opened' },
];

const INITIAL_AUDIT: AuditEvent[] = [
  { id: 'au_1', ts: now - 1800_000, type: 'Discount applied', activity: 'Consultation discount ₹100.00 (20.0%) on fee ₹500.00', byName: 'Anjali P', target: 'u_rec_14' },
  { id: 'au_2', ts: now - 3600_000, type: 'Settings changed', activity: 'Anjali P (EMP-REC-014) saved & synced', byName: 'Anjali P', target: 'u_rec_14' },
  { id: 'au_3', ts: now - 7200_000, type: 'Sign-in', activity: 'Signed In · Session started', byName: 'Anjali P', target: 'u_rec_14' },
];

function getInitials(name: string): string {
  const parts = name.replace(/^Dr\.\s*/i, '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function fmtDate(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function fmtTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const UsersStaffPage: React.FC = () => {
  const [users, setUsers] = useState<StaffUser[]>(INITIAL_USERS);
  const [customRoles, setCustomRoles] = useState<CustomRole[]>([]);
  const [logins] = useState<LoginEvent[]>(INITIAL_LOGINS);
  const [audit, setAudit] = useState<AuditEvent[]>(INITIAL_AUDIT);

  const [selectedUid, setSelectedUid] = useState<string>('u_rec_14');
  const [detailTab, setDetailTab] = useState<'profile' | 'login' | 'dept' | 'perms' | 'activity'>('profile');

  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [searchQ, setSearchQ] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [changePinInput, setChangePinInput] = useState('');
  const [slotsSelect, setSlotsSelect] = useState<number>(32);

  // Create User & Auto-Setup Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'new' | 'existing'>('new');
  const [existingTargetId, setExistingTargetId] = useState('');
  const [cRole, setCRole] = useState<string>('Doctor');
  const [cName, setCName] = useState('');
  const [cQual, setCQual] = useState('');
  const [cMobile, setCMobile] = useState('');
  const [cBranch, setCBranch] = useState('Kunnamangalam');
  const [cEmail, setCEmail] = useState('');
  const [cDept, setCDept] = useState('');
  const [cRoom, setCRoom] = useState('');
  const [cSlots, setCSlots] = useState(32);
  const [cShowOpReg, setCShowOpReg] = useState(true);
  const [cUsername, setCUsername] = useState('');
  const [cPin, setCPin] = useState('7907');
  const [cAutoPerms, setCAutoPerms] = useState(true);
  const [cSendWa, setCSendWa] = useState(false);

  // Add Role Modal
  const [addRoleOpen, setAddRoleOpen] = useState(false);
  const [rName, setRName] = useState('');
  const [rPrefix, setRPrefix] = useState('');
  const [rPerms, setRPerms] = useState<Record<string, boolean>>({ patients: true });

  const [toast, setToast] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    fetch('/api/users-staff')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.users?.length) {
          setUsers(data.users);
          setSelectedUid(data.users[0].id);
        }
      })
      .catch(() => {});
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pendingLoginUsers = useMemo(() => users.filter((u) => !u.pinSet && !u.pwdSet), [users]);

  const counts = useMemo(() => {
    const active = users.filter((u) => !u.disabled).length;
    return {
      total: users.length,
      active,
      doctors: users.filter((u) => u.role === 'Doctor').length,
      nursing: users.filter((u) => u.role === 'Nurse').length,
      reception: users.filter((u) => u.role === 'Receptionist').length,
      accountant: users.filter((u) => u.role === 'Accountant').length,
      admin: users.filter((u) => u.role === 'Admin').length,
      pending: pendingLoginUsers.length,
    };
  }, [users, pendingLoginUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter === 'pending' && (u.pinSet || u.pwdSet)) return false;
      if (roleFilter !== 'all' && roleFilter !== 'pending' && u.role !== roleFilter) return false;
      if (deptFilter && u.dept !== deptFilter) return false;
      if (branchFilter && u.branch !== branchFilter) return false;
      if (statusFilter === 'No Login' && (u.pinSet || u.pwdSet)) return false;
      if (statusFilter === 'Active' && (!u.pinSet && !u.pwdSet)) return false;
      if (q && !`${u.name} ${u.emp} ${u.role} ${u.mobile} ${u.dept}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, roleFilter, deptFilter, branchFilter, statusFilter, searchQ]);

  const selectedUser = useMemo(() => users.find((u) => u.id === selectedUid) || null, [users, selectedUid]);

  const effectivePerm = (u: StaffUser, key: string): boolean => {
    const custom = customRoles.find((r) => r.name === u.role);
    const def = custom ? !!custom.defaultPerms[key] : ROLE_DEFAULTS[u.role]?.[key] ?? false;
    return u.perms && key in u.perms ? !!u.perms[key] : def;
  };

  const roleDefaultPerm = (role: string, key: string): boolean => {
    const custom = customRoles.find((r) => r.name === role);
    return custom ? !!custom.defaultPerms[key] : ROLE_DEFAULTS[role]?.[key] ?? false;
  };

  const handleAutoSetupAll = async () => {
    await fetch('/api/users-staff/auto-setup', { method: 'POST' }).catch(() => {});
    setUsers((prev) => prev.map((u) => ({ ...u, pinSet: true, pwdSet: true, invited: false })));
    notify(`Auto-setup completed for ${counts.pending} pending staff`);
  };

  const handleSaveAndSync = async () => {
    if (!selectedUser) return;
    await fetch(`/api/users-staff/${selectedUser.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(selectedUser),
    }).catch(() => {});
    setAudit((prev) => [
      {
        id: 'au_' + Date.now(),
        ts: Date.now(),
        type: 'Settings changed',
        activity: `${selectedUser.name} (${selectedUser.emp}) saved & synced`,
        byName: 'Anjali P',
        target: selectedUser.id,
      },
      ...prev,
    ]);
    notify(`${selectedUser.name} saved & synced`);
  };

  const handleCreateUserSubmit = async () => {
    if (createMode === 'existing' && existingTargetId) {
      setUsers((prev) =>
        prev.map((u) =>
          u.id === existingTargetId
            ? { ...u, username: cUsername || u.name.toLowerCase().replace(/\s+/g, '.'), pinSet: true, pwdSet: true, invited: false }
            : u
        )
      );
      setCreateOpen(false);
      notify('Login completed & activated');
      return;
    }
    if (!cName.trim()) return notify('Full name is required');
    const prefix = ROLE_PREFIX[cRole] || customRoles.find((r) => r.name === cRole)?.codePrefix || 'EMP-USR';
    const newUser: StaffUser = {
      id: 'u_' + Date.now(),
      name: cName.trim(),
      qualification: cQual.trim(),
      role: cRole,
      dept: cDept,
      branch: cBranch,
      mobile: cMobile.trim(),
      email: cEmail.trim(),
      emp: `${prefix}-00${users.length + 1}`,
      username: cUsername.trim() || cName.trim().toLowerCase().replace(/\s+/g, '.'),
      assignedRoom: cRoom,
      queuePrefix: DEPT_PREFIX[cDept] || '',
      opdSlots: cSlots,
      disabled: false,
      locked: false,
      mustChg: false,
      pinSet: true,
      pwdSet: true,
      twofa: false,
      roleDefault: cAutoPerms,
      sessions: 0,
      invited: false,
    };
    setUsers((prev) => [newUser, ...prev]);
    setSelectedUid(newUser.id);
    setCreateOpen(false);
    notify(`${newUser.name} created & activated (PIN: ${cPin})`);
  };

  const handleCreateRole = async () => {
    if (!rName.trim() || !rPrefix.trim()) return notify('Role name and prefix are required');
    const role: CustomRole = { name: rName.trim(), codePrefix: rPrefix.trim().toUpperCase(), defaultPerms: rPerms };
    await fetch('/api/users-staff/roles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(role),
    }).catch(() => {});
    setCustomRoles((prev) => [...prev, role]);
    setAddRoleOpen(false);
    setRName('');
    setRPrefix('');
    notify(`Role "${role.name}" created`);
  };

  return (
    <AppShell title="Users & Staff" subtitle="Logins, PINs, roles, permissions and department links in one place">
      <div className="p-4 md:p-6 max-w-[1400px] mx-auto space-y-3">
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2 rounded-lg bg-[#0A2540] text-white text-xs font-semibold shadow-lg">
            {toast}
          </div>
        )}

        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Users &amp; Staff</h1>
            <p className="text-xs text-slate-500">
              {counts.active} active of {counts.total} · logins, PINs, roles, permissions and department links in one place
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              <RefreshCw className="w-3.5 h-3.5" /> Auto-Sync Active
            </span>
            <button
              onClick={handleAutoSetupAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" /> Auto-Setup Missing Logins ({counts.pending})
            </button>
            <button
              onClick={() => {
                setCreateMode('new');
                setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Create User
            </button>
          </div>
        </div>

        {/* Search, Pills, Filters */}
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm space-y-2.5">
          <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-1.5">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              ref={searchRef}
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search name, EMP ID, role, phone or department"
              className="flex-1 text-xs focus:outline-none"
            />
            <kbd className="text-[10px] border border-slate-200 rounded px-1.5 py-0.5 text-slate-500">Ctrl K</kbd>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {[
              ['all', 'All', counts.total],
              ['Doctor', 'Doctors', counts.doctors],
              ['Nurse', 'Nursing', counts.nursing],
              ['Receptionist', 'Reception', counts.reception],
              ['Accountant', 'Accountant', counts.accountant],
              ['Admin', 'Admin', counts.admin],
            ].map(([k, lbl, cnt]) => (
              <button
                key={String(k)}
                onClick={() => setRoleFilter(String(k))}
                className={`px-3 py-1 rounded-full font-semibold border cursor-pointer ${
                  roleFilter === k ? 'bg-[#0A2540] border-[#0A2540] text-white' : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {lbl} <span className="ml-1 opacity-75">{cnt}</span>
              </button>
            ))}
            {customRoles.map((cr) => (
              <button
                key={cr.name}
                onClick={() => setRoleFilter(cr.name)}
                className={`px-3 py-1 rounded-full font-semibold border cursor-pointer ${
                  roleFilter === cr.name ? 'bg-[#0A2540] border-[#0A2540] text-white' : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {cr.name}
              </button>
            ))}
            <button
              onClick={() => setRoleFilter('pending')}
              className={`px-3 py-1 rounded-full font-semibold border cursor-pointer ${
                roleFilter === 'pending' ? 'bg-amber-600 border-amber-600 text-white' : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              ⏳ Pending Login {counts.pending}
            </button>
            <button
              onClick={() => setAddRoleOpen(true)}
              className="px-3 py-1 rounded-full font-semibold border border-dashed border-cyan-600 text-cyan-700 hover:bg-cyan-50 cursor-pointer"
            >
              + Add Role
            </button>
          </div>

          <div className="flex flex-wrap items-end gap-3 p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs">
            <span className="font-bold text-slate-700 self-center">⚙ Filters</span>
            <label className="flex flex-col gap-0.5 text-[10px] font-bold uppercase text-slate-500">
              Department
              <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded px-2 py-1 min-w-[160px]">
                <option value="">All departments</option>
                {DEPTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] font-bold uppercase text-slate-500">
              Branch
              <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded px-2 py-1 min-w-[150px]">
                <option value="">All branches</option>
                {BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-0.5 text-[10px] font-bold uppercase text-slate-500">
              Login Status
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded px-2 py-1 min-w-[130px]">
                <option value="">All</option>
                <option value="No Login">No Login</option>
                <option value="Active">PIN / Login Set</option>
              </select>
            </label>
            <button
              onClick={() => { setSearchQ(''); setDeptFilter(''); setBranchFilter(''); setStatusFilter(''); setRoleFilter('all'); }}
              className="px-2.5 py-1 rounded border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
            >
              ✕ Clear Filters
            </button>
          </div>
        </div>

        {/* Master-Detail */}
        <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-3 items-start">
          {/* Left List */}
          <div className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-2 max-h-[620px] overflow-y-auto">
            <div className="text-[11px] font-bold text-slate-500 px-1">{filteredUsers.length} users</div>
            {filteredUsers.map((u) => {
              const selected = u.id === selectedUid;
              const noLogin = !u.pinSet && !u.pwdSet;
              return (
                <div
                  key={u.id}
                  onClick={() => setSelectedUid(u.id)}
                  className={`p-2.5 rounded-xl border cursor-pointer flex gap-2.5 items-start ${
                    selected ? 'border-[#0A2540] bg-slate-50' : 'border-slate-200 bg-white hover:border-blue-400'
                  }`}
                >
                  <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-bold text-white ${u.role === 'Doctor' ? 'bg-blue-600' : 'bg-teal-600'}`}>
                    {getInitials(u.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <span className="truncate">{u.name}</span>
                      {u.isMe && <span className="text-[10px] bg-blue-100 text-blue-800 px-1.5 rounded-full">you</span>}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {u.emp} · {u.role} {u.dept ? `· ${u.dept}` : ''}
                    </div>
                    <div className="flex gap-1 mt-1">
                      <span className="text-[10px] px-2 py-0.2 rounded-full font-semibold bg-emerald-100 text-emerald-800">Active</span>
                      {noLogin && (
                        <span className="text-[10px] px-2 py-0.2 rounded-full font-semibold bg-red-100 text-red-700">No Login</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Detail Pane (5 Tabs) */}
          {selectedUser && (
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
              {/* Detail Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center text-base font-bold text-white ${selectedUser.role === 'Doctor' ? 'bg-blue-600' : 'bg-teal-600'}`}>
                    {getInitials(selectedUser.name)}
                  </div>
                  <div>
                    <div className="text-base font-bold text-slate-900">{selectedUser.name}</div>
                    <div className="text-xs text-slate-500">
                      {selectedUser.emp} · {selectedUser.role} · {selectedUser.branch}
                    </div>
                    <div className="flex gap-1.5 mt-1">
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800">Active</span>
                      {!selectedUser.pinSet && !selectedUser.pwdSet && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-semibold bg-red-100 text-red-700">No Login</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="checkbox"
                    checked={!selectedUser.disabled}
                    onChange={(e) =>
                      setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, disabled: !e.target.checked } : u)))
                    }
                    className="accent-emerald-600 w-4 h-4"
                  />
                  <button
                    onClick={() => notify(`Switched active preview to ${selectedUser.name}`)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" /> Switch To
                  </button>
                  <button
                    onClick={() => {
                      const pin = String(Math.floor(1000 + Math.random() * 9000));
                      setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, pinSet: true } : u)));
                      notify(`New PIN for ${selectedUser.name}: ${pin}`);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" /> Reset PIN
                  </button>
                  <button
                    onClick={handleSaveAndSync}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> Save &amp; Sync
                  </button>
                </div>
              </div>

              {/* 5 Tabs */}
              <div className="flex gap-5 border-b border-slate-200 overflow-x-auto text-xs font-bold">
                {(
                  [
                    ['profile', 'Profile & Role'],
                    ['login', 'Login & PIN'],
                    ['dept', 'Dept & OPD Link'],
                    ['perms', 'Permissions'],
                    ['activity', 'Activity Log'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setDetailTab(k)}
                    className={`pb-2 border-b-2 whitespace-nowrap cursor-pointer ${
                      detailTab === k ? 'border-amber-600 text-amber-700' : 'border-transparent text-slate-500'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {/* Tab 1: Profile & Role */}
              {detailTab === 'profile' && (
                <div className="space-y-4 text-xs">
                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-3">
                    <div className="font-extrabold uppercase tracking-wider text-slate-700">BASIC DETAILS</div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <label className="flex flex-col gap-1 font-semibold">
                        Full name *
                        <input
                          value={selectedUser.name}
                          onChange={(e) => setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, name: e.target.value } : u)))}
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Qualification
                        <input
                          value={selectedUser.qualification || ''}
                          onChange={(e) => setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, qualification: e.target.value } : u)))}
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Employee ID <span className="text-[10px] text-emerald-700">Auto</span>
                        <input value={selectedUser.emp} readOnly className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50" />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Mobile
                        <input
                          value={selectedUser.mobile}
                          placeholder="10-digit mobile"
                          onChange={(e) => setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, mobile: e.target.value } : u)))}
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Email
                        <input
                          value={selectedUser.email}
                          onChange={(e) => setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, email: e.target.value } : u)))}
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Branch *
                        <select
                          value={selectedUser.branch}
                          onChange={(e) => setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, branch: e.target.value } : u)))}
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        >
                          {BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: Login & PIN */}
              {detailTab === 'login' && (
                <div className="space-y-4 text-xs">
                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-3">
                    <div className="font-extrabold uppercase tracking-wider text-slate-700">QUICK LOGIN &amp; PIN</div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <label className="flex flex-col gap-1 font-semibold">
                        Username
                        <div className="flex gap-1.5">
                          <input
                            value={selectedUser.username || ''}
                            placeholder="e.g. anjali.p"
                            onChange={(e) => setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, username: e.target.value } : u)))}
                            className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5"
                          />
                          <button
                            onClick={() =>
                              setUsers((prev) =>
                                prev.map((u) => (u.id === selectedUser.id ? { ...u, username: u.name.toLowerCase().replace(/\s+/g, '.') } : u))
                              )
                            }
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-semibold"
                          >
                            Auto
                          </button>
                        </div>
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        PIN status
                        <input value={selectedUser.pinSet ? 'Set' : 'Not set'} readOnly className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50" />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Change PIN
                        <div className="flex gap-1.5">
                          <input
                            value={changePinInput}
                            onChange={(e) => setChangePinInput(e.target.value)}
                            placeholder="4 digits"
                            className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5"
                          />
                          <button
                            onClick={() => setChangePinInput(String(Math.floor(1000 + Math.random() * 9000)))}
                            className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 font-semibold"
                          >
                            Generate
                          </button>
                        </div>
                      </label>
                    </div>
                  </div>
                  <div className="border border-slate-200 rounded-xl p-3.5">
                    <div className="font-extrabold uppercase tracking-wider text-slate-700 mb-2">RECENT SIGN-INS</div>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-1.5">Date</th>
                          <th className="py-1.5">Time</th>
                          <th className="py-1.5">Action</th>
                          <th className="py-1.5">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {logins.filter((l) => l.uid === selectedUser.id).map((l) => (
                          <tr key={l.id}>
                            <td className="py-1.5">{fmtDate(l.ts)}</td>
                            <td className="py-1.5">{fmtTime(l.ts)}</td>
                            <td className="py-1.5">{l.action}</td>
                            <td className="py-1.5">{l.detail}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 3: Dept & OPD Link */}
              {detailTab === 'dept' && (
                <div className="space-y-4 text-xs">
                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-3">
                    <div className="font-extrabold uppercase tracking-wider text-slate-700">ROLE &amp; DEPARTMENT AUTO-LINK</div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <label className="flex flex-col gap-1 font-semibold">
                        System role
                        <select
                          value={selectedUser.role}
                          onChange={(e) => setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, role: e.target.value } : u)))}
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        >
                          {['Doctor', 'Nurse', 'Receptionist', 'Accountant', 'Admin', ...customRoles.map((r) => r.name)].map((r) => (
                            <option key={r} value={r}>{r}</option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Linked department
                        <select
                          value={selectedUser.dept}
                          onChange={(e) =>
                            setUsers((prev) =>
                              prev.map((u) =>
                                u.id === selectedUser.id
                                  ? { ...u, dept: e.target.value, queuePrefix: DEPT_PREFIX[e.target.value] || '' }
                                  : u
                              )
                            )
                          }
                          className="border border-slate-200 rounded-lg px-2.5 py-1.5"
                        >
                          <option value="">- None -</option>
                          {DEPTS.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Assigned room
                        <input value={selectedUser.role === 'Doctor' ? selectedUser.assignedRoom || 'Room 1' : '- (doctors only)'} readOnly className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50" />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Queue prefix
                        <input value={selectedUser.queuePrefix || '-'} readOnly className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50" />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        OPD calendar slots
                        <input value={selectedUser.role === 'Doctor' ? `${selectedUser.opdSlots || 32}/day` : '- (doctors only)'} readOnly className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50" />
                      </label>
                      <label className="flex flex-col gap-1 font-semibold">
                        Login status
                        <input value={selectedUser.pinSet ? 'Active' : 'No Login'} readOnly className="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50" />
                      </label>
                    </div>
                  </div>
                  {selectedUser.role === 'Doctor' && (
                    <div className="border border-slate-200 rounded-xl p-3.5 space-y-2">
                      <div className="font-extrabold uppercase tracking-wider text-slate-700">
                        DEPARTMENT LINKS &amp; OPD (TWO-WAY WITH DEPARTMENTS &amp; CLINICAL SERVICES)
                      </div>
                      <div className="flex items-center gap-2 pt-2">
                        <span>Calendar slots per day:</span>
                        <select value={slotsSelect} onChange={(e) => setSlotsSelect(Number(e.target.value))} className="border border-slate-200 rounded px-2 py-1">
                          {[16, 24, 32, 40, 48].map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                        <button
                          onClick={() => {
                            setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, opdSlots: slotsSelect } : u)));
                            notify(`Applied ${slotsSelect} slots/day`);
                          }}
                          className="px-2.5 py-1 rounded border border-slate-200 bg-slate-50 font-semibold"
                        >
                          Apply slots
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 4: Permissions */}
              {detailTab === 'perms' && (
                <div className="border border-slate-200 rounded-xl p-3.5 space-y-3 text-xs">
                  <div className="font-extrabold uppercase tracking-wider text-slate-700">MODULE ACCESS</div>
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-1.5">Module</th>
                        <th className="py-1.5">{selectedUser.role} default</th>
                        <th className="py-1.5">This user</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {MODULES.map((m) => (
                        <tr key={m.k}>
                          <td className="py-2 font-medium text-slate-800">{m.l}</td>
                          <td className="py-2 text-slate-500">{roleDefaultPerm(selectedUser.role, m.k) ? '✓' : '-'}</td>
                          <td className="py-2">
                            <input
                              type="checkbox"
                              checked={effectivePerm(selectedUser, m.k)}
                              onChange={(e) =>
                                setUsers((prev) =>
                                  prev.map((u) =>
                                    u.id === selectedUser.id ? { ...u, perms: { ...(u.perms || {}), [m.k]: e.target.checked } } : u
                                  )
                                )
                              }
                              className="accent-blue-600"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <button
                    onClick={() => {
                      setUsers((prev) => prev.map((u) => (u.id === selectedUser.id ? { ...u, perms: undefined } : u)));
                      notify('Reset to role defaults');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset to role defaults
                  </button>
                </div>
              )}

              {/* Tab 5: Activity Log */}
              {detailTab === 'activity' && (
                <div className="border border-slate-200 rounded-xl p-3.5 text-xs">
                  <div className="font-extrabold uppercase tracking-wider text-slate-700 mb-2">ACTIVITY LOG</div>
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-1.5">When</th>
                        <th className="py-1.5">Type</th>
                        <th className="py-1.5">Activity</th>
                        <th className="py-1.5">By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {audit.filter((a) => a.target === selectedUser.id).map((a) => (
                        <tr key={a.id}>
                          <td className="py-1.5">{fmtDate(a.ts)} {fmtTime(a.ts)}</td>
                          <td className="py-1.5">{a.type}</td>
                          <td className="py-1.5">{a.activity}</td>
                          <td className="py-1.5">{a.byName}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Create User & Auto-Setup Profile Modal */}
        {createOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden text-xs">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Create User &amp; Auto-Setup Profile</h3>
                  <p className="text-slate-500">Employee ID, login, PIN, permissions, department link and calendar slots are set up in one step</p>
                </div>
                <button onClick={() => setCreateOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="p-5 overflow-y-auto space-y-4">
                <div>
                  <div className="font-extrabold uppercase tracking-wider text-slate-700 mb-2">1 SELECT ROLE</div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {[
                      ['Doctor', 'EMP-DOC', '🩺'],
                      ['Nurse', 'EMP-NUR', '💉'],
                      ['Receptionist', 'EMP-REC', '🛎️'],
                      ['Accountant', 'EMP-ACC', '🧮'],
                      ['Admin', 'EMP-ADM', '🛡️'],
                    ].map(([r, code, ic]) => (
                      <button
                        key={r}
                        onClick={() => setCRole(r)}
                        className={`p-2.5 rounded-xl border text-center cursor-pointer ${
                          cRole === r ? 'border-[#0A2540] bg-slate-50 ring-2 ring-[#0A2540]/15' : 'border-slate-200'
                        }`}
                      >
                        <div className="text-lg">{ic}</div>
                        <div className="font-bold text-slate-900">{r}</div>
                        <div className="text-[10px] text-slate-500">{code}</div>
                      </button>
                    ))}
                    <button
                      onClick={() => { setCreateOpen(false); setAddRoleOpen(true); }}
                      className="p-2.5 rounded-xl border border-dashed border-cyan-600 text-cyan-700 text-center cursor-pointer"
                    >
                      <div className="text-lg">+</div>
                      <div className="font-bold">Add Role</div>
                      <div className="text-[10px]">Lab Tech, Pharmacist...</div>
                    </button>
                  </div>
                </div>

                <div>
                  <div className="font-extrabold uppercase tracking-wider text-slate-700 mb-2">2 LINK EXISTING OR NEW ENTRY</div>
                  <div className="flex border border-slate-200 rounded-xl overflow-hidden">
                    <button
                      onClick={() => setCreateMode('new')}
                      className={`flex-1 py-2 font-bold cursor-pointer ${createMode === 'new' ? 'bg-[#0A2540] text-white' : 'bg-white text-slate-700'}`}
                    >
                      Create Brand-New Profile
                    </button>
                    <button
                      onClick={() => setCreateMode('existing')}
                      className={`flex-1 py-2 font-bold cursor-pointer ${createMode === 'existing' ? 'bg-[#0A2540] text-white' : 'bg-white text-slate-700'}`}
                    >
                      Complete Login for Existing Doctor/Staff ({counts.pending} pending)
                    </button>
                  </div>
                  {createMode === 'existing' && (
                    <select
                      value={existingTargetId}
                      onChange={(e) => setExistingTargetId(e.target.value)}
                      className="w-full mt-2 border border-slate-200 rounded-lg px-2.5 py-1.5"
                    >
                      <option value="">Select staff member missing login / PIN…</option>
                      {pendingLoginUsers.map((u) => (
                        <option key={u.id} value={u.id}>{u.name} · {u.emp} · {u.role} · No Login</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="flex flex-col gap-1 font-semibold">Full name *<input value={cName} onChange={(e) => setCName(e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5" /></label>
                  <label className="flex flex-col gap-1 font-semibold">Qualification<input value={cQual} onChange={(e) => setCQual(e.target.value)} placeholder="e.g. MBBS, MD" className="border border-slate-200 rounded-lg px-2.5 py-1.5" /></label>
                  <label className="flex flex-col gap-1 font-semibold">Branch *<select value={cBranch} onChange={(e) => setCBranch(e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5">{BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}</select></label>
                  <label className="flex flex-col gap-1 font-semibold">Mobile number<input value={cMobile} onChange={(e) => setCMobile(e.target.value)} placeholder="10-digit mobile" className="border border-slate-200 rounded-lg px-2.5 py-1.5" /></label>
                  <label className="flex flex-col gap-1 font-semibold">Email<input value={cEmail} onChange={(e) => setCEmail(e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5" /></label>
                  <label className="flex flex-col gap-1 font-semibold">Department<select value={cDept} onChange={(e) => setCDept(e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5"><option value="">- Select -</option>{DEPTS.map((d) => <option key={d} value={d}>{d}</option>)}</select></label>
                </div>

                {cRole === 'Doctor' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                    <label className="flex flex-col gap-1 font-semibold">Consultation room<select value={cRoom} onChange={(e) => setCRoom(e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5"><option value="">- No room -</option>{ROOMS.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
                    <label className="flex flex-col gap-1 font-semibold">Daily OPD slots<select value={cSlots} onChange={(e) => setCSlots(Number(e.target.value))} className="border border-slate-200 rounded-lg px-2.5 py-1.5">{[16, 24, 32, 40].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
                    <label className="flex items-center gap-2 font-semibold pt-4"><input type="checkbox" checked={cShowOpReg} onChange={(e) => setCShowOpReg(e.target.checked)} /> Show in OP Registration &amp; Calendar</label>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 font-semibold">Username *<input value={cUsername} onChange={(e) => setCUsername(e.target.value)} className="border border-slate-200 rounded-lg px-2.5 py-1.5" /></label>
                  <label className="flex flex-col gap-1 font-semibold">
                    4-digit PIN *
                    <div className="flex gap-1.5">
                      <input value={cPin} onChange={(e) => setCPin(e.target.value)} className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono font-bold" />
                      <button onClick={() => setCPin(String(Math.floor(1000 + Math.random() * 9000)))} className="px-2.5 py-1 rounded-lg border border-slate-200 font-semibold">⟳ Regenerate</button>
                    </div>
                  </label>
                </div>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={cAutoPerms} onChange={(e) => setCAutoPerms(e.target.checked)} /> Assign default role permissions automatically</label>
                  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={cSendWa} onChange={(e) => setCSendWa(e.target.checked)} /> Send login &amp; PIN via WhatsApp / SMS on save</label>
                </div>
              </div>
              <div className="px-5 py-3 border-t border-slate-200 flex justify-end gap-2">
                <button onClick={() => setCreateOpen(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold">Cancel</button>
                <button onClick={handleCreateUserSubmit} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">
                  {createMode === 'existing' ? '✓ Complete & Activate Login' : '✓ Create & Activate Profile'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Add Role Modal */}
        {addRoleOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl p-5 space-y-4 text-xs">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Add role</h3>
                  <p className="text-slate-500">New staff role - appears in role cards, filters, dropdowns and Employee IDs straight away</p>
                </div>
                <button onClick={() => setAddRoleOpen(false)}><X className="w-4 h-4 text-slate-400" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 font-semibold">Role name *<input value={rName} onChange={(e) => setRName(e.target.value)} placeholder="e.g. Lab Technician, Pharmacist, Optometrist" className="border border-slate-200 rounded-lg px-2.5 py-1.5" /></label>
                <label className="flex flex-col gap-1 font-semibold">Role code / EMP prefix *<input value={rPrefix} onChange={(e) => setRPrefix(e.target.value.toUpperCase())} placeholder="E.G. LAB" className="border border-slate-200 rounded-lg px-2.5 py-1.5" /></label>
              </div>
              <div className="text-slate-500">Employee IDs will look like <strong>EMP-{rPrefix || 'CODE'}-001</strong>.</div>
              <div>
                <div className="font-semibold mb-2">Default module permissions</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {MODULES.map((m) => (
                    <label key={m.k} className="flex items-center gap-1.5">
                      <input type="checkbox" checked={!!rPerms[m.k]} onChange={(e) => setRPerms((p) => ({ ...p, [m.k]: e.target.checked }))} />
                      {m.l}
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setAddRoleOpen(false)} className="px-3 py-1.5 rounded-lg border border-slate-200 font-semibold">Cancel</button>
                <button onClick={handleCreateRole} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">+ Create Role</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
};
