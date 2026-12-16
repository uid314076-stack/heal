import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import type { Branch, Session, StaffUser } from '@prisma/client';
import { ROLE_POLICIES } from '../config/roles.js';
import { requestAuditContext, writeAuditLog } from '../lib/audit.js';
import {
  clearSessionCookie,
  DEFAULT_SESSION_TTL_MS,
  generateSessionToken,
  hashSessionToken,
  REMEMBER_ME_TTL_MS,
  setSessionCookie,
} from '../lib/auth-session.js';
import { AppError, validationError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { authenticate, requireAuth } from '../middleware/auth.js';
import {
  assertBranchAccess,
  canAccessBranch,
  canSwitchBranch,
} from '../services/branch-scope.js';

export const authRouter = Router();

/**
 * A valid bcrypt hash used only to equalise comparison timing when the
 * employee code does not exist. It is not a real account password.
 */
const DUMMY_PASSWORD_HASH =
  '$2b$12$L.UXTnJDGGXqeNYMQ8l16O/Pp9b/zIeoobHNM12hnTe1Kr2Gvuur6';

/** Maximum failed login attempts before the account is locked. */
const MAX_FAILED_LOGIN_ATTEMPTS = 5;
/** Lockout duration: 15 minutes. */
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

function bodyObject(req: Request): Record<string, unknown> {
  const body: unknown = req.body;
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return {};
  }
  return body as Record<string, unknown>;
}

function parseLoginBody(req: Request): {
  employeeCode: string;
  password: string;
  branchId?: string;
  rememberMe: boolean;
} {
  const body = bodyObject(req);
  const fields: Record<string, string> = {};

  const employeeCode =
    typeof body.employeeCode === 'string' ? body.employeeCode.trim() : '';
  if (!employeeCode) {
    fields.employeeCode = 'Employee code is required.';
  } else if (employeeCode.length > 64) {
    fields.employeeCode = 'Employee code is too long.';
  }

  const password = typeof body.password === 'string' ? body.password : '';
  if (!password) {
    fields.password = 'Password is required.';
  } else if (password.length > 200) {
    fields.password = 'Password is too long.';
  }

  let branchId: string | undefined;
  if (
    body.branchId !== undefined &&
    body.branchId !== null &&
    body.branchId !== ''
  ) {
    if (typeof body.branchId !== 'string' || body.branchId.trim().length === 0) {
      fields.branchId = 'Branch must be a non-empty string.';
    } else {
      branchId = body.branchId.trim();
    }
  }

  let rememberMe = false;
  if (body.rememberMe !== undefined) {
    if (typeof body.rememberMe !== 'boolean') {
      fields.rememberMe = 'Remember me must be true or false.';
    } else {
      rememberMe = body.rememberMe;
    }
  }

  if (Object.keys(fields).length > 0) {
    throw validationError(fields);
  }

  return { employeeCode, password, branchId, rememberMe };
}

/** Explicit allow-list so password hashes and PIN hashes never leave the API. */
function publicUser(staff: StaffUser) {
  return {
    id: staff.id,
    employeeCode: staff.employeeCode,
    fullName: staff.fullName,
    role: staff.role,
    phone: staff.phone,
    defaultBranchId: staff.defaultBranchId,
    allBranchesAccess: staff.allBranchesAccess,
    isSupervisor: staff.isSupervisor,
    departmentId: staff.departmentId,
    qualification: staff.qualification,
    slotDurationMin: staff.slotDurationMin,
    consultFeeNew:
      staff.consultFeeNew === null ? null : Number(staff.consultFeeNew),
    consultFeeRevisit:
      staff.consultFeeRevisit === null ? null : Number(staff.consultFeeRevisit),
    consultFeeRenewal:
      staff.consultFeeRenewal === null ? null : Number(staff.consultFeeRenewal),
    active: staff.active,
    lastLoginAt: staff.lastLoginAt,
  };
}

async function accessibleBranches(staff: StaffUser): Promise<Branch[]> {
  const policy = ROLE_POLICIES[staff.role];
  if (staff.allBranchesAccess && policy.branchScope === 'all_branches') {
    return prisma.branch.findMany({ orderBy: { code: 'asc' } });
  }
  return prisma.branch.findMany({ where: { id: staff.defaultBranchId } });
}

function buildSessionResponse(
  staff: StaffUser,
  activeBranch: Branch,
  branches: Branch[],
  session: Session,
) {
  return {
    user: publicUser(staff),
    activeBranch,
    branches,
    permissions: ROLE_POLICIES[staff.role],
    session: {
      activeBranchId: session.activeBranchId,
      rememberMe: session.rememberMe,
      expiresAt: session.expiresAt,
      lastSeenAt: session.lastSeenAt,
      createdAt: session.createdAt,
    },
  };
}

async function recordLoginFailure(
  req: Request,
  employeeCode: string,
  staff: StaffUser | null,
  reason: string,
): Promise<void> {
  if (staff) {
    const attempts = (staff.failedLoginAttempts ?? 0) + 1;
    const now = new Date();
    let lockedUntil: Date | null = null;
    if (attempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      lockedUntil = new Date(now.getTime() + LOCKOUT_DURATION_MS);
    }
    await prisma.staffUser.update({
      where: { id: staff.id },
      data: {
        failedLoginAttempts: attempts,
        lastFailedLoginAt: now,
        ...(lockedUntil ? { lockedUntil } : {}),
      },
    });
  }

  await writeAuditLog({
    actorId: staff?.id ?? null,
    actorName: staff?.fullName ?? employeeCode.slice(0, 100),
    actorRole: staff?.role ?? null,
    action: 'LOGIN_FAILED',
    entityType: 'auth',
    entityId: staff?.id ?? null,
    branchId: staff?.defaultBranchId ?? null,
    summary: `Failed sign-in attempt for ${employeeCode.slice(0, 64)}`,
    metadata: {
      ...requestAuditContext(req),
      employeeCode: employeeCode.slice(0, 64),
      reason,
    },
  });
}

async function recordLoginSuccess(staff: StaffUser): Promise<void> {
  await prisma.staffUser.update({
    where: { id: staff.id },
    data: {
      failedLoginAttempts: 0,
      lockedUntil: null,
      lastFailedLoginAt: null,
    },
  });
}

async function issueSession(
  req: Request,
  res: Response,
  staff: StaffUser,
  employeeCode: string,
  requestedBranchId: string | undefined,
  rememberMe: boolean,
  method: 'password' | 'demo_persona',
): Promise<void> {
  let activeBranch = await prisma.branch.findUnique({
    where: { id: staff.defaultBranchId },
  });
  if (!activeBranch) {
    await recordLoginFailure(req, employeeCode, staff, 'NO_ACCESSIBLE_BRANCH');
    throw new AppError(
      403,
      'BRANCH_FORBIDDEN',
      'Your account has no accessible branch.',
    );
  }

  if (requestedBranchId && requestedBranchId !== activeBranch.id) {
    if (!canAccessBranch(staff, requestedBranchId)) {
      await recordLoginFailure(req, employeeCode, staff, 'BRANCH_FORBIDDEN');
      throw new AppError(
        403,
        'BRANCH_FORBIDDEN',
        'You do not have access to this branch.',
      );
    }
    const requestedBranch = await prisma.branch.findUnique({
      where: { id: requestedBranchId },
    });
    if (!requestedBranch) {
      throw new AppError(404, 'BRANCH_NOT_FOUND', 'Branch not found.');
    }
    activeBranch = requestedBranch;
  }

  const token = generateSessionToken();
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + (rememberMe ? REMEMBER_ME_TTL_MS : DEFAULT_SESSION_TTL_MS),
  );
  const selectedBranch = activeBranch;

  const { session, staff: signedInStaff } = await prisma.$transaction(
    async (tx) => {
      // Opportunistic cleanup of this staff member's expired sessions.
      await tx.session.deleteMany({
        where: { staffId: staff.id, expiresAt: { lt: now } },
      });

      const createdSession = await tx.session.create({
        data: {
          tokenHash: hashSessionToken(token),
          staffId: staff.id,
          activeBranchId: selectedBranch.id,
          rememberMe,
          expiresAt,
          lastSeenAt: now,
          ipAddress: req.ip ?? null,
          userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
        },
      });

      const updatedStaff = await tx.staffUser.update({
        where: { id: staff.id },
        data: { lastLoginAt: now },
      });

      await writeAuditLog(
        {
          actorId: staff.id,
          actorName: staff.fullName,
          actorRole: staff.role,
          action: 'LOGIN_SUCCESS',
          entityType: 'auth',
          entityId: staff.id,
          branchId: selectedBranch.id,
          summary: `${staff.fullName} signed in (${staff.employeeCode})`,
          metadata: {
            ...requestAuditContext(req),
            employeeCode: staff.employeeCode,
            rememberMe,
            method,
            sessionId: createdSession.id,
          },
        },
        tx,
      );

      return { session: createdSession, staff: updatedStaff };
    },
    { timeout: 15_000 },
  );

  setSessionCookie(res, token, rememberMe);
  const branches = await accessibleBranches(signedInStaff);
  res
    .status(200)
    .json(
      buildSessionResponse(signedInStaff, selectedBranch, branches, session),
    );
}

async function login(req: Request, res: Response): Promise<void> {
  const { employeeCode, password, branchId: requestedBranchId, rememberMe } =
    parseLoginBody(req);

  const staff = await prisma.staffUser.findFirst({
    where: { employeeCode: { equals: employeeCode, mode: 'insensitive' } },
  });

  // If the account is locked, reject immediately without revealing whether the
  // employee code exists (timing is equalised by the bcrypt comparison below).
  if (staff && staff.lockedUntil && staff.lockedUntil > new Date()) {
    await recordLoginFailure(req, employeeCode, staff, 'ACCOUNT_LOCKED');
    throw new AppError(
      423,
      'ACCOUNT_LOCKED',
      `Account is locked due to too many failed login attempts. Try again after ${staff.lockedUntil.toISOString()}.`,
    );
  }

  // Always run bcrypt so unknown codes and wrong passwords take similar time.
  const passwordMatches = await bcrypt.compare(
    password,
    staff?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );

  if (!staff || !passwordMatches) {
    await recordLoginFailure(
      req,
      employeeCode,
      staff,
      staff ? 'INVALID_PASSWORD' : 'UNKNOWN_EMPLOYEE',
    );
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Invalid employee code or password.',
    );
  }

  if (!staff.active) {
    await recordLoginFailure(req, employeeCode, staff, 'ACCOUNT_INACTIVE');
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Invalid employee code or password.',
    );
  }

  await recordLoginSuccess(staff);

  await issueSession(
    req,
    res,
    staff,
    employeeCode,
    requestedBranchId,
    rememberMe,
    'password',
  );
}

/**
 * Local-demo convenience only: signs in with an employee code and no password.
 * Disabled unless DEMO_MODE=true, and never exposes or accepts a password.
 */
async function demoLogin(req: Request, res: Response): Promise<void> {
  if (process.env.DEMO_MODE !== 'true' || process.env.NODE_ENV === 'production') {
    throw new AppError(
      403,
      'DEMO_MODE_DISABLED',
      'Demo persona sign-in is disabled.',
    );
  }
  const body = bodyObject(req);
  const employeeCode =
    typeof body.employeeCode === 'string' ? body.employeeCode.trim() : '';
  const fields: Record<string, string> = {};
  if (!employeeCode) fields.employeeCode = 'Employee code is required.';
  else if (employeeCode.length > 64) fields.employeeCode = 'Employee code is too long.';
  let rememberMe = true;
  if (body.rememberMe !== undefined) {
    if (typeof body.rememberMe !== 'boolean') {
      fields.rememberMe = 'Remember me must be true or false.';
    } else {
      rememberMe = body.rememberMe;
    }
  }
  if (Object.keys(fields).length > 0) throw validationError(fields);

  const staff = await prisma.staffUser.findFirst({
    where: {
      employeeCode: { equals: employeeCode, mode: 'insensitive' },
      active: true,
    },
  });
  if (!staff) {
    await recordLoginFailure(req, employeeCode, null, 'UNKNOWN_EMPLOYEE');
    throw new AppError(
      401,
      'INVALID_CREDENTIALS',
      'Unknown demo persona.',
    );
  }
  await issueSession(req, res, staff, employeeCode, undefined, rememberMe, 'demo_persona');
}

async function me(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const branches = await accessibleBranches(auth.staff);
  res
    .status(200)
    .json(
      buildSessionResponse(auth.staff, auth.activeBranch, branches, auth.session),
    );
}

async function switchBranch(req: Request, res: Response): Promise<void> {
  const auth = req.auth!;
  const body = bodyObject(req);
  const branchId = typeof body.branchId === 'string' ? body.branchId.trim() : '';
  if (!branchId) {
    throw validationError({ branchId: 'Branch is required.' });
  }

  if (!canSwitchBranch(auth.staff)) {
    throw new AppError(
      403,
      'BRANCH_SWITCH_FORBIDDEN',
      'Your role cannot switch branches.',
    );
  }
  assertBranchAccess(auth.staff, branchId);

  const branch = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!branch) {
    throw new AppError(404, 'BRANCH_NOT_FOUND', 'Branch not found.');
  }

  if (branch.id === auth.activeBranch.id) {
    const branches = await accessibleBranches(auth.staff);
    res
      .status(200)
      .json(buildSessionResponse(auth.staff, branch, branches, auth.session));
    return;
  }

  const updatedSession = await prisma.$transaction(async (tx) => {
    const updated = await tx.session.update({
      where: { id: auth.session.id },
      data: { activeBranchId: branch.id },
    });
    await writeAuditLog(
      {
        actorId: auth.staff.id,
        actorName: auth.staff.fullName,
        actorRole: auth.staff.role,
        action: 'BRANCH_SWITCH',
        entityType: 'branch',
        entityId: branch.id,
        branchId: branch.id,
        summary: `Switched active branch from ${auth.activeBranch.name} to ${branch.name}`,
        metadata: {
          ...requestAuditContext(req),
          fromBranchId: auth.activeBranch.id,
          toBranchId: branch.id,
          sessionId: auth.session.id,
        },
      },
      tx,
    );
    return updated;
  });

  const branches = await accessibleBranches(auth.staff);
  res
    .status(200)
    .json(buildSessionResponse(auth.staff, branch, branches, updatedSession));
}

async function logout(req: Request, res: Response): Promise<void> {
  if (req.auth) {
    const { session, staff, activeBranch } = req.auth;
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.session.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await writeAuditLog(
        {
          actorId: staff.id,
          actorName: staff.fullName,
          actorRole: staff.role,
          action: 'LOGOUT',
          entityType: 'auth',
          entityId: staff.id,
          branchId: activeBranch.id,
          summary: `${staff.fullName} signed out`,
          metadata: {
            ...requestAuditContext(req),
            sessionId: session.id,
          },
        },
        tx,
      );
    });
  }

  clearSessionCookie(res);
  res.status(200).json({ ok: true });
}

// Public endpoints first; everything below resolves the session cookie.
authRouter.post('/login', login);
authRouter.post('/demo-login', demoLogin);

/**
 * Public, demo-only persona directory for the login screen's 1-click grid and
 * branch label. Returns minimal display fields only (no hashes, no contacts)
 * and is empty unless DEMO_MODE=true and not production.
 */
authRouter.get('/demo-personas', async (_req: Request, res: Response) => {
  const demoMode =
    process.env.DEMO_MODE === 'true' && process.env.NODE_ENV !== 'production';
  if (!demoMode) {
    res.status(200).json({ personas: [], branch: null });
    return;
  }
  const rows = await prisma.staffUser.findMany({
    where: { active: true },
    select: {
      id: true,
      employeeCode: true,
      fullName: true,
      role: true,
      defaultBranchId: true,
      departmentId: true,
      department: { select: { name: true } },
    },
    orderBy: { employeeCode: 'asc' },
  });
  const personas = rows.map(({ department, ...rest }) => ({
    ...rest,
    departmentName: department?.name ?? null,
  }));
  const branch = await prisma.branch.findFirst({
    select: { id: true, name: true, city: true },
    orderBy: { code: 'asc' },
  });
  res.status(200).json({ personas, branch });
});

authRouter.use(authenticate);
authRouter.get('/me', requireAuth, me);
authRouter.post('/logout', logout);
authRouter.post('/switch-branch', requireAuth, switchBranch);
