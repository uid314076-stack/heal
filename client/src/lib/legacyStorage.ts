import { clearAuthSessionCookie, COOKIE_KEYS, deleteCookie } from './cookies';
import { SESSION_KEYS } from './sessionDrafts';

const LEGACY_LOCAL_KEYS = [
  'heal_aesthetic_clinic_db_v4',
  'heal_queue_prefs_v2',
  'heal_nursing_prefs_v2',
  'heal_screen_lock_pin',
  'heal_remember_me',
];

const LEGACY_SESSION_KEYS = [
  'heal_screen_locked',
  'heal_nursing_draft',
  'heal_nav_handover',
  SESSION_KEYS.OP_REG_DRAFT,
  SESSION_KEYS.OP_REG_SAVED_DRAFTS,
];

/**
 * Removes pre-server auth and fixture keys. Clinical data now comes from the
 * API; only short-lived navigation handover stays in sessionStorage.
 */
export function clearLegacyBrowserState(): void {
  clearAuthSessionCookie();
  deleteCookie(COOKIE_KEYS.ACTIVE_BRANCH);
  deleteCookie(COOKIE_KEYS.REMEMBER_ME);
  for (const key of LEGACY_LOCAL_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore unavailable storage
    }
  }
  for (const key of LEGACY_SESSION_KEYS) {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // ignore unavailable storage
    }
  }
}
