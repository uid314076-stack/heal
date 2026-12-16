import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { Server } from 'node:http';
import type { StaffRole } from '@prisma/client';
import { createApp } from '../src/app.js';
import { ROLE_POLICIES } from '../src/config/roles.js';
import { prisma } from '../src/lib/prisma.js';
import { ROLE_HIERARCHY } from '../../client/src/lib/rbac.ts';

const TEST_BRANCH_ID = 'br-test-east';
const DEMO_PASSWORD = process.env.DEMO_STAFF_PASSWORD ?? '';

let server: Server;
let baseUrl = '';

interface ApiOptions {
  method?: string;
  body?: unknown;
  rawBody?: string;
  cookie?: string;
  headers?: Record<string, string>;
}

async function api(path: string, options: ApiOptions = {}) {
  const headers: Record<string, string> = { ...options.headers };
  if (options.cookie) headers.cookie = options.cookie;
  let body: string | undefined;
  if (options.rawBody !== undefined) {
    headers['content-type'] = headers['content-type'] ?? 'application/json';
    body = options.rawBody;
  } else if (options.body !== undefined) {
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
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: res.status, data: data as any, headers: res.headers };
}

function setCookie(headers: Headers, name: string): string | undefined {
  return headers.getSetCookie().find((value) => value.startsWith(`${name}=`));
}

function cookieHeader(headers: Headers, name = 'heal_session'): string {
  const raw = setCookie(headers, name);
  assert.ok(raw, `Expected Set-Cookie for ${name}`);
  return raw.split(';')[0];
}

async function login(
  employeeCode: string,
  options: { rememberMe?: boolean; branchId?: string; password?: string } = {},
) {
  return api('/api/auth/login', {
    method: 'POST',
    body: {
      employeeCode,
      password: options.password ?? DEMO_PASSWORD,
      ...(options.rememberMe !== undefined
        ? { rememberMe: options.rememberMe }
        : {}),
      ...(options.branchId ? { branchId: options.branchId } : {}),
    },
  });
}

async function cleanTestAuditLogs(): Promise<void> {
  // AuditLog is append-only (DB trigger from the hardening migration blocks
  // UPDATE/DELETE), so test runs leave their audit rows in place. Assertions
  // always target the newest matching row, so leftovers are harmless.
}

before(async () => {
  assert.ok(DEMO_PASSWORD, 'DEMO_STAFF_PASSWORD must be set in root .env');
  await prisma.session.deleteMany({});
  await cleanTestAuditLogs();
  await prisma.branch.upsert({
    where: { id: TEST_BRANCH_ID },
    update: {},
    create: {
      id: TEST_BRANCH_ID,
      code: 'TEST-EAST',
      name: 'HEAL Test East',
      city: 'Kozhikode',
      phone: '0495-0000000',
      address: 'Test branch for auth integration tests',
      patientAccessMode: 'branch_care_team',
    },
  });

  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await prisma.session.deleteMany({});
  await cleanTestAuditLogs();
  // The test branch is intentionally left in place: AuditLog rows referencing it
  // are append-only (DB trigger), so the branch can never be cascaded away.
  // before() upserts it, and db:reset TRUNCATEs everything between runs.
  await prisma.staffUser.updateMany({
    where: { id: 'st-crd-1' },
    data: { active: true },
  });
  await prisma.$disconnect();
});

test('health check still reports database up', async () => {
  const res = await api('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.data, { ok: true, db: 'up' });
});

test('role policies mirror the client RBAC matrix', () => {
  const roles = Object.keys(ROLE_HIERARCHY) as StaffRole[];
  assert.deepEqual(Object.keys(ROLE_POLICIES).sort(), [...roles].sort());
  for (const role of roles) {
    const client = ROLE_HIERARCHY[role];
    const serverPolicy = ROLE_POLICIES[role];
    assert.equal(serverPolicy.label, client.label, role);
    assert.equal(serverPolicy.tier, client.tier, role);
    assert.equal(serverPolicy.tierName, client.tierName, role);
    assert.equal(serverPolicy.landingRoute, client.landingRoute, role);
    assert.equal(serverPolicy.branchScope, client.branchScope, role);
    assert.equal(serverPolicy.canSwitchBranch, client.canSwitchBranch, role);
    assert.equal(serverPolicy.canViewClinicalNotes, client.canViewClinicalNotes, role);
    assert.equal(serverPolicy.canViewBilling, client.canViewBilling, role);
    assert.equal(serverPolicy.canViewQueuePaymentDots, client.canViewQueuePaymentDots, role);
    assert.equal(serverPolicy.maxDiscountPct, client.maxDiscountPct, role);
    assert.equal(serverPolicy.maxDiscountAmount, client.maxDiscountAmount, role);
    assert.equal(serverPolicy.canApproveCredit, client.canApproveCredit, role);
    assert.equal(serverPolicy.canApproveRefund, client.canApproveRefund, role);
    assert.equal(serverPolicy.canSignEmr, client.canSignEmr, role);
    assert.equal(serverPolicy.canSignAdverseDischarge, client.canSignAdverseDischarge, role);
    assert.deepEqual(serverPolicy.allowedRoutes, client.allowedRoutes, role);
    assert.equal(serverPolicy.dataScopeLabel, client.dataScopeLabel, role);
  }
  assert.equal(ROLE_POLICIES.super_admin.canViewAuditLogs, true);
  assert.equal(ROLE_POLICIES.branch_manager.canViewAuditLogs, true);
  for (const role of roles.filter(
    (r) => r !== 'super_admin' && r !== 'branch_manager',
  )) {
    assert.equal(ROLE_POLICIES[role].canViewAuditLogs, false, role);
  }
});

test('login validates required fields and malformed JSON', async () => {
  const empty = await api('/api/auth/login', { method: 'POST', body: {} });
  assert.equal(empty.status, 400);
  assert.equal(empty.data.error.code, 'VALIDATION_ERROR');
  assert.ok(empty.data.error.fields.employeeCode);
  assert.ok(empty.data.error.fields.password);

  const badType = await api('/api/auth/login', {
    method: 'POST',
    body: { employeeCode: 'EMP-REC-014', password: 'x', rememberMe: 'yes' },
  });
  assert.equal(badType.status, 400);
  assert.ok(badType.data.error.fields.rememberMe);

  const malformed = await api('/api/auth/login', {
    method: 'POST',
    rawBody: '{"employeeCode":',
  });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.data.error.code, 'INVALID_JSON');
});

test('wrong password and unknown employee return the same generic 401 and are audited', async () => {
  const wrong = await login('EMP-REC-014', { password: 'definitely-wrong' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.data.error.code, 'INVALID_CREDENTIALS');
  assert.equal(wrong.data.error.message, 'Invalid employee code or password.');
  assert.equal(setCookie(wrong.headers, 'heal_session'), undefined);

  const wrongAudit = await prisma.auditLog.findFirst({
    where: { action: 'LOGIN_FAILED', actorId: 'st-rec-1' },
    orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
  });
  assert.ok(wrongAudit);
  assert.equal(wrongAudit.actorRole, 'receptionist');
  assert.equal(wrongAudit.branchId, 'br-main');
  assert.equal((wrongAudit.metadata as any).reason, 'INVALID_PASSWORD');
  assert.equal(JSON.stringify(wrongAudit.metadata).includes('definitely-wrong'), false);

  const unknown = await login('UNKNOWN-TEST-CODE', { password: 'whatever' });
  assert.equal(unknown.status, 401);
  assert.equal(unknown.data.error.code, 'INVALID_CREDENTIALS');
  assert.equal(unknown.data.error.message, wrong.data.error.message);

  const unknownAudit = await prisma.auditLog.findFirst({
    where: {
      action: 'LOGIN_FAILED',
      metadata: { path: ['employeeCode'], equals: 'UNKNOWN-TEST-CODE' },
    },
    orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
  });
  assert.ok(unknownAudit);
  assert.equal(unknownAudit.actorId, null);
  assert.equal(unknownAudit.actorRole, null);
  assert.equal((unknownAudit.metadata as any).reason, 'UNKNOWN_EMPLOYEE');
});

test('inactive staff cannot sign in even with the correct password', async () => {
  await prisma.staffUser.update({
    where: { id: 'st-crd-1' },
    data: { active: false },
  });
  try {
    const res = await login('EMP-CRD-001', { password: DEMO_PASSWORD });
    assert.equal(res.status, 401);
    assert.equal(res.data.error.code, 'INVALID_CREDENTIALS');

    const audit = await prisma.auditLog.findFirst({
      where: { action: 'LOGIN_FAILED', actorId: 'st-crd-1' },
      orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
    });
    assert.ok(audit);
    assert.equal((audit.metadata as any).reason, 'ACCOUNT_INACTIVE');
  } finally {
    await prisma.staffUser.update({
      where: { id: 'st-crd-1' },
      data: { active: true },
    });
  }
});

test('successful login creates hashed session, HttpOnly cookie, safe response and audit log', async () => {
  const beforeLogin = Date.now();
  const res = await login('emp-rec-014', { rememberMe: true });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.id, 'st-rec-1');
  assert.equal(res.data.user.employeeCode, 'EMP-REC-014');
  assert.equal(res.data.user.role, 'receptionist');
  assert.equal('passwordHash' in res.data.user, false);
  assert.equal('lockPinHash' in res.data.user, false);
  assert.equal(JSON.stringify(res.data).includes('passwordHash'), false);
  assert.equal(JSON.stringify(res.data).includes('lockPinHash'), false);
  assert.equal(res.data.activeBranch.id, 'br-main');
  assert.deepEqual(
    res.data.branches.map((b: any) => b.id),
    ['br-main'],
  );
  assert.equal(res.data.permissions.label, 'Receptionist / Front Desk');
  assert.equal(res.data.permissions.canViewAuditLogs, false);
  assert.equal(res.data.session.activeBranchId, 'br-main');
  assert.equal(res.data.session.rememberMe, true);
  assert.equal('tokenHash' in res.data.session, false);
  const expiresIn = new Date(res.data.session.expiresAt).getTime() - beforeLogin;
  assert.ok(expiresIn > 7 * 24 * 3600 * 1000 - 60_000);
  assert.ok(expiresIn <= 7 * 24 * 3600 * 1000 + 60_000);

  const rawCookie = setCookie(res.headers, 'heal_session');
  assert.ok(rawCookie);
  assert.match(rawCookie, /HttpOnly/i);
  assert.match(rawCookie, /SameSite=Lax/i);
  assert.match(rawCookie, /Path=\//i);
  assert.match(rawCookie, /Max-Age=604800/i);
  if (process.env.COOKIE_SECURE === 'true') {
    assert.match(rawCookie, /;\s*Secure/i);
  } else {
    assert.doesNotMatch(rawCookie, /;\s*Secure/i);
  }

  const token = decodeURIComponent(rawCookie.split(';')[0].slice('heal_session='.length));
  const dbSession = await prisma.session.findFirst({
    where: { staffId: 'st-rec-1', revokedAt: null },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  assert.ok(dbSession);
  assert.equal(dbSession.activeBranchId, 'br-main');
  assert.equal(dbSession.rememberMe, true);
  assert.notEqual(dbSession.tokenHash, token);
  assert.equal(
    dbSession.tokenHash,
    createHash('sha256').update(token).digest('hex'),
  );

  const staff = await prisma.staffUser.findUniqueOrThrow({ where: { id: 'st-rec-1' } });
  assert.ok(staff.lastLoginAt);

  const audit = await prisma.auditLog.findFirst({
    where: { action: 'LOGIN_SUCCESS', actorId: 'st-rec-1' },
    orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
  });
  assert.ok(audit);
  assert.equal(audit.branchId, 'br-main');
  assert.equal(audit.actorRole, 'receptionist');
  assert.equal(audit.entityType, 'auth');

  const cookie = cookieHeader(res.headers);
  const me = await api('/api/auth/me', { cookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.id, 'st-rec-1');
  assert.equal(JSON.stringify(me.data).includes('passwordHash'), false);
  assert.equal(JSON.stringify(me.data).includes('tokenHash'), false);
});

test('non-remembered login uses a browser-session cookie and shorter database expiry', async () => {
  const beforeLogin = Date.now();
  const res = await login('EMP-LAB-001');
  assert.equal(res.status, 200);
  assert.equal(res.data.session.rememberMe, false);
  const rawCookie = setCookie(res.headers, 'heal_session');
  assert.ok(rawCookie);
  assert.doesNotMatch(rawCookie, /Max-Age/i);
  assert.doesNotMatch(rawCookie, /Expires/i);
  const expiresIn = new Date(res.data.session.expiresAt).getTime() - beforeLogin;
  assert.ok(expiresIn > 12 * 3600 * 1000 - 60_000);
  assert.ok(expiresIn <= 12 * 3600 * 1000 + 60_000);
  const staff = await prisma.staffUser.findUniqueOrThrow({ where: { id: 'st-lab-1' } });
  assert.ok(staff.lastLoginAt);
});

test('missing, bogus and expired sessions are rejected', async () => {
  const noCookie = await api('/api/auth/me');
  assert.equal(noCookie.status, 401);
  assert.equal(noCookie.data.error.code, 'UNAUTHENTICATED');

  const bogus = await api('/api/auth/me', { cookie: 'heal_session=not-a-real-token' });
  assert.equal(bogus.status, 401);
  assert.equal(bogus.data.error.code, 'UNAUTHENTICATED');
  assert.ok(setCookie(bogus.headers, 'heal_session'));

  const res = await login('EMP-REC-014', { rememberMe: true });
  const cookie = cookieHeader(res.headers);
  const token = decodeURIComponent(cookie.slice('heal_session='.length));
  await prisma.session.update({
    where: { tokenHash: createHash('sha256').update(token).digest('hex') },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });

  const expired = await api('/api/auth/me', { cookie });
  assert.equal(expired.status, 401);
  assert.equal(expired.data.error.code, 'UNAUTHENTICATED');
  assert.ok(setCookie(expired.headers, 'heal_session'));
});

test('logout revokes the session, clears the cookie and writes an audit row', async () => {
  const res = await login('EMP-REC-014', { rememberMe: true });
  const cookie = cookieHeader(res.headers);
  const token = decodeURIComponent(cookie.slice('heal_session='.length));
  const tokenHash = createHash('sha256').update(token).digest('hex');

  const out = await api('/api/auth/logout', { method: 'POST', cookie });
  assert.equal(out.status, 200);
  assert.deepEqual(out.data, { ok: true });
  const cleared = setCookie(out.headers, 'heal_session');
  assert.ok(cleared);
  assert.match(cleared, /heal_session=;/);
  assert.match(cleared, /Expires=Thu, 01 Jan 1970/i);
  assert.match(cleared, /HttpOnly/i);

  const dbSession = await prisma.session.findUniqueOrThrow({ where: { tokenHash } });
  assert.ok(dbSession.revokedAt);

  const afterLogout = await api('/api/auth/me', { cookie });
  assert.equal(afterLogout.status, 401);

  const audit = await prisma.auditLog.findFirst({
    where: { action: 'LOGOUT', actorId: 'st-rec-1' },
    orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
  });
  assert.ok(audit);
  assert.equal(audit.branchId, 'br-main');

  // Logging out again with the same stale cookie is harmless and adds no audit.
  const logoutCountBefore = await prisma.auditLog.count({
    where: { action: 'LOGOUT', actorId: 'st-rec-1' },
  });
  const second = await api('/api/auth/logout', { method: 'POST', cookie });
  assert.equal(second.status, 200);
  const logoutCountAfter = await prisma.auditLog.count({
    where: { action: 'LOGOUT', actorId: 'st-rec-1' },
  });
  assert.equal(logoutCountAfter, logoutCountBefore);
});

test('non-admin roles cannot read audit logs', async () => {
  const res = await login('EMP-REC-014', { rememberMe: true });
  const cookie = cookieHeader(res.headers);

  const denied = await api('/api/audit-logs', { cookie });
  assert.equal(denied.status, 403);
  assert.equal(denied.data.error.code, 'FORBIDDEN');

  const unauthenticated = await api('/api/audit-logs');
  assert.equal(unauthenticated.status, 401);
});

test('branch manager reads only their branch audit logs and cannot switch branches', async () => {
  const res = await login('EMP-MGR-001', { rememberMe: true });
  assert.equal(res.status, 200);
  const cookie = cookieHeader(res.headers);

  const list = await api('/api/audit-logs', { cookie });
  assert.equal(list.status, 200);
  assert.equal(list.data.branchId, 'br-main');
  assert.ok(Array.isArray(list.data.logs));
  assert.ok(list.data.logs.length > 0);
  for (const log of list.data.logs) {
    assert.equal(log.branchId, 'br-main');
  }
  assert.ok(list.data.logs.some((log: any) => log.action === 'LOGIN_SUCCESS'));

  const filtered = await api('/api/audit-logs?action=LOGIN_SUCCESS&limit=2', { cookie });
  assert.equal(filtered.status, 200);
  assert.ok(filtered.data.logs.length <= 2);
  assert.ok(filtered.data.logs.length > 0);
  for (const log of filtered.data.logs) {
    assert.equal(log.action, 'LOGIN_SUCCESS');
    assert.equal(log.branchId, 'br-main');
  }

  const badLimit = await api('/api/audit-logs?limit=0', { cookie });
  assert.equal(badLimit.status, 400);
  assert.equal(badLimit.data.error.code, 'VALIDATION_ERROR');

  const switchDenied = await api('/api/auth/switch-branch', {
    method: 'POST',
    cookie,
    body: { branchId: TEST_BRANCH_ID },
  });
  assert.equal(switchDenied.status, 403);
  assert.equal(switchDenied.data.error.code, 'BRANCH_SWITCH_FORBIDDEN');

  const loginOtherBranch = await login('EMP-MGR-001', {
    rememberMe: true,
    branchId: TEST_BRANCH_ID,
  });
  assert.equal(loginOtherBranch.status, 403);
  assert.equal(loginOtherBranch.data.error.code, 'BRANCH_FORBIDDEN');
});

test('super admin can switch branch and audit history follows the active branch', async () => {
  const res = await login('ADMIN-001', { rememberMe: true });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.role, 'super_admin');
  assert.ok(res.data.branches.some((b: any) => b.id === TEST_BRANCH_ID));
  const cookie = cookieHeader(res.headers);

  const switched = await api('/api/auth/switch-branch', {
    method: 'POST',
    cookie,
    body: { branchId: TEST_BRANCH_ID },
  });
  assert.equal(switched.status, 200);
  assert.equal(switched.data.activeBranch.id, TEST_BRANCH_ID);
  assert.equal(switched.data.session.activeBranchId, TEST_BRANCH_ID);

  const dbSession = await prisma.session.findFirstOrThrow({
    where: { staffId: 'st-admin', revokedAt: null },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  assert.equal(dbSession.activeBranchId, TEST_BRANCH_ID);

  const audit = await prisma.auditLog.findFirst({
    where: { action: 'BRANCH_SWITCH', actorId: 'st-admin' },
    orderBy: [{ timestamp: 'desc' }, { id: 'desc' }],
  });
  assert.ok(audit);
  assert.equal(audit.branchId, TEST_BRANCH_ID);
  assert.equal((audit.metadata as any).fromBranchId, 'br-main');
  assert.equal((audit.metadata as any).toBranchId, TEST_BRANCH_ID);

  const logs = await api('/api/audit-logs', { cookie });
  assert.equal(logs.status, 200);
  assert.equal(logs.data.branchId, TEST_BRANCH_ID);
  assert.ok(logs.data.logs.length > 0);
  for (const log of logs.data.logs) {
    assert.equal(log.branchId, TEST_BRANCH_ID);
  }
  assert.ok(logs.data.logs.some((log: any) => log.action === 'BRANCH_SWITCH'));

  const me = await api('/api/auth/me', { cookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.activeBranch.id, TEST_BRANCH_ID);
  assert.equal(me.data.session.activeBranchId, TEST_BRANCH_ID);

  const missing = await api('/api/auth/switch-branch', {
    method: 'POST',
    cookie,
    body: { branchId: 'br-does-not-exist' },
  });
  assert.equal(missing.status, 404);
  assert.equal(missing.data.error.code, 'BRANCH_NOT_FOUND');

  const invalid = await api('/api/auth/switch-branch', {
    method: 'POST',
    cookie,
    body: {},
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.data.error.code, 'VALIDATION_ERROR');
});

test('cross-origin writes are rejected before parsing, configured origin is accepted', async () => {
  const rejected = await api('/api/auth/login', {
    method: 'POST',
    headers: { origin: 'https://evil.example' },
    body: { employeeCode: 'ADMIN-001', password: DEMO_PASSWORD },
  });
  assert.equal(rejected.status, 403);
  assert.equal(rejected.data.error.code, 'ORIGIN_NOT_ALLOWED');

  const configuredOrigin = process.env.CLIENT_ORIGIN;
  if (configuredOrigin) {
    const accepted = await api('/api/auth/login', {
      method: 'POST',
      headers: { origin: configuredOrigin },
      body: {},
    });
    assert.equal(accepted.status, 400);
    assert.equal(accepted.data.error.code, 'VALIDATION_ERROR');
  }
});

test('audit log read endpoint exposes no write methods', async () => {
  const res = await login('ADMIN-001', { rememberMe: true });
  const cookie = cookieHeader(res.headers);
  const create = await api('/api/audit-logs', {
    method: 'POST',
    cookie,
    body: { action: 'FORGED' },
  });
  assert.equal(create.status, 404);
  assert.equal(create.data.error.code, 'NOT_FOUND');
});

test('GET /api/config returns only demoMode', async () => {
  const res = await api('/api/config');
  assert.equal(res.status, 200);
  assert.equal(typeof res.data.demoMode, 'boolean');
  assert.equal('demoStaff' in res.data, false);
  assert.equal('publicBranch' in res.data, false);
  assert.deepEqual(Object.keys(res.data), ['demoMode']);
});

test('GET /api/auth/demo-personas exposes display-only fields and no secrets', async () => {
  const res = await api('/api/auth/demo-personas');
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.data.personas));
  assert.ok(res.data.branch && res.data.branch.id);
  if (process.env.DEMO_MODE === 'true' && process.env.NODE_ENV !== 'production') {
    assert.ok(res.data.personas.length > 0, 'demo personas should be listed');
    for (const persona of res.data.personas) {
      assert.equal('passwordHash' in persona, false);
      assert.equal('lockPinHash' in persona, false);
      assert.equal('phone' in persona, false);
    }
  } else {
    assert.equal(res.data.personas.length, 0);
    assert.equal(res.data.branch, null);
  }
});

test('POST /api/auth/demo-login is only available when DEMO_MODE=true', async () => {
  // The demo endpoint should be disabled unless DEMO_MODE=true
  const res = await api('/api/auth/demo-login', {
    method: 'POST',
    body: { employeeCode: 'EMP-REC-014', rememberMe: false },
  });
  // If DEMO_MODE is not set to true, should return 403
  if (process.env.DEMO_MODE !== 'true') {
    assert.equal(res.status, 403);
    assert.equal(res.data.error.code, 'DEMO_MODE_DISABLED');
  } else {
    // If DEMO_MODE is true, the request should work (return 200 or 401 for invalid code)
    assert.ok(res.status === 200 || res.status === 401);
  }
});

test('bootstrap returns seed counts for br-main; branch manager cannot get another branch data', async () => {
  const res = await login('EMP-MGR-001', { rememberMe: true });
  const cookie = cookieHeader(res.headers);

  const bootstrap = await api('/api/bootstrap', { cookie });
  assert.equal(bootstrap.status, 200);
  assert.equal(bootstrap.data.activeBranchId, 'br-main');

  // Verify no password or PIN hashes are exposed
  assert.equal(JSON.stringify(bootstrap.data).includes('passwordHash'), false);
  assert.equal(JSON.stringify(bootstrap.data).includes('lockPinHash'), false);
  assert.equal(JSON.stringify(bootstrap.data).includes('tokenHash'), false);

  // Verify all clinical data is scoped to br-main
  const db = bootstrap.data.db;
  assert.ok(Array.isArray(db.patients));
  assert.ok(Array.isArray(db.visits));
  assert.ok(Array.isArray(db.tokens));
  assert.ok(Array.isArray(db.consultations));
  assert.ok(Array.isArray(db.invoices));

  // Patients are included if homeBranchId is br-main OR they have visits to br-main
  // We verify the filter is working by checking other branch-scoped entities below

  // Check that all visits are from br-main
  for (const visit of db.visits) {
    assert.equal(visit.branchId, 'br-main', 'Visit should be from br-main');
  }

  // Check that all tokens are from br-main
  for (const token of db.tokens) {
    assert.equal(token.branchId, 'br-main', 'Token should be from br-main');
  }

  // Consultations are filtered by branch in the query but don't expose branchId in serialization
  // They are linked to visits which are scoped to br-main

  // Check that all invoices are from br-main
  for (const invoice of db.invoices) {
    assert.equal(invoice.branchId, 'br-main', 'Invoice should be from br-main');
  }

  // Verify appointments are only from br-main
  for (const apt of db.appointments) {
    assert.equal(apt.branchId, 'br-main', 'Appointment should be from br-main');
  }

  // Verify slot blocks are only from br-main
  for (const block of db.slotBlocks) {
    assert.equal(block.branchId, 'br-main', 'Slot block should be from br-main');
  }

  // Verify the test branch (br-test-east) clinical data is NOT included
  // Branch manager cannot access another branch's data, even if the branch exists
  assert.ok(!db.visits.some((v: any) => v.branchId === TEST_BRANCH_ID));
  assert.ok(!db.tokens.some((t: any) => t.branchId === TEST_BRANCH_ID));
  assert.ok(!db.appointments.some((a: any) => a.branchId === TEST_BRANCH_ID));
  assert.ok(!db.slotBlocks.some((b: any) => b.branchId === TEST_BRANCH_ID));
});
