import React, { useContext } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import authService from '../services/authService';
import { ShieldAlert, ArrowLeft, LogIn } from 'lucide-react';
import PageLoader from './Common/PageLoader';

const ProtectedRoute = ({ children, allowedRoles = [] }) => {
  const { user, isAuthenticated, loading } = useContext(AuthContext);
  const location = useLocation();

  if (loading) {
    return <PageLoader />;
  }

  // Inactivity check on protected route access
  const storedLastActive = parseInt(localStorage.getItem('last_active_time') ||'0', 10);
  const configuredMinutes = parseInt(localStorage.getItem('sys_inactivity_minutes') ||'15', 10);
  const INACTIVITY_TIMEOUT_MS = (configuredMinutes > 0 ? configuredMinutes : 15) * 60 * 1000;
  if (storedLastActive && (Date.now() - storedLastActive > INACTIVITY_TIMEOUT_MS)) {
    authService.clearAuth();
    return <Navigate to="/login?reason=idle_timeout" replace />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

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
              Role Aktif: {user?.role ||'Tidak terdeteksi'}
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
              onClick={() => window.location.href ='/login'}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#1E1E24] border border-white/[0.1] hover:bg-white/10 text-[#A1A1AA] hover:text-white font-semibold py-2.5 px-4 rounded-full text-xs transition cursor-pointer"
            >
              <LogIn className="w-4 h-4" /> Masuk dengan Akun Lain
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children;
};

export default ProtectedRoute;
