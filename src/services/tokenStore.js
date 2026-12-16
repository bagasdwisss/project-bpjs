// src/services/tokenStore.js
// Pure In-Memory Access Token & Synchronous Session Lifecycle Store
// - Short-lived (15m) JWT access tokens live strictly in JS closure memory (ZERO localStorage/sessionStorage token persistence).
// - Long-lived refresh tokens live exclusively in HttpOnly; Secure; SameSite=Strict cookies managed by the backend.
// - Provides pure synchronous JWT `exp` decoding, inactivity expiry evaluation, session hint checks,
//   and a single-flight instant redirect guard for Authentication-First, Rendering-Second enforcement.

let memoryAccessToken = null;
let memoryAccessTokenExpMs = null;
let memoryUser = null;
let redirectInProgress = false;

export const SESSION_HINT_KEY = 'bpjstk_session_active';
export const LAST_ACTIVE_KEY = 'last_active_time';
export const INACTIVITY_MINUTES_KEY = 'sys_inactivity_minutes';
export const INACTIVITY_ENABLED_KEY = 'sys_inactivity_enabled';
export const LOGOUT_SIGNAL_KEY = 'bpjstk_logout_signal';

// Unique per-tab identifier so same-tab BroadcastChannel messages never self-trigger
export const TAB_INSTANCE_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}-${Date.now()}`;

// Actively scrub any legacy tokens left in localStorage from older app versions
if (typeof window !== 'undefined') {
  try {
    window.localStorage.removeItem('token');
    window.localStorage.removeItem('user');
  } catch {
    // Ignore restricted storage environments
  }
}

/**
 * Safely decodes the `exp` claim (in milliseconds) from a JWT without external libraries.
 * Returns null if the token is malformed or has no numeric `exp` claim.
 */
export function decodeJwtExpiryMs(token) {
  if (typeof token !== 'string' || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = typeof atob === 'function'
      ? atob(padded)
      : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(decoded);
    const expSec = Number(payload?.exp);
    return Number.isFinite(expSec) && expSec > 0 ? expSec * 1000 : null;
  } catch {
    return null;
  }
}

export function isPublicRoutePath(pathname = null) {
  const path = pathname !== null
    ? String(pathname)
    : (typeof window !== 'undefined' ? window.location.pathname || '' : '');
  return path === '/' || path === '/login' || path.startsWith('/verify-certificate');
}

export function getAccessToken() {
  return memoryAccessToken;
}

export function getAccessTokenExpiryMs() {
  return memoryAccessTokenExpMs;
}

export function setAccessToken(token) {
  if (typeof token === 'string' && token.length > 0) {
    memoryAccessToken = token;
    memoryAccessTokenExpMs = decodeJwtExpiryMs(token);
  } else {
    memoryAccessToken = null;
    memoryAccessTokenExpMs = null;
  }
}

export function isAccessTokenExpired(skewMs = 0) {
  if (!memoryAccessToken) return true;
  if (!memoryAccessTokenExpMs) return true;
  return Date.now() >= memoryAccessTokenExpMs - skewMs;
}

export function getAccessTokenRemainingMs() {
  if (!memoryAccessToken || !memoryAccessTokenExpMs) return 0;
  return Math.max(0, memoryAccessTokenExpMs - Date.now());
}

export function getMemoryUser() {
  return memoryUser;
}

export function setMemoryUser(user) {
  memoryUser = user && typeof user === 'object' ? user : null;
}

export function isInactivityTimeoutEnabled() {
  if (typeof window === 'undefined') return true;
  try {
    const enabledFlag = window.localStorage.getItem(INACTIVITY_ENABLED_KEY);
    if (enabledFlag === 'false' || enabledFlag === '0') return false;
    const rawMinutes = window.localStorage.getItem(INACTIVITY_MINUTES_KEY);
    if (rawMinutes !== null && rawMinutes !== '') {
      const parsed = parseInt(rawMinutes, 10);
      if (Number.isFinite(parsed) && parsed <= 0) return false;
    }
    return true;
  } catch {
    return true;
  }
}

export function getInactivityTimeoutMinutes() {
  if (!isInactivityTimeoutEnabled()) return 0;
  if (typeof window === 'undefined') return 15;
  try {
    const raw = window.localStorage.getItem(INACTIVITY_MINUTES_KEY);
    if (raw === null || raw === '') return 15;
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return 15;
    return parsed <= 0 ? 0 : parsed;
  } catch {
    return 15;
  }
}

export function getInactivityTimeoutMs() {
  if (!isInactivityTimeoutEnabled()) return Infinity;
  const mins = getInactivityTimeoutMinutes();
  return mins > 0 ? mins * 60 * 1000 : Infinity;
}

export function syncInactivitySettingsToStorage(minutes, enabled = null) {
  if (typeof window === 'undefined') return;
  try {
    const parsed = Number.isFinite(Number(minutes)) ? Math.max(0, parseInt(minutes, 10) || 0) : 15;
    const isEnabled = typeof enabled === 'boolean' ? enabled && parsed > 0 : parsed > 0;
    window.localStorage.setItem(INACTIVITY_ENABLED_KEY, isEnabled ? 'true' : 'false');
    window.localStorage.setItem(INACTIVITY_MINUTES_KEY, isEnabled ? String(parsed) : '0');
  } catch {
    // Ignore restricted storage environments
  }
}

export function getLastActiveTime() {
  if (typeof window === 'undefined') return 0;
  try {
    const parsed = parseInt(window.localStorage.getItem(LAST_ACTIVE_KEY) || '0', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

/**
 * Pure synchronous check: has the user been inactive longer than the configured timeout?
 * Returns false immediately when Admin disabled inactivity auto-logout (0 minutes / disabled).
 * Works reliably even when browser tabs were minimized/throttled or the device slept for 1+ days.
 */
export function isIdleExpired(now = Date.now()) {
  if (!isInactivityTimeoutEnabled()) return false;
  const storedLastActive = getLastActiveTime();
  if (!storedLastActive) return false;
  return now - storedLastActive > getInactivityTimeoutMs();
}

/**
 * Non-sensitive client-side hint indicating whether a session existed on this browser profile.
 * Prevents unnecessary /auth/refresh round-trips when visiting protected URLs without any session
 * or right after manual logout, while still supporting refresh across page reloads & new tabs.
 */
export function hasActiveSessionHint() {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(SESSION_HINT_KEY) === '1' ||
      Boolean(window.localStorage.getItem(LAST_ACTIVE_KEY))
    );
  } catch {
    return false;
  }
}

export function markSessionActive(now = Date.now()) {
  redirectInProgress = false;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SESSION_HINT_KEY, '1');
    window.localStorage.setItem(LAST_ACTIVE_KEY, String(now));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Updates last_active_time ONLY if a session is active and not already expired.
 */
export function touchLastActiveTime(now = Date.now()) {
  if (typeof window === 'undefined') return false;
  if (redirectInProgress || isIdleExpired(now)) return false;
  try {
    window.localStorage.setItem(SESSION_HINT_KEY, '1');
    window.localStorage.setItem(LAST_ACTIVE_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

/**
 * Pure synchronous evaluation runnable BEFORE React renders any protected route.
 * Returns:
 * - 'idle_expired': stored last_active_time exceeded inactivity deadline (e.g. minimized 1 day)
 * - 'authenticated': valid non-expired in-memory access token & user exist
 * - 'no_session': no access token and no active session hint (direct URL visit / logged out)
 * - 'needs_refresh': session hint exists & not idle-expired -> must verify via HttpOnly /auth/refresh
 */
export function evaluateBootstrapSessionStatus(now = Date.now()) {
  if (isIdleExpired(now)) {
    return 'idle_expired';
  }
  if (memoryAccessToken && memoryUser && !isAccessTokenExpired(0)) {
    return 'authenticated';
  }
  if (!memoryAccessToken && !hasActiveSessionHint()) {
    return 'no_session';
  }
  return 'needs_refresh';
}

export function isSessionTerminating() {
  return redirectInProgress;
}

export function resetRedirectGuard() {
  redirectInProgress = false;
}

export function mapAuthErrorToReason(code) {
  switch (code) {
    case 'CONCURRENT_LOGIN_DETECTED':
    case 'SESSION_HIJACK_DETECTED':
      return 'concurrent_session';
    case 'SESSION_IDLE_EXPIRED':
    case 'IDLE_TIMEOUT_EXCEEDED':
      return 'idle_timeout';
    case 'TOKEN_REUSE_THEFT_DETECTED':
      return 'security_revoked';
    default:
      return 'session_expired';
  }
}

/**
 * Broadcasts a freshly rotated in-memory access token to sibling tabs in the same browser
 * so sibling tabs reuse the new token without firing competing /auth/refresh requests.
 * Pure in-memory BroadcastChannel message (ZERO localStorage/sessionStorage token persistence).
 */
export function broadcastCrossTabTokenSync(token, user = null) {
  if (typeof window === 'undefined' || !token) return;
  try {
    if (typeof window.BroadcastChannel === 'function') {
      const channel = new window.BroadcastChannel('bpjs_session_channel');
      channel.postMessage({
        type: 'TOKEN_REFRESHED',
        token,
        user,
        senderId: TAB_INSTANCE_ID,
        timestamp: Date.now()
      });
      setTimeout(() => {
        try {
          channel.close();
        } catch {}
      }, 150);
    }
  } catch {
    // ignore BroadcastChannel errors
  }
}

// Background receiver so sibling tabs immediately adopt newly rotated in-memory tokens
if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
  try {
    const tokenSyncChannel = new window.BroadcastChannel('bpjs_session_channel');
    tokenSyncChannel.onmessage = (event) => {
      const data = event?.data;
      if (!data || data.senderId === TAB_INSTANCE_ID) return;
      if (data.type === 'TOKEN_REFRESHED' && typeof data.token === 'string' && data.token.length > 0) {
        if (!redirectInProgress) {
          setAccessToken(data.token);
          if (data.user && typeof data.user === 'object') {
            setMemoryUser(data.user);
          }
          markSessionActive();
        }
      }
    };
  } catch {
    // ignore BroadcastChannel restrictions
  }
}

/**
 * Broadcasts logout to all same-origin tabs via both BroadcastChannel and localStorage storage event.
 */
export function broadcastCrossTabLogout(reason = 'manual_logout') {
  if (typeof window === 'undefined') return;
  const timestamp = Date.now();
  try {
    window.localStorage.setItem(LOGOUT_SIGNAL_KEY, `${timestamp}:${reason || ''}`);
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof window.BroadcastChannel === 'function') {
      const channel = new window.BroadcastChannel('bpjs_session_channel');
      channel.postMessage({ type: 'LOGOUT', reason, senderId: TAB_INSTANCE_ID, timestamp });
      setTimeout(() => {
        try {
          channel.close();
        } catch {}
      }, 150);
    }
  } catch {
    // ignore BroadcastChannel errors
  }
}

export function clearMemoryAuth({ broadcastLogout = false, reason = null } = {}) {
  memoryAccessToken = null;
  memoryAccessTokenExpMs = null;
  memoryUser = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem('token');
      window.localStorage.removeItem('user');
      window.localStorage.removeItem(LAST_ACTIVE_KEY);
      window.localStorage.removeItem(SESSION_HINT_KEY);
      window.sessionStorage.removeItem('bpjs_cached_coordinator');
    } catch {
      // Ignore storage cleanup errors
    }
    if (broadcastLogout) {
      broadcastCrossTabLogout(reason || 'logout');
    }
  }
}

/**
 * Fires a non-blocking keepalive logout request to revoke server refresh family & clear HttpOnly cookie
 * without delaying instant redirect to /login.
 */
export function notifyBackendLogoutKeepalive(reason = null, bearerToken = null) {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return;
  const apiBase = import.meta.env.VITE_API_URL || '/api';
  const headers = { 'Content-Type': 'application/json' };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  try {
    fetch(`${apiBase}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      keepalive: true,
      headers,
      body: JSON.stringify({ reason: reason || 'session_expired' })
    }).catch(() => {});
  } catch {
    // Never block redirect if fetch/keepalive throws
  }
}

/**
 * Single-flight, instant session termination & redirect to /login.
 * - Captures current token, wipes RAM + localStorage hints immediately
 * - Notifies AuthContext & api.js to abort in-flight requests and close SSE streams
 * - Fires non-blocking backend keepalive logout if requested
 * - Uses window.location.replace() so browser Back cannot bounce into expired protected routes
 */
export function terminateSessionAndRedirect(reason = '', { notifyBackend = false, broadcastLogout = true } = {}) {
  const capturedToken = memoryAccessToken;
  clearMemoryAuth({ broadcastLogout, reason: reason || 'session_expired' });

  if (notifyBackend) {
    notifyBackendLogoutKeepalive(reason || 'session_expired', capturedToken);
  }

  if (typeof window === 'undefined') return;

  try {
    window.dispatchEvent(new CustomEvent('bpjstk:auth-terminated', { detail: { reason } }));
  } catch {
    // ignore event dispatch errors
  }

  // Already on /login -> do not trigger a redirect loop
  if (window.location.pathname === '/login') {
    redirectInProgress = false;
    return;
  }

  if (redirectInProgress) return;
  redirectInProgress = true;

  const targetUrl = reason ? `/login?reason=${encodeURIComponent(reason)}` : '/login';
  window.location.replace(targetUrl);
}
