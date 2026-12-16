import React, { useContext, Suspense } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import authService from '../services/authService';
import {
  isIdleExpired,
  isSessionTerminating,
  terminateSessionAndRedirect
} from '../services/tokenStore';
import { ShieldAlert, ArrowLeft, LogIn } from 'lucide-react';
import PageLoader from './Common/PageLoader';
import { PersistentShellContext } from './Layout/Layout';

/**
 * Authentication-First, Rendering-Second Route Guard:
 * 1. Verifies session validity, inactivity deadline, and JWT expiry BEFORE mounting children.
 * 2. Owns the React.Suspense boundary for protected lazy chunks so dashboard JS chunks and
 *    PageShellSkeleton are NEVER triggered until authentication & authorization succeed.
 */
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { user, isAuthenticated, loading } = useContext(AuthContext);
  const insidePersistentShell = useContext(PersistentShellContext);
  const location = useLocation();

  // 1. Immediate synchronous check: redirect already in progress or idle expired
  if (isSessionTerminating()) {
    return <PageLoader variant="auth" />;
  }

  if (isIdleExpired()) {
    terminateSessionAndRedirect('idle_timeout', { notifyBackend: true });
    return <PageLoader variant="auth" />;
  }

  // 2. Auth bootstrap/refresh still running -> minimal auth gate (ZERO dashboard skeleton)
  if (loading) {
    return <PageLoader variant="auth" />;
  }

  // 3. No valid authenticated session -> instant redirect without mounting dashboard children
  if (!isAuthenticated || !user || !authService.hasValidAccessToken(0)) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // 4. Role authorization check
  if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
    return (
      <div className="min-h-screen bg-[#09090B] text-white flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-[#121216] rounded-[20px] border border-white/[0.1] shadow-2xl p-8 text-center animate-in fade-in zoom-in-95 duration-200">
          <div className="w-14 h-14 bg-[#E85432]/15 border border-[#E85432]/40 rounded-2xl flex items-center justify-center mx-auto mb-4 text-[#E85432]">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-semibold text-white mb-2">403 — Akses Ditolak</h2>
          <p className="text-xs sm:text-sm text-[#A1A1AA] mb-6">
            Anda tidak memiliki izin hak akses untuk membuka halaman ini.
            <br />
            <span className="inline-block mt-2.5 px-3 py-1 bg-[#18181D] border border-white/[0.08] rounded-full text-xs font-medium text-white">
              Role Aktif: {user?.role || 'Tidak terdeteksi'}
            </span>
          </p>
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => window.history.back()}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white font-semibold py-2.5 px-4 rounded-full text-xs transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Kembali ke Halaman Sebelumnya
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.replace('/login');
              }}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#1E1E24] border border-white/[0.1] hover:bg-white/10 text-[#A1A1AA] hover:text-white font-semibold py-2.5 px-4 rounded-full text-xs transition cursor-pointer"
            >
              <LogIn className="w-4 h-4" /> Masuk dengan Akun Lain
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 5. Auth & Role 100% verified -> ONLY NOW mount lazy route chunk & Suspense
  // When inside PersistentAppShell, render route-matched 1:1 content skeleton so Sidebar & Header stay stationary!
  return (
    <Suspense fallback={<PageLoader variant={insidePersistentShell ? 'content' : 'app'} path={location.pathname} />}>
      {children}
    </Suspense>
  );
};

export default ProtectedRoute;
