import axios from 'axios';
import { getDeviceFingerprint } from '../utils/deviceFingerprint.js';
import { enqueueFailedTransaction } from '../utils/deadLetterQueue.js';
import {
  getAccessToken,
  setAccessToken,
  setMemoryUser,
  isAccessTokenExpired,
  isIdleExpired,
  hasActiveSessionHint,
  isSessionTerminating,
  mapAuthErrorToReason,
  terminateSessionAndRedirect
} from './tokenStore.js';
import { beginBusyOperation, endBusyOperation } from '../utils/busyOperationTracker.js';

// API Base URL - defaults to /api for relative same-origin on Vercel and local Vite proxy
const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // Required for HttpOnly; Secure; SameSite=Strict refresh cookie
});

// Separate bare client for refresh calls (avoids interceptor recursion)
const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 12000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

// Global AbortController for in-flight protected requests: aborted immediately when session terminates
let activeSessionAbortController = typeof AbortController !== 'undefined' ? new AbortController() : null;

export function abortAllProtectedRequests(reason = 'Session terminated') {
  if (activeSessionAbortController) {
    try {
      activeSessionAbortController.abort(reason);
    } catch {
      // ignore abort errors
    }
    activeSessionAbortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
  }
}

export function resetProtectedRequestAbortController() {
  activeSessionAbortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
}

if (typeof window !== 'undefined') {
  window.addEventListener('bpjstk:auth-terminated', () => {
    abortAllProtectedRequests('Session expired or terminated');
    clearApiCache();
  });
}

const isAuthRouteUrl = (url = '') => (
  url.includes('/login') ||
  url.includes('/logout') ||
  url.includes('/auth/refresh') ||
  url.includes('/auth/mfa/verify')
);

const isPublicApiUrl = (url = '') => (
  url.includes('/certificates/verify') ||
  url.includes('/time/sync') ||
  url.includes('/health')
);

let refreshInFlight = null;

export function executeSilentRefresh() {
  if (refreshInFlight) return refreshInFlight;

  // Never attempt refresh if local inactivity deadline is already exceeded
  if (isIdleExpired()) {
    return Promise.resolve({ success: false, code: 'SESSION_IDLE_EXPIRED' });
  }

  refreshInFlight = refreshClient
    .post('/auth/refresh', {}, {
      headers: {
        'x-device-fingerprint': getDeviceFingerprint()
      }
    })
    .then((res) => {
      if (res.data?.success && res.data?.data?.token) {
        const { token, user } = res.data.data;
        setAccessToken(token);
        if (user) setMemoryUser(user);
        return { success: true, token, user };
      }
      return { success: false, code: res.data?.code || 'REFRESH_FAILED' };
    })
    .catch((err) => ({
      success: false,
      status: err.response?.status,
      code: err.response?.data?.code || 'REFRESH_FAILED'
    }))
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

// ==========================================
// AUTH-FIRST REQUEST INTERCEPTOR
// Prevents sending doomed requests with expired/missing tokens or after inactivity expiry
// ==========================================
api.interceptors.request.use(
  async (config) => {
    const url = config.url || '';
    const isAuthRoute = isAuthRouteUrl(url);
    const isPublicRoute = isPublicApiUrl(url);

    // Attach Device Fingerprint Header (Feature 5)
    config.headers['x-device-fingerprint'] = getDeviceFingerprint();

    // Attach Distributed Tracing Correlation ID (Feature 11)
    if (!config.headers['X-Correlation-ID']) {
      config.headers['X-Correlation-ID'] = `c-${Math.random().toString(36).substring(2, 9)}-${Date.now().toString(36)}`;
    }

    if (isAuthRoute || isPublicRoute) {
      return config;
    }

    // 1. Immediately abort if redirect/logout is already underway
    if (isSessionTerminating()) {
      return Promise.reject(new axios.CanceledError('Sesi sedang dialihkan ke halaman login.'));
    }

    // 2. Synchronous inactivity check BEFORE dispatching any protected API request
    if (isIdleExpired()) {
      terminateSessionAndRedirect('idle_timeout', { notifyBackend: true });
      return Promise.reject(new axios.CanceledError('Sesi berakhir karena inaktivitas.'));
    }

    // 3. Attach global session abort signal (only if caller did not provide a custom signal)
    if (!config.signal && activeSessionAbortController) {
      config.signal = activeSessionAbortController.signal;
    }

    // 4. Validate JWT access token expiry synchronously BEFORE sending the request
    let token = getAccessToken();
    if (!token || isAccessTokenExpired(10000)) {
      if (!hasActiveSessionHint()) {
        terminateSessionAndRedirect('session_expired', { notifyBackend: false });
        return Promise.reject(new axios.CanceledError('Sesi tidak ditemukan.'));
      }

      // Single-flight transparent refresh before dispatching protected request
      const refreshRes = await executeSilentRefresh();
      if (!refreshRes.success || !refreshRes.token) {
        const reason = mapAuthErrorToReason(refreshRes.code);
        terminateSessionAndRedirect(reason, { notifyBackend: false });
        return Promise.reject(new axios.CanceledError('Gagal memperbarui sesi autentikasi.'));
      }
      token = refreshRes.token;
    }

    config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

// ==========================================
// RESPONSE INTERCEPTOR (401 + SINGLE-FLIGHT REFRESH + ZERO-LOOP REDIRECT)
// ==========================================
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    // Silently pass through intentionally canceled requests (e.g., aborted during instant logout)
    if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
      return Promise.reject(error);
    }

    const originalConfig = error.config || {};
    const url = originalConfig.url || '';
    const isBackgroundCheck = url.includes('session-check') || url.includes('session-stream');

    if (!isBackgroundCheck && import.meta.env.DEV) {
      console.error('API Response Error:', {
        url,
        status: error.response?.status,
        data: error.response?.data,
        message: error.message
      });
    }

    if (error.response?.status === 401) {
      const errorCode = error.response?.data?.code;
      const isAuthEndpoint = isAuthRouteUrl(url);
      const isPublicEndpoint = isPublicApiUrl(url);
      const isHardRevocation =
        errorCode === 'CONCURRENT_LOGIN_DETECTED' ||
        errorCode === 'SESSION_HIJACK_DETECTED' ||
        errorCode === 'SESSION_REVOKED' ||
        errorCode === 'SESSION_IDLE_EXPIRED' ||
        errorCode === 'TOKEN_REUSE_THEFT_DETECTED';

      if (!isAuthEndpoint && !isPublicEndpoint) {
        if (isSessionTerminating()) {
          return Promise.reject(error);
        }

        if (isIdleExpired()) {
          clearApiCache();
          terminateSessionAndRedirect('idle_timeout', { notifyBackend: true });
          return Promise.reject(error);
        }

        // Attempt transparent token refresh once if access token expired (15m TTL)
        if (!isHardRevocation && !originalConfig._retriedRefresh) {
          originalConfig._retriedRefresh = true;
          const refreshRes = await executeSilentRefresh();
          if (refreshRes.success && refreshRes.token) {
            originalConfig.headers = {
              ...(originalConfig.headers || {}),
              Authorization: `Bearer ${refreshRes.token}`
            };
            return api(originalConfig);
          }

          clearApiCache();
          const refreshReason = mapAuthErrorToReason(refreshRes.code || errorCode);
          terminateSessionAndRedirect(refreshReason, { notifyBackend: false });
          return Promise.reject(error);
        }

        clearApiCache();
        const reason = mapAuthErrorToReason(errorCode);
        terminateSessionAndRedirect(reason, { notifyBackend: false });
        return Promise.reject(error);
      }
    }

    if (error.response?.data?.code === 'MAINTENANCE_MODE_ACTIVE') {
      window.dispatchEvent(new CustomEvent('maintenance-mode', { detail: error.response?.data }));
    }

    // Auto-enqueue critical failed mutations to Dead Letter Queue (DLQ) — never enqueue canceled/auth errors
    const isNetworkOrDegraded = !error.response || error.response.status === 503 || error.code === 'ECONNABORTED';
    const isCriticalAction = originalConfig.method?.toLowerCase() === 'post' || originalConfig.method?.toLowerCase() === 'put';
    const isRequestedFromDlq = originalConfig.headers?.['X-Requested-From-DLQ'];

    if (!axios.isCancel(error) && !isSessionTerminating() && isNetworkOrDegraded && isCriticalAction && !isRequestedFromDlq && url) {
      if (url.includes('attendance') || url.includes('scores') || url.includes('progress')) {
        let payload = originalConfig.data;
        try {
          if (typeof payload === 'string') payload = JSON.parse(payload);
        } catch {}
        enqueueFailedTransaction('MUTATION_' + url.split('/').pop().toUpperCase(), url, originalConfig.method, payload, error.message);
      }
    }

    return Promise.reject(error);
  }
);

// ==========================================
// OPTIMASI HEMAT REQUEST: In-Flight Deduplication & In-Memory Cache
// ==========================================
const requestCache = new Map();
const inFlightRequests = new Map();

const generateCacheKey = (config) => {
  const method = (config.method || 'get').toLowerCase();
  const url = config.url || '';
  const params = config.params ? JSON.stringify(config.params) : '';
  return `${method}:${url}:${params}`;
};

export const clearApiCache = () => {
  requestCache.clear();
  inFlightRequests.clear();
};

api.clearCache = clearApiCache;

const originalRequest = api.request.bind(api);

api.request = async function (config) {
  if (typeof config === 'string') {
    config = { url: config };
  }
  const method = (config.method || 'get').toLowerCase();

  if (method !== 'get') {
    const isPassiveAck =
      config.url?.includes('/dismiss') ||
      config.url?.includes('/mark-read') ||
      config.url?.includes('/stats') ||
      config.url?.includes('/auth/refresh') ||
      config.url?.includes('/auth/logout');
    if (!isPassiveAck) {
      requestCache.clear();
      const busyId = beginBusyOperation('Menyimpan perubahan ke server');
      try {
        return await originalRequest(config);
      } finally {
        endBusyOperation(busyId);
      }
    }
    return originalRequest(config);
  }

  if (config.skipCache || config.url?.includes('session-check')) {
    return originalRequest(config);
  }

  const cacheKey = generateCacheKey(config);
  const now = Date.now();
  const ttl = config.cacheTTL || 30000;

  const cached = requestCache.get(cacheKey);
  if (cached && now - cached.timestamp < ttl) {
    return Promise.resolve({ ...cached.response, fromCache: true });
  }

  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  const requestPromise = originalRequest(config)
    .then((response) => {
      if (response && response.status === 200) {
        requestCache.set(cacheKey, {
          timestamp: Date.now(),
          response
        });
      }
      return response;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, requestPromise);
  return requestPromise;
};

export default api;
