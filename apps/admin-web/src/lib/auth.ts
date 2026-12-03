// Client-side session storage + permission helpers.
//
// NOTE: tokens live in localStorage to match the existing app pattern. For a
// hardened deployment, move the refresh token to an httpOnly, SameSite cookie
// and keep only the short-lived access token in memory. The API already
// supports that model (rotation + revocation are server-side).

const ACCESS_KEY = "accessToken";
const REFRESH_KEY = "refreshToken";
const PERMS_KEY = "permissions";
const USER_KEY = "user";

const WILDCARD = "*";

export interface SessionUser {
  id: string;
  username: string;
  /** The name printed and shown; older saved sessions may not have it. */
  fullName?: string | null;
  role: string;
}

const isBrowser = () => typeof window !== "undefined";

export const getAccessToken = () => (isBrowser() ? localStorage.getItem(ACCESS_KEY) : null);
export const getRefreshToken = () => (isBrowser() ? localStorage.getItem(REFRESH_KEY) : null);

export function getPermissions(): string[] {
  if (!isBrowser()) return [];
  try {
    return JSON.parse(localStorage.getItem(PERMS_KEY) || "[]");
  } catch {
    return [];
  }
}

export function getUser(): SessionUser | null {
  if (!isBrowser()) return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as SessionUser) : null;
  } catch {
    return null;
  }
}

export function setSession(data: {
  accessToken: string;
  refreshToken: string;
  permissions?: string[];
  user?: SessionUser;
}) {
  if (!isBrowser()) return;
  localStorage.setItem(ACCESS_KEY, data.accessToken);
  localStorage.setItem(REFRESH_KEY, data.refreshToken);
  if (data.permissions) localStorage.setItem(PERMS_KEY, JSON.stringify(data.permissions));
  if (data.user) localStorage.setItem(USER_KEY, JSON.stringify(data.user));
}

/** Update tokens/permissions after a silent refresh (user unchanged). */
export function setTokens(data: { accessToken: string; refreshToken: string; permissions?: string[] }) {
  if (!isBrowser()) return;
  localStorage.setItem(ACCESS_KEY, data.accessToken);
  localStorage.setItem(REFRESH_KEY, data.refreshToken);
  if (data.permissions) localStorage.setItem(PERMS_KEY, JSON.stringify(data.permissions));
}

/** Name of the window event sent when the stored user changes (see updateStoredUser). */
export const USER_CHANGED_EVENT = "hrlps-user-changed";

/** Replace the stored user (e.g. after the owner changes their own name); tokens are untouched. */
export function updateStoredUser(user: SessionUser) {
  if (!isBrowser()) return;
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  window.dispatchEvent(new Event(USER_CHANGED_EVENT));
}

export function clearSession() {
  if (!isBrowser()) return;
  [ACCESS_KEY, REFRESH_KEY, PERMS_KEY, USER_KEY].forEach((k) => localStorage.removeItem(k));
}

/** Wildcard-aware permission check against the stored permission set. */
export function hasPermission(required: string): boolean {
  const perms = getPermissions();
  return perms.includes(WILDCARD) || perms.includes(required);
}
