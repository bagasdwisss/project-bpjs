// src/components/Common/PwaUpdateNudge.jsx
// Context-aware, non-intrusive System Update Notification:
// - Compares current client buildId against /version.json (Cache-Control: no-store)
// - NEVER fires on API calls, uploads, or normal route transitions
// - Distinguishes active users vs inactive/returning users
// - Defers notification while any upload/form transaction is running (busyOperationTracker)
// - Never repeats the same update notice in a session once dismissed
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sparkles, RefreshCw, X, AlertCircle } from 'lucide-react';
import { isAppBusy, getBusyLabels, subscribeBusyState } from '../../utils/busyOperationTracker';
import { isIdleExpired, isPublicRoutePath, isSessionTerminating } from '../../services/tokenStore';

/* global __APP_BUILD_ID__ */
const CURRENT_BUILD_ID = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
const ACTIVE_POLL_INTERVAL_MS = 5 * 60 * 1000; // Check every 5 minutes only while actively using the app
const ACTIVE_WINDOW_MS = 5 * 60 * 1000; // User interacted within last 5 minutes
const AWAY_AUTO_REFRESH_MS = 10 * 60 * 1000; // Returning after >= 10 minutes away -> silent seamless refresh if idle
const DISMISSED_KEY = 'bpjstk_dismissed_update_build_id';
const AUTO_RELOAD_GUARD_KEY = 'bpjstk_auto_reload_build_id';

export default function PwaUpdateNudge() {
  const [pendingBuildId, setPendingBuildId] = useState(null);
  const [visible, setVisible] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [busyWarning, setBusyWarning] = useState('');

  const lastInteractionRef = useRef(Date.now());
  const hiddenSinceRef = useRef(null);
  const pendingBuildRef = useRef(null);
  const checkInFlightRef = useRef(false);

  const isDismissedInSession = (buildId) => {
    try {
      return sessionStorage.getItem(DISMISSED_KEY) === String(buildId);
    } catch {
      return false;
    }
  };

  const revealIfReady = useCallback((buildId) => {
    if (!buildId || isDismissedInSession(buildId)) return;
    pendingBuildRef.current = buildId;
    setPendingBuildId(buildId);
    if (!isAppBusy()) {
      setVisible(true);
    }
  }, []);

  const checkServerVersion = useCallback(async ({ allowSilentReload = false } = {}) => {
    // Skip in local Vite dev mode where version.json is not emitted
    if (import.meta.env.DEV || CURRENT_BUILD_ID === 'dev') return;
    if (checkInFlightRef.current) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    // Never interrupt or reload an expired/terminating protected session; auth redirects to /login first
    if (isSessionTerminating() || (!isPublicRoutePath() && isIdleExpired())) return;

    checkInFlightRef.current = true;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;

      const data = await res.json();
      const serverBuildId = String(data?.buildId || '').trim();
      if (!serverBuildId || serverBuildId === CURRENT_BUILD_ID) return;

      // Returning user after being away: seamlessly load latest version if idle and not already reloaded for this build
      if (allowSilentReload && !isAppBusy()) {
        const lastAuto = sessionStorage.getItem(AUTO_RELOAD_GUARD_KEY);
        if (lastAuto !== serverBuildId) {
          sessionStorage.setItem(AUTO_RELOAD_GUARD_KEY, serverBuildId);
          window.location.reload();
          return;
        }
      }

      // Active user: queue gentle notification (never interrupts uploads/forms)
      revealIfReady(serverBuildId);
    } catch {
      // Network hiccups should never disturb the user
    } finally {
      checkInFlightRef.current = false;
    }
  }, [revealIfReady]);

  useEffect(() => {
    const markActive = () => {
      lastInteractionRef.current = Date.now();
    };

    const activityEvents = ['pointerdown', 'keydown', 'touchstart'];
    activityEvents.forEach((evt) => window.addEventListener(evt, markActive, { passive: true }));

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenSinceRef.current = Date.now();
        return;
      }
      // Tab became visible again
      if (isSessionTerminating() || (!isPublicRoutePath() && isIdleExpired())) {
        hiddenSinceRef.current = null;
        return;
      }
      const awayDuration = hiddenSinceRef.current ? Date.now() - hiddenSinceRef.current : 0;
      hiddenSinceRef.current = null;
      lastInteractionRef.current = Date.now();

      if (awayDuration >= AWAY_AUTO_REFRESH_MS) {
        // User returned after extended inactivity -> load fresh version seamlessly if idle
        checkServerVersion({ allowSilentReload: true });
      } else if (awayDuration >= 60 * 1000) {
        // Short return -> check gently without forcing reload
        checkServerVersion({ allowSilentReload: false });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Calm interval check ONLY when tab is visible AND user is genuinely active
    const pollTimer = setInterval(() => {
      const isVisible = document.visibilityState === 'visible';
      const isRecentlyActive = Date.now() - lastInteractionRef.current <= ACTIVE_WINDOW_MS;
      if (isVisible && isRecentlyActive && !isAppBusy() && !pendingBuildRef.current) {
        checkServerVersion({ allowSilentReload: false });
      }
    }, ACTIVE_POLL_INTERVAL_MS);

    // When a busy upload/save finishes, reveal any deferred update notice cleanly
    const unsubscribeBusy = subscribeBusyState(({ busy }) => {
      if (!busy) {
        setBusyWarning('');
        if (pendingBuildRef.current && !isDismissedInSession(pendingBuildRef.current)) {
          setVisible(true);
        }
      }
    });

    // Listen for explicit stale-chunk events dispatched safely when an operation prevented immediate reload
    const handleDeferredChunkUpdate = () => {
      const syntheticId = `chunk-${CURRENT_BUILD_ID}`;
      revealIfReady(syntheticId);
    };
    window.addEventListener('bpjstk:pwa-update-ready', handleDeferredChunkUpdate);

    return () => {
      clearInterval(pollTimer);
      unsubscribeBusy();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('bpjstk:pwa-update-ready', handleDeferredChunkUpdate);
      activityEvents.forEach((evt) => window.removeEventListener(evt, markActive));
    };
  }, [checkServerVersion, revealIfReady]);

  const handleApplyUpdate = () => {
    if (isAppBusy()) {
      const labels = getBusyLabels();
      setBusyWarning(
        `Sedang memproses: ${labels[0] || 'transaksi aktif'}. Tunggu hingga selesai sebelum memuat ulang halaman.`
      );
      return;
    }
    setReloading(true);
    try {
      if (pendingBuildId) {
        sessionStorage.setItem(AUTO_RELOAD_GUARD_KEY, pendingBuildId);
      }
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  const handleDismiss = () => {
    try {
      if (pendingBuildId) {
        sessionStorage.setItem(DISMISSED_KEY, String(pendingBuildId));
      }
    } catch {
      // ignore storage errors
    }
    setVisible(false);
    setBusyWarning('');
  };

  if (!visible || !pendingBuildId) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 sm:bottom-5 left-1/2 -translate-x-1/2 z-[9500] max-w-lg w-[calc(100vw-1.5rem)] animate-in slide-in-from-bottom-5 duration-300"
    >
      <div className="bg-[#121216]/95 backdrop-blur-md text-white p-3.5 px-4 rounded-2xl shadow-2xl border border-[#10B981]/35 space-y-2">
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-xl bg-[#10B981]/15 flex items-center justify-center shrink-0 border border-[#10B981]/35">
              <Sparkles className="w-4 h-4 text-[#10B981]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white flex flex-wrap items-center gap-1.5">
                <span>Pembaruan Sistem Tersedia</span>
              </div>
              <p className="text-[11px] text-[#A1A1AA] leading-snug mt-0.5">
                Versi terbaru siap digunakan. Anda dapat memuat ulang setelah aktivitas selesai.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              onClick={handleApplyUpdate}
              disabled={reloading}
              className="px-3.5 py-1.5 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] active:scale-95 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reloading ? 'animate-spin' : ''}`} />
              <span>{reloading ? 'Memuat...' : 'Perbarui'}</span>
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Tutup pemberitahuan pembaruan"
              className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-white/[0.06] transition-colors touch-target cursor-pointer"
              title="Nanti saja"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {busyWarning && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-[11px] text-[#FBBF24]">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{busyWarning}</span>
          </div>
        )}
      </div>
    </div>
  );
}
