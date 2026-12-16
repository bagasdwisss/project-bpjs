import React, { useContext, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  Home, Calendar, FileText, ClipboardList, TrendingUp, 
  FolderOpen, Bell, Users, Award, 
  BarChart3, Download, Clock,
  Database, Radio, LogOut, X, ChevronRight, Sparkles, MessageSquare,
  MapPin, Target, Calculator, ShieldCheck, Compass, Building2, Loader2
} from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import { prefetchRoute } from '../../utils/routePrefetch';
import logo from '../../assets/27102023_091008_dorong_universal.png';

const Sidebar = ({ isOpen, toggleSidebar }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useContext(AuthContext);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && window.innerWidth < 1024) {
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, toggleSidebar]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const role = user?.role || '';
  const roleLower = role.toLowerCase();

  // Menu categorization into General & Tools
  const getCategorizedMenu = () => {
    if (roleLower.includes('admin') || roleLower.includes('administrator')) {
      return {
        general: [
          { path: '/admin/dashboard', icon: Home, label: 'Dashboard' },
          { path: '/admin/users', icon: Users, label: 'Kelola User' },
          { path: '/admin/batches', icon: Calendar, label: 'Kelola Batch' },
          { path: '/admin/work-schedule', icon: Clock, label: 'Jadwal & Hari Libur' },
          { path: '/admin/office-location', icon: MapPin, label: 'Lokasi Kantor' },
          { path: '/admin/grading-settings', icon: Target, label: 'Bobot & Sertifikat' },
          { path: '/admin/bpu-calculator', icon: Calculator, label: 'Kalkulator BPU' },
          { path: '/admin/reports', icon: FileText, label: 'Laporan' },
          { path: '/admin/monitoring', icon: BarChart3, label: 'Monitoring' },
        ],
        tools: [
          { path: '/admin/brochures', icon: FileText, label: 'Katalog Brosur BPU' },
          { path: '/admin/import-export', icon: Download, label: 'Import / Export' },
          { path: '/admin/backup', icon: Database, label: 'Backup Data' },
          { path: '/admin/broadcast', icon: Radio, label: 'Broadcast Pesan' },
        ]
      };
    } else if (roleLower.includes('koordinator') || roleLower.includes('coordinator')) {
      return {
        general: [
          { path: '/coordinator/dashboard', icon: Home, label: 'Dashboard' },
          { path: '/coordinator/participants', icon: Users, label: 'Data Peserta' },
          { path: '/coordinator/bpu-acquisitions', icon: Database, label: 'Akuisisi BPU' },
          { path: '/coordinator/pu-assignments', icon: Building2, label: 'Penugasan PU' },
          { path: '/coordinator/grading', icon: Award, label: 'Penilaian Peserta' },
          { path: '/coordinator/certificates', icon: FileText, label: 'Sertifikat Magang' },
          { path: '/coordinator/analysis', icon: BarChart3, label: 'Analisis Metrik' },
        ],
        tools: [
          { path: '/coordinator/mentee-attendance', icon: ClipboardList, label: 'Absensi Anak Didik' },
          { path: '/coordinator/calendar', icon: Calendar, label: 'Agenda & Jadwal' },
          { path: '/coordinator/brochures', icon: FileText, label: 'Katalog Brosur BPU' },
          { path: '/coordinator/forum', icon: MessageSquare, label: 'Forum Diskusi' },
          { path: '/coordinator/reminders', icon: Bell, label: 'Pengingat' },
          { isChat: true, icon: MessageSquare, label: 'Chat Bimbingan' },
        ]
      };
    } else {
      // Peserta (ALL placements Kantor & Lapangan attend daily)
      const generalItems = [
        { path: '/participant/dashboard', icon: Home, label: 'Dashboard' },
        { path: '/participant/id-card', icon: ShieldCheck, label: 'ID Card Digital' },
        { path: '/participant/attendance', icon: ClipboardList, label: 'Absensi Harian' },
        { path: '/participant/scores', icon: Award, label: 'Nilai & Sertifikat' },
        { path: '/participant/calendar', icon: Calendar, label: 'Jadwal & Kalender' },
        { path: '/participant/progress', icon: TrendingUp, label: 'Progress Saya' },
        { path: '/participant/acquisition-result', icon: Database, label: 'Akuisisi BPU' },
        { path: '/participant/pu-assignments', icon: Building2, label: 'Penugasan PU' },
      ];

      return {
        general: generalItems,
        tools: [
          { path: '/participant/brochures', icon: FileText, label: 'Katalog Brosur BPU' },
          { path: '/participant/documents', icon: FolderOpen, label: 'Basis Dokumen' },
          { path: '/participant/forum', icon: MessageSquare, label: 'Forum Diskusi' },
          { path: '/participant/notifications', icon: Bell, label: 'Notifikasi' },
          { isChat: true, icon: MessageSquare, label: 'Chat Bimbingan' },
        ]
      };
    }
  };

  const { general, tools } = getCategorizedMenu();

  const supportsNativeSiblingIdx =
    typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-delay', 'calc(sibling-index() * 0.1s)');

  const renderNavList = (items) => (
    <ul className="space-y-1 nav-stagger">
      {items.map((item, idx) => {
        const Icon = item.icon;
        const fallbackDelayStyle = supportsNativeSiblingIdx ? undefined : { '--sibling-index': idx + 1 };
        if (item.isChat) {
          return (
            <li key="chat-bimbingan" style={fallbackDelayStyle}>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent('open-chat'));
                  if (window.innerWidth < 1024) toggleSidebar();
                }}
                className="w-full group flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-tight transition-all duration-200 text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-white cursor-pointer"
              >
                <div className="flex items-center space-x-3">
                  <Icon className="w-4 h-4 text-[#A78BFA] group-hover:scale-110 transition-transform duration-200" />
                  <span className="transition-transform duration-200 group-hover:translate-x-0.5">{item.label}</span>
                </div>
                <span className="w-2 h-2 rounded-full bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.7)] animate-pulse"></span>
              </button>
            </li>
          );
        }

        const isActive = location.pathname === item.path || 
          (item.path === '/coordinator/mentee-attendance' && location.pathname === '/coordinator/attendance');

        return (
          <li key={item.path} style={fallbackDelayStyle}>
            <Link
              to={item.path}
              onMouseEnter={() => prefetchRoute(item.path)}
              onFocus={() => prefetchRoute(item.path)}
              onTouchStart={() => prefetchRoute(item.path)}
              onClick={() => {
                if (window.innerWidth < 1024) toggleSidebar();
              }}
              className={`
                group flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold tracking-tight transition-all duration-200 ${isActive 
                  ? 'bg-[#008F4C] text-white shadow-[0_0_18px_rgba(16,185,129,0.28)]' 
                  : 'text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-white'
                }
              `}
            >
              <div className="flex items-center space-x-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${isActive ? 'text-white' : 'text-[#63636E] group-hover:text-[#10B981]'}`} />
                <span className="truncate transition-transform duration-200 group-hover:translate-x-0.5">{item.label}</span>
              </div>
              {isActive && (
                <div className="w-1.5 h-1.5 rounded-full bg-[#9AE636] shadow-[0_0_8px_rgba(154,230,54,0.8)] shrink-0"></div>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-[#09090B]/80 backdrop-blur-sm z-40 lg:hidden overscroll-contain"
          onClick={toggleSidebar}
        />
      )}

      {/* Neo-Dark Obsidian Sidebar */}
      <aside className={`
        fixed top-0 left-0 h-full supports-[height:100dvh]:h-dvh lg:h-full bg-[#121216] text-white w-64 max-w-[85vw] shrink-0 z-50 flex flex-col justify-between
        transition-transform duration-300 ease-in-out border-r border-white/[0.08]
        ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        lg:static lg:z-auto
      `}>
        {/* Top Header, User, & Navigation */}
        <div className="flex flex-col flex-1 min-h-0">
          <div className="px-5 pt-5 pb-4 flex items-center justify-between border-b border-white/[0.08] shrink-0">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-[#008F4C] via-[#10B981] to-[#8B5CF6] p-0.5 flex items-center justify-center shadow-[0_0_16px_rgba(16,185,129,0.28)]">
                <div className="w-full h-full bg-[#09090B] rounded-[10px] flex items-center justify-center overflow-hidden">
                  <img src={logo} alt="Logo" width="20" height="20" loading="lazy" decoding="async" style={{ width: '20px', height: '20px', objectFit: 'contain' }} className="w-5 h-5 object-contain" />
                </div>
              </div>
              <div className="flex items-baseline space-x-1.5">
                <span className="font-semibold text-lg tracking-tight text-white font-sans">intelly</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/25 px-1.5 py-0.5 rounded-full">BPJSTK</span>
              </div>
            </div>

            <button 
              type="button"
              onClick={toggleSidebar}
              aria-label="Tutup menu navigasi"
              className="lg:hidden text-[#A1A1AA] hover:text-white p-1.5 rounded-lg cursor-pointer touch-target"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* User Mini Card in Obsidian Nested Surface */}
          <div className="px-4 py-3.5 border-b border-white/[0.08] shrink-0">
            <div className="flex items-center space-x-3 p-2.5 rounded-xl bg-[#18181D] border border-white/[0.06]">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#008F4C] to-[#10B981] text-white flex items-center justify-center font-bold text-sm shadow-[0_0_12px_rgba(16,185,129,0.3)] shrink-0">
                {user?.full_name?.charAt(0) || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  {user?.full_name || 'Pengguna'}
                </p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="inline-block text-[10px] font-semibold bg-[#8B5CF6]/15 text-[#A78BFA] px-2 py-0.5 rounded-full border border-[#8B5CF6]/30">
                    {user?.role || 'Peserta'}
                  </span>
                  {user?.unique_id && (
                    <span className="text-[10px] text-[#63636E] font-mono tabular-nums truncate">
                      {user.unique_id}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Navigation Menu (General & Tools) with Full Height Scroll */}
          <nav className="px-3 py-4 space-y-5 flex-1 overflow-y-auto overscroll-contain">
            <div>
              <p className="px-3 mb-2 text-[10px] font-semibold text-[#63636E] uppercase tracking-wider">
                General
              </p>
              {renderNavList(general)}
            </div>

            <div>
              <p className="px-3 mb-2 text-[10px] font-semibold text-[#63636E] uppercase tracking-wider">
                Tools
              </p>
              {renderNavList(tools)}
            </div>
          </nav>
        </div>

        {/* Footer Sidebar (Logout Button) */}
        <div className="p-3.5 border-t border-white/[0.08]">
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleLogout}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all duration-200 ${
              loggingOut
                ? 'text-[#FCA5A5] bg-[#E85432]/15 border-[#E85432]/35 cursor-wait opacity-90'
                : 'text-[#A1A1AA] hover:text-[#E85432] hover:bg-[#E85432]/10 border-transparent hover:border-[#E85432]/25 cursor-pointer'
            }`}
          >
            <div className="flex items-center space-x-2.5">
              {loggingOut ? (
                <Loader2 className="w-4 h-4 text-[#E85432] animate-spin shrink-0" />
              ) : (
                <LogOut className="w-4 h-4 shrink-0" />
              )}
              <span>{loggingOut ? 'Sedang keluar...' : 'Keluar (Log out)'}</span>
            </div>
            {!loggingOut && <ChevronRight className="w-3.5 h-3.5 opacity-50" />}
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;