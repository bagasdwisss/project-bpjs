// src/context/AuthContext.jsx

import React, { createContext, useState, useEffect, useContext } from 'react'; // TAMBAHKIN useContext
import authService from '../services/authService.js';
import userService from '../services/userService.js';
import api from '../services/api.js';
import { getDeviceFingerprint } from '../utils/deviceFingerprint.js';
import PageLoader from '../components/Common/PageLoader';

export const AuthContext = createContext();

// TAMBAHKIN CUSTOM HOOK INI
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const getInitialAuthSnapshot = () => {
  try {
    if (!authService.isAuthenticated()) {
      return { user: null, coordinator: null, idleExpired: false };
    }
    const configuredMinutes = parseInt(localStorage.getItem('sys_inactivity_minutes') || '15', 10);
    const timeoutMs = (configuredMinutes > 0 ? configuredMinutes : 15) * 60 * 1000;
    const storedLastActive = parseInt(localStorage.getItem('last_active_time') || '0', 10);
    if (storedLastActive && Date.now() - storedLastActive > timeoutMs) {
      authService.clearAuth();
      return { user: null, coordinator: null, idleExpired: true };
    }
    if (!storedLastActive) {
      localStorage.setItem('last_active_time', Date.now().toString());
    }
    const currentUser = authService.getCurrentUser();
    let cachedCoord = null;
    try {
      const rawCoord = sessionStorage.getItem('bpjs_cached_coordinator');
      if (rawCoord) cachedCoord = JSON.parse(rawCoord);
    } catch {}
    return { user: currentUser, coordinator: cachedCoord, idleExpired: false };
  } catch {
    return { user: null, coordinator: null, idleExpired: false };
  }
};

export const AuthProvider = ({ children }) => {
  const initialSnapshot = React.useMemo(() => getInitialAuthSnapshot(), []);
  const [user, setUser] = useState(initialSnapshot.user);
  const [coordinator, setCoordinator] = useState(initialSnapshot.coordinator);
  const [loading] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Load coordinator data untuk user yang sedang login (non-blocking + cached in sessionStorage)
  const loadCoordinator = async () => {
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
    } catch (error) {
      if (import.meta.env.DEV) console.error('Error loading coordinator:', error);
    }
  };

  // Dynamic Inactivity Timeout helper (defaults to 15 minutes if not configured)
  const getInactivityTimeoutMs = () => {
    const configuredMinutes = parseInt(localStorage.getItem('sys_inactivity_minutes') || '15', 10);
    return (configuredMinutes > 0 ? configuredMinutes : 15) * 60 * 1000;
  };

  // Background revalidation (0ms blocking initial render!)
  useEffect(() => {
    if (initialSnapshot.idleExpired) {
      window.location.href = '/login?reason=idle_timeout';
      return;
    }
    if (!initialSnapshot.user) return;

    const tasks = [
      api.get('/participant/attendance/settings')
        .then((setRes) => {
          if (setRes.data?.data?.settings?.inactivity_timeout_minutes) {
            localStorage.setItem('sys_inactivity_minutes', setRes.data.data.settings.inactivity_timeout_minutes.toString());
          }
        })
        .catch(() => {})
    ];

    if (initialSnapshot.user?.role_id === 1 || initialSnapshot.user?.role === 'Peserta') {
      tasks.push(loadCoordinator());
    }

    Promise.all(tasks).catch(() => {});
  }, [initialSnapshot]);

  // Dynamic Inactivity Auto-Logout Tracker (Zero Network Heartbeat)
  useEffect(() => {
    if (!user) return;

    let lastRecordedActivity = Date.now();
    if (!localStorage.getItem('last_active_time')) {
      localStorage.setItem('last_active_time', Date.now().toString());
    }

    const triggerIdleLogout = () => {
      const timeoutMinutes = parseInt(localStorage.getItem('sys_inactivity_minutes') || '15', 10);
      console.warn(`Session expired due to ${timeoutMinutes}-minute inactivity. Logging out...`);
      authService.logout('idle_timeout');
      setUser(null);
      setCoordinator(null);
      window.location.href = '/login?reason=idle_timeout';
    };

    const checkInactivity = () => {
      if (!authService.isAuthenticated()) return;
      const storedLastActive = parseInt(localStorage.getItem('last_active_time') || '0', 10);
      const timeoutMs = getInactivityTimeoutMs();
      if (storedLastActive && (Date.now() - storedLastActive > timeoutMs)) {
        triggerIdleLogout();
      }
    };

    const handleUserActivity = () => {
      // Ignore background activity if tab is hidden
      if (document.visibilityState !== 'visible') return;

      const now = Date.now();
      const storedLastActive = parseInt(localStorage.getItem('last_active_time') || '0', 10);
      const timeoutMs = getInactivityTimeoutMs();

      // CRITICAL GUARD: If already idle for > 15 minutes, DO NOT refresh last_active_time!
      // The user returned after > 15 minutes of inactivity; trigger logout immediately!
      if (storedLastActive && (now - storedLastActive > timeoutMs)) {
        console.warn('Activity detected after > 15 minutes of idle. Triggering logout...');
        triggerIdleLogout();
        return;
      }

      // Throttle updating localStorage to once every 2 seconds
      if (now - lastRecordedActivity > 2000) {
        lastRecordedActivity = now;
        localStorage.setItem('last_active_time', now.toString());
      }
    };

    // Events to track user activity
    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    activityEvents.forEach((event) => {
      window.addEventListener(event, handleUserActivity, { passive: true });
    });

    // Check immediately when user switches tabs or focuses window
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkInactivity();
      }
    };
    window.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', checkInactivity);

    // Periodic check every 1 second (pure local client-side interval, 0 network requests)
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

  // Real-time Instant Cross-Device Session Sync via SSE + BroadcastChannel
  useEffect(() => {
    if (!user) return;

    const performKickout = (customReason = 'concurrent_session') => {
      console.warn('🚨 Real-Time Instant Kickout triggered: Account logged in on another device/browser!');
      try {
        authService.logout();
      } catch {}
      setUser(null);
      setCoordinator(null);
      localStorage.removeItem('last_active_time');
      window.location.href = `/login?reason=${customReason}`;
    };

    // 1. Cross-Device Real-Time Server-Sent Events (SSE) Stream
    let eventSource = null;
    const token = localStorage.getItem('token');
    const deviceFp = getDeviceFingerprint();

    if (token && typeof window.EventSource !== 'undefined') {
      try {
        const streamUrl = `/api/auth/session-stream?token=${encodeURIComponent(token)}&fp=${encodeURIComponent(deviceFp)}`;
        eventSource = new EventSource(streamUrl);

        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data?.type === 'CONCURRENT_DEVICE_KICKOUT') {
              if (eventSource) eventSource.close();
              performKickout('concurrent_session');
            }
          } catch (err) {}
        };

        eventSource.onerror = () => {
          // If SSE closes or errors out in serverless, close to prevent reconnect loops in console
          if (eventSource && (eventSource.readyState === 2 || eventSource.readyState === EventSource.CLOSED)) {
            eventSource.close();
            eventSource = null;
          }
        };
      } catch (e) {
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
        // If 401 or session hijack / concurrent login detected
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

    // 3. Same-Browser Cross-Tab BroadcastChannel
    let channel;
    try {
      channel = new BroadcastChannel('bpjs_session_channel');
      channel.onmessage = (event) => {
        if (event.data?.type === 'CONCURRENT_LOGIN') {
          if (eventSource) eventSource.close();
          performKickout('concurrent_session');
        }
      };
    } catch {}

    // 4. Same-Browser Storage change detection
    const handleStorageChange = (e) => {
      if (e.key === 'token') {
        const currentToken = localStorage.getItem('token');
        if (!currentToken) {
          if (eventSource) eventSource.close();
          performKickout('concurrent_session');
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      if (eventSource) eventSource.close();
      clearInterval(heartbeatInterval);
      window.removeEventListener('focus', checkLiveSession);
      if (channel) channel.close();
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [user]);

  const login = async (uniqueId, password) => {
    try {
      setError(null);
      setAuthSubmitting(true);
      console.log('Attempting login with:', { uniqueId });
      
      const result = await authService.login(uniqueId, password);
      console.log('Login result:', result);
      
      if (result.success) {
        // Dapatkan user data langsung dari localStorage
        const currentUser = authService.getCurrentUser();
        console.log('Setting user state after login:', currentUser);
        
        // Reset last_active_time on login
        localStorage.setItem('last_active_time', Date.now().toString());

        // Notify other tabs immediately
        try {
          const channel = new BroadcastChannel('bpjs_session_channel');
          channel.postMessage({ type: 'CONCURRENT_LOGIN', timestamp: Date.now() });
          setTimeout(() => channel.close(), 200);
        } catch {}

        // Update state secara synchronous untuk instant redirect ke Dashboard
        setUser(currentUser);
        
        // Load coordinator data secara paralel di background agar tidak menahan redirect login
        if (currentUser?.role_id === 1 || currentUser?.role === 'Peserta') {
          loadCoordinator();
        }
        
        // Return success dengan user data untuk immediate redirect
        return { 
          success: true, 
          user: currentUser 
        };
      } else {
        setError(result.message);
        return { 
          success: false, 
          message: result.message 
        };
      }
    } catch (error) {
      console.error('Login error details:', error);
      const message = error.message || 'Login failed';
      setError(message);
      return { 
        success: false, 
        message 
      };
    } finally {
      setAuthSubmitting(false);
    }
  };

  const logout = async (reason = null) => {
    try {
      await authService.logout(reason);
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      setUser(null);
      setCoordinator(null);
      setError(null);
      localStorage.removeItem('last_active_time');
      try { sessionStorage.removeItem('bpjs_cached_coordinator'); } catch {}
    }
  };

  // Helper functions untuk check role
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