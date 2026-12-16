import React, { useContext, useState, useEffect, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { Menu, Bell, User, Settings, LogOut, Key, Search, ChevronDown, Check, ChevronRight, Clock, Sparkles, X, ShieldCheck, RefreshCw, AlertTriangle, Command, Loader2 } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import api from '../../services/api';
import authService from '../../services/authService';
import { isIdleExpired, isSessionTerminating } from '../../services/tokenStore';
import { getClockStatus } from '../../utils/trueTime';
import { getPendingDlqCount } from '../../utils/deadLetterQueue';

const ChangePasswordModal = lazy(() => import('./ChangePasswordModal'));

const Header = ({ toggleSidebar }) => {
  const navigate = useNavigate();
  const { user, coordinator, isParticipant, logout } = useContext(AuthContext);
  const [showProfileDropdown, setShowProfileDropdown] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [activeFilter, setActiveFilter] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const [dlqCount, setDlqCount] = useState(0);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [clockStatus, setClockStatus] = useState({ isClockTampered: false, driftSeconds: 0 });

  const [unreadCount, setUnreadCount] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState([]);

  const isAdmin = user?.role_id === 3 || user?.role === 'Administrator' || (user?.role_name || '').toLowerCase().includes('admin');

  const loadNotificationsData = async () => {
    if (!user || isAdmin) return;
    if (isSessionTerminating() || isIdleExpired() || !authService.isAuthenticated()) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    try {
      const countRes = await api.get('/notifications/unread-count', { skipCache: true });
      if (countRes.data?.success) {
        setUnreadCount(countRes.data.data?.count || 0);
      }

      const notifsRes = await api.get('/notifications', { skipCache: true });
      if (notifsRes.data?.success) {
        const list = Array.isArray(notifsRes.data.data) ? notifsRes.data.data : [];
        setRecentNotifs(list.slice(0, 4));
      }
    } catch (err) {
      // ignore
    }
  };

  useEffect(() => {
    // Monitor Dead Letter Queue & Online/Offline Status
    const updateDlq = () => setDlqCount(getPendingDlqCount());
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    updateDlq();
    window.addEventListener('dlq-change', updateDlq);
    window.addEventListener('dlq-recovered', updateDlq);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Monitor NTP Clock Status
    const clockInterval = setInterval(() => {
      setClockStatus(getClockStatus());
    }, 15000);

    return () => {
      window.removeEventListener('dlq-change', updateDlq);
      window.removeEventListener('dlq-recovered', updateDlq);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(clockInterval);
    };
  }, []);

  useEffect(() => {
    if (isAdmin) return;
    loadNotificationsData();
    const interval = setInterval(loadNotificationsData, 30000);
    const handleBroadcastSent = () => loadNotificationsData();
    window.addEventListener('broadcast-sent', handleBroadcastSent);
    window.addEventListener('notifications-updated', handleBroadcastSent);

    return () => {
      clearInterval(interval);
      window.removeEventListener('broadcast-sent', handleBroadcastSent);
      window.removeEventListener('notifications-updated', handleBroadcastSent);
    };
  }, [user, isAdmin]);

  const getHeaderTitle = () => {
    if (isParticipant) return 'Portal Peserta';
    if (user?.role_id === 2 || user?.role === 'Koordinator') return 'Portal Koordinator';
    if (user?.role_id === 3 || user?.role === 'Administrator') return 'Portal Administrator';
    return 'Portal BPJSTK';
  };

  const handleNavigateToNotifications = () => {
    setShowNotifDropdown(false);
    if (isParticipant) {
      navigate('/participant/notifications');
    } else if (user?.role_id === 2 || user?.role === 'Koordinator') {
      navigate('/coordinator/reminders');
    } else if (user?.role_id === 3 || user?.role === 'Administrator') {
      navigate('/admin/broadcast');
    }
  };

  const handleItemClick = async (item) => {
    setShowNotifDropdown(false);
    if (item?.notification_id && !item.is_read) {
      try {
        await api.put(`/notifications/${item.notification_id}/read`);
        loadNotificationsData();
      } catch {
        // non-fatal
      }
    }
    if (item?.type === 'chat') {
      window.dispatchEvent(new CustomEvent('open-chat', { detail: { recipientId: item.sender_id || null } }));
    } else {
      handleNavigateToNotifications();
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      setShowProfileDropdown(false);
    }
  };

  const handleChangePassword = () => {
    setShowChangePasswordModal(true);
    setShowProfileDropdown(false);
  };

  const handleHeaderSearch = (e) => {
    if (e) e.preventDefault();
    const roleId = user?.role_id;
    const isCoord = roleId === 2 || (user?.role || '').toLowerCase().includes('koordinator');
    const q = searchQuery.trim() ? `?q=${encodeURIComponent(searchQuery.trim())}` : '';
    if (isAdmin) {
      if (activeFilter === 'Batch') navigate(`/admin/batches${q}`);
      else if (activeFilter === 'Status') navigate(`/admin/monitoring${q}`);
      else navigate(`/admin/users${q}`);
    } else if (isCoord) {
      if (activeFilter === 'Status') navigate(`/coordinator/mentee-attendance${q}`);
      else if (activeFilter === 'Batch') navigate(`/coordinator/grading${q}`);
      else navigate(`/coordinator/participants${q}`);
    } else {
      if (activeFilter === 'Status') navigate(`/participant/attendance${q}`);
      else if (activeFilter === 'Batch') navigate(`/participant/scores${q}`);
      else navigate(`/participant/acquisition-result${q}`);
    }
  };

  return (
    <>
      <header className="bg-[#09090B]/90 backdrop-blur-md border-b border-white/[0.08] sticky top-0 z-30 px-3 sm:px-6 py-3">
        <div className="max-w-[1440px] mx-auto w-full flex items-center justify-between gap-2 sm:gap-4">
          {/* Mobile Hamburger & Brand */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={toggleSidebar}
              className="lg:hidden p-2 rounded-xl bg-[#121216] border border-white/[0.08] text-white hover:bg-[#1E1E24] transition-colors shrink-0 touch-target cursor-pointer"
              aria-label="Toggle menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden font-semibold text-base tracking-tight text-white flex items-center gap-1.5 truncate">
              <span>intelly</span>
              <span className="hidden min-[350px]:inline-block text-[10px] text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/30 px-1.5 py-0.5 rounded-full shrink-0">BPJSTK</span>
            </div>
          </div>

          {/* Floating Obsidian Pill Search Bar */}
          <form onSubmit={handleHeaderSearch} className="flex-1 min-w-0 max-w-xl hidden md:flex items-center bg-[#121216] rounded-full px-1.5 py-1.5 border border-white/[0.08] focus-within:border-[#10B981]/45 transition-colors">
            <button
              type="submit"
              aria-label="Cari di portal"
              className="w-8 h-8 rounded-full bg-[#008F4C] text-white flex items-center justify-center shrink-0 ml-0.5 hover:bg-[#10B981] hover:text-[#09090B] transition-colors cursor-pointer "
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            
            <input 
              type="text" 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari data peserta, riwayat absensi, penilaian..." 
              className="!bg-transparent !border-none !shadow-none outline-none text-xs text-white placeholder-[#63636E] px-3 flex-1 min-w-0 font-normal"
            />

            <div className="hidden lg:flex items-center gap-1 text-[11px] shrink-0 pr-1">
              <span className="text-[#63636E] font-medium text-[10px] uppercase tracking-wider ml-1">In:</span>
              {['Peserta', 'Batch', 'Status'].map((tab) => {
                const isAct = activeFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setActiveFilter(tab);
                      if (tab === 'Peserta') navigate(isAdmin ? '/admin/users' : (user?.role_id === 2 ? '/coordinator/participants' : '/participant/progress'));
                      else if (tab === 'Batch') navigate(isAdmin ? '/admin/batches' : (user?.role_id === 2 ? '/coordinator/grading' : '/participant/scores'));
                      else navigate(isAdmin ? '/admin/monitoring' : (user?.role_id === 2 ? '/coordinator/mentee-attendance' : '/participant/attendance'));
                    }}
                    className={`px-3 py-1 rounded-full font-semibold transition-all text-[11px] cursor-pointer ${
                      isAct
                        ? 'bg-white text-[#09090B]'
                        : 'text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </form>

          {/* Right Section: Utility Cluster */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Connection & Offline Queue (IndexedDB) Status Indicator */}
            <div
              className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border tabular-nums ${
                !isOnline || dlqCount > 0
                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#F59E0B]'
                  : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA]'
              }`}
              title={
                !isOnline
                  ? 'Mode Offline Aktif: Transaksi tersimpan di antrean IndexedDB'
                  : dlqCount > 0
                    ? `${dlqCount} transaksi tertunda sedang disinkronisasi`
                    : 'Tersinkronisasi dengan Neon Cloud DB & TrueTime NTP'
              }
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  !isOnline || dlqCount > 0
                    ? 'bg-[#F59E0B] animate-pulse shadow-[0_0_8px_rgba(245,158,11,0.7)]'
                    : 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.7)]'
                }`}
              />
              <span className="hidden xl:inline">
                {!isOnline ? 'Offline (IndexedDB)' : dlqCount > 0 ? `Pending (${dlqCount})` : 'Synced'}
              </span>
            </div>

            {/* TrueTime Clock Drift Warning */}
            {clockStatus.isClockTampered && (
              <div 
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-[#E85432]/15 border border-[#E85432]/40 text-[#E85432] text-[11px] font-semibold tabular-nums"
                title={`Jam perangkat berselisih ${clockStatus.driftSeconds} detik dari Server BPJS.`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Drift {clockStatus.driftSeconds}s</span>
              </div>
            )}

            {/* Utility Pill Container */}
            <div className="flex items-center bg-[#121216] border border-white/[0.08] text-white rounded-full p-1 shrink-0">
              {/* Mobile Search Toggle (< md) */}
              <button
                type="button"
                onClick={() => setShowMobileSearch((v) => !v)}
                className="md:hidden p-1.5 rounded-full hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white transition-colors cursor-pointer touch-target"
                title="Cari di portal"
                aria-label="Cari di portal"
              >
                <Search className="w-4 h-4" />
              </button>

              <div className="md:hidden w-[1px] h-4 bg-white/[0.08] mx-0.5"></div>

              {/* Quick Command Palette Trigger (Ctrl+K) */}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
                className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-full hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-[#A78BFA] transition-colors cursor-pointer touch-target"
                title="Navigasi & Aksi Cepat (Ctrl+K)"
                aria-label="Navigasi Cepat (Ctrl+K)"
              >
                <Command className="w-3.5 h-3.5 text-[#A78BFA]" />
                <span className="hidden lg:inline text-[10px] font-semibold tracking-wider">K</span>
              </button>

              <div className="hidden sm:block w-[1px] h-4 bg-white/[0.08] mx-0.5"></div>

              {/* Whistleblowing & Counseling Button */}
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('open-whistleblowing'))}
                className="p-1.5 rounded-full hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-[#10B981] transition-colors relative cursor-pointer touch-target"
                title="Pusat Konseling & Pengaduan Rahasia (Anonim)"
                aria-label="Pengaduan Anonim"
              >
                <ShieldCheck className="w-4 h-4 text-[#10B981]" />
              </button>

              <div className="w-[1px] h-4 bg-white/[0.08] mx-0.5"></div>

              {/* Notification Bell Dropdown Trigger (Hidden for Admin) */}
              {!isAdmin && (
                <>
                  <div className="relative">
                    <button 
                      type="button"
                      onClick={() => {
                        setShowNotifDropdown(!showNotifDropdown);
                        setShowProfileDropdown(false);
                      }}
                      className="p-1.5 rounded-full hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white transition-colors relative touch-target cursor-pointer"
                      title="Notifikasi Masuk"
                      aria-label="Notifikasi"
                    >
                      <Bell className="w-4 h-4" />
                      {unreadCount > 0 ? (
                        <span className="absolute -top-1 -right-1 bg-[#8B5CF6] text-white font-bold text-[9px] px-1.5 py-0.5 rounded-full border border-[#09090B] leading-tight min-w-[16px] text-center shadow-[0_0_10px_rgba(139,92,246,0.7)] tabular-nums">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      ) : (
                        <span className="absolute top-1 right-1 w-2 h-2 bg-[#10B981] rounded-full ring-2 ring-[#121216]"></span>
                      )}
                    </button>

                    {/* Notifications Dropdown Panel */}
                    {showNotifDropdown && (
                      <>
                        <div 
                          className="fixed inset-0 z-40 bg-[#09090B]/60 backdrop-blur-[2px]"
                          onClick={() => setShowNotifDropdown(false)}
                        />

                        <div className="fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-3 sm:w-96 bg-[#121216] text-white rounded-[20px] shadow-2xl border border-white/[0.1] p-3.5 z-50 animate-in fade-in zoom-in-95 duration-150 max-h-[85vh] sm:max-h-[32rem] flex flex-col">
                          <div className="flex items-center justify-between pb-2.5 px-1 border-b border-white/[0.08]">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-lg bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[#A78BFA] flex items-center justify-center">
                                <Bell className="w-3.5 h-3.5" />
                              </div>
                              <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
                                Notifikasi Masuk
                              </h4>
                              {unreadCount > 0 && (
                                <span className="bg-[#8B5CF6]/20 text-[#A78BFA] border border-[#8B5CF6]/40 text-[10px] font-semibold px-2 py-0.5 rounded-full tabular-nums">
                                  {unreadCount} Baru
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowNotifDropdown(false)}
                              className="w-7 h-7 rounded-lg bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition cursor-pointer"
                              aria-label="Tutup notifikasi"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="divide-y divide-white/[0.06] max-h-[55vh] sm:max-h-72 overflow-y-auto my-2 pr-1 space-y-1">
                            {recentNotifs.length === 0 ? (
                              <div className="py-8 text-center text-xs font-medium text-[#63636E]">
                                Tidak ada notifikasi saat ini
                              </div>
                            ) : (
                              recentNotifs.map((item) => (
                                <div 
                                  key={item.notification_id}
                                  onClick={() => handleItemClick(item)}
                                  className={`p-3 rounded-xl transition hover:bg-[#1E1E24] cursor-pointer space-y-1 border ${
                                    !item.is_read ? 'bg-[#8B5CF6]/10 border-[#8B5CF6]/30' : 'bg-transparent border-transparent'
                                  }`}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-xs text-white line-clamp-1">
                                      {item.title}
                                    </span>
                                    {!item.is_read && (
                                      <span className="w-2 h-2 rounded-full bg-[#A78BFA] shrink-0"></span>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-[#A1A1AA] line-clamp-2 leading-relaxed">
                                    {item.message}
                                  </p>
                                  <div className="flex items-center gap-1.5 text-[10px] text-[#63636E] pt-0.5 tabular-nums">
                                    <Clock className="w-3 h-3" />
                                    <span>
                                      {new Date(item.created_at).toLocaleDateString('id-ID', {
                                        day: 'numeric',
                                        month: 'short',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                        timeZone: 'Asia/Jakarta'
                                      })} WIB
                                    </span>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>

                          <div className="pt-2 border-t border-white/[0.08]">
                            <button
                              type="button"
                              onClick={handleNavigateToNotifications}
                              className="w-full py-2.5 bg-[#18181D] hover:bg-[#008F4C] border border-white/[0.08] rounded-xl text-center font-semibold text-xs text-white transition flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <span>Buka Halaman Notifikasi</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="w-[1px] h-4 bg-white/[0.08] mx-1"></div>
                </>
              )}

              {/* User Dropdown Trigger */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileDropdown(!showProfileDropdown);
                    setShowNotifDropdown(false);
                  }}
                  className="flex items-center gap-2 pl-1 pr-2 py-0.5 rounded-full hover:bg-[#1E1E24] transition-colors cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#008F4C] to-[#10B981] text-white flex items-center justify-center font-bold text-xs shadow-inner shrink-0">
                    {user?.full_name?.charAt(0) || 'U'}
                  </div>
                  <span className="text-xs font-medium max-w-[100px] truncate hidden sm:inline text-white">
                    {user?.full_name?.split(' ')[0] || 'User'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                </button>

                {/* Profile Dropdown */}
                {showProfileDropdown && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => { if (!loggingOut) setShowProfileDropdown(false); }}
                    />
                    <div className="absolute right-0 mt-3 w-56 max-w-[calc(100vw-1.5rem)] bg-[#121216] rounded-[18px] shadow-2xl border border-white/[0.1] p-2 z-50 animate-in fade-in zoom-in-95 duration-150">
                      <div className="px-3 py-2.5 border-b border-white/[0.08]">
                        <p className="text-xs font-semibold text-white truncate">{user?.full_name}</p>
                        <p className="text-[11px] text-[#A1A1AA] font-medium truncate tabular-nums">{user?.role} • {user?.unique_id}</p>
                      </div>

                      <div className="py-1">
                        <button
                          type="button"
                          onClick={handleChangePassword}
                          className="flex items-center w-full px-3 py-2 text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] rounded-xl transition-colors cursor-pointer"
                        >
                          <Key className="w-3.5 h-3.5 mr-2.5 text-[#A78BFA] shrink-0" />
                          Ganti Password
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setShowProfileDropdown(false);
                            window.dispatchEvent(new CustomEvent('open-whistleblowing'));
                          }}
                          className="flex items-center w-full px-3 py-2 text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] rounded-xl transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 mr-2.5 text-[#10B981] shrink-0" />
                          Konseling &amp; Pengaduan
                        </button>
                      </div>

                      <div className="border-t border-white/[0.08] pt-1">
                        <button
                          type="button"
                          disabled={loggingOut}
                          onClick={handleLogout}
                          className={`flex items-center w-full px-3 py-2 text-xs font-semibold rounded-xl transition-all ${
                            loggingOut
                              ? 'text-[#FCA5A5] bg-[#E85432]/15 cursor-wait'
                              : 'text-[#E85432] hover:bg-[#E85432]/10 cursor-pointer'
                          }`}
                        >
                          {loggingOut ? (
                            <Loader2 className="w-3.5 h-3.5 mr-2.5 animate-spin shrink-0" />
                          ) : (
                            <LogOut className="w-3.5 h-3.5 mr-2.5 shrink-0" />
                          )}
                          <span>{loggingOut ? 'Sedang keluar...' : 'Keluar'}</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Expandable Search Panel (< md) */}
        {showMobileSearch && (
          <form
            onSubmit={(e) => {
              handleHeaderSearch(e);
              setShowMobileSearch(false);
            }}
            className="md:hidden mt-2.5 max-w-[1440px] mx-auto w-full flex items-center bg-[#121216] rounded-full px-2 py-1 border border-white/[0.08] gap-1.5 animate-in fade-in duration-150"
          >
            <button
              type="submit"
              aria-label="Jalankan pencarian"
              className="w-8 h-8 rounded-full bg-[#008F4C] text-white flex items-center justify-center shrink-0 cursor-pointer "
            >
              <Search className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari peserta, absensi, penilaian..."
              className="!bg-transparent !border-none !shadow-none outline-none text-sm sm:text-xs text-white placeholder-[#63636E] px-2 flex-1 min-w-0 font-normal"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowMobileSearch(false)}
              aria-label="Tutup pencarian"
              className="w-8 h-8 rounded-full bg-[#1E1E24] text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 cursor-pointer touch-target"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}
      </header>

      {/* Change Password Modal (Lazy Loaded on Demand) */}
      {showChangePasswordModal && (
        <Suspense fallback={null}>
          <ChangePasswordModal 
            isOpen={showChangePasswordModal} 
            onClose={() => setShowChangePasswordModal(false)} 
          />
        </Suspense>
      )}
    </>
  );
};

export default Header;