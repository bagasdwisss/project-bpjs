// src/components/Common/MaintenanceOverlay.jsx - Dynamic System Maintenance Screen
import React, { useState, useEffect } from 'react';
import { Wrench, RefreshCw, Clock, LogIn, ShieldCheck } from 'lucide-react';

const MaintenanceOverlay = () => {
  const [maintenanceData, setMaintenanceData] = useState(null);

  useEffect(() => {
    const handleMaintenance = (e) => {
      setMaintenanceData(e.detail || {
        message: 'Sistem Absensi & Nilai BPJSTK sedang dalam pemeliharaan berkala untuk peningkatan infrastruktur.',
        estimatedEnd: null
      });
    };

    window.addEventListener('maintenance-mode', handleMaintenance);
    return () => window.removeEventListener('maintenance-mode', handleMaintenance);
  }, []);

  const handleLoginUlang = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('last_active_time');
    window.location.href = '/login';
  };

  // If on login page, do not overlay so administrator can log in
  const isLoginPage = typeof window !== 'undefined' && window.location.pathname === '/login';
  if (!maintenanceData || isLoginPage) return null;

  return (
    <div className="fixed inset-0 z-[99999] bg-[#09090B] flex items-center justify-center p-3 sm:p-4">
      <div className="max-w-sm sm:max-w-md w-full bg-[#121216] text-white rounded-[24px] border border-white/[0.1] shadow-2xl p-6 sm:p-8 text-center space-y-5 animate-in zoom-in-95 duration-200">
        <div className="w-16 h-16 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 flex items-center justify-center mx-auto shadow-[0_0_24px_rgba(245,158,11,0.2)]">
          <Wrench className="w-8 h-8 text-[#F59E0B] animate-bounce" />
        </div>

        <div className="space-y-2">
          <span className="px-3 py-1 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] font-semibold text-xs uppercase tracking-wider border border-[#F59E0B]/35 inline-block">
            Pemeliharaan Sistem
          </span>
          <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
            Sedang Dalam Peningkatan Layanan
          </h2>
          <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
            {maintenanceData.message || 'Sistem Absensi & Nilai BPJSTK sedang dalam pemeliharaan berkala untuk peningkatan infrastruktur.'}
          </p>
        </div>

        {maintenanceData.estimatedEnd && (
          <div className="p-3 bg-[#18181D] rounded-xl border border-white/[0.08] flex items-center justify-center gap-2 text-xs font-medium text-white tabular-nums">
            <Clock className="w-4 h-4 text-[#F59E0B]" />
            <span>Estimasi Selesai: {new Date(maintenanceData.estimatedEnd).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB</span>
          </div>
        )}

        <div className="pt-2 space-y-2.5">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="w-full py-3 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] rounded-xl font-semibold text-xs text-white flex items-center justify-center gap-2 transition cursor-pointer keep-surface"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Muat Ulang Halaman</span>
          </button>

          <button
            type="button"
            onClick={handleLoginUlang}
            className="w-full py-2.5 bg-[#1E1E24] hover:bg-white/10 rounded-xl border border-white/[0.1] font-semibold text-xs text-[#A1A1AA] hover:text-white flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Login Ulang (Akses Khusus Administrator)</span>
          </button>
        </div>

        <div className="pt-1 flex items-center justify-center gap-1.5 text-[11px] text-[#63636E]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
          <span>Akun Administrator tetap dapat masuk melalui whitelist bypass.</span>
        </div>
      </div>
    </div>
  );
};

export default MaintenanceOverlay;
