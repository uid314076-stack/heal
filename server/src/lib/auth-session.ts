import { createHash, randomBytes } from 'node:crypto';
import type { Response } from 'express';

export const SESSION_COOKIE_NAME = 'heal_session';

/** "Remember me" sessions: 7 days, matching the login screen copy. */
export const REMEMBER_ME_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Sessions without "remember me" end when the browser closes or after 12 hours. */
export const DEFAULT_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

/** 256 bits of randomness; only the SHA-256 hash is stored in the database. */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function isCookieSecure(): boolean {
  // In production, cookies must only be sent over HTTPS. In development this
  // defaults to false so local HTTP login works; set COOKIE_SECURE=true to
  // force secure even in non-production environments.
  if (process.env.NODE_ENV === 'production') {
    return process.env.COOKIE_SECURE !== 'false';
  }
  return process.env.COOKIE_SECURE === 'true';
}

function baseCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isCookieSecure(),
    path: '/',
  };
}

export function setSessionCookie(
  res: Response,
  token: string,
  rememberMe: boolean,
): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    ...baseCookieOptions(),
    // Session cookie when rememberMe is false: no Max-Age / Expires.
    ...(rememberMe ? { maxAge: REMEMBER_ME_TTL_MS } : {}),
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, baseCookieOptions());
}
