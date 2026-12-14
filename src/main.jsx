import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { initRuntimeIntegrityGuard } from './utils/runtimeIntegrityGuard.js';
import { isAppBusy } from './utils/busyOperationTracker.js';
import {
  isPublicRoutePath,
  evaluateBootstrapSessionStatus,
  terminateSessionAndRedirect,
  isSessionTerminating,
  isIdleExpired
} from './services/tokenStore.js';

// ==========================================
// AUTHENTICATION-FIRST, RENDERING-SECOND PRE-REACT GATE (0ms)
// Detects expired/missing sessions BEFORE React mounts any protected route,
// dashboard skeleton, lazy-loaded chunk, or API call.
// ==========================================
let shouldMountApp = true;

if (typeof window !== 'undefined' && !isPublicRoutePath(window.location.pathname)) {
  const bootStatus = evaluateBootstrapSessionStatus();
  if (bootStatus === 'idle_expired') {
    shouldMountApp = false;
    terminateSessionAndRedirect('idle_timeout', { notifyBackend: true, broadcastLogout: true });
  } else if (bootStatus === 'no_session') {
    shouldMountApp = false;
    terminateSessionAndRedirect('', { notifyBackend: false, broadcastLogout: false });
  }
}

if (shouldMountApp) {
  // Initialize Client-Side Runtime Anti-Tamper & DOM Integrity Guard (Feature 2)
  initRuntimeIntegrityGuard();

  const handleStaleBundleError = (sourceLabel, storageKey) => {
    // Never reload an expired/terminating dashboard tab; let auth redirect cleanly to /login
    if (isSessionTerminating() || (!isPublicRoutePath() && isIdleExpired())) {
      terminateSessionAndRedirect('idle_timeout', { notifyBackend: true });
      return;
    }

    // Never disrupt an active upload, form submit, or transaction
    if (isAppBusy()) {
      console.warn(`[${sourceLabel}] Stale chunk detected while operation is in progress. Deferring update notice...`);
      window.dispatchEvent(new CustomEvent('bpjstk:pwa-update-ready'));
      return;
    }

    const lastReload = parseInt(sessionStorage.getItem(storageKey) || '0', 10);
    const now = Date.now();
    if (now - lastReload > 20000) {
      sessionStorage.setItem(storageKey, String(now));
      console.warn(`[${sourceLabel}] Stale chunk detected after deployment, reloading to latest bundle...`);
      window.location.reload();
    }
  };

  // Auto-recover from stale chunks after a new Vercel production deployment (only when idle)
  window.addEventListener('vite:preloadError', () => {
    handleStaleBundleError('Vite', 'last_vite_preload_reload');
  });

  window.addEventListener('error', (event) => {
    const msg = event?.message || '';
    if (
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Expected a JavaScript-or-Wasm module script') ||
      msg.includes('Strict MIME type checking is enforced')
    ) {
      handleStaleBundleError('ModuleLoader', 'last_error_chunk_reload');
    }
  });

  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
