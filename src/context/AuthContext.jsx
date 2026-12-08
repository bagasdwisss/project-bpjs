// src/context/AuthContext.jsx - In-Memory Access Token + HttpOnly Refresh Cookie + TOTP MFA Context
import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import authService from '../services/authService.js';
import userService from '../services/userService.js';
import api from '../services/api.js';
import { getDeviceFingerprint } from '../utils/deviceFingerprint.js';
import PageLoader from '../components/Common/PageLoader';

export const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const isPublicPath = () => {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname || '';
  return p === '/login' || p.startsWith('/verify-certificate');
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [coordinator, setCoordinator] = useState(() => {
    try {
      const rawCoord = sessionStorage.getItem('bpjs_cached_coordinator');
      return rawCoord ? JSON.parse(rawCoord) : null;
    } catch {
      return null;
    }
  });
  // Never block /login with a skeleton loader; hold loading only on protected routes while bootstrapping HttpOnly cookie
  const [loading, setLoading] = useState(() => !authService.isAuthenticated() && !isPublicPath());
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const loadCoordinator = useCallback(async () => {
    try {
      const response = await userService.getCoordinator();
      if (response.data.success) {
        setCoordinator(response.data.data);
        try {
          sessionStorage.setItem('bpjs_cached_coordinator', JSON.stringify(response.data.data));
        } catch {}
      } else {
        setCoordinator(null);
      }
    } catch (err) {
      if (import.meta.env.DEV) console.error('Error loading coordinator:', err);
    }
  }, []);

  const getInactivityTimeoutMs = () => {
    const configuredMinutes = parseInt(localStorage.getItem('sys_inactivity_minutes') || '15', 10);
    return (configuredMinutes > 0 ? configuredMinutes : 15) * 60 * 1000;
  };

  // Bootstrap session from HttpOnly; Secure; SameSite=Strict refresh cookie on page load
  useEffect(() => {
    let active = true;

    const bootstrapSession = async () => {
      // Check client-side inactivity deadline first
      const configuredMinutes = parseInt(localStorage.getItem('sys_inactivity_minutes') || '15', 10);
      const timeoutMs = (configuredMinutes > 0 ? configuredMinutes : 15) * 60 * 1000;
      const storedLastActive = parseInt(localStorage.getItem('last_active_time') || '0', 10);

      if (storedLastActive && Date.now() - storedLastActive > timeoutMs) {
        await authService.logout('idle_timeout');
        if (active) {
          setUser(null);
          setCoordinator(null);
          setLoading(false);
          if (!isPublicPath()) {
            window.location.href = '/login?reason=idle_timeout';
          }
        }
        return;
      }

      // Skip silent refresh on /login when user arrived due to an explicit logout/expiry reason
      const searchParams = new URLSearchParams(window.location.search);
      if (isPublicPath() && searchParams.get('reason')) {
        if (active) setLoading(false);
        return;
      }

      if (!authService.isAuthenticated()) {
        const res = await authService.refreshSession();
        if (!active) return;

        if (res.success && res.user) {
          localStorage.setItem('last_active_time', Date.now().toString());
          setUser(res.user);
        } else {
          setUser(null);
        }
      }

      if (active) setLoading(false);
    };

    bootstrapSession().catch(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  // Fetch settings & coordinator once authenticated
  useEffect(() => {
    if (!user) return;

    const tasks = [
      api.get('/participant/attendance/settings')
        .then((setRes) => {
          if (setRes.data?.data?.settings?.inactivity_timeout_minutes) {
            localStorage.setItem('sys_inactivity_minutes', setRes.data.data.settings.inactivity_timeout_minutes.toString());
          }
        })
        .catch(() => {})
    ];

    if (user?.role_id === 1 || user?.role === 'Peserta') {
      tasks.push(loadCoordinator());
    }

    Promise.all(tasks).catch(() => {});
  }, [user, loadCoordinator]);

  // Dynamic Inactivity Auto-Logout Tracker (Zero Network Heartbeat)
  useEffect(() => {
    if (!user) return;

    let lastRecordedActivity = Date.now();
    if (!localStorage.getItem('last_active_time')) {
      localStorage.setItem('last_active_time', Date.now().toString());
    }

    const triggerIdleLogout = () => {
      authService.logout('idle_timeout');
      setUser(null);
      setCoordinator(null);
      window.location.href = '/login?reason=idle_timeout';
    };

    const checkInactivity = () => {
      if (!authService.isAuthenticated()) return;
      const storedLastActive = parseInt(localStorage.getItem('last_active_time') || '0', 10);
      const timeoutMs = getInactivityTimeoutMs();
      if (storedLastActive && Date.now() - storedLastActive > timeoutMs) {
        triggerIdleLogout();
      }
    };

    const handleUserActivity = () => {
      if (document.visibilityState !== 'visible') return;

      const now = Date.now();
      const storedLastActive = parseInt(localStorage.getItem('last_active_time') || '0', 10);
      const timeoutMs = getInactivityTimeoutMs();

      if (storedLastActive && now - storedLastActive > timeoutMs) {
        triggerIdleLogout();
        return;
      }

      if (now - lastRecordedActivity > 2000) {
        lastRecordedActivity = now;
        localStorage.setItem('last_active_time', now.toString());
      }
    };

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    activityEvents.forEach((event) => {
      window.addEventListener(event, handleUserActivity, { passive: true });
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };
    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', checkInactivity);

    const intervalId = setInterval(checkInactivity, 1000);

    return () => {
      activityEvents.forEach((event) => {
        window.removeEventListener(event, handleUserActivity);
      });
      window.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', checkInactivity);
      clearInterval(intervalId);
    };
  }, [user]);

  // Real-time Instant Cross-Device Session Sync via Cookie-Authenticated SSE + BroadcastChannel
  useEffect(() => {
    if (!user) return;

    const performKickout = (customReason = 'concurrent_session') => {
      try {
        authService.logout();
      } catch {}
      setUser(null);
      setCoordinator(null);
      window.location.href = `/login?reason=${customReason}`;
    };

    // 1. Cross-Device Real-Time SSE Stream (uses HttpOnly cookie; ZERO JWT in URL!)
    let eventSource = null;
    const deviceFp = getDeviceFingerprint();

    if (typeof window.EventSource !== 'undefined') {
      try {
        const streamUrl = `/api/auth/session-stream?fp=${encodeURIComponent(deviceFp)}`;
        eventSource = new EventSource(streamUrl, { withCredentials: true });

        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data?.type === 'CONCURRENT_DEVICE_KICKOUT') {
              if (eventSource) eventSource.close();
              performKickout('concurrent_session');
            }
          } catch {}
        };

        eventSource.onerror = () => {
          if (eventSource && (eventSource.readyState === 2 || eventSource.readyState === EventSource.CLOSED)) {
            eventSource.close();
            eventSource = null;
          }
        };
      } catch {
        // SSE not supported or blocked
      }
    }

    // 2. Active Fallback Polling Heartbeat (every 10s & on tab focus)
    const checkLiveSession = async () => {
      try {
        const res = await api.get('/auth/session-check');
        if (res.data?.valid === false) {
          if (eventSource) eventSource.close();
          performKickout('concurrent_session');
        }
      } catch (err) {
        if (err.response?.status === 401) {
          const code = err.response?.data?.code;
          if (code === 'SESSION_HIJACK_DETECTED' || code === 'CONCURRENT_LOGIN_DETECTED') {
            if (eventSource) eventSource.close();
            performKickout('concurrent_session');
          }
        }
      }
    };
    const heartbeatInterval = setInterval(checkLiveSession, 10000);
    window.addEventListener('focus', checkLiveSession);

    // 3. Same-Browser Cross-Tab BroadcastChannel (replaces localStorage token watching)
    let channel;
    try {
      channel = new BroadcastChannel('bpjs_session_channel');
      channel.onmessage = (event) => {
        if (event.data?.type === 'CONCURRENT_LOGIN') {
          if (eventSource) eventSource.close();
          performKickout('concurrent_session');
        } else if (event.data?.type === 'LOGOUT') {
          if (eventSource) eventSource.close();
          authService.clearAuth();
          setUser(null);
          setCoordinator(null);
          window.location.href = '/login';
        }
      };
    } catch {}

    return () => {
      if (eventSource) eventSource.close();
      clearInterval(heartbeatInterval);
      window.removeEventListener('focus', checkLiveSession);
      if (channel) channel.close();
    };
  }, [user]);

  const finalizeAuthenticatedUser = useCallback((authenticatedUser) => {
    localStorage.setItem('last_active_time', Date.now().toString());
    try {
      const channel = new BroadcastChannel('bpjs_session_channel');
      channel.postMessage({ type: 'CONCURRENT_LOGIN', timestamp: Date.now() });
      setTimeout(() => channel.close(), 200);
    } catch {}

    setUser(authenticatedUser);

    if (authenticatedUser?.role_id === 1 || authenticatedUser?.role === 'Peserta') {
      loadCoordinator();
    }
  }, [loadCoordinator]);

  const login = async (uniqueId, password) => {
    try {
      setError(null);
      setAuthSubmitting(true);

      const result = await authService.login(uniqueId, password);

      if (result.success) {
        // Admin/Koordinator Step-2 TOTP MFA required before establishing session
        if (result.mfaRequired) {
          return result;
        }

        const currentUser = result.user || authService.getCurrentUser();
        finalizeAuthenticatedUser(currentUser);

        return {
          success: true,
          mfaRequired: false,
          user: currentUser
        };
      }

      setError(result.message);
      return {
        success: false,
        code: result.code,
        message: result.message
      };
    } catch (err) {
      const message = err.message || 'Login failed';
      setError(message);
      return {
        success: false,
        message
      };
    } finally {
      setAuthSubmitting(false);
    }
  };

  const verifyMfa = async ({ mfaToken, code, recoveryCode, deferRedirect = false }) => {
    try {
      setError(null);
      setAuthSubmitting(true);

      const result = await authService.verifyMfa({ mfaToken, code, recoveryCode });

      if (result.success && result.user) {
        if (!deferRedirect) {
          finalizeAuthenticatedUser(result.user);
        }
        return {
          success: true,
          user: result.user,
          recoveryCodes: result.recoveryCodes || null
        };
      }

      setError(result.message);
      return {
        success: false,
        code: result.code,
        message: result.message
      };
    } catch (err) {
      const message = err.message || 'Verifikasi MFA gagal';
      setError(message);
      return { success: false, message };
    } finally {
      setAuthSubmitting(false);
    }
  };

  const logout = async (reason = null) => {
    try {
      await authService.logout(reason);
      try {
        const channel = new BroadcastChannel('bpjs_session_channel');
        channel.postMessage({ type: 'LOGOUT', timestamp: Date.now() });
        setTimeout(() => channel.close(), 200);
      } catch {}
    } catch (err) {
      if (import.meta.env.DEV) console.error('Logout error:', err);
    } finally {
      setUser(null);
      setCoordinator(null);
      setError(null);
    }
  };

  const isParticipant = user?.role_id === 1 || user?.role === 'Peserta';
  const isCoordinator = user?.role_id === 2 || user?.role === 'Koordinator';
  const isAdmin = user?.role_id === 3 || user?.role === 'Administrator';

  const value = {
    user,
    coordinator,
    error,
    loading,
    authSubmitting,
    login,
    verifyMfa,
    completeMfaSession: finalizeAuthenticatedUser,
    logout,
    isAuthenticated: !!user,
    isParticipant,
    isCoordinator,
    isAdmin,
    refreshCoordinator: loadCoordinator,
    clearError: () => setError(null)
  };

  if (loading) {
    return <PageLoader />;
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
