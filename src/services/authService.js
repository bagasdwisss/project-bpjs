// src/services/authService.js - In-Memory Access Token + HttpOnly Refresh Cookie + TOTP MFA Client
import api, { executeSilentRefresh, clearApiCache, abortAllProtectedRequests, resetProtectedRequestAbortController } from './api';
import {
  getAccessToken,
  setAccessToken,
  getMemoryUser,
  setMemoryUser,
  clearMemoryAuth,
  isAccessTokenExpired,
  isIdleExpired,
  markSessionActive
} from './tokenStore';

const authService = {
  async login(uniqueId, password) {
    try {
      const response = await api.post('/auth/login', {
        unique_id: uniqueId,
        password
      });

      if (response.data?.success) {
        // Step-2 MFA challenge (Administrator & Koordinator)
        if (response.data.mfaRequired) {
          return {
            success: true,
            mfaRequired: true,
            mfaSetupRequired: Boolean(response.data.mfaSetupRequired),
            message: response.data.message,
            mfaToken: response.data.data?.mfaToken,
            otpauthUrl: response.data.data?.otpauthUrl || null,
            manualKey: response.data.data?.manualKey || null,
            qrDataUrl: response.data.data?.qrDataUrl || null,
            userPreview: response.data.data?.user || null
          };
        }

        const { token, user } = response.data.data;
        resetProtectedRequestAbortController();
        setAccessToken(token);
        setMemoryUser(user);
        markSessionActive();

        return {
          success: true,
          mfaRequired: false,
          user,
          token
        };
      }

      return {
        success: false,
        message: response.data?.message || 'Login failed'
      };
    } catch (error) {
      if (error.response) {
        return {
          success: false,
          code: error.response.data?.code,
          retryAfterSeconds: error.response.data?.retryAfterSeconds,
          message: error.response.data?.message || 'Login failed'
        };
      }
      if (error.request) {
        return {
          success: false,
          message: 'Tidak ada respons dari server. Periksa koneksi Anda.'
        };
      }
      return {
        success: false,
        message: error.message || 'Login failed'
      };
    }
  },

  async verifyMfa({ mfaToken, code, recoveryCode }) {
    try {
      const response = await api.post('/auth/mfa/verify', {
        mfaToken,
        ...(code ? { code } : {}),
        ...(recoveryCode ? { recoveryCode } : {})
      });

      if (response.data?.success && response.data?.data?.token) {
        const { token, user, recoveryCodes } = response.data.data;
        resetProtectedRequestAbortController();
        setAccessToken(token);
        setMemoryUser(user);
        markSessionActive();

        return {
          success: true,
          user,
          token,
          recoveryCodes: recoveryCodes || null
        };
      }

      return {
        success: false,
        message: response.data?.message || 'Verifikasi MFA gagal.'
      };
    } catch (error) {
      return {
        success: false,
        code: error.response?.data?.code,
        message: error.response?.data?.message || 'Kode MFA tidak valid atau kedaluwarsa.'
      };
    }
  },

  async refreshSession() {
    const res = await executeSilentRefresh();
    if (res.success && res.token) {
      resetProtectedRequestAbortController();
      markSessionActive();
    }
    return res;
  },

  async logout(reason = null, { broadcastLogout = true } = {}) {
    const token = this.getToken();
    // 1. Synchronously abort pending protected API calls, wipe RAM/localStorage hints, and clear API cache
    abortAllProtectedRequests('User logout');
    this.clearAuth({ broadcastLogout, reason });
    clearApiCache();

    // 2. Notify backend with keepalive fetch so server ALWAYS revokes refresh family & clears HttpOnly cookie
    //    even if navigation to /login starts immediately (prevents net::ERR_ABORTED).
    const apiBase = import.meta.env.VITE_API_URL || '/api';
    const headers = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
    try {
      await fetch(`${apiBase}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        headers,
        body: JSON.stringify({ reason }),
        ...(controller ? { signal: controller.signal } : {})
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('Backend logout notification error:', error.message);
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  },

  clearAuth(options) {
    clearMemoryAuth(options);
  },

  getCurrentUser() {
    return getMemoryUser();
  },

  hasValidAccessToken(skewMs = 0) {
    return Boolean(getAccessToken() && !isAccessTokenExpired(skewMs));
  },

  isAuthenticated() {
    return Boolean(
      getAccessToken() &&
      getMemoryUser() &&
      !isAccessTokenExpired(0) &&
      !isIdleExpired()
    );
  },

  getToken() {
    return getAccessToken();
  },

  async getMfaStatus() {
    const res = await api.get('/auth/mfa/status');
    return res.data;
  },

  async changePassword(passwordData) {
    try {
      const response = await api.post('/auth/change-password', passwordData);
      return response.data;
    } catch (error) {
      throw new Error(error.response?.data?.message || 'Gagal mengubah password');
    }
  }
};

export default authService;
