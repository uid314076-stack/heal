// Browser Cookie manager for auth session, active branch & remember-me state

export interface AuthCookiePayload {
  staffId: string;
  employeeCode: string;
  fullName: string;
  role: string;
  loggedInAt: string;
}

export function setCookie(name: string, value: string, days = 7): void {
  const maxAge = days * 24 * 60 * 60;
  document.cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

export function getCookie(name: string): string | null {
  const target = `${encodeURIComponent(name)}=`;
  const parts = document.cookie.split(';');
  for (const raw of parts) {
    const trimmed = raw.trim();
    if (trimmed.startsWith(target)) {
      return decodeURIComponent(trimmed.slice(target.length));
    }
  }
  return null;
}

export function deleteCookie(name: string): void {
  document.cookie = `${encodeURIComponent(name)}=; path=/; max-age=0; SameSite=Lax`;
}

export const COOKIE_KEYS = {
  AUTH_SESSION: 'heal_auth_session',
  ACTIVE_BRANCH: 'heal_active_branch',
  REMEMBER_ME: 'heal_remember_me',
} as const;

export function getAuthSessionCookie(): AuthCookiePayload | null {
  const raw = getCookie(COOKIE_KEYS.AUTH_SESSION);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthCookiePayload;
  } catch {
    return null;
  }
}

export function setAuthSessionCookie(payload: AuthCookiePayload, remember = true): void {
  setCookie(COOKIE_KEYS.AUTH_SESSION, JSON.stringify(payload), remember ? 7 : 1);
  setCookie(COOKIE_KEYS.REMEMBER_ME, remember ? '1' : '0', 30);
}

export function clearAuthSessionCookie(): void {
  deleteCookie(COOKIE_KEYS.AUTH_SESSION);
}

export function getAllCookiesMap(): Record<string, string> {
  const out: Record<string, string> = {};
  if (!document.cookie) return out;
  for (const part of document.cookie.split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) {
      const k = decodeURIComponent(part.slice(0, idx).trim());
      const v = decodeURIComponent(part.slice(idx + 1).trim());
      out[k] = v;
    }
  }
  return out;
}
