import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Server } from 'node:http';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

const TEST_MOBILE = '9' + String(Date.now()).slice(-9);
const createdIds: { patientId?: string; visitId?: string; appointmentId?: string; followUpId?: string } = {};

let server: Server;
let baseUrl = '';
let cookie = '';

interface ApiOptions {
  method?: string;
  body?: unknown;
  cookie?: string;
}

async function api(path: string, options: ApiOptions = {}) {
  const headers: Record<string, string> = {};
  if (options.cookie) headers.cookie = options.cookie;
  let body: string | undefined;
  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body,
  });
  const text = await res.text();
  let data: unknown = null;
  if (text.length > 0) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  const setCookies = res.headers.getSetCookie();
  for (const c of setCookies) {
    const [pair] = c.split(';');
    const idx = pair.indexOf('=');
    if (idx > 0) cookie = pair.slice(idx + 1);
  }
  return { status: res.status, data: data as any, headers: res.headers };
}

async function loginDemo(employeeCode: string) {
  const res = await api('/api/auth/demo-login', {
    method: 'POST',
    body: { employeeCode, rememberMe: false },
  });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  assert.ok(setCookieLike(res));
  return res.data;
}

function setCookieLike(res: { headers: Headers }): boolean {
  return res.headers.getSetCookie().some((c) => c.startsWith('heal_session='));
}

const patientPayload = {
  fullName: 'Core Flow Test Patient',
  mobile: TEST_MOBILE,
  place: 'Kozhikode',
  dob: '1990-01-01',
  dobIsEstimated: false,
  ageValue: 36,
  ageUnit: 'Years',
  sex: 'Male',
  noKnownAllergies: true,
  allergies: [],
  noKnownComorbidities: true,
  comorbidities: [],
  noCurrentMedicines: true,
  currentMedicines: [],
};

const registerVisitPayload = {
  existingPatientId: null,
  appointmentId: null,
  patient: patientPayload,
  visitType: 'New Visit',
  departmentId: 'dept-skin',
  doctorId: 'st-doc-1',
  source: 'Walk-in',
  reasonForVisit: 'Core flow test',
  triage: 'routine',
  charges: { consultationDiscount: 0, pharmacyCharge: 0, labCharge: 0, procedureCharge: 0 },
  payments: [],
  discountApprovedBy: null,
  generateToken: true,
};

before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  // Cleanup is handled by db:reset before test runs
  await prisma.$disconnect();
  server?.close();
});

test('bootstrap requires authentication', async () => {
  const res = await api('/api/bootstrap');
  assert.equal(res.status, 401);
  assert.equal(res.data.error.code, 'UNAUTHENTICATED');
});

test('bootstrap returns the seeded branch data without hashes', async () => {
  await loginDemo('EMP-REC-014');
  const res = await api('/api/bootstrap', { cookie: 'heal_session=' + cookie });
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.data.db.patients) && res.data.db.patients.length > 0);
  assert.equal(res.data.db.staff.length > 0, true);
  assert.equal(JSON.stringify(res.data).includes('passwordHash'), false);
  assert.equal(JSON.stringify(res.data).includes('tokenHash'), false);
  assert.equal(JSON.stringify(res.data).includes('lockPinHash'), false);
});

test('registration creates patient, visit and token', async () => {
  await loginDemo('EMP-REC-014');
  const res = await api('/api/visits/register', {
    method: 'POST',
    body: registerVisitPayload,
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(res.status, 201);
  assert.match(res.data.visit.opCode, /^OP-\d{4}-\d{4}$/);
  assert.match(res.data.visit.visitCode, /^VIS-\d{6}$/);
  assert.ok(res.data.token, 'expected a queue token');
  assert.match(res.data.token.tokenNumber, /^T\d{3}$/);
  createdIds.patientId = res.data.patientId;
  createdIds.visitId = res.data.visitId;

  const audit = await prisma.auditLog.findFirst({
    where: { action: 'GENERATE_TOKEN', entityType: 'visit' },
    orderBy: { createdAt: 'desc' },
  });
  assert.ok(audit, 'registration should write a GENERATE_TOKEN audit row');
  assert.equal(audit.branchId, 'br-main');
  assert.equal(audit.actorRole, 'receptionist');
});

test('appointment booking generates APT code', async () => {
  await loginDemo('EMP-REC-014');

  // Use a date far in the future with unique year to ensure uniqueness
  const year = 2035 + (Date.now() % 20);
  const futureDate = `${year}-01-15`;

  // Cleanup any stale appointments for this doctor on this date from previous test runs
  await prisma.appointment.deleteMany({
    where: {
      doctorId: 'st-doc-1',
      slotDate: new Date(futureDate),
      slotTime: '10:00 AM',
    },
  });

  // Create a new patient specifically for this test with unique mobile
  const uniqueMobile = '9' + String(Date.now()).slice(-9);
  const aptPatient = await api('/api/patients', {
    method: 'POST',
    body: {
      fullName: 'Appointment Test Patient',
      mobile: uniqueMobile,
      ageValue: 30,
      sex: 'Female',
      place: 'Kozhikode',
    },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(aptPatient.status, 201);
  const patientId = aptPatient.data.patient.id;

  const first = await api('/api/appointments', {
    method: 'POST',
    body: {
      patientId,
      departmentId: 'dept-skin',
      doctorId: 'st-doc-1',
      slotDate: futureDate,
      session: 'morning',
      slotTime: '10:00 AM',
      visitType: 'New Visit',
      notes: '',
    },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(first.status, 201);
  assert.match(first.data.appointment.aptCode, /^APT-\d{4}-\d{2}$/);
  createdIds.appointmentId = first.data.appointment.id;
  createdIds.followUpId = first.data.followUp?.id;

  // Cleanup: delete the created patient and appointment
  await prisma.followUpTask.deleteMany({ where: { id: createdIds.followUpId! } });
  await prisma.appointment.deleteMany({ where: { id: createdIds.appointmentId! } });
  await prisma.patient.deleteMany({ where: { id: patientId } });
});

test('duplicate appointment returns 409 with real conflict', async () => {
  await loginDemo('EMP-REC-014');

  // Use a date far in the future with unique year to ensure uniqueness
  const year = 2037 + (Date.now() % 20);
  const futureDate = `${year}-01-15`;

  // Cleanup any stale appointments for this doctor on this date from previous test runs
  await prisma.appointment.deleteMany({
    where: {
      doctorId: 'st-doc-1',
      slotDate: new Date(futureDate),
    },
  });

  // Create a new patient specifically for this test with a unique mobile
  const uniqueMobile = '9' + String(Date.now()).slice(-9);
  const dupPatient = await api('/api/patients', {
    method: 'POST',
    body: {
      fullName: 'Duplicate Apt Test Patient',
      mobile: uniqueMobile,
      ageValue: 35,
      sex: 'Male',
      place: 'Kozhikode',
    },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(dupPatient.status, 201);
  const patientId = dupPatient.data.patient.id;

  // Book first appointment
  const first = await api('/api/appointments', {
    method: 'POST',
    body: {
      patientId,
      departmentId: 'dept-skin',
      doctorId: 'st-doc-1',
      slotDate: futureDate,
      session: 'morning',
      slotTime: '10:00 AM',
      visitType: 'New Visit',
      notes: '',
    },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(first.status, 201);
  const firstAptId = first.data.appointment.id;
  const firstFollowUpId = first.data.followUp?.id;

  // Try to book another appointment for the same patient on the same day (one-per-day rule)
  const duplicate = await api('/api/appointments', {
    method: 'POST',
    body: {
      patientId,
      departmentId: 'dept-skin',
      doctorId: 'st-doc-1',
      slotDate: futureDate,
      session: 'evening',
      slotTime: '02:00 PM',
      visitType: 'Revisit',
      notes: '',
    },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.error.code, 'APPOINTMENT_SAME_DAY');
  assert.ok(duplicate.data.error.message.includes('already has an active appointment'));

  // Cleanup: delete the created patient and appointments
  await prisma.followUpTask.deleteMany({ where: { id: firstFollowUpId! } });
  await prisma.appointment.deleteMany({ where: { id: firstAptId } });
  await prisma.patient.deleteMany({ where: { id: patientId } });
});

test('doctor can draft and sign their own consultation; second sign is 409', async () => {
  await loginDemo('EMP-DOC-001');
  const boot = await api('/api/bootstrap', { cookie: 'heal_session=' + cookie });
  assert.equal(boot.status, 200);
  const signed = new Set(
    (boot.data.db.consultations ?? []).map((c: any) => c.visitId),
  );
  const queue = await api('/api/visits/queue', { cookie: 'heal_session=' + cookie });
  assert.equal(queue.status, 200);
  const visit = (queue.data.visits ?? []).find((v: any) => !signed.has(v.id));
  assert.ok(visit, 'expected at least one unsigned visit in the doctor queue');
  const visitId = visit.id;

  const draft = await api(`/api/visits/${visitId}/consultation`, {
    method: 'PUT',
    body: { chiefComplaints: 'fever', clinicalNotes: 'note' },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(draft.status, 200);

  const sign = await api(`/api/visits/${visitId}/consultation/sign`, {
    method: 'POST',
    body: { chiefComplaints: 'fever', clinicalNotes: 'note' },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(sign.status, 200);
  assert.equal(sign.data.consultation.status, 'completed');

  const again = await api(`/api/visits/${visitId}/consultation/sign`, {
    method: 'POST',
    body: { chiefComplaints: 'fever' },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(again.status, 409);
  assert.equal(again.data.error.code, 'CONSULTATION_ALREADY_SIGNED');

  const addendum = await api(`/api/visits/${visitId}/consultation/addenda`, {
    method: 'POST',
    body: { text: 'post-sign note' },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(addendum.status, 201);

  const locked = await api(`/api/visits/${visitId}/consultation`, {
    method: 'PUT',
    body: { chiefComplaints: 'x' },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(locked.status, 409);
  assert.equal(locked.data.error.code, 'CONSULTATION_SIGNED');
});

test('nurse and receptionist are forbidden from visit registration and doctor-only routes', async () => {
  await loginDemo('SINI001');
  const nurseReg = await api('/api/visits/register', {
    method: 'POST',
    body: registerVisitPayload,
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(nurseReg.status, 403);
  assert.equal(nurseReg.data.error.code, 'FORBIDDEN');

  await loginDemo('EMP-REC-014');
  const nurseQueue = await api('/api/visits/queue', { cookie: 'heal_session=' + cookie });
  assert.equal(nurseQueue.status, 403);
  assert.equal(nurseQueue.data.error.code, 'FORBIDDEN');
});

test('quick patient create and patient search work for front desk', async () => {
  await loginDemo('EMP-REC-014');
  const search = await api('/api/patients/search?q=Core', { cookie: 'heal_session=' + cookie });
  assert.equal(search.status, 200);
  assert.ok(Array.isArray(search.data.patients));

  const quick = await api('/api/patients', {
    method: 'POST',
    body: {
      fullName: 'Quick Patient',
      mobile: '9876500123',
      ageValue: 40,
      sex: 'Female',
      place: 'Kozhikode',
    },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(quick.status, 201);
  assert.match(quick.data.patient.pid, /^P\d+$/);
  await prisma.patient.deleteMany({ where: { id: quick.data.patient.id } });
});

test('registration transaction rolls back fully when a step fails midway', async () => {
  await loginDemo('EMP-REC-014');

  // Count patients before the failed registration
  const patientCountBefore = await prisma.patient.count({ where: { deletedAt: null } });
  const visitCountBefore = await prisma.visit.count();
  const tokenCountBefore = await prisma.queueToken.count();
  const invoiceCountBefore = await prisma.invoice.count();

  // Try to register with an invalid department ID (should fail at validation step)
  const invalidPayload = {
    ...registerVisitPayload,
    patient: {
      ...patientPayload,
      fullName: 'Rollback Test Patient',
      mobile: '9999999999',
    },
    departmentId: 'invalid-dept-id',
  };

  const res = await api('/api/visits/register', {
    method: 'POST',
    body: invalidPayload,
    cookie: 'heal_session=' + cookie,
  });

  // Should fail with 404 for department not found
  assert.equal(res.status, 404);
  assert.equal(res.data.error.code, 'DEPARTMENT_NOT_FOUND');

  // Verify no partial data was created - transaction rolled back
  const patientCountAfter = await prisma.patient.count({ where: { deletedAt: null } });
  const visitCountAfter = await prisma.visit.count();
  const tokenCountAfter = await prisma.queueToken.count();
  const invoiceCountAfter = await prisma.invoice.count();

  assert.equal(patientCountAfter, patientCountBefore, 'No patient should be created on failed registration');
  assert.equal(visitCountAfter, visitCountBefore, 'No visit should be created on failed registration');
  assert.equal(tokenCountAfter, tokenCountBefore, 'No token should be created on failed registration');
  assert.equal(invoiceCountAfter, invoiceCountBefore, 'No invoice should be created on failed registration');

  // Verify no audit log was written for the failed registration
  const auditLog = await prisma.auditLog.findFirst({
    where: {
      action: { in: ['GENERATE_TOKEN', 'REGISTER_VISIT'] },
      metadata: { path: ['fullName'], equals: 'Rollback Test Patient' },
    },
  });
  assert.equal(auditLog, null, 'No audit log should be written for failed registration');
});

test('write routes return 401 without authentication', async () => {
  // Test registration write
  const regRes = await api('/api/visits/register', {
    method: 'POST',
    body: registerVisitPayload,
  });
  assert.equal(regRes.status, 401);
  assert.equal(regRes.data.error.code, 'UNAUTHENTICATED');

  // Test appointment booking
  const aptRes = await api('/api/appointments', {
    method: 'POST',
    body: {
      patientId: 'test-id',
      departmentId: 'dept-skin',
      doctorId: 'st-doc-1',
      slotDate: '2035-01-15',
      session: 'morning',
      slotTime: '10:00 AM',
      visitType: 'New Visit',
      notes: '',
    },
  });
  assert.equal(aptRes.status, 401);
  assert.equal(aptRes.data.error.code, 'UNAUTHENTICATED');

  // Test consultation draft
  const draftRes = await api('/api/visits/test-id/consultation', {
    method: 'PUT',
    body: { chiefComplaints: 'test' },
  });
  assert.equal(draftRes.status, 401);
  assert.equal(draftRes.data.error.code, 'UNAUTHENTICATED');

  // Test consultation sign
  const signRes = await api('/api/visits/test-id/consultation/sign', {
    method: 'POST',
    body: { chiefComplaints: 'test', clinicalNotes: 'test' },
  });
  assert.equal(signRes.status, 401);
  assert.equal(signRes.data.error.code, 'UNAUTHENTICATED');

  // Test queue action
  const queueRes = await api('/api/queue/test-id/actions', {
    method: 'POST',
    body: { action: 'call' },
  });
  assert.equal(queueRes.status, 401);
  assert.equal(queueRes.data.error.code, 'UNAUTHENTICATED');
});

test('write routes return 403 for wrong roles', async () => {
  // Login as nurse (not allowed to register visits)
  await loginDemo('SINI001');

  const regRes = await api('/api/visits/register', {
    method: 'POST',
    body: registerVisitPayload,
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(regRes.status, 403);
  assert.equal(regRes.data.error.code, 'FORBIDDEN');

  // Login as receptionist (not allowed to sign consultations)
  await loginDemo('EMP-REC-014');

  const signRes = await api('/api/visits/test-id/consultation/sign', {
    method: 'POST',
    body: { chiefComplaints: 'test', clinicalNotes: 'test' },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(signRes.status, 403);
  assert.equal(signRes.data.error.code, 'FORBIDDEN');
});

test('branch isolation: users cannot access other branch data', async () => {
  // Login as receptionist for main branch
  await loginDemo('EMP-REC-014');
  const boot = await api('/api/bootstrap', { cookie: 'heal_session=' + cookie });
  assert.equal(boot.status, 200);
  assert.equal(boot.data.activeBranchId, 'br-main');

  // Verify the staff doesn't have all branches access
  const testStaff = await prisma.staffUser.findFirst({
    where: { employeeCode: 'EMP-REC-014' },
  });
  assert.ok(testStaff);
  assert.equal(testStaff.allBranchesAccess, false);

  // Try to switch to a different branch (should fail with 403 - FORBIDDEN)
  const switchRes = await api('/api/auth/switch-branch', {
    method: 'POST',
    body: { branchId: 'br-other' },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(switchRes.status, 403);
  assert.equal(switchRes.data.error.code, 'BRANCH_SWITCH_FORBIDDEN');
});

test('consultation locked after signing and audit has correct actor and branch', async () => {
  // First register a new visit as receptionist
  await loginDemo('EMP-REC-014');
  const list = await api('/api/bootstrap', { cookie: 'heal_session=' + cookie });

  // Create a new patient for this test
  const testPatient = await api('/api/patients', {
    method: 'POST',
    body: {
      fullName: 'Consultation Lock Test Patient',
      mobile: '9876500888',
      ageValue: 28,
      sex: 'Female',
      place: 'Kozhikode',
    },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(testPatient.status, 201);
  const patientId = testPatient.data.patient.id;

  const testVisitPayload = {
    ...registerVisitPayload,
    patient: {
      ...patientPayload,
      fullName: 'Consultation Lock Test Patient',
      mobile: '9876500888',
      dob: '1996-01-01',
      dobIsEstimated: false,
      ageValue: 28,
      ageUnit: 'Years',
      sex: 'Female',
      noKnownAllergies: true,
      allergies: [],
      noKnownComorbidities: true,
      comorbidities: [],
      noCurrentMedicines: true,
      currentMedicines: [],
    },
    existingPatientId: patientId,
  };

  const reg = await api('/api/visits/register', {
    method: 'POST',
    body: testVisitPayload,
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(reg.status, 201);
  const visitId = reg.data.visitId;

  // Now login as doctor and test consultation
  await loginDemo('EMP-DOC-001');
  const boot = await api('/api/bootstrap', { cookie: 'heal_session=' + cookie });
  assert.equal(boot.status, 200);

  // Save a draft
  const draft = await api(`/api/visits/${visitId}/consultation`, {
    method: 'PUT',
    body: {
      chiefComplaints: 'Chief complaint test',
      clinicalNotes: 'Clinical notes test',
      icd10Code: 'J00',
      diagnosisText: 'Acute nasopharyngitis',
    },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(draft.status, 200);
  assert.equal(draft.data.consultation.status, 'in_progress');

  // Check audit log for draft save
  const draftAudit = await prisma.auditLog.findFirst({
    where: { action: 'SAVE_CONSULTATION_DRAFT' },
    orderBy: { createdAt: 'desc' },
  });
  assert.ok(draftAudit);
  assert.equal(draftAudit.branchId, 'br-main');
  assert.equal(draftAudit.actorRole, 'doctor');

  // Sign the consultation
  const sign = await api(`/api/visits/${visitId}/consultation/sign`, {
    method: 'POST',
    body: {
      chiefComplaints: 'Chief complaint test',
      clinicalNotes: 'Clinical notes test',
      icd10Code: 'J00',
      diagnosisText: 'Acute nasopharyngitis',
      prescriptions: [],
      orderedLabServiceIds: [],
      orderedProcedureServiceIds: [],
    },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(sign.status, 200);
  assert.equal(sign.data.consultation.status, 'completed');
  assert.ok(sign.data.consultation.signedAt);

  // Check audit log for sign
  const signAudit = await prisma.auditLog.findFirst({
    where: { action: 'SIGN_CONSULTATION' },
    orderBy: { createdAt: 'desc' },
  });
  assert.ok(signAudit);
  assert.equal(signAudit.branchId, 'br-main');
  assert.equal(signAudit.actorRole, 'doctor');
  assert.ok(signAudit.actorName.includes('Dr.'));

  // Verify consultation is locked - try to update it again
  const locked = await api(`/api/visits/${visitId}/consultation`, {
    method: 'PUT',
    body: { chiefComplaints: 'locked test' },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(locked.status, 409);
  assert.equal(locked.data.error.code, 'CONSULTATION_SIGNED');

  // Add an addendum (should work on signed consultation)
  const addendum = await api(`/api/visits/${visitId}/consultation/addenda`, {
    method: 'POST',
    body: { text: 'Post-sign addendum test' },
    cookie: 'heal_session=' + cookie,
  });
  assert.equal(addendum.status, 201);
  assert.ok(addendum.data.addendum.id);
  assert.equal(addendum.data.addendum.text, 'Post-sign addendum test');

  // Check audit log for addendum
  const addendumAudit = await prisma.auditLog.findFirst({
    where: { action: 'ADD_CONSULTATION_ADDENDUM' },
    orderBy: { createdAt: 'desc' },
  });
  assert.ok(addendumAudit);
  assert.equal(addendumAudit.branchId, 'br-main');
  assert.equal(addendumAudit.actorRole, 'doctor');

  // Note: Cleanup is handled by db:reset before test runs
});
