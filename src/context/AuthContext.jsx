// src/context/AuthContext.jsx - Auth-First In-Memory Access Token + HttpOnly Refresh Cookie + TOTP MFA Context
import React, { createContext, useState, useEffect, useContext, useCallback, useRef } from 'react';
import authService from '../services/authService.js';
import userService from '../services/userService.js';
import api, { clearApiCache } from '../services/api.js';
import {
  isPublicRoutePath,
  isIdleExpired,
  isAccessTokenExpired,
  getAccessTokenRemainingMs,
  evaluateBootstrapSessionStatus,
  markSessionActive,
  touchLastActiveTime,
  isSessionTerminating,
  resetRedirectGuard,
  mapAuthErrorToReason,
  terminateSessionAndRedirect,
  enterImpersonationInMemory,
  getImpersonationMeta,
  restoreAdminFromImpersonation,
  LOGOUT_SIGNAL_KEY,
  SESSION_HINT_KEY,
  TAB_INSTANCE_ID
} from '../services/tokenStore.js';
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

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    if (isIdleExpired()) return null;
    return authService.isAuthenticated() ? authService.getCurrentUser() : null;
  });

  const [coordinator, setCoordinator] = useState(() => {
    try {
      const rawCoord = sessionStorage.getItem('bpjs_cached_coordinator');
      return rawCoord ? JSON.parse(rawCoord) : null;
    } catch {
      return null;
    }
  });

  // Auth-first loading state:
  // - Never block public routes (/login, /verify-certificate)
  // - On protected routes, hold minimal auth gate ONLY while verifying session via /auth/refresh
  const [loading, setLoading] = useState(() => {
    if (isPublicRoutePath()) return false;
    const status = evaluateBootstrapSessionStatus();
    return status !== 'authenticated';
  });

  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [impersonation, setImpersonation] = useState(() => getImpersonationMeta());
  const eventSourceRef = useRef(null);
  const lastLiveCheckRef = useRef(0);
  const resumeCheckInFlightRef = useRef(false);

  const closeActiveEventSource = useCallback(() => {
    if (eventSourceRef.current) {
      try {
        eventSourceRef.current.close();
      } catch {}
      eventSourceRef.current = null;
    }
  }, []);

  const loadCoordinator = useCallback(async () => {
    if (isSessionTerminating() || isIdleExpired() || !authService.isAuthenticated()) return;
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

  // Listen for global single-flight auth termination (from api.js, ProtectedRoute, or cross-tab logout)
  useEffect(() => {
    const handleAuthTerminated = () => {
      closeActiveEventSource();
      setUser(null);
      setCoordinator(null);
    };
    window.addEventListener('bpjstk:auth-terminated', handleAuthTerminated);
    return () => window.removeEventListener('bpjstk:auth-terminated', handleAuthTerminated);
  }, [closeActiveEventSource]);

  // Reset redirect guard cleanly when arriving on /login
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/login') {
      resetRedirectGuard();
    }
  }, []);

  // ==========================================
  // 1. AUTHENTICATION-FIRST BOOTSTRAP
  // Checks local inactivity & session hints FIRST before any network call or protected rendering
  // ==========================================
  useEffect(() => {
    let active = true;

    const bootstrapSession = async () => {
      const onPublicPath = isPublicRoutePath();
      const status = evaluateBootstrapSessionStatus();

      // Case 1: Local inactivity already exceeded (e.g. tab left open/minimized 1 day then refreshed)
      if (status === 'idle_expired') {
        if (active) {
          setUser(null);
          setCoordinator(null);
        }
        if (!onPublicPath) {
          // Keep loading=true while instant redirect executes so protected UI never flashes
          terminateSessionAndRedirect('idle_timeout', { notifyBackend: true });
          return;
        }
        // On /login: silently clear stale hints & cookie without reloading
        authService.logout('idle_timeout', { broadcastLogout: false }).catch(() => {});
        if (active) setLoading(false);
        return;
      }

      // Case 2: Already validly authenticated in memory
      if (status === 'authenticated') {
        if (active) {
          setUser(authService.getCurrentUser());
          setLoading(false);
        }
        return;
      }

      // Case 3: No session hint at all (direct protected URL visit without login, or after manual logout)
      if (status === 'no_session') {
        if (active) {
          setUser(null);
          setCoordinator(null);
        }
        if (!onPublicPath) {
          terminateSessionAndRedirect('', { notifyBackend: false, broadcastLogout: false });
          return;
        }
        if (active) setLoading(false);
        return;
      }

      // Skip silent refresh on /login when user arrived due to an explicit logout/expiry reason
      const searchParams = new URLSearchParams(window.location.search);
      if (onPublicPath && searchParams.get('reason')) {
        authService.clearAuth({ broadcastLogout: false });
        if (active) {
          setUser(null);
          setLoading(false);
        }
        return;
      }

      // Case 4: 'needs_refresh' — session hint is fresh; exchange HttpOnly refresh cookie before rendering dashboard
      const res = await authService.refreshSession();
      if (!active) return;

      if (res.success && res.user) {
        markSessionActive();
        setUser(res.user);
        setLoading(false);
      } else {
        setUser(null);
        setCoordinator(null);
        const reason = mapAuthErrorToReason(res.code);
        if (!onPublicPath) {
          // Keep loading=true during instant redirect so dashboard never renders or lazy-loads
          terminateSessionAndRedirect(reason, { notifyBackend: false, broadcastLogout: false });
          return;
        }
        authService.clearAuth({ broadcastLogout: false });
        setLoading(false);
      }
    };

    bootstrapSession().catch(() => {
      if (!active) return;
      if (!isPublicRoutePath()) {
        terminateSessionAndRedirect('session_expired', { notifyBackend: false, broadcastLogout: false });
      } else {
        setLoading(false);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  // Fetch settings & coordinator ONLY after user is genuinely authenticated
  useEffect(() => {
    if (!user || isSessionTerminating() || isIdleExpired() || !authService.isAuthenticated()) return;

    const tasks = [
      api.get('/participant/attendance/settings')
        .then((setRes) => {
          if (setRes.data?.data?.settings?.inactivity_timeout_minutes) {
            localStorage.setItem(
              'sys_inactivity_minutes',
              setRes.data.data.settings.inactivity_timeout_minutes.toString()
            );
          }
        })
        .catch(() => {})
    ];

    if (user?.role_id === 1 || user?.role === 'Peserta') {
      tasks.push(loadCoordinator());
    }

    Promise.all(tasks).catch(() => {});
  }, [user, loadCoordinator]);

  // ==========================================
  // 2. BROWSER LIFECYCLE, INACTIVITY & TOKEN EXPIRY MONITOR
  // Capture-phase listeners on `document` visibilitychange + `window` focus/pageshow/online/storage
  // Ensures expired sessions are caught IMMEDIATELY on tab resume before any dashboard API call runs!
  // ==========================================
  useEffect(() => {
    if (!user) return;

    let lastRecordedActivity = Date.now();
    if (!localStorage.getItem('last_active_time')) {
      markSessionActive();
    }

    const performKickout = (reason = 'session_expired', { notifyBackend = false } = {}) => {
      closeActiveEventSource();
      setUser(null);
      setCoordinator(null);
      clearApiCache();
      terminateSessionAndRedirect(reason, { notifyBackend });
    };

    const checkLiveSession = async ({ force = false } = {}) => {
      if (isSessionTerminating()) return;
      if (document.visibilityState !== 'visible') return;
      if (isIdleExpired()) {
        performKickout('idle_timeout', { notifyBackend: true });
        return;
      }

      const now = Date.now();
      if (!force && now - lastLiveCheckRef.current < 5000) return;
      lastLiveCheckRef.current = now;

      try {
        const res = await api.get('/auth/session-check');
        if (res.data?.valid === false) {
          performKickout('concurrent_session', { notifyBackend: false });
        }
      } catch (err) {
        if (err?.response?.status === 401) {
          const code = err.response?.data?.code;
          performKickout(mapAuthErrorToReason(code), { notifyBackend: false });
        }
      }
    };

    // High-priority synchronous + async session validator on tab wake / restore / focus / bfcache / sleep wake
    const verifySessionOnResume = async () => {
      if (isSessionTerminating()) return;

      // Step 1: Synchronous inactivity check (works even if tab was minimized for 1+ days and JS timers froze)
      if (isIdleExpired()) {
        performKickout('idle_timeout', { notifyBackend: true });
        return;
      }

      // Step 2: Check whether another tab cleared the session while this tab was frozen
      if (!localStorage.getItem(SESSION_HINT_KEY) && !localStorage.getItem('last_active_time')) {
        performKickout('session_expired', { notifyBackend: false });
        return;
      }

      if (resumeCheckInFlightRef.current) return;
      resumeCheckInFlightRef.current = true;

      try {
        // Step 3: Synchronous JWT access token `exp` check (e.g. tab inactive > 15m while idle policy is longer)
        if (!authService.getToken() || isAccessTokenExpired(30000)) {
          const refreshRes = await authService.refreshSession();
          if (!refreshRes.success || !refreshRes.token) {
            performKickout(mapAuthErrorToReason(refreshRes.code), { notifyBackend: false });
            return;
          }
          if (refreshRes.user) {
            setUser(refreshRes.user);
          }
          lastLiveCheckRef.current = Date.now();
          return;
        }

        // Step 4: Token still valid locally -> verify single-session status on backend
        await checkLiveSession({ force: false });
      } finally {
        resumeCheckInFlightRef.current = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        verifySessionOnResume();
      }
    };

    const handleFocus = () => {
      verifySessionOnResume();
    };

    const handlePageShow = (event) => {
      // Catch browser bfcache restore (e.g., pressing Back after logout or waking suspended tab)
      if (event?.persisted || document.visibilityState === 'visible') {
        verifySessionOnResume();
      }
    };

    const handleOnline = () => {
      if (document.visibilityState === 'visible') {
        verifySessionOnResume();
      }
    };

    const handleStorageSync = (event) => {
      if (event.key === LOGOUT_SIGNAL_KEY && event.newValue) {
        const [, signalReason] = String(event.newValue).split(':');
        performKickout(signalReason === 'manual_logout' ? '' : (signalReason || ''), { notifyBackend: false });
      } else if (event.key === SESSION_HINT_KEY && !event.newValue) {
        performKickout('', { notifyBackend: false });
      }
    };

    const handleUserActivity = () => {
      if (document.visibilityState !== 'visible' || isSessionTerminating()) return;

      const now = Date.now();
      if (isIdleExpired(now)) {
        performKickout('idle_timeout', { notifyBackend: true });
        return;
      }

      if (now - lastRecordedActivity > 2000) {
        lastRecordedActivity = now;
        touchLastActiveTime(now);
      }

      // Proactive background renewal when user is actively interacting and 15m JWT has < 60s left
      if (getAccessTokenRemainingMs() > 0 && getAccessTokenRemainingMs() < 60000 && !resumeCheckInFlightRef.current) {
        resumeCheckInFlightRef.current = true;
        authService.refreshSession()
          .then((refreshRes) => {
            if (!refreshRes.success) {
              performKickout(mapAuthErrorToReason(refreshRes.code), { notifyBackend: false });
            }
          })
          .finally(() => {
            resumeCheckInFlightRef.current = false;
          });
      }
    };

    // Register CAPTURE-phase listeners so AuthContext runs BEFORE child components (BroadcastPopup, Header, PwaUpdateNudge)
    document.addEventListener('visibilitychange', handleVisibilityChange, true);
    window.addEventListener('focus', handleFocus, true);
    window.addEventListener('pageshow', handlePageShow, true);
    window.addEventListener('online', handleOnline, true);
    window.addEventListener('storage', handleStorageSync);

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    activityEvents.forEach((event) => {
      window.addEventListener(event, handleUserActivity, { passive: true });
    });

    // Periodic in-tab idle + token expiry check (supplemental to lifecycle events, paused when hidden)
    const idleCheckInterval = setInterval(() => {
      if (isSessionTerminating()) return;
      if (isIdleExpired()) {
        performKickout('idle_timeout', { notifyBackend: true });
        return;
      }
      if (document.visibilityState === 'visible' && isAccessTokenExpired(30000)) {
        verifySessionOnResume();
      }
    }, 5000);

    // 1. Cross-Device Real-Time SSE Stream (uses HttpOnly cookie; ZERO JWT in URL!)
    const deviceFp = getDeviceFingerprint();
    if (typeof window.EventSource !== 'undefined') {
      try {
        const streamUrl = `/api/auth/session-stream?fp=${encodeURIComponent(deviceFp)}`;
        const es = new EventSource(streamUrl, { withCredentials: true });
        eventSourceRef.current = es;

        es.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data?.type === 'CONCURRENT_DEVICE_KICKOUT') {
              performKickout('concurrent_session', { notifyBackend: false });
            }
          } catch {}
        };

        es.onerror = () => {
          if (es.readyState === 2 || es.readyState === EventSource.CLOSED) {
            closeActiveEventSource();
          }
        };
      } catch {
        // SSE not supported or blocked
      }
    }

    // 2. Active Fallback Polling Heartbeat (every 15s ONLY while tab is visible and session is alive)
    const heartbeatInterval = setInterval(() => {
      if (document.visibilityState === 'visible' && !isSessionTerminating()) {
        checkLiveSession({ force: false });
      }
    }, 15000);

    // 3. Same-Browser Cross-Tab BroadcastChannel
    let channel;
    try {
      channel = new BroadcastChannel('bpjs_session_channel');
      channel.onmessage = (event) => {
        // Ignore messages originating from this same tab instance
        if (event.data?.senderId && event.data.senderId === TAB_INSTANCE_ID) return;
        if (event.data?.type === 'CONCURRENT_LOGIN') {
          performKickout('concurrent_session', { notifyBackend: false });
        } else if (event.data?.type === 'LOGOUT') {
          const reason = event.data?.reason === 'manual_logout' ? '' : (event.data?.reason || '');
          performKickout(reason, { notifyBackend: false });
        }
      };
    } catch {}

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange, true);
      window.removeEventListener('focus', handleFocus, true);
      window.removeEventListener('pageshow', handlePageShow, true);
      window.removeEventListener('online', handleOnline, true);
      window.removeEventListener('storage', handleStorageSync);
      activityEvents.forEach((event) => {
        window.removeEventListener(event, handleUserActivity);
      });
      clearInterval(idleCheckInterval);
      clearInterval(heartbeatInterval);
      closeActiveEventSource();
      if (channel) channel.close();
    };
  }, [user, closeActiveEventSource]);

  const finalizeAuthenticatedUser = useCallback((authenticatedUser) => {
    markSessionActive();
    try {
      const channel = new BroadcastChannel('bpjs_session_channel');
      channel.postMessage({ type: 'CONCURRENT_LOGIN', senderId: TAB_INSTANCE_ID, timestamp: Date.now() });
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

  const startImpersonation = useCallback((sessionData) => {
    if (!sessionData?.impersonationToken || !sessionData?.targetUser) return false;
    const meta = {
      sessionId: sessionData.sessionId,
      expiresAt: sessionData.expiresAt,
      ttlMinutes: sessionData.ttlMinutes || 15,
      targetUser: sessionData.targetUser
    };
    enterImpersonationInMemory(sessionData.impersonationToken, sessionData.targetUser, meta);
    clearApiCache();
    setImpersonation(meta);
    setUser(sessionData.targetUser);
    setCoordinator(null);
    return true;
  }, []);

  const stopImpersonation = useCallback(async () => {
    const currentMeta = impersonation || getImpersonationMeta();
    if (currentMeta?.sessionId) {
      await api.post('/admin/impersonate/terminate', { sessionId: currentMeta.sessionId }).catch(() => {});
    }
    let restoredUser = restoreAdminFromImpersonation();
    clearApiCache();
    setImpersonation(null);
    if (!restoredUser) {
      // Fallback: refresh original admin session via HttpOnly cookie
      const refreshed = await authService.refreshSession().catch(() => null);
      restoredUser = refreshed?.user || authService.getCurrentUser();
    }
    setUser(restoredUser || null);
    return restoredUser;
  }, [impersonation]);

  const logout = async (reason = null) => {
    setImpersonation(null);
    restoreAdminFromImpersonation();
    closeActiveEventSource();
    setError(null);
    try {
      // Complete backend cookie revocation BEFORE triggering route transition so /api/auth/logout never aborts
      await authService.logout(reason || 'manual_logout', { broadcastLogout: true });
    } catch (err) {
      if (import.meta.env.DEV) console.error('Logout error:', err);
    } finally {
      setUser(null);
      setCoordinator(null);
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        const target = reason && reason !== 'manual_logout'
          ? `/login?reason=${encodeURIComponent(reason)}`
          : '/login';
        window.location.replace(target);
      }
    }
  };

  const isParticipant = user?.role_id === 1 || user?.role === 'Peserta';
  const isCoordinator = user?.role_id === 2 || user?.role === 'Koordinator';
  const isAdmin = user?.role_id === 3 || user?.role === 'Administrator';
  const isValidAuthenticated = Boolean(
    user &&
    !isSessionTerminating() &&
    !isIdleExpired() &&
    authService.hasValidAccessToken(0)
  );

  const value = {
    user,
    coordinator,
    error,
    loading,
    authSubmitting,
    impersonation,
    startImpersonation,
    stopImpersonation,
    login,
    verifyMfa,
    completeMfaSession: finalizeAuthenticatedUser,
    logout,
    isAuthenticated: isValidAuthenticated,
    isParticipant,
    isCoordinator,
    isAdmin,
    refreshCoordinator: loadCoordinator,
    clearError: () => setError(null)
  };

  // Show minimal dark auth gate (NEVER dashboard skeleton) while verifying session on protected routes
  if (loading) {
    return <PageLoader variant="auth" />;
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
