// src/components/Participant/Notifications.jsx

import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import { notificationService } from '../../services/notificationService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ListSkeleton } from '../Common/Skeleton';
import { 
  Bell, 
  Trash2, 
  CheckCheck, 
  RefreshCw, 
  Clock, 
  Calendar, 
  AlertCircle,
  Inbox,
  Loader2
} from 'lucide-react';

const Notifications = () => {
  const { user } = useAuth();
  const { toast, confirm } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [deletingId, setDeletingId] = useState(null);
  const [clearingRead, setClearingRead] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);

  useEffect(() => {
    loadNotifications();
    loadUnreadCount();
  }, []);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const response = await notificationService.getAll();
      if (response.data?.success) {
        setNotifications(response.data.data?.data || response.data.data || []);
      }
    } catch (error) {
      console.error('Error loading notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadUnreadCount = async () => {
    try {
      const response = await notificationService.getUnreadCount();
      if (response.data?.success) {
        setUnreadCount(response.data.data.unread_count || response.data.data.count || 0);
      }
    } catch (error) {
      console.error('Error loading unread count:', error);
    }
  };

  const handleMarkAsRead = async (id) => {
    try {
      const response = await notificationService.markAsRead(id);
      if (response.data?.success) {
        setNotifications(prev => 
          prev.map(n => n.notification_id === id ? { ...n, is_read: true } : n)
        );
        loadUnreadCount();
        window.dispatchEvent(new Event('notifications-updated'));
      }
    } catch (error) {
      console.error('Error marking as read:', error);
    }
  };

  const handleMarkAllAsRead = async () => {
    if (markingAllRead) return;
    try {
      setMarkingAllRead(true);
      const response = await notificationService.markAllAsRead();
      if (response.data?.success) {
        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        setUnreadCount(0);
        window.dispatchEvent(new Event('notifications-updated'));
      }
    } catch (error) {
      console.error('Error marking all as read:', error);
    } finally {
      setMarkingAllRead(false);
    }
  };

  const handleDeleteNotification = async (id, e) => {
    e.stopPropagation();
    if (deletingId) return;
    const ok = await confirm({
      title: 'Hapus Notifikasi',
      message: 'Hapus notifikasi ini dari akun Anda?',
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      setDeletingId(id);
      const response = await notificationService.delete(id);
      if (response.data?.success) {
        setNotifications(prev => prev.filter(n => n.notification_id !== id));
        loadUnreadCount();
        window.dispatchEvent(new Event('notifications-updated'));
        toast.success('Notifikasi berhasil dihapus.');
      }
    } catch (error) {
      console.error('Error deleting notification:', error);
      toast.error('Gagal menghapus notifikasi: ' + (error.response?.data?.message || error.message));
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAllRead = async () => {
    if (clearingRead) return;
    const ok = await confirm({
      title: 'Bersihkan Notifikasi',
      message: 'Hapus seluruh notifikasi yang sudah Anda baca?',
      confirmText: 'Ya, Bersihkan',
      cancelText: 'Batal',
      type: 'warning'
    });
    if (!ok) return;
    try {
      setClearingRead(true);
      const response = await notificationService.clearAllRead();
      if (response.data?.success) {
        setNotifications(prev => prev.filter(n => !n.is_read));
        window.dispatchEvent(new Event('notifications-updated'));
        toast.success('Notifikasi yang terbaca berhasil dibersihkan.');
      }
    } catch (error) {
      console.error('Error clearing read notifications:', error);
      toast.error('Gagal membersihkan notifikasi: ' + (error.response?.data?.message || error.message));
    } finally {
      setClearingRead(false);
    }
  };

  const handleClearAll = async () => {
    if (clearingAll) return;
    const ok = await confirm({
      title: 'Hapus Semua Notifikasi',
      message: 'Apakah Anda yakin ingin menghapus SEMUA notifikasi di akun Anda? Tindakan ini tidak dapat dibatalkan.',
      confirmText: 'Ya, Hapus Semua',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      setClearingAll(true);
      const response = await notificationService.clearAll();
      if (response.data?.success) {
        setNotifications([]);
        setUnreadCount(0);
        window.dispatchEvent(new Event('notifications-updated'));
        toast.success('Seluruh notifikasi berhasil dibersihkan.');
      }
    } catch (error) {
      console.error('Error clearing all notifications:', error);
      toast.error('Gagal membersihkan semua notifikasi: ' + (error.response?.data?.message || error.message));
    } finally {
      setClearingAll(false);
    }
  };

  const getPriorityColor = (priority) => {
    const p = (priority || '').toLowerCase();
    const colors = {
      high: 'bg-[#E85432]/10 text-[#E85432] border border-[#E85432]/25',
      medium: 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30',
      low: 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30',
    };
    return colors[p] || 'bg-[#18181D] text-white border border-white/[0.08]';
  };

  const getTypeColor = (type) => {
    const t = (type || '').toLowerCase();
    const colors = {
      reminder: 'bg-[#8B5CF6]/15 text-[#A78BFA]',
      announcement: 'bg-[#E85432]/15 text-[#E85432]',
      alert: 'bg-[#F59E0B]/15 text-[#F59E0B]',
    };
    return colors[t] || 'bg-[#18181D] text-white';
  };

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const hasReadNotifications = notifications.some(n => n.is_read);

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Pemberitahuan</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Pusat Notifikasi &amp; Pengingat
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
              Informasi instruksi pembimbing, tenggat penugasan, dan pengumuman operasional BPJSTK
            </p>
          </div>

          {/* Action Button Group */}
          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAllRead}
                onClick={handleMarkAllAsRead}
                className="px-3.5 py-2 bg-[#008F4C] text-white rounded-2xl border border-white/[0.08] text-xs font-black hover:bg-[#10B981] active:translate-y-0.5 transition-all inline-flex items-center gap-1.5 cursor-pointer hover:text-[#09090B] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {markingAllRead ? (
                  <Loader2 className="w-3.5 h-3.5 text-current animate-spin shrink-0" />
                ) : (
                  <CheckCheck className="w-3.5 h-3.5 text-current shrink-0" />
                )}
                <span>{markingAllRead ? 'Memproses...' : `Tandai Semua Dibaca (${unreadCount})`}</span>
              </button>
            )}

            {hasReadNotifications && (
              <button
                type="button"
                disabled={clearingRead}
                onClick={handleClearAllRead}
                className="px-3.5 py-2 bg-[#121216] border border-white/[0.08] text-white rounded-2xl text-xs font-black hover:bg-[#E85432]/15 hover:text-[#E85432] active:translate-y-0.5 transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                title="Hapus notifikasi yang telah dibaca"
              >
                {clearingRead ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{clearingRead ? 'Membersihkan...' : 'Hapus Terbaca'}</span>
              </button>
            )}

            {notifications.length > 0 && (
              <button
                type="button"
                disabled={clearingAll}
                onClick={handleClearAll}
                className="px-3.5 py-2 bg-[#121216] border border-white/[0.08] text-[#E85432] rounded-2xl text-xs font-black hover:bg-[#E85432]/15 active:translate-y-0.5 transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                title="Hapus seluruh riwayat notifikasi"
              >
                {clearingAll ? (
                  <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{clearingAll ? 'Menghapus...' : 'Hapus Semua'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                if (loading) return;
                loadNotifications();
                loadUnreadCount();
              }}
              aria-label="Segarkan Notifikasi"
              className="p-2 bg-[#121216] border border-white/[0.08] text-white rounded-2xl hover:bg-[#1E1E24] active:translate-y-0.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Segarkan Notifikasi"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* 3 Bento Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-[20px] bg-[#E85432]/15 text-white p-5 relative overflow-hidden shadow-sm flex flex-col justify-between border border-white/[0.08] min-w-0">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">♥</div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">Pesan Baru</span>
            <div className="text-3xl font-black text-white my-1 tabular-nums">{unreadCount}</div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Belum Dibuka</span>
          </div>

          <div className="rounded-[20px] bg-[#F59E0B]/15 text-white p-5 relative overflow-hidden shadow-sm flex flex-col justify-between border border-white/[0.08] min-w-0">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">●</div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">Total Notifikasi</span>
            <div className="text-3xl font-black text-white my-1 tabular-nums">{notifications.length}</div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Tersimpan di Akun</span>
          </div>

          <div className="rounded-[20px] bg-[#8B5CF6]/15 text-white p-5 relative overflow-hidden shadow-sm flex flex-col justify-between border border-white/[0.08] min-w-0">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-7xl font-black">★</div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">Pengingat &amp; Prioritas</span>
            <div className="text-3xl font-black text-white my-1 tabular-nums">
              {notifications.filter(n => n.type === 'reminder' || n.priority === 'high' || n.priority === 'medium').length}
            </div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Perlu Diperhatikan</span>
          </div>
        </div>

        {/* Notifications List Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6] shrink-0"></span>
              <h2 className="text-sm sm:text-base font-bold text-white flex flex-wrap items-center gap-2">
                <span>Daftar Notifikasi Masuk</span>
                {unreadCount > 0 && (
                  <span className="bg-[#8B5CF6]/20 text-[#A78BFA] border border-[#8B5CF6]/35 px-2.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums">
                    {unreadCount} belum dibaca
                  </span>
                )}
              </h2>
            </div>
            <span className="text-xs font-semibold text-[#63636E] hidden sm:inline">
              Klik baris untuk menandai telah dibaca
            </span>
          </div>
          
          {loading ? (
            <div className="p-4">
              <ListSkeleton items={5} />
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-16 text-center space-y-3 px-4">
              <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto text-[#63636E]">
                <Inbox className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-white">Tidak ada notifikasi</h3>
              <p className="text-xs text-[#A1A1AA] max-w-sm mx-auto">
                Kotak masuk notifikasi Anda bersih. Semua pengumuman dan instruksi baru akan ditampilkan di sini.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {notifications.map((notification) => (
                <div 
                  key={notification.notification_id} 
                  className={`p-4 sm:p-6 hover:bg-[#1E1E24] transition-colors cursor-pointer group relative ${
                    !notification.is_read ? 'bg-[#E85432]/10 border-l-4 border-l-[#E85432]' : ''
                  }`}
                  onClick={() => !notification.is_read && handleMarkAsRead(notification.notification_id)}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex-1 min-w-0 space-y-1.5 sm:pr-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-white break-words">
                          {notification.title}
                        </h3>
                        {!notification.is_read && (
                          <span className="bg-[#E85432] text-white px-2 py-0.5 rounded-full text-[9px] font-bold shrink-0">
                            Baru
                          </span>
                        )}
                        <span className={`px-2 py-0.5 text-[9px] font-bold rounded-full shrink-0 ${getTypeColor(notification.type)}`}>
                          {(notification.type || 'Pemberitahuan').toUpperCase()}
                        </span>
                        <span className={`px-2 py-0.5 text-[9px] font-bold rounded-full shrink-0 ${getPriorityColor(notification.priority)}`}>
                          {(notification.priority || 'Normal').toUpperCase()}
                        </span>
                      </div>
                      
                      <p className="text-xs text-[#A1A1AA] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] font-medium">
                        {notification.message}
                      </p>
                      
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#63636E] pt-1 font-medium tabular-nums">
                        {notification.due_date && (
                          <span className="font-bold text-[#E85432] inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            Tenggat: {formatDate(notification.due_date)}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          {formatDate(notification.created_at)}
                        </span>
                      </div>
                    </div>

                    {/* Working Action Buttons (Delete Individual) */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-start pt-1 sm:pt-0">
                      <button
                        type="button"
                        disabled={deletingId === notification.notification_id}
                        onClick={(e) => handleDeleteNotification(notification.notification_id, e)}
                        className="w-9 h-9 rounded-xl bg-[#121216] hover:bg-[#E85432]/15 text-[#63636E] hover:text-[#E85432] border border-white/[0.08] hover:border-[#E85432]/40 flex items-center justify-center transition shadow-sm touch-target cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Hapus notifikasi ini"
                        aria-label="Hapus notifikasi"
                      >
                        {deletingId === notification.notification_id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default Notifications;