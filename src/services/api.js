import axios from 'axios';
import { getDeviceFingerprint } from '../utils/deviceFingerprint.js';
import { enqueueFailedTransaction } from '../utils/deadLetterQueue.js';
import {
  getAccessToken,
  setAccessToken,
  setMemoryUser,
  clearMemoryAuth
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
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: true,
});

let refreshInFlight = null;

export function executeSilentRefresh() {
  if (refreshInFlight) return refreshInFlight;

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
      return { success: false };
    })
    .catch((err) => ({
      success: false,
      code: err.response?.data?.code || 'REFRESH_FAILED'
    }))
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

// Add request interceptor
api.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    const url = config.url || '';
    const isAuthRoute =
      url.includes('/login') ||
      url.includes('/logout') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/mfa/verify');

    // Attach Device Fingerprint Header (Feature 5)
    config.headers['x-device-fingerprint'] = getDeviceFingerprint();

    // Attach Distributed Tracing Correlation ID (Feature 11)
    if (!config.headers['X-Correlation-ID']) {
      config.headers['X-Correlation-ID'] = `c-${Math.random().toString(36).substring(2, 9)}-${Date.now().toString(36)}`;
    }

    // Check 15-minute inactivity timeout before dispatching protected API calls
    if (token && !isAuthRoute) {
      const storedLastActive = parseInt(localStorage.getItem('last_active_time') || '0', 10);
      const configuredMinutes = parseInt(localStorage.getItem('sys_inactivity_minutes') || '15', 10);
      const INACTIVITY_TIMEOUT_MS = (configuredMinutes > 0 ? configuredMinutes : 15) * 60 * 1000;
      if (storedLastActive && Date.now() - storedLastActive > INACTIVITY_TIMEOUT_MS) {
        clearMemoryAuth();
        window.location.href = '/login?reason=idle_timeout';
        return Promise.reject(new Error(`Sesi berakhir karena tidak ada interaksi selama ${configuredMinutes} menit.`));
      }
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Add response interceptor with automatic silent refresh on 15m access token expiry
api.interceptors.response.use(
  (response) => response,
  async (error) => {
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
      const isAuthEndpoint =
        url.includes('/login') ||
        url.includes('/logout') ||
        url.includes('/auth/refresh') ||
        url.includes('/auth/mfa/verify');
      const isHardRevocation =
        errorCode === 'CONCURRENT_LOGIN_DETECTED' ||
        errorCode === 'SESSION_HIJACK_DETECTED' ||
        errorCode === 'SESSION_REVOKED' ||
        errorCode === 'TOKEN_REUSE_THEFT_DETECTED';

      // Attempt transparent token refresh once if access token expired (15m TTL)
      if (!isAuthEndpoint && !isHardRevocation && !originalConfig._retriedRefresh) {
        originalConfig._retriedRefresh = true;
        const refreshRes = await executeSilentRefresh();
        if (refreshRes.success && refreshRes.token) {
          originalConfig.headers = {
            ...(originalConfig.headers || {}),
            Authorization: `Bearer ${refreshRes.token}`
          };
          return api(originalConfig);
        }
      }

      if (!isAuthEndpoint) {
        clearMemoryAuth();
        const reason =
          errorCode === 'CONCURRENT_LOGIN_DETECTED' || errorCode === 'SESSION_HIJACK_DETECTED'
            ? 'concurrent_session'
            : 'session_expired';
        if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
          window.location.href = `/login?reason=${reason}`;
        }
      }
    }

    if (error.response?.data?.code === 'MAINTENANCE_MODE_ACTIVE') {
      window.dispatchEvent(new CustomEvent('maintenance-mode', { detail: error.response?.data }));
    }

    // Auto-enqueue critical failed mutations to Dead Letter Queue (DLQ)
    const isNetworkOrDegraded = !error.response || error.response.status === 503 || error.code === 'ECONNABORTED';
    const isCriticalAction = originalConfig.method?.toLowerCase() === 'post' || originalConfig.method?.toLowerCase() === 'put';
    const isRequestedFromDlq = originalConfig.headers?.['X-Requested-From-DLQ'];

    if (isNetworkOrDegraded && isCriticalAction && !isRequestedFromDlq && url) {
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
      config.url?.includes('/auth/refresh');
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
