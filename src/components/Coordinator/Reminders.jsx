// src/components/Coordinator/Reminders.jsx

import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import { notificationService } from '../../services/notificationService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { 
  Bell, 
  Plus, 
  Trash2, 
  Clock, 
  Users, 
  Calendar as CalendarIcon, 
  Send, 
  AlertCircle,
  Megaphone,
  CheckCircle2,
  RefreshCw,
  X
} from 'lucide-react';
import NeoDatePicker from '../Common/NeoDatePicker';
import NeoSelect from '../Common/NeoSelect';
import { ListSkeleton } from '../Common/Skeleton';

const Reminders = () => {
  const { user } = useAuth();
  const { toast, confirm } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  
  const [newNotification, setNewNotification] = useState({
    title: '',
    message: '',
    type: 'reminder',
    priority: 'medium',
    due_date: '',
    recipients: ['all']
  });

  useEffect(() => {
    loadNotifications();
  }, []);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const response = await notificationService.getCoordinatorNotifications();
      if (response.data.success) {
        setNotifications(response.data.data.data || response.data.data || []);
      }
    } catch (error) {
      console.error('Error loading notifications:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateNotification = async (e) => {
    e.preventDefault();
    try {
      let response;
      if (newNotification.recipients[0] === 'participants') {
        response = await notificationService.broadcastToParticipants(newNotification);
      } else {
        response = await notificationService.create(newNotification);
      }
      
      if (response.data.success) {
        setNewNotification({
          title: '',
          message: '',
          type: 'reminder',
          priority: 'medium',
          due_date: '',
          recipients: ['all']
        });
        setShowCreateForm(false);
        loadNotifications();
        toast.success(response.data.message || 'Notifikasi berhasil dikirim');
      }
    } catch (error) {
      console.error('Error creating notification:', error);
      toast.error('Gagal membuat notifikasi: ' + (error.response?.data?.message || error.message));
    }
  };

  const handleDelete = async (id) => {
    const ok = await confirm({
      title: 'Hapus Notifikasi',
      message: 'Apakah Anda yakin ingin menghapus notifikasi pengingat ini?',
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    
    try {
      const response = await notificationService.coordinatorDelete(id);
      if (response.data.success) {
        toast.success('Notifikasi berhasil dihapus');
        loadNotifications();
      }
    } catch (error) {
      console.error('Error deleting notification:', error);
      toast.error('Gagal menghapus notifikasi: ' + (error.response?.data?.message || error.message));
    }
  };

  const getPriorityBadge = (priority) => {
    const p = (priority || '').toLowerCase();
    if (p === 'high') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E85432]"></span>
          Tinggi
        </span>
      );
    }
    if (p === 'medium') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]"></span>
          Sedang
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
        Rendah
      </span>
    );
  };

  const getTypeBadge = (type) => {
    const t = (type || '').toLowerCase();
    if (t === 'reminder') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30">
          <Clock className="w-3 h-3" />
          Pengingat
        </span>
      );
    }
    if (t === 'announcement') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30">
          <Megaphone className="w-3 h-3" />
          Pengumuman
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
        <AlertCircle className="w-3 h-3" />
        Alert
      </span>
    );
  };

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  // Stats calculation
  const totalCount = notifications.length;
  const reminderCount = notifications.filter(n => n.type === 'reminder').length;
  const announcementCount = notifications.filter(n => n.type === 'announcement').length;
  const highPriorityCount = notifications.filter(n => n.priority === 'high').length;

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Koordinator Notifikasi</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Pengingat & Notifikasi</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">Buat, kelola, dan siarkan pengingat jadwal kegiatan atau pengumuman peserta</p>
          </div>
          
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadNotifications}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#18181D] text-xs font-bold text-white hover:bg-[#1E1E24] transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] text-xs font-bold text-white hover:bg-[#10B981] transition shadow-sm whitespace-nowrap shrink-0 cursor-pointer hover:text-[#09090B]"
            >
              {showCreateForm ? <X className="w-3.5 h-3.5 shrink-0" /> : <Plus className="w-3.5 h-3.5 shrink-0" />}
              <span>{showCreateForm ? 'Tutup Formulir' : 'Buat Notifikasi'}</span>
            </button>
          </div>
        </div>

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[#8B5CF6]/12 rounded-[20px] border border-[#8B5CF6]/30 p-4 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Total Notifikasi</span>
              <div className="w-8 h-8 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-[#A78BFA] shrink-0">
                <Bell className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{totalCount}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Riwayat notifikasi</p>
          </div>

          <div className="bg-[#F59E0B]/12 rounded-[20px] border border-[#F59E0B]/30 p-4 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Pengingat Jadwal</span>
              <div className="w-8 h-8 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-[#F59E0B] shrink-0">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{reminderCount}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Target jatuh tempo</p>
          </div>

          <div className="bg-[#10B981]/12 rounded-[20px] border border-[#10B981]/30 p-4 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Pengumuman</span>
              <div className="w-8 h-8 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-[#10B981] shrink-0">
                <Megaphone className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{announcementCount}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Informasi umum</p>
          </div>

          <div className="bg-[#E85432]/12 rounded-[20px] border border-[#E85432]/30 p-4 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Prioritas Tinggi</span>
              <div className="w-8 h-8 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-[#E85432] shrink-0">
                <AlertCircle className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{highPriorityCount}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Perlu perhatian cepat</p>
          </div>
        </div>

        {/* Create Notification Card (Collapsible) */}
        {showCreateForm && (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm transition-all duration-300">
            <div className="flex items-center justify-between gap-3 mb-5 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-full bg-[#18181D] border border-white/[0.08] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  +
                </span>
                <h2 className="text-base font-bold text-white truncate">Formulir Buat Notifikasi Baru</h2>
              </div>
              <button 
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="text-xs font-bold text-[#A1A1AA] hover:text-white cursor-pointer shrink-0"
              >
                Batal
              </button>
            </div>

            <form onSubmit={handleCreateNotification} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">Judul Notifikasi</label>
                  <input
                    type="text"
                    placeholder="Contoh: Pengumpulan Laporan Modul 2"
                    value={newNotification.title}
                    onChange={(e) => setNewNotification({ ...newNotification, title: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-sm font-medium text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] transition"
                    required
                  />
                </div>
                <NeoDatePicker
                  label="Batas Waktu (Opsional)"
                  value={newNotification.due_date}
                  onChange={(e) => setNewNotification({ ...newNotification, due_date: e.target.value })}
                  quickChips={true}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-white mb-1.5">Isi Pesan Notifikasi</label>
                <textarea
                  placeholder="Tuliskan rincian instruksi atau pengumuman yang jelas..."
                  value={newNotification.message}
                  onChange={(e) => setNewNotification({ ...newNotification, message: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-sm font-medium text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] transition"
                  rows="3"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <NeoSelect
                  label="Tipe Notifikasi"
                  value={newNotification.type}
                  onChange={(e) => setNewNotification({ ...newNotification, type: e.target.value })}
                  options={[
                    { value: 'reminder', label: 'Pengingat' },
                    { value: 'announcement', label: 'Pengumuman' },
                    { value: 'alert', label: 'Peringatan Penting' }
                  ]}
                />
                
                <NeoSelect
                  label="Prioritas"
                  value={newNotification.priority}
                  onChange={(e) => setNewNotification({ ...newNotification, priority: e.target.value })}
                  options={[
                    { value: 'low', label: 'Rendah' },
                    { value: 'medium', label: 'Sedang' },
                    { value: 'high', label: 'Tinggi' }
                  ]}
                />

                <NeoSelect
                  label="Penerima"
                  value={newNotification.recipients[0]}
                  onChange={(e) => setNewNotification({ ...newNotification, recipients: [e.target.value] })}
                  options={[
                    { value: 'all', label: 'Semua Pengguna' },
                    { value: 'participants', label: 'Khusus Peserta' },
                    { value: 'coordinators', label: 'Khusus Koordinator' }
                  ]}
                />
              </div>

              <div className="bg-[#18181D] border border-white/[0.08] p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-2 text-xs font-medium text-[#A1A1AA] min-w-0">
                  <Send className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5 sm:mt-0" />
                  <span className="leading-relaxed">
                    {newNotification.recipients[0] === 'participants' 
                      ? 'Notifikasi akan disiarkan ke SEMUA peserta magang aktif' 
                      : newNotification.recipients[0] === 'coordinators'
                      ? 'Notifikasi akan dikirimkan ke internal tim koordinator'
                      : 'Notifikasi akan disiarkan ke seluruh akun sistem'
                    }
                  </span>
                </div>

                <button 
                  type="submit" 
                  className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] transition shadow-sm hover:text-[#09090B] shrink-0 cursor-pointer"
                >
                  {newNotification.recipients[0] === 'participants' ? 'Siarkan ke Peserta' : 'Kirim Notifikasi'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Notifications List Container */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm">
          <div className="flex items-center justify-between pb-4 border-b border-white/[0.08] mb-4">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0"></span>
              <h3 className="text-base font-bold text-white truncate">Daftar Notifikasi Terkirim</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] shrink-0 tabular-nums">
                {notifications.length}
              </span>
            </div>
          </div>

          {loading ? (
            <div className="p-2">
              <ListSkeleton items={5} />
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-[#63636E]">
                <Bell className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-white">Belum ada notifikasi</h4>
              <p className="text-xs text-[#63636E] mt-1">Klik tombol Buat Notifikasi di atas untuk menyiarkan informasi ke peserta.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((notification) => (
                <div 
                  key={notification.notification_id} 
                  className="p-4 sm:p-5 rounded-2xl border border-white/[0.08] bg-[#18181D] hover:bg-[#1E1E24] transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm sm:text-base font-bold text-white break-words">
                        {notification.title}
                      </h4>
                      {getTypeBadge(notification.type)}
                      {getPriorityBadge(notification.priority)}
                    </div>
                    
                    <p className="text-xs sm:text-sm text-[#A1A1AA] font-medium whitespace-pre-line break-words">
                      {notification.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[#63636E] font-medium">
                      {notification.due_date && (
                        <span className="inline-flex items-center gap-1">
                          <CalendarIcon className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                          Batas: <strong className="text-white">{formatDate(notification.due_date)}</strong>
                        </span>
                      )}
                      
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                        Sasaran: <strong className="text-white">{notification.recipients?.join(', ') || 'Semua'}</strong>
                      </span>
                      
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                        Dibuat: {formatDate(notification.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                    <button 
                      type="button"
                      onClick={() => handleDelete(notification.notification_id)} 
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E85432]/10 text-[#E85432] hover:bg-[#E85432]/20 border border-[#E85432]/30 text-xs font-bold transition cursor-pointer"
                      title="Hapus Notifikasi"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Hapus</span>
                    </button>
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

export default Reminders;