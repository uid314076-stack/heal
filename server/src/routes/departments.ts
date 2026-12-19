import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

export type Branch = 'Kunnamangalam' | 'Beach Road (Calicut)' | 'Kuttikkatoor';

export interface DeptDoctor {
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

export interface DeptService {
  id: string;
  code: string;
  name: string;
  category: 'Procedure' | 'Consultation' | 'Diagnostic' | 'Therapy' | 'Nursing';
  consent: 'None' | 'Written' | 'Verbal';
  baseRate: number;
  gst: 'Exempt' | '5%' | '12%' | '18%';
  totalRate: number;
  linkedDeptIds: string[];
  inChargeMaster: boolean;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  code: string;
  queuePrefix: string;
  clinicalCategory: 'Clinical' | 'Surgical' | 'Diagnostic' | 'Support' | 'Admin';
  type: 'Specialty' | 'Non-Specialty';
  status: 'Active' | 'Inactive';
  hodDoctorId: string | null;
  description: string;
  branches: Branch[];
  startingTokenNo: number;
  dailyTokenCap: number;
  issuedToday: number;
  avgConsultMinutes: number;
  priorityLogic: 'Seniors (60+) & emergencies first' | 'FIFO' | 'Emergency first only';
  queueMode: 'Doctor-wise queue' | 'Department-wise queue' | 'Token-less';
  tokenSlipTitle: string;
  revisitValidityDays: number;
  defaultConsultFee: number;
  floorLocation: string;
  buildingLocation: string;
  revisitFee: number;
  secondaryConsultFeeSameDay: number;
  ledgerCategory: string;
  gst: 'Exempt' | '5%' | '12%' | '18%';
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

let departments: DepartmentRecord[] = [
  {
    id: 'dept_grmo',
    name: 'General RMO (MBBS)',
    code: 'GRMO',
    queuePrefix: 'RM',
    clinicalCategory: 'Clinical',
    type: 'Non-Specialty',
    status: 'Active',
    hodDoctorId: 'doc_ananya',
    description: 'Walk-in general outpatient RMO consultations',
    branches: ['Kunnamangalam', 'Beach Road (Calicut)', 'Kuttikkatoor'],
    startingTokenNo: 1,
    dailyTokenCap: 150,
    issuedToday: 0,
    avgConsultMinutes: 10,
    priorityLogic: 'Seniors (60+) & emergencies first',
    queueMode: 'Doctor-wise queue',
    tokenSlipTitle: 'OPD TOKEN · General RMO (MBBS)',
    revisitValidityDays: 15,
    defaultConsultFee: 500,
    floorLocation: 'Ground Floor',
    buildingLocation: 'Main Block',
    revisitFee: 300,
    secondaryConsultFeeSameDay: 0,
    ledgerCategory: 'OP Consultation Income',
    gst: 'Exempt',
    rooms: ['Room 1', 'Room 2'],
    showInOpReg: true,
    enableLiveQueue: true,
    allowCalendarBooking: true,
    pharmacyLabReferralSync: true,
    linkedOpdCounters: ['Counter 1 · Main Reception'],
    nursingLeadName: 'Sini Joseph',
    triageLabel: 'Triage 1 · Nurse Station',
    connectedWorkstations: ['Reception PC-01', 'Nurse Station PC-03'],
    isSupportOrAdmin: false,
  },
  {
    id: 'dept_gmed',
    name: 'General Medicine',
    code: 'GMED',
    queuePrefix: 'GM',
    clinicalCategory: 'Clinical',
    type: 'Specialty',
    status: 'Active',
    hodDoctorId: 'doc_rahul',
    description: 'Internal medicine & chronic disease management',
    branches: ['Kunnamangalam', 'Beach Road (Calicut)', 'Kuttikkatoor'],
    startingTokenNo: 1,
    dailyTokenCap: 150,
    issuedToday: 0,
    avgConsultMinutes: 10,
    priorityLogic: 'Seniors (60+) & emergencies first',
    queueMode: 'Doctor-wise queue',
    tokenSlipTitle: 'OPD TOKEN · General Medicine',
    revisitValidityDays: 15,
    defaultConsultFee: 500,
    floorLocation: 'Floor 1 · East Wing',
    buildingLocation: 'Main Block',
    revisitFee: 300,
    secondaryConsultFeeSameDay: 0,
    ledgerCategory: 'OP Consultation Income',
    gst: 'Exempt',
    rooms: ['Room 1', 'Room 2', 'Room 3'],
    showInOpReg: true,
    enableLiveQueue: true,
    allowCalendarBooking: true,
    pharmacyLabReferralSync: true,
    linkedOpdCounters: ['Counter 1 · Main Reception'],
    nursingLeadName: 'Sini Joseph',
    triageLabel: 'Triage 1 · Nurse Station',
    connectedWorkstations: ['Reception PC-01', 'Nurse Station PC-03', 'Doctor Room PC-04'],
    isSupportOrAdmin: false,
  },
  {
    id: 'dept_orth',
    name: 'Orthopaedics',
    code: 'ORTH',
    queuePrefix: 'OR',
    clinicalCategory: 'Clinical',
    type: 'Specialty',
    status: 'Active',
    hodDoctorId: 'doc_kavya',
    description: 'Bone, joint, and sports injury clinic',
    branches: ['Kunnamangalam', 'Beach Road (Calicut)'],
    startingTokenNo: 1,
    dailyTokenCap: 80,
    issuedToday: 0,
    avgConsultMinutes: 12,
    priorityLogic: 'Seniors (60+) & emergencies first',
    queueMode: 'Doctor-wise queue',
    tokenSlipTitle: 'OPD TOKEN · Orthopaedics',
    revisitValidityDays: 15,
    defaultConsultFee: 600,
    floorLocation: 'Floor 1 · West Wing',
    buildingLocation: 'Main Block',
    revisitFee: 350,
    secondaryConsultFeeSameDay: 0,
    ledgerCategory: 'OP Consultation Income',
    gst: 'Exempt',
    rooms: ['Room 3'],
    showInOpReg: true,
    enableLiveQueue: true,
    allowCalendarBooking: true,
    pharmacyLabReferralSync: true,
    linkedOpdCounters: ['Counter 1 · Main Reception'],
    nursingLeadName: 'Sini Joseph',
    triageLabel: 'Triage 1 · Nurse Station',
    connectedWorkstations: ['Reception PC-01'],
    isSupportOrAdmin: false,
  },
  {
    id: 'dept_pulm',
    name: 'Pulmonology',
    code: 'PULM',
    queuePrefix: 'PL',
    clinicalCategory: 'Clinical',
    type: 'Specialty',
    status: 'Active',
    hodDoctorId: 'doc_arjun',
    description: 'Respiratory & sleep medicine',
    branches: ['Kunnamangalam', 'Kuttikkatoor'],
    startingTokenNo: 1,
    dailyTokenCap: 60,
    issuedToday: 0,
    avgConsultMinutes: 15,
    priorityLogic: 'Seniors (60+) & emergencies first',
    queueMode: 'Doctor-wise queue',
    tokenSlipTitle: 'OPD TOKEN · Pulmonology',
    revisitValidityDays: 15,
    defaultConsultFee: 600,
    floorLocation: 'Floor 2 · North Wing',
    buildingLocation: 'Main Block',
    revisitFee: 350,
    secondaryConsultFeeSameDay: 0,
    ledgerCategory: 'OP Consultation Income',
    gst: 'Exempt',
    rooms: ['Room 2'],
    showInOpReg: true,
    enableLiveQueue: true,
    allowCalendarBooking: true,
    pharmacyLabReferralSync: true,
    linkedOpdCounters: ['Counter 1 · Main Reception'],
    nursingLeadName: 'Sini Joseph',
    triageLabel: 'Triage 1 · Nurse Station',
    connectedWorkstations: ['Reception PC-01'],
    isSupportOrAdmin: false,
  },
  {
    id: 'dept_aest',
    name: 'Aesthetic',
    code: 'AEST',
    queuePrefix: 'AE',
    clinicalCategory: 'Clinical',
    type: 'Specialty',
    status: 'Active',
    hodDoctorId: 'doc_swathiga',
    description: 'Dermatology & aesthetic procedures',
    branches: ['Beach Road (Calicut)'],
    startingTokenNo: 1,
    dailyTokenCap: 40,
    issuedToday: 0,
    avgConsultMinutes: 20,
    priorityLogic: 'FIFO',
    queueMode: 'Doctor-wise queue',
    tokenSlipTitle: 'OPD TOKEN · Aesthetic',
    revisitValidityDays: 15,
    defaultConsultFee: 700,
    floorLocation: 'Floor 2 · Aesthetic Wing',
    buildingLocation: 'Main Block',
    revisitFee: 400,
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
  },
  {
    id: 'dept_adm',
    name: 'Medical Records & Admin',
    code: 'MRAD',
    queuePrefix: 'MR',
    clinicalCategory: 'Admin',
    type: 'Non-Specialty',
    status: 'Active',
    hodDoctorId: null,
    description: 'Support & administrative department',
    branches: ['Kunnamangalam'],
    startingTokenNo: 1,
    dailyTokenCap: 0,
    issuedToday: 0,
    avgConsultMinutes: 5,
    priorityLogic: 'FIFO',
    queueMode: 'Token-less',
    tokenSlipTitle: 'ADMIN · Medical Records',
    revisitValidityDays: 0,
    defaultConsultFee: 0,
    floorLocation: 'Ground Floor',
    buildingLocation: 'Admin Block',
    revisitFee: 0,
    secondaryConsultFeeSameDay: 0,
    ledgerCategory: 'Administration',
    gst: 'Exempt',
    rooms: [],
    showInOpReg: false,
    enableLiveQueue: false,
    allowCalendarBooking: false,
    pharmacyLabReferralSync: false,
    linkedOpdCounters: ['Counter 1 · Main Reception'],
    nursingLeadName: 'Sini Joseph',
    triageLabel: 'Triage 1 · Nurse Station',
    connectedWorkstations: ['Reception PC-01'],
    isSupportOrAdmin: true,
  },
];

let doctors: DeptDoctor[] = [
  {
    id: 'doc_ananya',
    name: 'Dr. Ananya Nair',
    qualification: 'MBBS',
    regNo: null,
    departments: [{ deptId: 'dept_grmo', isPrimary: true }],
    visibleInOpReg: true,
    visibleInQueue: true,
    visibleInCalendar: true,
    roomByDept: { dept_grmo: 'Room 1' },
    slotMinutesByDept: { dept_grmo: 15 },
    scheduleByDept: { dept_grmo: 'Mon–Sat 09:00–13:00, 16:00–20:00' },
    dailyCapByDept: { dept_grmo: 40 },
    issuedTodayByDept: { dept_grmo: 1 },
    queueLiveByDept: { dept_grmo: true },
  },
  {
    id: 'doc_rahul',
    name: 'Dr. Rahul Menon',
    qualification: 'MD',
    regNo: null,
    departments: [
      { deptId: 'dept_gmed', isPrimary: true },
      { deptId: 'dept_pulm', isPrimary: false },
    ],
    visibleInOpReg: true,
    visibleInQueue: true,
    visibleInCalendar: true,
    roomByDept: { dept_gmed: 'Room 2', dept_pulm: 'Room 2' },
    slotMinutesByDept: { dept_gmed: 15, dept_pulm: 15 },
    scheduleByDept: {
      dept_gmed: 'Mon–Sat 09:00–13:00, 16:00–20:00',
      dept_pulm: 'Tue, Thu 14:00–16:00',
    },
    dailyCapByDept: { dept_gmed: 40, dept_pulm: 20 },
    issuedTodayByDept: { dept_gmed: 1, dept_pulm: 0 },
    queueLiveByDept: { dept_gmed: true, dept_pulm: true },
  },
  {
    id: 'doc_kavya',
    name: 'Dr. Kavya Suresh',
    qualification: 'MS',
    regNo: null,
    departments: [{ deptId: 'dept_orth', isPrimary: true }],
    visibleInOpReg: true,
    visibleInQueue: true,
    visibleInCalendar: true,
    roomByDept: { dept_orth: 'Room 3' },
    slotMinutesByDept: { dept_orth: 15 },
    scheduleByDept: { dept_orth: 'Mon–Sat 10:00–14:00' },
    dailyCapByDept: { dept_orth: 30 },
    issuedTodayByDept: { dept_orth: 0 },
    queueLiveByDept: { dept_orth: true },
  },
  {
    id: 'doc_arjun',
    name: 'Dr. Arjun Krishnan',
    qualification: 'MD',
    regNo: null,
    departments: [{ deptId: 'dept_pulm', isPrimary: true }],
    visibleInOpReg: true,
    visibleInQueue: true,
    visibleInCalendar: true,
    roomByDept: { dept_pulm: 'Room 2' },
    slotMinutesByDept: { dept_pulm: 15 },
    scheduleByDept: { dept_pulm: 'Mon–Fri 09:00–13:00' },
    dailyCapByDept: { dept_pulm: 30 },
    issuedTodayByDept: { dept_pulm: 0 },
    queueLiveByDept: { dept_pulm: true },
  },
  {
    id: 'doc_swathiga',
    name: 'Dr. Swathiga K',
    qualification: 'MD',
    regNo: null,
    departments: [{ deptId: 'dept_aest', isPrimary: true }],
    visibleInOpReg: true,
    visibleInQueue: true,
    visibleInCalendar: true,
    roomByDept: { dept_aest: 'Room 1' },
    slotMinutesByDept: { dept_aest: 20 },
    scheduleByDept: { dept_aest: 'Mon–Sat 10:00–18:00' },
    dailyCapByDept: { dept_aest: 25 },
    issuedTodayByDept: { dept_aest: 0 },
    queueLiveByDept: { dept_aest: true },
  },
];

let services: DeptService[] = [
  {
    id: 'svc_ecg',
    code: 'ECG-12',
    name: 'ECG (12-lead)',
    category: 'Diagnostic',
    consent: 'None',
    baseRate: 250,
    gst: 'Exempt',
    totalRate: 250,
    linkedDeptIds: ['dept_gmed', 'dept_grmo'],
    inChargeMaster: true,
  },
  {
    id: 'svc_neb',
    code: 'NEB-01',
    name: 'Nebulisation',
    category: 'Procedure',
    consent: 'None',
    baseRate: 150,
    gst: 'Exempt',
    totalRate: 150,
    linkedDeptIds: ['dept_gmed', 'dept_pulm'],
    inChargeMaster: true,
  },
  {
    id: 'svc_grbs',
    code: 'GRBS-01',
    name: 'Random Blood Sugar (GRBS)',
    category: 'Diagnostic',
    consent: 'None',
    baseRate: 80,
    gst: 'Exempt',
    totalRate: 80,
    linkedDeptIds: ['dept_gmed', 'dept_grmo'],
    inChargeMaster: true,
  },
];

// GET /api/departments
router.get('/', async (_req, res) => {
  try {
    const dbDepts = await prisma.department.findMany({ orderBy: { name: 'asc' } });
    const merged: DepartmentRecord[] = dbDepts.map((d) => {
      const existing = departments.find((x) => x.id === d.id || x.code === d.code);
      if (existing) {
        return {
          ...existing,
          id: d.id,
          name: d.name,
          code: d.code,
          revisitValidityDays: d.revisitWindowDays,
        };
      }
      const prefix = d.code.replace(/[^A-Z0-9]/gi, '').slice(0, 2).toUpperCase() || 'OP';
      return {
        id: d.id,
        name: d.name,
        code: d.code,
        queuePrefix: prefix,
        clinicalCategory: 'Clinical',
        type: 'Specialty',
        status: 'Active',
        hodDoctorId: null,
        description: '',
        branches: ['Kunnamangalam'],
        startingTokenNo: 1,
        dailyTokenCap: 100,
        issuedToday: 0,
        avgConsultMinutes: 15,
        priorityLogic: 'Seniors (60+) & emergencies first',
        queueMode: 'Doctor-wise queue',
        tokenSlipTitle: `OPD TOKEN · ${d.name}`,
        revisitValidityDays: d.revisitWindowDays,
        defaultConsultFee: 500,
        floorLocation: 'Main Block',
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
      };
    });
    departments = merged;
    res.json({ departments: merged, doctors, services });
  } catch (err) {
    console.error('GET /api/departments error:', err);
    res.json({ departments, doctors, services });
  }
});

// POST /api/departments
router.post('/', async (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.code) {
    return res.status(400).json({ error: 'Department name and code are required' });
  }
  try {
    const firstBranch = await prisma.branch.findFirst({ orderBy: { createdAt: 'asc' } });
    if (!firstBranch) {
      return res.status(400).json({ error: 'No clinic branch found in database' });
    }
    const created = await prisma.department.create({
      data: {
        branchId: firstBranch.id,
        name: String(body.name).trim(),
        code: String(body.code).trim().toUpperCase(),
        revisitWindowDays: Number(body.revisitValidityDays) || 15,
      },
    });
    const newDept: DepartmentRecord = {
      ...body,
      id: created.id,
      name: created.name,
      code: created.code,
      revisitValidityDays: created.revisitWindowDays,
      issuedToday: 0,
      rooms: body.rooms || ['Room 1'],
      linkedOpdCounters: body.linkedOpdCounters || ['Counter 1 · Main Reception'],
      nursingLeadName: body.nursingLeadName || 'Sini Joseph',
      triageLabel: body.triageLabel || 'Triage 1 · Nurse Station',
      connectedWorkstations: body.connectedWorkstations || ['Reception PC-01'],
      isSupportOrAdmin: Boolean(body.isSupportOrAdmin),
    };
    departments = [...departments, newDept];
    res.status(201).json({ department: newDept });
  } catch (err) {
    console.error('POST /api/departments error:', err);
    res.status(500).json({ error: 'Failed to create department' });
  }
});

// PATCH /api/departments/:id
router.patch('/:id', async (req, res) => {
  const idx = departments.findIndex((d) => d.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Department not found' });
  const body = req.body || {};
  try {
    await prisma.department.update({
      where: { id: req.params.id },
      data: {
        ...(body.name !== undefined ? { name: String(body.name).trim() } : {}),
        ...(body.code !== undefined ? { code: String(body.code).trim().toUpperCase() } : {}),
        ...(body.revisitValidityDays !== undefined
          ? { revisitWindowDays: Number(body.revisitValidityDays) || 15 }
          : {}),
      },
    });
  } catch (err) {
    console.error('PATCH /api/departments prisma update error:', err);
  }
  departments[idx] = { ...departments[idx], ...body };
  res.json({ department: departments[idx] });
});

// DELETE /api/departments/:id
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await prisma.staffUser.updateMany({ where: { departmentId: id }, data: { departmentId: null } });
    await prisma.department.delete({ where: { id } });
    departments = departments.filter((d) => d.id !== id);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/departments error:', err);
    res.status(500).json({ error: 'Failed to delete department' });
  }
});

// POST /api/departments/:id/link-doctor
router.post('/:id/link-doctor', (req, res) => {
  const deptId = req.params.id;
  const { doctorId } = req.body || {};
  const doc = doctors.find((d) => d.id === doctorId);
  if (!doc) return res.status(404).json({ error: 'Doctor not found' });
  if (!doc.departments.some((x) => x.deptId === deptId)) {
    doc.departments.push({ deptId, isPrimary: false });
    doc.roomByDept[deptId] = 'Room 1';
    doc.slotMinutesByDept[deptId] = 15;
    doc.scheduleByDept[deptId] = 'Mon–Sat 09:00–13:00';
    doc.dailyCapByDept[deptId] = 30;
    doc.issuedTodayByDept[deptId] = 0;
    doc.queueLiveByDept[deptId] = true;
  }
  res.json({ doctors });
});

// POST /api/departments/:id/unlink-doctor
router.post('/:id/unlink-doctor', (req, res) => {
  const deptId = req.params.id;
  const { doctorId } = req.body || {};
  doctors = doctors.map((d) =>
    d.id === doctorId ? { ...d, departments: d.departments.filter((x) => x.deptId !== deptId) } : d
  );
  res.json({ doctors });
});

// POST /api/departments/:id/services
router.post('/:id/services', (req, res) => {
  const body = req.body || {};
  if (body.existingServiceId) {
    services = services.map((s) =>
      s.id === body.existingServiceId && !s.linkedDeptIds.includes(req.params.id)
        ? { ...s, linkedDeptIds: [...s.linkedDeptIds, req.params.id] }
        : s
    );
    return res.json({ services });
  }
  const baseRate = Number(body.baseRate || 0);
  const gstPct = body.gst === '5%' ? 0.05 : body.gst === '12%' ? 0.12 : body.gst === '18%' ? 0.18 : 0;
  const newSvc: DeptService = {
    id: 'svc_' + Math.random().toString(36).slice(2, 7),
    code: body.code || String(body.name || 'SVC').toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 10),
    name: body.name,
    category: body.category || 'Procedure',
    consent: body.consent || 'None',
    baseRate,
    gst: body.gst || 'Exempt',
    totalRate: Math.round((baseRate + baseRate * gstPct) * 100) / 100,
    linkedDeptIds: Array.isArray(body.linkedDeptIds) && body.linkedDeptIds.length ? body.linkedDeptIds : [req.params.id],
    inChargeMaster: true,
  };
  services = [newSvc, ...services];
  res.status(201).json({ service: newSvc, services });
});

export default router;
