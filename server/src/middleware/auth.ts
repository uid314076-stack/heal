import type { NextFunction, Request, Response } from 'express';
import type { StaffRole } from '@prisma/client';
import { hasCapability, ROLE_POLICIES, type Capability } from '../config/roles.js';
import {
  clearSessionCookie,
  hashSessionToken,
  SESSION_COOKIE_NAME,
} from '../lib/auth-session.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { canAccessBranch } from '../services/branch-scope.js';

const LAST_SEEN_UPDATE_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Resolves the opaque session cookie into req.auth when it is valid.
 * Invalid, revoked, expired or inactive-staff sessions are treated as signed
 * out; the stale cookie is cleared but the request continues so public routes
 * (such as login) still work.
 */
export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const rawToken = cookies?.[SESSION_COOKIE_NAME];
  if (typeof rawToken !== 'string' || rawToken.length === 0) {
    next();
    return;
  }

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashSessionToken(rawToken) },
    include: { staff: true, activeBranch: true },
  });

  const now = new Date();
  const isValid =
    session !== null &&
    session.revokedAt === null &&
    session.expiresAt > now &&
    session.staff.active &&
    canAccessBranch(session.staff, session.activeBranchId);

  if (!isValid) {
    clearSessionCookie(res);
    next();
    return;
  }

  if (now.getTime() - session.lastSeenAt.getTime() > LAST_SEEN_UPDATE_INTERVAL_MS) {
    await prisma.session.update({
      where: { id: session.id },
      data: { lastSeenAt: now },
    });
    session.lastSeenAt = now;
  }

  req.auth = {
    session,
    staff: session.staff,
    activeBranch: session.activeBranch,
  };
  next();
}

export function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.auth) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
  }
  next();
}

export function requireRole(...roles: StaffRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
    }
    if (!roles.includes(req.auth.staff.role)) {
      throw new AppError(
        403,
        'FORBIDDEN',
        'Your role does not permit this action.',
      );
    }
    next();
  };
}

export function requireCapability(...capabilities: Capability[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
    }
    const role = req.auth.staff.role;
    if (!capabilities.every((capability) => hasCapability(role, capability))) {
      throw new AppError(
        403,
        'FORBIDDEN',
        `Your role (${ROLE_POLICIES[role].label}) does not permit this action.`,
      );
    }
    next();
  };
}
