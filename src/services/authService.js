// src/services/authService.js - In-Memory Access Token + HttpOnly Refresh Cookie + TOTP MFA Client
import api, { executeSilentRefresh, clearApiCache } from './api';
import {
  getAccessToken,
  setAccessToken,
  getMemoryUser,
  setMemoryUser,
  clearMemoryAuth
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
        setAccessToken(token);
        setMemoryUser(user);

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
        setAccessToken(token);
        setMemoryUser(user);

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
    return executeSilentRefresh();
  },

  async logout(reason = null) {
    const token = this.getToken();
    // 1. Synchronously wipe credentials from RAM and API cache
    this.clearAuth();
    clearApiCache();

    // 2. Notify backend to revoke refresh family & clear HttpOnly cookie
    try {
      await api.post('/auth/logout', { reason }, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.warn('Backend logout notification error:', error.message);
      }
    }
  },

  clearAuth() {
    clearMemoryAuth();
  },

  getCurrentUser() {
    return getMemoryUser();
  },

  isAuthenticated() {
    return Boolean(getAccessToken() && getMemoryUser());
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
