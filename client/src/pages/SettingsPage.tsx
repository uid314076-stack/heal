import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Building2,
  Calendar,
  ChevronRight,
  CreditCard,
  Database,
  Download,
  Edit3,
  FileText,
  Globe,
  Plug,
  Plus,
  RotateCcw,
  Search,
  Settings as SettingsIcon,
  ShieldCheck,
  Sliders,
  Stethoscope,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { DepartmentsClinicalServicesPanel } from '../components/DepartmentsClinicalServicesPanel';
import { useClinic } from '../context/clinicContextCore';
import { api, errorMessage } from '../lib/api';
import { ROLE_HIERARCHY } from '../lib/rbac';
import { getAllCookiesMap } from '../lib/cookies';
import type { ClinicDatabase, StaffRole, StaffUser } from '../types/clinic';

interface SettingItemDef {
  id: string;
  label: string;
  keywords: string;
}

interface SettingCategoryDef {
  id: string;
  title: string;
  headerBg: string;
  iconBg: string;
  iconColor: string;
  icon: React.FC<{ className?: string }>;
  items: SettingItemDef[];
}

const SETTING_CATEGORIES: SettingCategoryDef[] = [
  {
    id: 'org',
    title: 'Organisation & Business',
    headerBg: 'bg-sky-50 border-b border-sky-100',
    iconBg: 'bg-sky-100',
    iconColor: 'text-sky-700',
    icon: Building2,
    items: [
      { id: 'org_profile', label: 'Organisation Profile', keywords: 'clinic name address phone gstin branding' },
      { id: 'branches', label: 'Branches & Locations', keywords: 'branch location main aesthetic clinic' },
      { id: 'depts_services', label: 'Departments & Services', keywords: 'department revisit window services aesthetic' },
      { id: 'working_hours', label: 'Working Hours & Holidays', keywords: 'session morning evening holiday schedule' },
      { id: 'subscription', label: 'Subscription & Plan', keywords: 'license plan seats billing tier' },
    ],
  },
  {
    id: 'users_sec',
    title: 'Users & Security',
    headerBg: 'bg-emerald-50 border-b border-emerald-100',
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-700',
    icon: Users,
    items: [
      { id: 'users_staff', label: 'Users & Staff', keywords: 'staff doctors nurses receptionists pharmacists roster' },
      { id: 'roles_rbac', label: 'Roles & Permissions', keywords: 'rbac hierarchy access discount refund approval' },
      { id: 'login_security', label: 'Login & Security Policies', keywords: 'pin screen lock timeout password session' },
      { id: 'audit_logs', label: 'Audit Logs', keywords: 'trail activity log user actions' },
      { id: 'session_mgmt', label: 'Session Management', keywords: 'cookies sessionstorage active user device' },
    ],
  },
  {
    id: 'patient_reg',
    title: 'Patient & Registration',
    headerBg: 'bg-violet-50 border-b border-violet-100',
    iconBg: 'bg-violet-100',
    iconColor: 'text-violet-700',
    icon: UserCheck,
    items: [
      { id: 'patient_series', label: 'Patient ID & Number Series', keywords: 'pid op code prefix sequence' },
      { id: 'op_fields', label: 'Registration Fields (OP)', keywords: 'dob age id proof guardian aadhar pan' },
      { id: 'patient_categories', label: 'Patient Categories & Types', keywords: 'new revisit renewal outpatient vip' },
      { id: 'duplicate_rules', label: 'Duplicate Patient Rules', keywords: 'mobile 10 digit phone duplicate guard' },
      { id: 'patient_docs', label: 'Patient Documents', keywords: 'consent pdf image upload retention' },
    ],
  },
  {
    id: 'clinical_cfg',
    title: 'Clinical Configuration',
    headerBg: 'bg-rose-50 border-b border-rose-100',
    iconBg: 'bg-rose-100',
    iconColor: 'text-rose-700',
    icon: Stethoscope,
    items: [
      { id: 'icd10_master', label: 'Diagnosis Master (ICD-10)', keywords: 'icd diagnosis melasma acne alopecia' },
      { id: 'complaints_master', label: 'Chief Complaint Master', keywords: 'reason complaint pigmentation hair fall' },
      { id: 'medical_history', label: 'Medical History Fields', keywords: 'allergies comorbidities chronic meds' },
      { id: 'exam_templates', label: 'Examination Templates', keywords: 'fast detailed emr protocol template' },
      { id: 'rx_med_master', label: 'Prescription & Medication Master', keywords: 'medicines fefo batches oral topical ivf neb inj' },
    ],
  },
  {
    id: 'nursing_proc',
    title: 'Nursing & Procedures',
    headerBg: 'bg-amber-50 border-b border-amber-100',
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-700',
    icon: Activity,
    items: [
      { id: 'vitals_cfg', label: 'Vitals Configuration', keywords: 'bp pulse temp celsius fahrenheit spo2 gcs fall risk' },
      { id: 'triage_cfg', label: 'Triage Classification', keywords: 'routine urgent emergency vip priority' },
      { id: 'proc_master', label: 'Procedure Master', keywords: 'hydrafacial peel laser prp mnrf consumables' },
      { id: 'consent_templates', label: 'Consent Templates', keywords: 'type 1 type 2 informed consent signature' },
      { id: 'nursing_doc', label: 'Nursing Documentation', keywords: 'med admin treatment advice zero pre-pricing' },
    ],
  },
  {
    id: 'appt_queue',
    title: 'Appointment & Queue',
    headerBg: 'bg-cyan-50 border-b border-cyan-100',
    iconBg: 'bg-cyan-100',
    iconColor: 'text-cyan-700',
    icon: Calendar,
    items: [
      { id: 'doc_slots', label: 'Doctor Availability & Slots', keywords: 'duty status available break slot duration' },
      { id: 'appt_rules', label: 'Appointment Rules', keywords: '1 per day walk-in reserved no-show cancel' },
      { id: 'queue_settings', label: 'Token & Queue Settings', keywords: 'token display payment dots auto refresh' },
      { id: 'patient_movement', label: 'Patient Movement & Status', keywords: 'stage waiting vitals doctor lab pharmacy billing' },
      { id: 'vip_priority', label: 'VIP / Priority Settings', keywords: 'vip priority rank triage boost' },
    ],
  },
  {
    id: 'billing_fin',
    title: 'Billing & Financial',
    headerBg: 'bg-teal-50 border-b border-teal-100',
    iconBg: 'bg-teal-100',
    iconColor: 'text-teal-700',
    icon: CreditCard,
    items: [
      { id: 'charge_master', label: 'Charge Master', keywords: 'rates consumables lab procedure' },
      { id: 'consult_charges', label: 'Consultation & Service Charges', keywords: 'doctor fee new revisit renewal' },
      { id: 'discount_rules', label: 'Discount & Offer Rules', keywords: '20% threshold credit authorizer cap' },
      { id: 'payment_modes', label: 'Payment Modes (Cash / UPI / Card)', keywords: 'cash upi card credit due split cash handover' },
      { id: 'invoice_series', label: 'Invoice Number Series', keywords: 'inv receipt header footer gst' },
    ],
  },
  {
    id: 'auto_comm',
    title: 'Automation & Communication',
    headerBg: 'bg-indigo-50 border-b border-indigo-100',
    iconBg: 'bg-indigo-100',
    iconColor: 'text-indigo-700',
    icon: Workflow,
    items: [
      { id: 'workflow_rules', label: 'Workflow Rules', keywords: 'outpatient skip doctor vitals auto queue' },
      { id: 'appt_reminders', label: 'Appointment Reminders', keywords: 'whatsapp sms upcoming visit reminder' },
      { id: 'followup_reminders', label: 'Follow-up Reminders', keywords: 'refill chronic no-show laser interval' },
      { id: 'comm_channels', label: 'SMS / Email / WhatsApp Settings', keywords: 'gateway channel opt-in phi safe' },
      { id: 'notif_templates', label: 'Notification Templates', keywords: 'message template variables patientname' },
    ],
  },
  {
    id: 'custom_ui',
    title: 'Customization & UI',
    headerBg: 'bg-pink-50 border-b border-pink-100',
    iconBg: 'bg-pink-100',
    iconColor: 'text-pink-700',
    icon: Sliders,
    items: [
      { id: 'module_toggles', label: 'Module Configuration (On/Off)', keywords: 'enable disable pharmacy lab observation feedback' },
      { id: 'field_settings', label: 'Field Settings (Show / Hide / Mandatory)', keywords: 'required optional fields form' },
      { id: 'custom_fields', label: 'Custom Fields & Forms', keywords: 'skin type fitzpatrick aesthetic intake' },
      { id: 'menu_nav', label: 'Menu & Navigation', keywords: 'sidebar drawer quick landing' },
      { id: 'theme_display', label: 'Theme, Language & Display', keywords: 'heal bronze ivory typography date format' },
    ],
  },
  {
    id: 'data_admin',
    title: 'Data Administration',
    headerBg: 'bg-emerald-50 border-b border-emerald-100',
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-700',
    icon: Database,
    items: [
      { id: 'import_data', label: 'Import Data (Patients / Masters)', keywords: 'csv bulk import upload patients' },
      { id: 'export_data', label: 'Export Data', keywords: 'csv export download patients invoices' },
      { id: 'backup_restore', label: 'Data Backup & Restore', keywords: 'json backup restore factory reset' },
      { id: 'data_retention', label: 'Data Retention & Archival', keywords: 'recycle bin deleted patients restore' },
      { id: 'storage_usage', label: 'Storage & Usage', keywords: 'localstorage cookies sessionstorage size' },
    ],
  },
  {
    id: 'integrations',
    title: 'Integration Centre',
    headerBg: 'bg-blue-50 border-b border-blue-100',
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-700',
    icon: Plug,
    items: [
      { id: 'connected_apps', label: 'Connected Applications', keywords: 'whatsapp razorpay lab analyzer' },
      { id: 'id_mapping', label: 'Patient ID / Visit ID Mapping', keywords: 'pid op code hl7 fhir mapping' },
      { id: 'integration_logs', label: 'Integration Logs & Status', keywords: 'status delivery health' },
    ],
  },
  {
    id: 'compliance',
    title: 'Compliance & Audit',
    headerBg: 'bg-lime-50 border-b border-lime-100',
    iconBg: 'bg-lime-100',
    iconColor: 'text-lime-700',
    icon: ShieldCheck,
    items: [
      { id: 'data_privacy', label: 'Patient Data Privacy', keywords: 'phi masking privacy safe whatsapp role scope' },
      { id: 'consent_mgmt', label: 'Consent Management', keywords: 'type 1 type 2 mandatory signer audit' },
      { id: 'access_logs', label: 'Access & Activity Logs', keywords: 'audit login clinical sign' },
      { id: 'amendment_history', label: 'Record Amendment History', keywords: 'patient profile edit amendment reason' },
      { id: 'security_policies', label: 'Security & Compliance Policies', keywords: 'hipaa disha backup pin policy' },
    ],
  },
];

const SETTINGS_STORAGE_KEY = 'heal_system_settings_v1';

interface SystemSettingsState {
  clinicName: string;
  tagline: string;
  phone: string;
  address: string;
  gstin: string;
  planName: string;
  morningSession: string;
  eveningSession: string;
  holidaysNote: string;
  walkinReservedPerSession: number;
  enforceOneApptPerDay: boolean;
  discountAuthThresholdPct: number;
  requireGuardianUnder18: boolean;
  enforceDuplicatePhoneCheck: boolean;
  skipVitalsForOutpatient: boolean;
  pidPrefix: string;
  opCodePrefix: string;
  invoicePrefix: string;
  receiptFooter: string;
  rxFooter: string;
  autoLockMinutes: number;
  enabledModules: {
    pharmacy: boolean;
    laboratory: boolean;
    observation: boolean;
    followUp: boolean;
    cashHandover: boolean;
  };
  commChannels: {
    whatsapp: boolean;
    sms: boolean;
    email: boolean;
    privacySafeDefault: boolean;
  };
  privacyPhiMasking: boolean;
}

const DEFAULT_SETTINGS: SystemSettingsState = {
  clinicName: 'HEAL Aesthetic Clinic (Main)',
  tagline: 'Reveal Your Glow — Dermatology, Laser & Hair Restoration',
  phone: '+91 495 280 5200',
  address: '2nd Floor, Aura Plaza, Kozhikode, Kerala 673001',
  gstin: '32AABCH8812F1Z4',
  planName: 'HEAL Clinic Core — Single Branch Aesthetic Edition',
  morningSession: '09:00 AM – 01:30 PM',
  eveningSession: '04:00 PM – 08:00 PM',
  holidaysNote: 'Closed on 2nd Sundays & Public Holidays',
  walkinReservedPerSession: 2,
  enforceOneApptPerDay: true,
  discountAuthThresholdPct: 20,
  requireGuardianUnder18: true,
  enforceDuplicatePhoneCheck: true,
  skipVitalsForOutpatient: true,
  pidPrefix: 'P1025',
  opCodePrefix: 'OP-2612-',
  invoicePrefix: 'INV-2612-',
  receiptFooter: 'Thank you for choosing HEAL Aesthetic Clinic. Strictly follow post-procedure SPF instructions.',
  rxFooter: 'Digital prescription generated via HEAL Clinic Core. Valid for 15 days unless marked Chronic Refill.',
  autoLockMinutes: 15,
  enabledModules: {
    pharmacy: true,
    laboratory: true,
    observation: true,
    followUp: true,
    cashHandover: true,
  },
  commChannels: {
    whatsapp: true,
    sms: true,
    email: false,
    privacySafeDefault: true,
  },
  privacyPhiMasking: true,
};

export const SettingsPage: React.FC = () => {
  const {
    db,
    currentUser,
    activeBranchId,
    nursingPrefs,
    queuePrefs,
    updateNursingPrefs,
    updateQueuePrefs,
    importDatabase,
    importPatientsBulk,
    restorePatient,
    resetDemoDatabase,
    demoLogin,
    refreshData,
    notify,
  } = useClinic();

  // Users & Staff + Doctors CRUD modal states
  const [staffModalMode, setStaffModalMode] = useState<'create_staff' | 'create_doctor' | 'edit' | null>(null);
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffEmpCode, setStaffEmpCode] = useState('');
  const [staffRole, setStaffRole] = useState<StaffRole>('receptionist');
  const [staffDeptId, setStaffDeptId] = useState('');
  const [staffPhone, setStaffPhone] = useState('9847000000');
  const [staffQual, setStaffQual] = useState('');
  const [staffFeeNew, setStaffFeeNew] = useState('600');
  const [staffFeeRev, setStaffFeeRev] = useState('350');
  const [staffActive, setStaffActive] = useState(true);
  const [staffPinInit, setStaffPinInit] = useState('');
  const [staffSaving, setStaffSaving] = useState(false);

  const [pinModalTarget, setPinModalTarget] = useState<StaffUser | null>(null);
  const [pinValue, setPinValue] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');

  // Allergies & Comorbidities Master inputs
  const [newMasterAllergy, setNewMasterAllergy] = useState('');
  const [newMasterCondition, setNewMasterCondition] = useState('');
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptCode, setNewDeptCode] = useState('');
  const [showAddDeptModal, setShowAddDeptModal] = useState(false);
  const [deptCategory, setDeptCategory] = useState('Clinical');
  const [deptType, setDeptType] = useState('Specialty');
  const [deptHod, setDeptHod] = useState('');
  const [deptActive, setDeptActive] = useState(true);
  const [deptDesc, setDeptDesc] = useState('');
  const [deptQueuePrefix, setDeptQueuePrefix] = useState('');
  const [deptStartToken, setDeptStartToken] = useState('1');
  const [deptMaxTokens, setDeptMaxTokens] = useState('100');
  const [deptAvgMin, setDeptAvgMin] = useState('10');
  const [deptPriority, setDeptPriority] = useState('Seniors (60+) & emergencies first');
  const [deptQueueMode, setDeptQueueMode] = useState('Doctor-wise queue');
  const [deptSlipTitle, setDeptSlipTitle] = useState('');
  const [deptRevisitDays, setDeptRevisitDays] = useState('15');
  const [deptSaving, setDeptSaving] = useState(false);

  const [search, setSearch] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [csvText, setCsvText] = useState('FullName,Mobile,Age,Sex,Place\nDeepika Nair,9847123450,29,Female,Kozhikode');

  const [cfg, setCfg] = useState<SystemSettingsState>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<SystemSettingsState>) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const persistCfg = (next: SystemSettingsState = cfg, toastMsg = 'Settings saved to browser storage.') => {
    setCfg(next);
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    notify(toastMsg);
  };

  const filteredCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SETTING_CATEGORIES;
    return SETTING_CATEGORIES.map((cat) => {
      const catMatch = cat.title.toLowerCase().includes(q);
      const matchingItems = catMatch
        ? cat.items
        : cat.items.filter((it) => it.label.toLowerCase().includes(q) || it.keywords.toLowerCase().includes(q));
      return { ...cat, items: matchingItems };
    }).filter((cat) => cat.items.length > 0);
  }, [search]);

  const activeCategory = useMemo(
    () => SETTING_CATEGORIES.find((c) => c.items.some((i) => i.id === selectedItemId)),
    [selectedItemId]
  );
  const activeItem = activeCategory?.items.find((i) => i.id === selectedItemId);

  const downloadJsonBackup = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `heal-clinic-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Downloaded full JSON clinic backup.');
  };

  const downloadPatientsCsv = () => {
    const header = 'PID,LatestOP,FullName,Mobile,Age,Sex,Place,Allergies\n';
    const rows = db.patients
      .map((p) => `${p.pid},${p.latestOpCode},"${p.fullName}",${p.mobile},${p.ageValue},${p.sex},"${p.place}","${p.allergies.join('; ')}"`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `heal-patients-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported Patients CSV.');
  };

  const handleCsvImport = () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      notify('Include a header row and at least 1 patient row.');
      return;
    }
    const parsed = lines.slice(1).map((line) => {
      const [fullName = 'Patient', mobile = '9999999999', ageStr = '25', sexStr = 'Female', place = 'Kozhikode'] = line
        .split(',')
        .map((c) => c.trim());
      const sex = sexStr.toLowerCase().startsWith('m') ? ('Male' as const) : ('Female' as const);
      return { fullName, mobile, ageValue: Math.max(1, Number(ageStr) || 25), sex, place };
    });
    importPatientsBulk(parsed);
  };

  const amendmentNotes = useMemo(
    () =>
      db.patients.flatMap((p) =>
        p.notes
          .filter((n) => n.text.startsWith('Profile Amendment'))
          .map((n) => ({ ...n, patientName: p.fullName, pid: p.pid }))
      ),
    [db.patients]
  );

  const renderDetailContent = () => {
    if (!selectedItemId) return null;

    switch (selectedItemId) {
      case 'org_profile':
      case 'branches':
      case 'subscription':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Clinic / Organisation Name</label>
                <input value={cfg.clinicName} onChange={(e) => setCfg({ ...cfg, clinicName: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Contact Phone</label>
                <input value={cfg.phone} onChange={(e) => setCfg({ ...cfg, phone: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Brand Tagline</label>
                <input value={cfg.tagline} onChange={(e) => setCfg({ ...cfg, tagline: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Branch Address</label>
                <input value={cfg.address} onChange={(e) => setCfg({ ...cfg, address: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">GSTIN / Reg Code</label>
                <input value={cfg.gstin} onChange={(e) => setCfg({ ...cfg, gstin: e.target.value })} className="w-full px-3 py-2 border rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Active Branch Mode</label>
                <div className="px-3 py-2 border rounded-lg bg-emerald-50 text-emerald-900 font-bold">
                  {db.branches.find((b) => b.id === activeBranchId)?.name || 'HEAL Aesthetic Clinic (Main)'} • Single Branch
                </div>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
              <div>
                <div className="font-bold text-amber-950">{cfg.planName}</div>
                <div className="text-[11px] text-amber-800">{db.staff.length} Active Staff Seats • Local Browser Simulation Mode</div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">Active</span>
            </div>
            <button type="button" onClick={() => persistCfg()} className="px-4 py-2 rounded-xl bg-[#8B6442] text-white font-bold cursor-pointer">
              Save Organisation Settings
            </button>
          </div>
        );

      case 'depts_services':
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-500">
                Departments &amp; services sync automatically to OP Registration, Token &amp; Queue, Doctor Calendar, and Clinical EMR.
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewDeptName('');
                  setNewDeptCode('');
                  setDeptQueuePrefix('');
                  setDeptDesc('');
                  setDeptHod('');
                  setShowAddDeptModal(true);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Department
              </button>
            </div>
            <DepartmentsClinicalServicesPanel />
          </div>
        );

      case 'proc_master':
      case 'charge_master':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 space-y-2">
              <div className="font-bold text-sm text-slate-900">Departments ({db.departments.length})</div>
              {db.departments.map((d) => (
                <div key={d.id} className="p-2.5 rounded-xl bg-slate-50 border flex justify-between items-center">
                  <div>
                    <div className="font-bold">{d.name}</div>
                    <div className="text-[11px] text-slate-500">Code: {d.code}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">Revisit {d.revisitWindowDays}d</span>
                </div>
              ))}
            </div>
            <div className="lg:col-span-8 overflow-x-auto">
              <div className="font-bold text-sm text-slate-900 mb-2">Services &amp; Charge Master ({db.services.length})</div>
              <table className="w-full text-left border rounded-xl overflow-hidden">
                <thead className="bg-slate-50 border-b text-[11px] text-slate-500">
                  <tr><th className="p-2">Code</th><th className="p-2">Service Name</th><th className="p-2">Dept</th><th className="p-2">Consent</th><th className="p-2 text-right">Rate (₹)</th></tr>
                </thead>
                <tbody className="divide-y">
                  {db.services.map((s) => (
                    <tr key={s.id}>
                      <td className="p-2 font-mono">{s.code}</td>
                      <td className="p-2 font-bold">{s.name}</td>
                      <td className="p-2 capitalize">{s.billingDept}</td>
                      <td className="p-2 uppercase text-[11px]">{s.consentRequired.replace('_', ' ')}</td>
                      <td className="p-2 text-right font-bold">₹{s.defaultRate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'working_hours':
      case 'doc_slots':
      case 'appt_rules':
        return (
          <div className="space-y-4 max-w-3xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Morning Session Hours</label>
                <input value={cfg.morningSession} onChange={(e) => setCfg({ ...cfg, morningSession: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Evening Session Hours</label>
                <input value={cfg.eveningSession} onChange={(e) => setCfg({ ...cfg, eveningSession: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Holidays &amp; Closed Days</label>
                <input value={cfg.holidaysNote} onChange={(e) => setCfg({ ...cfg, holidaysNote: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Walk-in Reserved Slots (Last N Slots / Session)</label>
                <input type="number" min={0} value={cfg.walkinReservedPerSession} onChange={(e) => setCfg({ ...cfg, walkinReservedPerSession: Number(e.target.value) || 0 })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="flex items-center pt-5">
                <label className="flex items-center gap-2 font-semibold cursor-pointer">
                  <input type="checkbox" checked={cfg.enforceOneApptPerDay} onChange={(e) => setCfg({ ...cfg, enforceOneApptPerDay: e.target.checked })} />
                  Enforce 1 Appointment Per Patient Per Day Across Doctors
                </label>
              </div>
            </div>
            <button type="button" onClick={() => persistCfg()} className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer">
              Save Schedule &amp; Slot Rules
            </button>
          </div>
        );

      case 'users_staff': {
        const activeBranchName = db.branches.find((b) => b.id === activeBranchId)?.name || 'Main';
        const doctorsList = db.staff.filter((s) => s.role === 'doctor');
        const activeStaffCount = db.staff.length;
        const todayIso = new Date().toISOString().slice(0, 10);

        const openCreateStaff = () => {
          setEditingStaff(null);
          setStaffName('');
          setStaffEmpCode(`EMP-STF-${String(db.staff.length + 1).padStart(3, '0')}`);
          setStaffRole('receptionist');
          setStaffDeptId('');
          setStaffPhone('9847000000');
          setStaffQual('');
          setStaffActive(true);
          setStaffPinInit('');
          setStaffModalMode('create_staff');
        };

        const openCreateDoctor = () => {
          setEditingStaff(null);
          setStaffName('');
          setStaffEmpCode(`EMP-DOC-${String(doctorsList.length + 1).padStart(3, '0')}`);
          setStaffRole('doctor');
          setStaffDeptId(db.departments[0]?.id || '');
          setStaffPhone('9847000200');
          setStaffQual('MBBS, MD');
          setStaffFeeNew('600');
          setStaffFeeRev('350');
          setStaffActive(true);
          setStaffPinInit('');
          setStaffModalMode('create_doctor');
        };

        const openEditStaff = (st: StaffUser) => {
          setEditingStaff(st);
          setStaffName(st.fullName);
          setStaffEmpCode(st.employeeCode);
          setStaffRole(st.role);
          setStaffDeptId(st.departmentId || '');
          setStaffPhone(st.phone);
          setStaffQual(st.qualification || '');
          setStaffFeeNew(String(st.consultFeeNew ?? 600));
          setStaffFeeRev(String(st.consultFeeRevisit ?? 350));
          setStaffActive(true);
          setStaffPinInit('');
          setStaffModalMode('edit');
        };

        return (
          <div className="space-y-5">
            {/* Card 1: Staff & Users */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span className="font-extrabold text-sm text-slate-900">Staff &amp; Users</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                    {activeStaffCount} active
                  </span>
                </div>
                <button
                  type="button"
                  onClick={openCreateStaff}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Create Profile
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 border-b text-[11px] text-slate-500">
                    <tr>
                      <th className="p-2.5">Name</th>
                      <th className="p-2.5">Role / Designation</th>
                      <th className="p-2.5">Department</th>
                      <th className="p-2.5">Branch</th>
                      <th className="p-2.5">PIN</th>
                      <th className="p-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {db.staff.map((st) => {
                      const dept = db.departments.find((d) => d.id === st.departmentId);
                      const isSignedIn = currentUser?.id === st.id;
                      return (
                        <tr key={st.id} className="hover:bg-slate-50/60">
                          <td className="p-2.5">
                            <div className="font-bold text-slate-900">{st.fullName}</div>
                            <div className="text-[11px] font-mono text-slate-500">{st.employeeCode}</div>
                          </td>
                          <td className="p-2.5 capitalize">{ROLE_HIERARCHY[st.role]?.label || st.role}</td>
                          <td className="p-2.5 text-slate-600">{dept?.name || '—'}</td>
                          <td className="p-2.5 text-slate-600">{activeBranchName}</td>
                          <td className="p-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPinModalTarget(st);
                                setPinValue('');
                                setPinConfirm('');
                              }}
                              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-[11px] cursor-pointer"
                            >
                              Set PIN
                            </button>
                          </td>
                          <td className="p-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditStaff(st)}
                                className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" /> Edit profile
                              </button>
                              {isSignedIn ? (
                                <span className="px-2.5 py-1 rounded-md bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                                  Signed in
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void demoLogin(st.employeeCode, true)}
                                  className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-blue-50 text-blue-700 font-semibold text-[11px] cursor-pointer"
                                >
                                  Switch to
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Card 2: Doctors */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Stethoscope className="w-4 h-4 text-blue-600" />
                  <span className="font-extrabold text-sm text-slate-900">Doctors</span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-bold">
                    {doctorsList.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={openCreateDoctor}
                  className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Create Doctor Profile
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 border-b text-[11px] text-slate-500">
                    <tr>
                      <th className="p-2.5">Doctor</th>
                      <th className="p-2.5">Department</th>
                      <th className="p-2.5">Booked Today</th>
                      <th className="p-2.5">Consult Fees</th>
                      <th className="p-2.5 text-right">Profile</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {doctorsList.map((doc) => {
                      const dept = db.departments.find((d) => d.id === doc.departmentId);
                      const bookedToday = db.appointments.filter(
                        (a) => a.doctorId === doc.id && a.slotDate === todayIso && a.status !== 'cancelled'
                      ).length;
                      return (
                        <tr key={doc.id} className="hover:bg-slate-50/60">
                          <td className="p-2.5 font-bold text-slate-900">
                            {doc.fullName}
                            {doc.qualification ? `, ${doc.qualification}` : ''}
                          </td>
                          <td className="p-2.5 text-slate-600">{dept?.name || 'Aesthetic'}</td>
                          <td className="p-2.5 font-mono font-semibold">{bookedToday}/32</td>
                          <td className="p-2.5 text-slate-600">
                            New ₹{doc.consultFeeNew ?? 600} • Rev ₹{doc.consultFeeRevisit ?? 350}
                          </td>
                          <td className="p-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => openEditStaff(doc)}
                              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" /> Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500">
                New doctors get 32 calendar slots and appear automatically in OP Registration, Doctor Calendar, Clinical EMR, and Follow-ups.
              </div>
            </div>
          </div>
        );
      }

      case 'consult_charges':
        return (
          <div className="overflow-x-auto">
            <div className="font-bold text-sm text-slate-900 mb-2">Active Staff &amp; Consultation Fee Directory ({db.staff.length} Staff)</div>
            <table className="w-full text-left border rounded-xl">
              <thead className="bg-slate-50 border-b text-[11px] text-slate-500">
                <tr><th className="p-2">Emp Code</th><th className="p-2">Name</th><th className="p-2">Role</th><th className="p-2">Phone</th><th className="p-2">Duty</th><th className="p-2">Consult Fee Structure</th></tr>
              </thead>
              <tbody className="divide-y">
                {db.staff.map((st) => (
                  <tr key={st.id}>
                    <td className="p-2 font-mono">{st.employeeCode}</td>
                    <td className="p-2 font-bold">{st.fullName}</td>
                    <td className="p-2 capitalize">{st.role.replace('_', ' ')}</td>
                    <td className="p-2">{st.phone}</td>
                    <td className="p-2">{st.role === 'doctor' ? db.doctorDutyStatus[st.id] || 'Available' : 'On Roster'}</td>
                    <td className="p-2">{st.consultFeeNew ? `New ₹${st.consultFeeNew} • Revisit ₹${st.consultFeeRevisit} • Renewal ₹${st.consultFeeRenewal}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'medical_history':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Allergies Master Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="font-bold text-sm text-slate-900">Known Allergies Dropdown Master ({db.allergiesMaster.length})</div>
              <div className="flex gap-2">
                <input
                  value={newMasterAllergy}
                  onChange={(e) => setNewMasterAllergy(e.target.value)}
                  placeholder="Add new allergy (e.g. Benzoyl Peroxide)..."
                  className="flex-1 px-3 py-2 border rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const val = newMasterAllergy.trim();
                    if (!val) return;
                    try {
                      await api.addAllergyMaster(val);
                      await refreshData();
                      setNewMasterAllergy('');
                      notify(`Added "${val}" to Allergies dropdown.`);
                    } catch (err) {
                      notify(errorMessage(err));
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-bold cursor-pointer"
                >
                  + Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-60 overflow-y-auto pt-1">
                {db.allergiesMaster.map((a) => (
                  <span key={a} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
                    {a}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteAllergyMaster(a);
                          await refreshData();
                          notify(`Removed "${a}" from Allergies dropdown.`);
                        } catch (err) {
                          notify(errorMessage(err));
                        }
                      }}
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Comorbidities Master Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="font-bold text-sm text-slate-900">Chronic Conditions Dropdown Master ({db.comorbiditiesMaster.length})</div>
              <div className="flex gap-2">
                <input
                  value={newMasterCondition}
                  onChange={(e) => setNewMasterCondition(e.target.value)}
                  placeholder="Add new condition (e.g. Vitiligo, Eczema)..."
                  className="flex-1 px-3 py-2 border rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const val = newMasterCondition.trim();
                    if (!val) return;
                    try {
                      await api.addComorbidityMaster(val);
                      await refreshData();
                      setNewMasterCondition('');
                      notify(`Added "${val}" to Conditions dropdown.`);
                    } catch (err) {
                      notify(errorMessage(err));
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-bold cursor-pointer"
                >
                  + Add
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-60 overflow-y-auto pt-1">
                {db.comorbiditiesMaster.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-900 font-semibold">
                    {c}
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteComorbidityMaster(c);
                          await refreshData();
                          notify(`Removed "${c}" from Conditions dropdown.`);
                        } catch (err) {
                          notify(errorMessage(err));
                        }
                      }}
                      className="text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          </div>
        );

      case 'roles_rbac':
        return (
          <div className="overflow-x-auto">
            <div className="font-bold text-sm text-slate-900 mb-2">RBAC Hierarchy &amp; Approval Caps</div>
            <table className="w-full text-left border rounded-xl">
              <thead className="bg-slate-50 border-b text-[11px] text-slate-500">
                <tr><th className="p-2">Tier</th><th className="p-2">Role</th><th className="p-2">Clinical Notes</th><th className="p-2">Billing</th><th className="p-2">Max Discount</th><th className="p-2">Credit/Refund</th><th className="p-2">Data Scope</th></tr>
              </thead>
              <tbody className="divide-y">
                {Object.values(ROLE_HIERARCHY).map((r) => (
                  <tr key={r.role}>
                    <td className="p-2 font-bold">Tier {r.tier}</td>
                    <td className="p-2 font-bold">{r.label}</td>
                    <td className="p-2">{r.canViewClinicalNotes ? '✓ Yes' : 'Masked'}</td>
                    <td className="p-2">{r.canViewBilling ? '✓ Yes' : 'Hidden'}</td>
                    <td className="p-2">{r.maxDiscountPct}% / ₹{r.maxDiscountAmount}</td>
                    <td className="p-2">{r.canApproveCredit ? 'Credit ' : ''}{r.canApproveRefund ? 'Refund' : !r.canApproveCredit ? 'Restricted' : ''}</td>
                    <td className="p-2 text-slate-600">{r.dataScopeLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'login_security':
      case 'security_policies':
        return (
          <div className="space-y-4 max-w-xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Idle Auto-Lock Guidance (mins)</label>
                <input type="number" min={1} value={cfg.autoLockMinutes} onChange={(e) => setCfg({ ...cfg, autoLockMinutes: Number(e.target.value) || 15 })} className="w-full px-3 py-2 border rounded-lg" />
              </div>
            </div>
            <label className="flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" checked={cfg.privacyPhiMasking} onChange={(e) => setCfg({ ...cfg, privacyPhiMasking: e.target.checked })} />
              Mask clinical diagnoses on Front Desk / Cashier views &amp; WhatsApp defaults
            </label>
            <button type="button" onClick={() => persistCfg()} className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer">
              Save Security Policy
            </button>
          </div>
        );

      case 'audit_logs':
      case 'access_logs':
        return (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            <div className="font-bold text-sm text-slate-900">Recent Clinic Audit Logs ({db.auditLogs.length})</div>
            {db.auditLogs.map((a) => (
              <div key={a.id} className="p-2.5 rounded-xl border bg-slate-50 flex flex-wrap justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px] mr-2">{a.action}</span>
                  <strong>{a.summary}</strong>
                </div>
                <div className="text-slate-500 text-[11px]">
                  {a.actorName} ({a.actorRole}) • {new Date(a.timestamp).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        );

      case 'amendment_history':
        return (
          <div className="space-y-2">
            <div className="font-bold text-sm text-slate-900">Patient Profile Amendment History ({amendmentNotes.length})</div>
            {amendmentNotes.length === 0 ? (
              <div className="p-6 text-center text-slate-400 border rounded-xl">
                No patient profile amendments recorded yet. Edit a patient in Patient 360° with an Amendment Reason to track changes here.
              </div>
            ) : (
              amendmentNotes.map((n) => (
                <div key={n.id} className="p-3 rounded-xl border bg-amber-50/50 border-amber-200 flex justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{n.patientName} ({n.pid})</div>
                    <div className="text-slate-700">{n.text}</div>
                  </div>
                  <div className="text-slate-500 text-[11px]">{n.createdBy} • {n.createdAt}</div>
                </div>
              ))
            )}
          </div>
        );

      case 'session_mgmt':
      case 'storage_usage':
        return (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <div className="font-bold text-amber-950 mb-1">Document Cookies</div>
              <pre className="bg-white p-2 rounded border text-[10px] overflow-x-auto max-h-40">{JSON.stringify(getAllCookiesMap(), null, 2)}</pre>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
              <div className="font-bold text-emerald-950 mb-1">localStorage Usage</div>
              <div>Patients: <strong>{db.patients.length}</strong></div>
              <div>Visits: <strong>{db.visits.length}</strong></div>
              <div>Appointments: <strong>{db.appointments.length}</strong></div>
              <div>Invoices: <strong>{db.invoices.length}</strong></div>
              <div>Nursing Meds: <strong>{(db.nursingMedOrders || []).length}</strong></div>
            </div>
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
              <div className="font-bold text-blue-950 mb-1">sessionStorage Drafts</div>
              <div className="text-[11px] space-y-1">
                {Object.keys(sessionStorage).length === 0
                  ? 'No active session drafts.'
                  : Object.keys(sessionStorage).map((k) => <div key={k}>• {k}</div>)}
              </div>
            </div>
          </div>
        );

      case 'patient_series':
      case 'invoice_series':
        return (
          <div className="space-y-4 max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold mb-1">Patient PID Prefix</label>
                <input value={cfg.pidPrefix} onChange={(e) => setCfg({ ...cfg, pidPrefix: e.target.value })} className="w-full px-3 py-2 border rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">OP Code Prefix</label>
                <input value={cfg.opCodePrefix} onChange={(e) => setCfg({ ...cfg, opCodePrefix: e.target.value })} className="w-full px-3 py-2 border rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Invoice Prefix</label>
                <input value={cfg.invoicePrefix} onChange={(e) => setCfg({ ...cfg, invoicePrefix: e.target.value })} className="w-full px-3 py-2 border rounded-lg font-mono" />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Receipt Print Footer</label>
              <textarea rows={2} value={cfg.receiptFooter} onChange={(e) => setCfg({ ...cfg, receiptFooter: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Prescription Print Footer</label>
              <textarea rows={2} value={cfg.rxFooter} onChange={(e) => setCfg({ ...cfg, rxFooter: e.target.value })} className="w-full px-3 py-2 border rounded-lg" />
            </div>
            <button type="button" onClick={() => persistCfg()} className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer">
              Save Series &amp; Print Templates
            </button>
          </div>
        );

      case 'op_fields':
      case 'duplicate_rules':
      case 'discount_rules':
      case 'workflow_rules':
      case 'patient_categories':
        return (
          <div className="space-y-3 max-w-2xl">
            <label className="flex items-center gap-2 font-semibold cursor-pointer p-2.5 rounded-xl border bg-slate-50">
              <input type="checkbox" checked={cfg.enforceDuplicatePhoneCheck} onChange={(e) => setCfg({ ...cfg, enforceDuplicatePhoneCheck: e.target.checked })} />
              Auto-lookup existing patient/family members on 10-digit mobile entry &amp; block active duplicate visits
            </label>
            <label className="flex items-center gap-2 font-semibold cursor-pointer p-2.5 rounded-xl border bg-slate-50">
              <input type="checkbox" checked={cfg.requireGuardianUnder18} onChange={(e) => setCfg({ ...cfg, requireGuardianUnder18: e.target.checked })} />
              Require Guardian Name &amp; Contact when patient Age &lt; 18 years
            </label>
            <label className="flex items-center gap-2 font-semibold cursor-pointer p-2.5 rounded-xl border bg-slate-50">
              <input type="checkbox" checked={cfg.skipVitalsForOutpatient} onChange={(e) => setCfg({ ...cfg, skipVitalsForOutpatient: e.target.checked })} />
              Outpatient Direct Mode skips Nursing Vitals &amp; Doctor Queue (routes direct to Lab / Procedure / Billing)
            </label>
            <div>
              <label className="block font-semibold mb-1">Discount Authorization Threshold (%)</label>
              <input type="number" min={0} max={100} value={cfg.discountAuthThresholdPct} onChange={(e) => setCfg({ ...cfg, discountAuthThresholdPct: Number(e.target.value) || 20 })} className="w-40 px-3 py-2 border rounded-lg" />
            </div>
            <button type="button" onClick={() => persistCfg()} className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer">
              Save Workflow &amp; Registration Rules
            </button>
          </div>
        );

      case 'vitals_cfg':
      case 'triage_cfg':
        return (
          <div className="space-y-3 max-w-xl">
            <div className="flex items-center justify-between p-3 rounded-xl border bg-slate-50">
              <span className="font-semibold">Temperature Display Unit</span>
              <div className="flex gap-2">
                {(['F', 'C'] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => updateNursingPrefs({ ...nursingPrefs, tempUnit: u })}
                    className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${nursingPrefs.tempUnit === u ? 'bg-emerald-700 text-white' : 'bg-white border'}`}
                  >
                    °{u}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(nursingPrefs.showFields).map(([k, val]) => (
                <label key={k} className="flex items-center gap-2 p-2 rounded-lg border bg-white cursor-pointer capitalize">
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) =>
                      updateNursingPrefs({
                        ...nursingPrefs,
                        showFields: { ...nursingPrefs.showFields, [k]: e.target.checked },
                      })
                    }
                  />
                  {k}
                </label>
              ))}
            </div>
          </div>
        );

      case 'queue_settings':
      case 'vip_priority':
      case 'patient_movement':
        return (
          <div className="space-y-3 max-w-xl">
            <label className="flex items-center gap-2 p-3 rounded-xl border bg-slate-50 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={queuePrefs.showPaymentColumn}
                onChange={(e) => updateQueuePrefs({ ...queuePrefs, showPaymentColumn: e.target.checked })}
              />
              Show Billing Payment Status Dots on Token &amp; Queue Board (Authorized Roles Only)
            </label>
            <label className="flex items-center gap-2 p-3 rounded-xl border bg-slate-50 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={queuePrefs.showPerAreaCollection}
                onChange={(e) => updateQueuePrefs({ ...queuePrefs, showPerAreaCollection: e.target.checked })}
              />
              Show Per-Department Collection Totals &amp; Live Stage Color Indicators
            </label>
            <label className="flex items-center gap-2 p-3 rounded-xl border bg-slate-50 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={queuePrefs.colorIndicator}
                onChange={(e) => updateQueuePrefs({ ...queuePrefs, colorIndicator: e.target.checked })}
              />
              Highlight Delayed &amp; Priority Tokens With Color Indicators
            </label>
          </div>
        );

      case 'rx_med_master':
        return (
          <div className="overflow-x-auto">
            <div className="font-bold text-sm text-slate-900 mb-2">Pharmacy Medication &amp; FEFO Master ({db.medicines.length})</div>
            <table className="w-full text-left border rounded-xl">
              <thead className="bg-slate-50 border-b text-[11px] text-slate-500">
                <tr><th className="p-2">Display Name</th><th className="p-2">Form</th><th className="p-2">Strength</th><th className="p-2">FEFO Batches</th><th className="p-2 text-right">Unit ₹</th></tr>
              </thead>
              <tbody className="divide-y">
                {db.medicines.map((m) => (
                  <tr key={m.id}>
                    <td className="p-2 font-bold">{m.displayName}</td>
                    <td className="p-2">{m.form}</td>
                    <td className="p-2">{m.defaultStrength}</td>
                    <td className="p-2 font-mono text-[11px]">{(m.batches || []).map((b) => `${b.batchNo} (${b.expiryDate})`).join(', ') || 'Standard'}</td>
                    <td className="p-2 text-right font-bold">₹{m.unitPrice}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'notif_templates':
      case 'comm_channels':
      case 'appt_reminders':
      case 'followup_reminders':
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {Object.entries(cfg.commChannels).map(([k, val]) => (
                <label key={k} className="flex items-center gap-2 p-2.5 rounded-xl border bg-slate-50 cursor-pointer font-semibold capitalize">
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) => {
                      const next = { ...cfg, commChannels: { ...cfg.commChannels, [k]: e.target.checked } };
                      persistCfg(next, 'Updated communication channel preferences.');
                    }}
                  />
                  {k.replace(/([A-Z])/g, ' $1')}
                </label>
              ))}
            </div>
            <div className="space-y-2">
              <div className="font-bold text-sm text-slate-900">WhatsApp &amp; Follow-up Templates ({db.messageTemplates.length})</div>
              {db.messageTemplates.map((t) => (
                <div key={t.id} className="p-3 rounded-xl border bg-white space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold">{t.name} ({t.code})</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${t.containsPhi ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                      {t.containsPhi ? 'Includes Med Name' : 'Privacy-Safe'}
                    </span>
                  </div>
                  <p className="text-slate-600">{t.bodyTemplate}</p>
                </div>
              ))}
            </div>
          </div>
        );

      case 'import_data':
      case 'export_data':
      case 'backup_restore':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border bg-slate-50 space-y-3">
              <div className="font-bold text-sm text-slate-900">JSON Database Backup &amp; Restore</div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={downloadJsonBackup} className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold flex items-center gap-1.5 cursor-pointer">
                  <Download className="w-4 h-4" /> Download Full JSON Backup
                </button>
                <label className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 font-bold flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-4 h-4" /> Restore JSON Backup
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        try {
                          const parsed = JSON.parse(String(reader.result)) as ClinicDatabase;
                          if (parsed.patients && parsed.visits && parsed.staff) importDatabase(parsed);
                          else notify('Invalid HEAL clinic JSON backup structure.');
                        } catch {
                          notify('Failed to parse JSON backup file.');
                        }
                      };
                      reader.readAsText(file);
                      e.target.value = '';
                    }}
                  />
                </label>
                <button type="button" onClick={resetDemoDatabase} className="px-4 py-2 rounded-xl border border-rose-300 bg-white text-rose-700 font-bold flex items-center gap-1.5 cursor-pointer">
                  <RotateCcw className="w-4 h-4" /> Factory Reset Seed
                </button>
              </div>
            </div>
            <div className="p-4 rounded-xl border bg-slate-50 space-y-3">
              <div className="font-bold text-sm text-slate-900">Patient CSV Export &amp; Bulk Import</div>
              <button type="button" onClick={downloadPatientsCsv} className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer">
                <Download className="w-4 h-4" /> Export All Patients (.csv)
              </button>
              <textarea rows={3} value={csvText} onChange={(e) => setCsvText(e.target.value)} className="w-full px-3 py-2 border rounded-lg font-mono text-[11px] bg-white" />
              <button type="button" onClick={handleCsvImport} className="px-4 py-2 rounded-xl bg-slate-800 text-white font-bold cursor-pointer">
                Import CSV Patients
              </button>
            </div>
          </div>
        );

      case 'data_retention':
        return (
          <div className="space-y-3">
            <div className="font-bold text-sm text-slate-900">Archived Patients — Recycle Bin ({(db.recycleBinPatients || []).length})</div>
            {(db.recycleBinPatients || []).length === 0 ? (
              <div className="p-8 text-center text-slate-400 border rounded-xl">
                Recycle Bin is empty. Archived patients from Patient 360° appear here for safe restoration.
              </div>
            ) : (
              <div className="divide-y border rounded-xl">
                {(db.recycleBinPatients || []).map((p) => (
                  <div key={p.id} className="p-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{p.fullName} ({p.pid})</div>
                      <div className="text-slate-500">{p.mobile} • {p.place}</div>
                    </div>
                    <button type="button" onClick={() => restorePatient(p.id)} className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer">
                      Restore Patient
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );

      case 'module_toggles':
        return (
          <div className="space-y-3 max-w-xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.entries(cfg.enabledModules).map(([k, val]) => (
                <label key={k} className="flex items-center justify-between p-3 rounded-xl border bg-slate-50 cursor-pointer font-bold capitalize">
                  <span>{k.replace(/([A-Z])/g, ' $1')} Module</span>
                  <input
                    type="checkbox"
                    checked={val}
                    onChange={(e) => persistCfg({ ...cfg, enabledModules: { ...cfg.enabledModules, [k]: e.target.checked } }, `Toggled ${k} module.`)}
                  />
                </label>
              ))}
            </div>
          </div>
        );

      case 'connected_apps':
      case 'id_mapping':
      case 'integration_logs':
        return (
          <div className="space-y-3 max-w-2xl">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl border bg-slate-50">
                <div className="font-bold flex items-center gap-1.5"><Globe className="w-4 h-4 text-blue-600" /> WhatsApp Business Cloud API</div>
                <div className="text-[11px] text-emerald-700 font-semibold mt-1">Simulated Connected (Ready for Follow-Up outreach)</div>
              </div>
            </div>
          </div>
        );

      default:
        return (
          <div className="space-y-3 max-w-2xl">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#8B6442]" /> {activeItem?.label}
              </div>
              <p className="text-slate-600">
                Active policy configuration for <strong>{cfg.clinicName}</strong>. All changes are persisted locally in browser storage cleanly.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border cursor-pointer font-semibold">
                  <input type="checkbox" checked={cfg.privacyPhiMasking} onChange={(e) => setCfg({ ...cfg, privacyPhiMasking: e.target.checked })} />
                  Enable Policy Enforcement
                </label>
                <label className="flex items-center gap-2 p-2.5 rounded-lg bg-white border cursor-pointer font-semibold">
                  <input type="checkbox" checked={cfg.enforceDuplicatePhoneCheck} onChange={(e) => setCfg({ ...cfg, enforceDuplicatePhoneCheck: e.target.checked })} />
                  Audit All Changes Automatically
                </label>
              </div>
            </div>
            <button type="button" onClick={() => persistCfg()} className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer">
              Save {activeItem?.label} Policy
            </button>
          </div>
        );
    }
  };

  return (
    <AppShell
      title="Settings"
      subtitle="Configure your clinic, users, clinical workflow and system preferences"
    >
      <div className="space-y-5 text-xs">
        {selectedItemId && activeItem ? (
          <div className="bg-white rounded-2xl border border-[#E9DFCE] p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedItemId(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> All Settings
                </button>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#8B6442]">{activeCategory?.title}</div>
                  <h2 className="text-base font-extrabold text-slate-900">{activeItem.label}</h2>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold flex items-center gap-1">
                <SettingsIcon className="w-3 h-3" /> Interactive Module
              </span>
            </div>
            {renderDetailContent()}
          </div>
        ) : (
          <>
            {/* Top Centered Search Input matching Figma */}
            <div className="max-w-xl mx-auto">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search settings (e.g. User, Template, Charges...)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2D6C3] bg-white shadow-xs text-xs focus:outline-none focus:ring-2 focus:ring-[#C8843A]/40"
                />
              </div>
            </div>

            {/* 12 Category Cards in 4-Column Responsive Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              {filteredCategories.map((cat) => {
                const Icon = cat.icon;
                return (
                  <div
                    key={cat.id}
                    className="bg-white rounded-2xl border border-[#E6DCD0] overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col"
                  >
                    <div className={`px-4 py-3 flex items-center gap-2.5 ${cat.headerBg}`}>
                      <div className={`w-8 h-8 rounded-xl ${cat.iconBg} ${cat.iconColor} flex items-center justify-center shrink-0`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <h3 className="font-extrabold text-sm text-slate-900 leading-tight">{cat.title}</h3>
                    </div>

                    <div className="divide-y divide-slate-100 flex-1">
                      {cat.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedItemId(item.id)}
                          className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-medium text-slate-700 hover:bg-[#FAF6EF] hover:text-[#24160C] transition-colors cursor-pointer"
                        >
                          <span className="truncate">{item.label}</span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredCategories.length === 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
                No settings matched "{search}". Try searching User, ICD-10, Vitals, Charges, Backup, or Consent.
              </div>
            )}
          </>
        )}
      </div>

      {/* Create / Edit Staff or Doctor Modal */}
      {staffModalMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-extrabold text-slate-900">
                {staffModalMode === 'create_doctor'
                  ? 'Create Doctor Profile'
                  : staffModalMode === 'create_staff'
                  ? 'Create Staff Profile'
                  : `Edit Profile — ${editingStaff?.fullName}`}
              </h3>
              <button type="button" onClick={() => setStaffModalMode(null)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1">Full Name *</label>
                <input value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="e.g. Dr. Ananya Nair" className="w-full px-2.5 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Employee Code *</label>
                <input value={staffEmpCode} onChange={(e) => setStaffEmpCode(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Role *</label>
                <select value={staffRole} onChange={(e) => setStaffRole(e.target.value as StaffRole)} className="w-full px-2.5 py-2 border rounded-lg bg-white">
                  {Object.values(ROLE_HIERARCHY).map((r) => (
                    <option key={r.role} value={r.role}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Department</label>
                <select value={staffDeptId} onChange={(e) => setStaffDeptId(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg bg-white">
                  <option value="">— None —</option>
                  {db.departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Phone</label>
                <input value={staffPhone} onChange={(e) => setStaffPhone(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
              </div>
              {staffModalMode !== 'edit' && (
                <div>
                  <label className="block font-semibold mb-1">Initial PIN (optional, 4-6 digits)</label>
                  <input value={staffPinInit} onChange={(e) => setStaffPinInit(e.target.value)} maxLength={6} placeholder="Leave blank if not set" className="w-full px-2.5 py-2 border rounded-lg font-mono" />
                </div>
              )}
              {staffRole === 'doctor' && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Qualification (e.g. MBBS, MD)</label>
                    <input value={staffQual} onChange={(e) => setStaffQual(e.target.value)} className="w-full px-2.5 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">New / Revisit Fee (₹)</label>
                    <div className="flex gap-1.5">
                      <input type="number" value={staffFeeNew} onChange={(e) => setStaffFeeNew(e.target.value)} className="w-1/2 px-2 py-2 border rounded-lg" />
                      <input type="number" value={staffFeeRev} onChange={(e) => setStaffFeeRev(e.target.value)} className="w-1/2 px-2 py-2 border rounded-lg" />
                    </div>
                  </div>
                </>
              )}
            </div>

            {staffModalMode === 'edit' && (
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={staffActive} onChange={(e) => setStaffActive(e.target.checked)} />
                Active Staff Account
              </label>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t">
              {staffModalMode === 'edit' && editingStaff ? (
                <button
                  type="button"
                  disabled={staffSaving || editingStaff.id === currentUser?.id}
                  onClick={async () => {
                    setStaffSaving(true);
                    try {
                      await api.deleteStaffProfile(editingStaff.id);
                      await refreshData();
                      notify(`Removed profile ${editingStaff.fullName}.`);
                      setStaffModalMode(null);
                    } catch (err) {
                      notify(errorMessage(err));
                    } finally {
                      setStaffSaving(false);
                    }
                  }}
                  className="px-3 py-2 rounded-lg border border-rose-300 text-rose-700 hover:bg-rose-50 disabled:opacity-40 font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete Profile
                </button>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button type="button" onClick={() => setStaffModalMode(null)} className="px-4 py-2 rounded-lg border font-bold cursor-pointer">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={staffSaving}
                  onClick={async () => {
                    if (!staffName.trim() || !staffEmpCode.trim()) {
                      notify('Full Name and Employee Code are required.');
                      return;
                    }
                    setStaffSaving(true);
                    try {
                      const payload: Record<string, unknown> = {
                        fullName: staffName.trim(),
                        employeeCode: staffEmpCode.trim(),
                        role: staffRole,
                        phone: staffPhone.trim() || '9847000000',
                        departmentId: staffDeptId || null,
                        qualification: staffRole === 'doctor' ? staffQual.trim() || null : null,
                        consultFeeNew: staffRole === 'doctor' ? Number(staffFeeNew) || 600 : null,
                        consultFeeRevisit: staffRole === 'doctor' ? Number(staffFeeRev) || 350 : null,
                        active: staffActive,
                        ...(staffPinInit.trim().length >= 4 ? { pin: staffPinInit.trim() } : {}),
                      };
                      if (staffModalMode === 'edit' && editingStaff) {
                        await api.updateStaffProfile(editingStaff.id, payload);
                        notify(`Updated profile for ${staffName.trim()}.`);
                      } else {
                        await api.createStaffProfile(payload);
                        notify(`Created profile for ${staffName.trim()}.`);
                      }
                      await refreshData();
                      setStaffModalMode(null);
                    } catch (err) {
                      notify(errorMessage(err));
                    } finally {
                      setStaffSaving(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold cursor-pointer"
                >
                  {staffSaving ? 'Saving...' : staffModalMode === 'edit' ? 'Save Changes' : 'Create Profile'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Department Modal */}
      {showAddDeptModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-5 space-y-4 shadow-2xl text-xs max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">Add Department</h3>
                <p className="text-slate-500">Saved changes sync to OP Registration, Token &amp; Queue, Doctor Calendar and the Charge Master</p>
              </div>
              <button type="button" onClick={() => setShowAddDeptModal(false)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left 8 Cols: 1. Basic Information + 2. Token & Queue Rules */}
              <div className="lg:col-span-8 space-y-4">
                <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px]">1 · Basic Information</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Department name *</label>
                      <input
                        value={newDeptName}
                        onChange={(e) => setNewDeptName(e.target.value)}
                        placeholder="e.g. Dermatology"
                        className="w-full px-3 py-2 border rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Department code *</label>
                      <div className="flex gap-1.5">
                        <input
                          value={newDeptCode}
                          onChange={(e) => setNewDeptCode(e.target.value.toUpperCase())}
                          placeholder="DERM"
                          className="flex-1 px-3 py-2 border rounded-lg font-mono uppercase"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const auto = newDeptName.trim().replace(/[^a-zA-Z]/g, '').slice(0, 4).toUpperCase() || 'DEPT';
                            setNewDeptCode(auto);
                            if (!deptQueuePrefix) setDeptQueuePrefix(auto.slice(0, 1));
                          }}
                          className="px-2.5 py-2 rounded-lg border bg-slate-50 hover:bg-slate-100 font-semibold cursor-pointer"
                        >
                          Auto
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Clinical category *</label>
                      <select value={deptCategory} onChange={(e) => setDeptCategory(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white">
                        <option value="Clinical">Clinical</option>
                        <option value="Diagnostic">Diagnostic</option>
                        <option value="Support">Support</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Type *</label>
                      <select value={deptType} onChange={(e) => setDeptType(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white">
                        <option value="Specialty">Specialty</option>
                        <option value="General">General</option>
                        <option value="Procedure">Procedure</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Head of department (HOD)</label>
                      <select value={deptHod} onChange={(e) => setDeptHod(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white">
                        <option value="">- None -</option>
                        {db.staff.filter((s) => s.role === 'doctor').map((d) => (
                          <option key={d.id} value={d.fullName}>{d.fullName}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center pt-5">
                      <label className="flex items-center gap-2 font-bold cursor-pointer">
                        <input type="checkbox" checked={deptActive} onChange={(e) => setDeptActive(e.target.checked)} />
                        Active
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Description</label>
                    <textarea
                      rows={2}
                      value={deptDesc}
                      onChange={(e) => setDeptDesc(e.target.value)}
                      placeholder="Services offered, location in the clinic..."
                      className="w-full px-3 py-2 border rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Branch *</label>
                    <div className="flex flex-wrap gap-1.5">
                      {db.branches.map((b) => (
                        <span key={b.id} className="px-3 py-1 rounded-full bg-slate-900 text-white font-bold">
                          ✓ {b.name}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 space-y-3">
                  <div className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px]">2 · Token &amp; Queue Management Rules</div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold mb-1">Queue prefix *</label>
                      <input value={deptQueuePrefix} onChange={(e) => setDeptQueuePrefix(e.target.value.toUpperCase())} placeholder="D" className="w-full px-3 py-2 border rounded-lg font-mono uppercase" />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Starting token no. *</label>
                      <input type="number" min={1} value={deptStartToken} onChange={(e) => setDeptStartToken(e.target.value)} className="w-full px-3 py-2 border rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Max daily token capacity *</label>
                      <input type="number" min={1} value={deptMaxTokens} onChange={(e) => setDeptMaxTokens(e.target.value)} className="w-full px-3 py-2 border rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Avg consultation time (min) *</label>
                      <input type="number" min={1} value={deptAvgMin} onChange={(e) => setDeptAvgMin(e.target.value)} className="w-full px-3 py-2 border rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Priority logic</label>
                      <select value={deptPriority} onChange={(e) => setDeptPriority(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white">
                        <option>Seniors (60+) &amp; emergencies first</option>
                        <option>Emergencies first</option>
                        <option>First-in, First-out (FIFO)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Queue mode</label>
                      <select value={deptQueueMode} onChange={(e) => setDeptQueueMode(e.target.value)} className="w-full px-3 py-2 border rounded-lg bg-white">
                        <option>Doctor-wise queue</option>
                        <option>Department-wise queue</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold mb-1">Token slip title</label>
                      <input value={deptSlipTitle} onChange={(e) => setDeptSlipTitle(e.target.value)} placeholder="Blank = OPD TOKEN · department name" className="w-full px-3 py-2 border rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Revisit window (days)</label>
                      <input type="number" min={0} value={deptRevisitDays} onChange={(e) => setDeptRevisitDays(e.target.value)} className="w-full px-3 py-2 border rounded-lg" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right 4 Cols: Department Summary Preview */}
              <div className="lg:col-span-4">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5 sticky top-2">
                  <div className="font-extrabold text-slate-900 text-sm">Department summary</div>
                  <div className="flex items-center gap-2.5 pb-2 border-b">
                    <div className="w-9 h-9 rounded-xl bg-slate-900 text-white font-extrabold flex items-center justify-center">
                      {newDeptCode.slice(0, 2) || '?'}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900">{newDeptName.trim() || 'New department'}</div>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        {deptActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between"><span className="text-slate-500">Code</span><strong>{newDeptCode || '—'}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Category</span><strong>{deptCategory} · {deptType}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Branches</span><strong>{db.branches[0]?.name || 'Main'}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Token range</span><strong>{deptQueuePrefix || '?'}-{deptStartToken.padStart(2, '0')} to {deptQueuePrefix || '?'}-{deptMaxTokens}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Revisit window</span><strong>{deptRevisitDays} days</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">HOD</span><strong>{deptHod || 'None'}</strong></div>
                  <div className="pt-2 border-t flex flex-wrap gap-1">
                    {['OP Reg', 'Queue', 'Calendar', 'Rx sync'].map((tag) => (
                      <span key={tag} className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button type="button" onClick={() => setShowAddDeptModal(false)} className="px-4 py-2 rounded-xl border font-bold cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                disabled={deptSaving}
                onClick={async () => {
                  if (!newDeptName.trim() || !newDeptCode.trim()) {
                    notify('Department name and code are required.');
                    return;
                  }
                  setDeptSaving(true);
                  try {
                    await api.createDepartment({
                      name: newDeptName.trim(),
                      code: newDeptCode.trim().toUpperCase(),
                      revisitWindowDays: Number(deptRevisitDays) || 15,
                    });
                    await refreshData();
                    notify(`Department "${newDeptName.trim()}" created and synced everywhere.`);
                    setShowAddDeptModal(false);
                  } catch (err) {
                    notify(errorMessage(err));
                  } finally {
                    setDeptSaving(false);
                  }
                }}
                className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                {deptSaving ? 'Saving...' : 'Save Department'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Set PIN Modal */}
      {pinModalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 shadow-2xl text-xs">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-extrabold text-slate-900">Set Station PIN</h3>
              <button type="button" onClick={() => setPinModalTarget(null)} className="p-1 rounded hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border text-slate-700">
              <strong>{pinModalTarget.fullName}</strong> ({pinModalTarget.employeeCode})
            </div>
            <div>
              <label className="block font-semibold mb-1">New PIN (4–6 digits)</label>
              <input type="password" inputMode="numeric" maxLength={6} value={pinValue} onChange={(e) => setPinValue(e.target.value)} className="w-full px-3 py-2 border rounded-lg font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Confirm PIN</label>
              <input type="password" inputMode="numeric" maxLength={6} value={pinConfirm} onChange={(e) => setPinConfirm(e.target.value)} className="w-full px-3 py-2 border rounded-lg font-mono" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button type="button" onClick={() => setPinModalTarget(null)} className="px-4 py-2 rounded-lg border font-bold cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (pinValue.length < 4 || pinValue !== pinConfirm) {
                    notify('PIN must be 4–6 digits and match confirmation.');
                    return;
                  }
                  try {
                    await api.updateStaffProfile(pinModalTarget.id, { pin: pinValue });
                    notify(`PIN updated for ${pinModalTarget.fullName}.`);
                    setPinModalTarget(null);
                  } catch (err) {
                    notify(errorMessage(err));
                  }
                }}
                className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
              >
                Save PIN
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
};
