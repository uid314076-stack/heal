import { Router } from 'express';

const router = Router();

type StaffRoleName = 'Doctor' | 'Nurse' | 'Receptionist' | 'Accountant' | 'Admin';

interface StaffUser {
  id: string;
  name: string;
  role: StaffRoleName;
  dept: string;
  branch: string;
  mobile: string;
  email: string;
  emp: string;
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
  hasOpHistory?: boolean;
  _assignWarn?: boolean;
}

interface LoginEvent {
  id: string;
  uid: string;
  ts: number;
  branch: string;
  ip: string;
  ua: { browser: string; os: string; device: 'desktop' | 'mobile' | 'tablet' };
  method: 'password' | 'pin' | 'remember-me' | 'invite' | 'admin';
  result: 'success' | 'fail' | 'locked' | 'extended' | 'out';
  reason?: string;
  sessionId?: string;
}

interface AuditEvent {
  id: string;
  ts: number;
  by: string;
  byName: string;
  action: string;
  target: string;
  targetName: string;
  detail?: Record<string, unknown>;
  note?: string;
  ip: string;
  branch: string;
}

interface StaffNote {
  id: string;
  uid: string;
  ts: number;
  by: string;
  byName: string;
  text: string;
  pinned: boolean;
  edited: boolean;
  editedTs: number | null;
}

interface DoctorRecord {
  id: string;
  code: string;
  name: string;
  dept: string;
  userId?: string | null;
}

const now = Date.now();
const hr = 3600_000;
const day = 86400_000;

let doctors: DoctorRecord[] = [
  { id: 'D-004', code: 'D-004', name: 'Dr. Sarah Mathew', dept: 'General Medicine', userId: 'u_12' },
  { id: 'D-005', code: 'D-005', name: 'Dr. Arjun Menon', dept: 'Cardiology', userId: 'u_14' },
  { id: 'D-006', code: 'D-006', name: 'Dr. Lakshmi Nair', dept: 'Pediatrics', userId: null },
  { id: 'D-007', code: 'D-007', name: 'Dr. Vivek Krishnan', dept: 'General Medicine', userId: null },
];

let users: StaffUser[] = [
  {
    id: 'u_01',
    name: 'Anitha Nair',
    role: 'Admin',
    dept: 'Administration',
    branch: 'Kunnamangalam',
    mobile: '98470 11223',
    email: 'anitha@healclinic.in',
    emp: 'EMP-0001',
    disabled: false,
    locked: false,
    mustChg: false,
    pinSet: true,
    pwdSet: true,
    twofa: true,
    roleDefault: true,
    sessions: 1,
    invited: false,
    isMe: true,
  },
  {
    id: 'u_12',
    name: 'Dr. Sarah Mathew',
    role: 'Doctor',
    dept: 'General Medicine',
    branch: 'Kunnamangalam',
    mobile: '98765 43210',
    email: 'sarah@healclinic.in',
    emp: 'EMP-0042',
    disabled: false,
    locked: false,
    mustChg: false,
    pinSet: false,
    pwdSet: true,
    twofa: false,
    roleDefault: true,
    perms: { refunds: true },
    linkedDoctor: 'D-004',
    sessions: 1,
    invited: false,
    hasOpHistory: true,
  },
  {
    id: 'u_14',
    name: 'Dr. Arjun Menon',
    role: 'Doctor',
    dept: 'Cardiology',
    branch: 'Beach Road (Calicut)',
    mobile: '98951 22334',
    email: 'arjun@healclinic.in',
    emp: 'EMP-0045',
    disabled: false,
    locked: false,
    mustChg: true,
    pinSet: true,
    pwdSet: true,
    twofa: false,
    roleDefault: true,
    linkedDoctor: 'D-005',
    sessions: 2,
    invited: false,
    hasOpHistory: true,
  },
  {
    id: 'u_18',
    name: 'Meera Krishnan',
    role: 'Nurse',
    dept: 'General Medicine',
    branch: 'Kunnamangalam',
    mobile: '97450 88990',
    email: 'meera@healclinic.in',
    emp: 'EMP-0051',
    disabled: false,
    locked: false,
    mustChg: false,
    pinSet: true,
    pwdSet: true,
    twofa: false,
    roleDefault: true,
    sessions: 1,
    invited: false,
  },
  {
    id: 'u_21',
    name: 'Roshni Thomas',
    role: 'Receptionist',
    dept: 'Administration',
    branch: 'Kunnamangalam',
    mobile: '99460 77881',
    email: 'roshni@healclinic.in',
    emp: 'EMP-0056',
    disabled: false,
    locked: true,
    mustChg: false,
    pinSet: true,
    pwdSet: true,
    twofa: false,
    roleDefault: true,
    sessions: 0,
    invited: false,
  },
  {
    id: 'u_24',
    name: 'Suresh Babu',
    role: 'Accountant',
    dept: 'Administration',
    branch: 'Beach Road (Calicut)',
    mobile: '94471 55667',
    email: 'suresh@healclinic.in',
    emp: 'EMP-0060',
    disabled: true,
    locked: false,
    mustChg: false,
    pinSet: false,
    pwdSet: true,
    twofa: false,
    roleDefault: true,
    sessions: 0,
    invited: false,
  },
  {
    id: 'u_29',
    name: 'Dr. Kavya Raj',
    role: 'Doctor',
    dept: 'Pediatrics',
    branch: 'Feroke',
    mobile: '96051 44332',
    email: 'kavya@healclinic.in',
    emp: 'EMP-0064',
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

let logins: LoginEvent[] = [
  {
    id: 'lg_101',
    uid: 'u_12',
    ts: now - 2 * hr,
    branch: 'Kunnamangalam',
    ip: '192.168.1.44',
    ua: { browser: 'Chrome', os: 'Windows', device: 'desktop' },
    method: 'password',
    result: 'success',
    sessionId: 's_9f2a',
  },
  {
    id: 'lg_102',
    uid: 'u_12',
    ts: now - 1 * day,
    branch: 'Beach Road (Calicut)',
    ip: '49.207.14.22',
    ua: { browser: 'Chrome', os: 'Android', device: 'mobile' },
    method: 'pin',
    result: 'success',
    sessionId: 's_8e1b',
  },
  {
    id: 'lg_103',
    uid: 'u_12',
    ts: now - 2 * day,
    branch: 'Kunnamangalam',
    ip: '157.32.88.10',
    ua: { browser: 'Safari', os: 'iOS', device: 'mobile' },
    method: 'password',
    result: 'fail',
    reason: 'wrong password',
  },
  {
    id: 'lg_104',
    uid: 'u_21',
    ts: now - 25 * 60_000,
    branch: 'Kunnamangalam',
    ip: '192.168.1.51',
    ua: { browser: 'Chrome', os: 'Windows', device: 'desktop' },
    method: 'pin',
    result: 'fail',
    reason: 'wrong PIN',
  },
  {
    id: 'lg_105',
    uid: 'u_21',
    ts: now - 20 * 60_000,
    branch: 'Kunnamangalam',
    ip: '192.168.1.51',
    ua: { browser: 'Chrome', os: 'Windows', device: 'desktop' },
    method: 'pin',
    result: 'fail',
    reason: 'wrong PIN',
  },
  {
    id: 'lg_106',
    uid: 'u_21',
    ts: now - 15 * 60_000,
    branch: 'Kunnamangalam',
    ip: '192.168.1.51',
    ua: { browser: 'Chrome', os: 'Windows', device: 'desktop' },
    method: 'pin',
    result: 'fail',
    reason: 'wrong PIN',
  },
];

let audit: AuditEvent[] = [
  {
    id: 'au_01',
    ts: now - 3 * hr,
    by: 'u_01',
    byName: 'Anitha Nair',
    action: 'user.perm',
    target: 'u_12',
    targetName: 'Dr. Sarah Mathew',
    detail: { key: 'refunds', prev: false, val: true },
    ip: '192.168.1.10',
    branch: 'Kunnamangalam',
  },
  {
    id: 'au_02',
    ts: now - 1 * day,
    by: 'u_01',
    byName: 'Anitha Nair',
    action: 'user.assign',
    target: 'u_12',
    targetName: 'Dr. Sarah Mathew',
    detail: { field: 'branch', prev: 'Beach Road (Calicut)', value: 'Kunnamangalam' },
    ip: '192.168.1.10',
    branch: 'Kunnamangalam',
  },
  {
    id: 'au_03',
    ts: now - 2 * day,
    by: 'u_01',
    byName: 'Anitha Nair',
    action: 'user.locked',
    target: 'u_21',
    targetName: 'Roshni Thomas',
    detail: { val: true },
    note: '3 failed PIN attempts',
    ip: '192.168.1.10',
    branch: 'Kunnamangalam',
  },
];

let notes: StaffNote[] = [
  {
    id: 'nt_01',
    uid: 'u_12',
    ts: now - 3 * day,
    by: 'u_01',
    byName: 'Anitha Nair',
    text: 'Covering for Dr. Menon until March. Do not assign Friday evening slots.',
    pinned: true,
    edited: false,
    editedTs: null,
  },
];

function recordAudit(action: string, target: StaffUser, detail?: Record<string, unknown>, note?: string) {
  const entry: AuditEvent = {
    id: 'au_' + Math.random().toString(36).slice(2, 7),
    ts: Date.now(),
    by: 'u_01',
    byName: 'Anitha Nair',
    action,
    target: target.id,
    targetName: target.name,
    detail,
    note,
    ip: '192.168.1.10',
    branch: 'Kunnamangalam',
  };
  audit = [entry, ...audit];
  return entry;
}

// GET /api/users-staff
router.get('/', (_req, res) => {
  res.json({ users, doctors, logins, audit, notes });
});

// POST /api/users-staff
router.post('/', (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.mobile || !body.role) {
    return res.status(400).json({ error: 'name, mobile, and role are required' });
  }
  const newUser: StaffUser = {
    id: 'u_' + Math.floor(100 + Math.random() * 900),
    name: String(body.name).trim(),
    role: body.role,
    dept: body.dept || 'General Medicine',
    branch: body.branch || 'Kunnamangalam',
    mobile: String(body.mobile).trim(),
    email: body.email ? String(body.email).trim() : '',
    emp: body.emp || `EMP-00${users.length + 70}`,
    disabled: false,
    locked: false,
    mustChg: body.mustChg ?? true,
    pinSet: Boolean(body.pinSet),
    pwdSet: body.pwdSet ?? true,
    twofa: false,
    roleDefault: true,
    sessions: 0,
    invited: Boolean(body.invited),
  };
  users = [newUser, ...users];
  const auditEntry = recordAudit('user.create', newUser, { role: newUser.role, invited: newUser.invited });
  res.status(201).json({ user: newUser, auditEntry });
});

// POST /api/users-staff/bulk-invite
router.post('/bulk-invite', (req, res) => {
  const mobiles: string[] = Array.isArray(req.body?.mobiles) ? req.body.mobiles : [];
  if (!mobiles.length) {
    return res.status(400).json({ error: 'mobiles array is required' });
  }
  const created: StaffUser[] = mobiles.map((m, idx) => ({
    id: 'u_' + Math.floor(1000 + Math.random() * 9000) + idx,
    name: `Invited Staff (${String(m).slice(-4)})`,
    role: 'Receptionist',
    dept: 'Administration',
    branch: 'Kunnamangalam',
    mobile: String(m).trim(),
    email: '',
    emp: `EMP-0${users.length + idx + 70}`,
    disabled: false,
    locked: false,
    mustChg: true,
    pinSet: false,
    pwdSet: false,
    twofa: false,
    roleDefault: true,
    sessions: 0,
    invited: true,
  }));
  users = [...created, ...users];
  res.status(201).json({ users: created });
});

// PATCH /api/users-staff/:id
router.patch('/:id', (req, res) => {
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });

  const prev = users[idx];
  const patch = req.body || {};

  if ('linkedDoctor' in patch) {
    doctors = doctors.map((d) => {
      if (d.id === prev.linkedDoctor) return { ...d, userId: null };
      if (d.id === patch.linkedDoctor) return { ...d, userId: prev.id };
      return d;
    });
  }

  const updated: StaffUser = { ...prev, ...patch };
  if (patch.locked === true) updated.disabled = false;
  if (patch.disabled === true) updated.locked = false;

  users[idx] = updated;
  const auditEntry = recordAudit('user.update', updated, patch);
  res.json({ user: updated, doctors, auditEntry });
});

// POST /api/users-staff/:id/reset-pin
router.post('/:id/reset-pin', (req, res) => {
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });

  const pin = String(Math.floor(1000 + Math.random() * 9000));
  users[idx] = { ...users[idx], pinSet: true, mustChg: true };
  const auditEntry = recordAudit('user.pin.reset', users[idx]);
  res.json({ user: users[idx], pin, auditEntry });
});

// POST /api/users-staff/:id/sign-out-all
router.post('/:id/sign-out-all', (req, res) => {
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });

  const count = users[idx].sessions || 0;
  users[idx] = { ...users[idx], sessions: 0 };
  const loginEvent: LoginEvent = {
    id: 'lg_' + Math.random().toString(36).slice(2, 7),
    uid: users[idx].id,
    ts: Date.now(),
    branch: users[idx].branch,
    ip: '192.168.1.10',
    ua: { browser: 'Admin', os: 'System', device: 'desktop' },
    method: 'admin',
    result: 'out',
    reason: 'force sign-out by admin',
  };
  logins = [loginEvent, ...logins];
  const auditEntry = recordAudit('auth.signout_all', users[idx], { count, forced: true });
  res.json({ user: users[idx], loginEvent, auditEntry });
});

// POST /api/users-staff/:id/transfer
router.post('/:id/transfer', (req, res) => {
  const srcIdx = users.findIndex((u) => u.id === req.params.id);
  const { toUserId, reason } = req.body || {};
  const dstIdx = users.findIndex((u) => u.id === toUserId);
  if (srcIdx === -1 || dstIdx === -1) return res.status(404).json({ error: 'Source or recipient not found' });

  const docId = users[srcIdx].linkedDoctor;
  users[srcIdx] = { ...users[srcIdx], linkedDoctor: null };
  if (docId) {
    users[dstIdx] = { ...users[dstIdx], linkedDoctor: docId };
    doctors = doctors.map((d) => (d.id === docId ? { ...d, userId: users[dstIdx].id } : d));
  }
  const auditEntry = recordAudit('user.transfer', users[srcIdx], { to: users[dstIdx].name, reason });
  res.json({ users, doctors, auditEntry });
});

// POST /api/users-staff/:id/reset-all
router.post('/:id/reset-all', (req, res) => {
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });

  const copy: StaffUser = { ...users[idx], roleDefault: true, mustChg: true, pinSet: false };
  delete copy.perms;
  delete copy._assignWarn;
  users[idx] = copy;
  notes = notes.filter((n) => n.uid !== copy.id);
  const auditEntry = recordAudit('user.reset_all', copy);
  res.json({ user: copy, auditEntry });
});

// DELETE /api/users-staff/:id
router.delete('/:id', (req, res) => {
  const target = users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.isMe) return res.status(400).json({ error: 'You cannot delete your own account' });
  if (target.hasOpHistory) {
    return res.status(400).json({ error: 'Cannot delete — user has OP visit or billing history. Disable instead.' });
  }

  const auditEntry = recordAudit('user.delete', target, { role: target.role });
  notes = notes.filter((n) => n.uid !== target.id);
  if (target.linkedDoctor) {
    doctors = doctors.map((d) => (d.id === target.linkedDoctor ? { ...d, userId: null } : d));
  }
  users = users.filter((u) => u.id !== target.id);
  res.json({ ok: true, doctors, auditEntry });
});

// POST /api/users-staff/:id/notes
router.post('/:id/notes', (req, res) => {
  const text = String(req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'Note text is required' });
  const newNote: StaffNote = {
    id: 'nt_' + Math.random().toString(36).slice(2, 7),
    uid: req.params.id,
    ts: Date.now(),
    by: 'u_01',
    byName: 'Anitha Nair',
    text,
    pinned: false,
    edited: false,
    editedTs: null,
  };
  notes = [newNote, ...notes];
  res.status(201).json({ note: newNote });
});

// PATCH /api/users-staff/:id/notes/:noteId
router.patch('/:id/notes/:noteId', (req, res) => {
  const idx = notes.findIndex((n) => n.id === req.params.noteId && n.uid === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Note not found' });

  const patch = req.body || {};
  notes[idx] = {
    ...notes[idx],
    ...(typeof patch.pinned === 'boolean' ? { pinned: patch.pinned } : {}),
    ...(typeof patch.text === 'string'
      ? { text: patch.text.trim(), edited: true, editedTs: Date.now() }
      : {}),
  };
  res.json({ note: notes[idx] });
});

// DELETE /api/users-staff/:id/notes/:noteId
router.delete('/:id/notes/:noteId', (req, res) => {
  notes = notes.filter((n) => !(n.id === req.params.noteId && n.uid === req.params.id));
  res.json({ ok: true });
});

interface CustomRole {
  name: string;
  codePrefix: string;
  defaultPerms: Record<string, boolean>;
}

let customRoles: CustomRole[] = [];

// POST /api/users-staff/roles
router.post('/roles', (req, res) => {
  const { name, codePrefix, defaultPerms } = req.body || {};
  if (!name || !codePrefix) {
    return res.status(400).json({ error: 'Role name and code prefix are required' });
  }
  const role: CustomRole = {
    name: String(name).trim(),
    codePrefix: String(codePrefix).trim().toUpperCase(),
    defaultPerms: defaultPerms || {},
  };
  customRoles = [...customRoles, role];
  res.status(201).json({ role, customRoles });
});

// POST /api/users-staff/auto-setup
router.post('/auto-setup', (_req, res) => {
  let count = 0;
  users = users.map((u) => {
    if (u.pinSet && u.pwdSet) return u;
    count++;
    return {
      ...u,
      pinSet: true,
      pwdSet: true,
      invited: false,
    };
  });
  res.json({ count, users });
});

// POST /api/users-staff/:id/apply-slots
router.post('/:id/apply-slots', (req, res) => {
  const idx = users.findIndex((u) => u.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'User not found' });
  const slots = Number(req.body?.slots || 32);
  const auditEntry = recordAudit('user.assign', users[idx], { field: 'opdSlots', value: slots });
  res.json({ ok: true, slots, auditEntry });
});

export default router;
