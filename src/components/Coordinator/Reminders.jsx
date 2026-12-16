// src/components/Coordinator/Reminders.jsx
// Dynamic Pengingat & Notifikasi Koordinator: Broadcast, Targeted Mentees, Filter, Read Tracking, & Auto-Reminder Settings
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Layout from '../Layout/Layout';
import { notificationService } from '../../services/notificationService';
import { useToast } from '../../context/ToastContext';
import {
  Bell, Plus, Trash2, Clock, Users, Calendar as CalendarIcon,
  Send, AlertCircle, Megaphone, CheckCircle2, RefreshCw, X,
  Search, Settings, Check, MailOpen, Loader2
} from 'lucide-react';
import NeoDatePicker from '../Common/NeoDatePicker';
import NeoSelect from '../Common/NeoSelect';
import { ListSkeleton } from '../Common/Skeleton';

const Reminders = () => {
  const { toast, confirm } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [mentees, setMentees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  // Auto-reminder settings
  const [reminderSettings, setReminderSettings] = useState({
    attendance_reminder_time: '08:00',
    progress_reminder_day: 'Friday',
    auto_send: true
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [runningAutoReminder, setRunningAutoReminder] = useState(false);

  const [newNotification, setNewNotification] = useState({
    title: '',
    message: '',
    type: 'reminder',
    priority: 'medium',
    due_date: '',
    recipientMode: 'participants', // 'participants' | 'selected' | 'coordinators' | 'all'
    selectedUserIds: []
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [notifRes, menteesRes, settingsRes] = await Promise.all([
        notificationService.getCoordinatorNotifications(),
        notificationService.getParticipants().catch(() => null),
        notificationService.getReminderSettings().catch(() => null)
      ]);
      if (notifRes.data?.success) {
        const list = notifRes.data.data?.data || notifRes.data.data || [];
        setNotifications(Array.isArray(list) ? list : []);
      }
      if (menteesRes?.data?.success && Array.isArray(menteesRes.data.data)) {
        setMentees(menteesRes.data.data);
      }
      if (settingsRes?.data?.success && settingsRes.data.data) {
        setReminderSettings((prev) => ({ ...prev, ...settingsRes.data.data }));
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Gagal memuat data pengingat.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const toggleMenteeSelection = (uid) => {
    setNewNotification((prev) => {
      const exists = prev.selectedUserIds.includes(uid);
      return {
        ...prev,
        selectedUserIds: exists
          ? prev.selectedUserIds.filter((id) => id !== uid)
          : [...prev.selectedUserIds, uid]
      };
    });
  };

  const toggleSelectAllMentees = () => {
    const allIds = mentees.map((m) => m.user_id);
    const allSelected = allIds.length > 0 && allIds.every((id) => newNotification.selectedUserIds.includes(id));
    setNewNotification((prev) => ({
      ...prev,
      selectedUserIds: allSelected ? [] : allIds
    }));
  };

  const handleCreateNotification = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (!newNotification.title.trim() || !newNotification.message.trim()) {
      toast.warning('Judul dan isi pesan notifikasi wajib diisi.');
      return;
    }
    if (newNotification.recipientMode === 'selected' && newNotification.selectedUserIds.length === 0) {
      toast.warning('Pilih minimal satu anak didik penerima.');
      return;
    }

    setSending(true);
    try {
      const payload = {
        title: newNotification.title.trim(),
        message: newNotification.message.trim(),
        type: newNotification.type,
        priority: newNotification.priority,
        due_date: newNotification.due_date || null,
        recipients: [newNotification.recipientMode],
        ...(newNotification.recipientMode === 'selected'
          ? { recipient_user_ids: newNotification.selectedUserIds }
          : {})
      };

      const response =
        newNotification.recipientMode === 'participants'
          ? await notificationService.broadcastToParticipants(payload)
          : await notificationService.create(payload);

      if (response.data?.success) {
        setNewNotification({
          title: '',
          message: '',
          type: 'reminder',
          priority: 'medium',
          due_date: '',
          recipientMode: 'participants',
          selectedUserIds: []
        });
        setShowCreateForm(false);
        toast.success(response.data.message || 'Notifikasi pengingat berhasil dikirim.');
        await loadAll();
      }
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || 'Gagal mengirim notifikasi.');
    } finally {
      setSending(false);
    }
  };

  const handleRunAutoReminders = async () => {
    if (runningAutoReminder) return;
    setRunningAutoReminder(true);
    try {
      const res = await notificationService.runAutoReminders();
      if (res.data?.success) {
        toast.success(res.data.message || 'Pengingat presensi otomatis selesai dijalankan.');
        await loadAll();
      } else {
        toast.error(res.data?.message || 'Gagal menjalankan pengingat otomatis.');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Gagal menjalankan pengingat otomatis.');
    } finally {
      setRunningAutoReminder(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (savingSettings) return;
    setSavingSettings(true);
    try {
      const res = await notificationService.saveReminderSettings(reminderSettings);
      if (res.data?.success) {
        toast.success(res.data.message || 'Pengaturan pengingat otomatis disimpan.');
        setShowSettingsPanel(false);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyimpan pengaturan pengingat.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDelete = async (id) => {
    if (deletingId) return;
    const ok = await confirm({
      title: 'Hapus Notifikasi',
      message: 'Apakah Anda yakin ingin menghapus notifikasi pengingat ini?',
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;

    try {
      setDeletingId(id);
      const response = await notificationService.coordinatorDelete(id);
      if (response.data?.success) {
        toast.success('Notifikasi berhasil dihapus.');
        setNotifications((prev) => prev.filter((n) => n.notification_id !== id));
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Gagal menghapus notifikasi.');
    } finally {
      setDeletingId(null);
    }
  };

  const getPriorityBadge = (priority) => {
    const p = (priority || '').toLowerCase();
    if (p === 'high') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E85432]"></span>
          Tinggi
        </span>
      );
    }
    if (p === 'medium') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]"></span>
          Sedang
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
        Rendah
      </span>
    );
  };

  const getTypeBadge = (type) => {
    const t = (type || '').toLowerCase();
    if (t === 'reminder') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30">
          <Clock className="w-3 h-3" />
          Pengingat
        </span>
      );
    }
    if (t === 'announcement') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
          <Megaphone className="w-3 h-3" />
          Pengumuman
        </span>
      );
    }
    if (t === 'assignment') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
          <CheckCircle2 className="w-3 h-3" />
          Penugasan
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
        <AlertCircle className="w-3 h-3" />
        {t === 'event' ? 'Agenda' : 'Peringatan'}
      </span>
    );
  };

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Jakarta'
    });
  };

  const filteredNotifications = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return notifications.filter((n) => {
      const matchQuery =
        !q ||
        (n.title || '').toLowerCase().includes(q) ||
        (n.message || '').toLowerCase().includes(q) ||
        (n.recipient_name || '').toLowerCase().includes(q) ||
        (n.recipient_id || '').toLowerCase().includes(q);
      if (!matchQuery) return false;
      if (typeFilter === 'all') return true;
      return String(n.type || '').toLowerCase() === typeFilter;
    });
  }, [notifications, searchTerm, typeFilter]);

  const totalCount = notifications.length;
  const reminderCount = notifications.filter((n) => n.type === 'reminder').length;
  const readCount = notifications.filter((n) => n.is_read).length;
  const highPriorityCount = notifications.filter((n) => n.priority === 'high').length;

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0 pb-6">
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Koordinator Notifikasi</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Pengingat &amp; Notifikasi</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Kirim pengingat jadwal, pengumuman, atau teguran prioritas langsung ke seluruh atau sebagian peserta binaan Anda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSettingsPanel((v) => !v)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full border text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                showSettingsPanel
                  ? 'bg-[#8B5CF6]/20 border-[#8B5CF6]/40 text-[#C4B5FD]'
                  : 'bg-[#18181D] border-white/[0.08] text-white hover:bg-[#1E1E24]'
              }`}
            >
              <Settings className="w-3.5 h-3.5 shrink-0" />
              <span>Jadwal Otomatis</span>
            </button>
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#18181D] text-xs font-bold text-white hover:bg-[#1E1E24] transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] text-xs font-bold text-white hover:bg-[#10B981] transition shadow-sm whitespace-nowrap shrink-0 cursor-pointer hover:text-[#09090B]"
            >
              {showCreateForm ? <X className="w-3.5 h-3.5 shrink-0" /> : <Plus className="w-3.5 h-3.5 shrink-0" />}
              <span>{showCreateForm ? 'Tutup Formulir' : 'Buat Pengingat'}</span>
            </button>
          </div>
        </div>

        {/* 4 Stat Cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[#8B5CF6]/12 rounded-[20px] border border-[#8B5CF6]/30 p-4 sm:p-5 min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Total Terkirim</span>
              <div className="w-8 h-8 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-[#A78BFA] shrink-0">
                <Bell className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{totalCount}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Riwayat notifikasi binaan</p>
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
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Sudah Dibaca</span>
              <div className="w-8 h-8 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-[#10B981] shrink-0">
                <MailOpen className="w-4 h-4" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{readCount}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Dikonfirmasi penerima</p>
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

        {/* Auto-Reminder Settings Panel */}
        {showSettingsPanel && (
          <form
            onSubmit={handleSaveSettings}
            className="bg-[#121216] rounded-[20px] border border-[#8B5CF6]/30 p-4 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/[0.08]">
              <div>
                <h2 className="text-base font-bold text-white">Pengaturan Pengingat Otomatis Koordinator</h2>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Atur preferensi jam pengingat presensi harian dan hari evaluasi progres mingguan untuk anak didik Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsPanel(false)}
                className="text-xs font-bold text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">Jam Pengingat Absensi (WIB)</label>
                <input
                  type="time"
                  value={reminderSettings.attendance_reminder_time}
                  onChange={(e) => setReminderSettings((p) => ({ ...p, attendance_reminder_time: e.target.value }))}
                  className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-sm font-semibold text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <NeoSelect
                label="Hari Evaluasi Progres Mingguan"
                value={reminderSettings.progress_reminder_day}
                onChange={(e) => setReminderSettings((p) => ({ ...p, progress_reminder_day: e.target.value }))}
                options={[
                  { value: 'Monday', label: 'Senin' },
                  { value: 'Tuesday', label: 'Selasa' },
                  { value: 'Wednesday', label: 'Rabu' },
                  { value: 'Thursday', label: 'Kamis' },
                  { value: 'Friday', label: 'Jumat' }
                ]}
              />

              <label className="flex items-center justify-between gap-3 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#18181D] border border-white/[0.08] cursor-pointer">
                <span className="text-xs font-bold text-white">Aktifkan Pengingat Otomatis</span>
                <input
                  type="checkbox"
                  checked={Boolean(reminderSettings.auto_send)}
                  onChange={(e) => setReminderSettings((p) => ({ ...p, auto_send: e.target.checked }))}
                  className="accent-emerald-500 w-4 h-4 rounded"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleRunAutoReminders}
                disabled={runningAutoReminder}
                className="px-4 py-2.5 rounded-full bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/35 border border-[#8B5CF6]/40 text-[#C4B5FD] text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
              >
                {runningAutoReminder ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Send className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{runningAutoReminder ? 'Mengirim Pengingat...' : 'Kirim Pengingat Presensi Sekarang'}</span>
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="px-5 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
              >
                {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Create Notification Card */}
        {showCreateForm && (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3 mb-5 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-full bg-[#18181D] border border-white/[0.08] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  +
                </span>
                <h2 className="text-base font-bold text-white truncate">Formulir Buat Pengingat / Notifikasi Baru</h2>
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
                  <label className="block text-xs font-bold text-white mb-1.5">Judul Pengingat *</label>
                  <input
                    type="text"
                    placeholder="Contoh: Batas Upload Bukti Pembayaran BPU Pekan Ini"
                    value={newNotification.title}
                    onChange={(e) => setNewNotification({ ...newNotification, title: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-sm font-medium text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] transition"
                    required
                  />
                </div>
                <NeoDatePicker
                  label="Batas Waktu (Opsional)"
                  value={newNotification.due_date}
                  onChange={(e) =>
                    setNewNotification({
                      ...newNotification,
                      due_date: typeof e === 'string' ? e : (e?.target?.value || '')
                    })
                  }
                  quickChips={true}
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-white mb-1.5">Isi Pesan *</label>
                <textarea
                  placeholder="Tuliskan rincian instruksi, batas waktu, atau pengumuman yang jelas..."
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
                  label="Target Penerima"
                  value={newNotification.recipientMode}
                  onChange={(e) => setNewNotification({ ...newNotification, recipientMode: e.target.value })}
                  options={[
                    { value: 'participants', label: `Semua Anak Didik Binaan (${mentees.length})` },
                    { value: 'selected', label: 'Pilih Anak Didik Tertentu' },
                    { value: 'coordinators', label: 'Internal Tim Koordinator' },
                    { value: 'all', label: 'Semua (Anak Didik & Koordinator)' }
                  ]}
                />
              </div>

              {newNotification.recipientMode === 'selected' && (
                <div className="rounded-2xl bg-[#18181D] border border-white/[0.08] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      Pilih Anak Didik ({newNotification.selectedUserIds.length}/{mentees.length} dipilih)
                    </span>
                    <button
                      type="button"
                      onClick={toggleSelectAllMentees}
                      className="px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-bold text-emerald-300 cursor-pointer"
                    >
                      {mentees.length > 0 && mentees.every((m) => newNotification.selectedUserIds.includes(m.user_id))
                        ? 'Batalkan Semua'
                        : 'Pilih Semua'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto overscroll-contain pr-1">
                    {mentees.map((m) => {
                      const checked = newNotification.selectedUserIds.includes(m.user_id);
                      return (
                        <label
                          key={m.user_id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border cursor-pointer text-xs transition ${
                            checked
                              ? 'bg-emerald-500/15 border-emerald-500/35 text-white'
                              : 'bg-[#121216] border-white/[0.06] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleMenteeSelection(m.user_id)}
                              className="accent-emerald-500 w-3.5 h-3.5 rounded"
                            />
                            <span className="font-semibold truncate">{m.full_name}</span>
                          </span>
                          <span className="text-[10px] font-mono text-[#71717A] shrink-0">{m.unique_id}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bg-[#18181D] border border-white/[0.08] p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-2 text-xs font-medium text-[#A1A1AA] min-w-0">
                  <Send className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5 sm:mt-0" />
                  <span className="leading-relaxed">
                    {newNotification.recipientMode === 'participants'
                      ? `Notifikasi langsung masuk ke akun seluruh anak didik aktif Anda (${mentees.length} peserta).`
                      : newNotification.recipientMode === 'selected'
                        ? `Notifikasi akan dikirim ke ${newNotification.selectedUserIds.length} anak didik yang Anda pilih.`
                        : newNotification.recipientMode === 'coordinators'
                          ? 'Notifikasi akan dikirim ke internal tim koordinator aktif.'
                          : 'Notifikasi akan disiarkan ke seluruh anak didik binaan dan tim koordinator.'}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={sending}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] transition shadow-sm hover:text-[#09090B] shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {sending && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{sending ? 'Mengirim...' : 'Kirim Pengingat'}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Notifications List Container */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0"></span>
              <h3 className="text-base font-bold text-white truncate">Daftar Pengingat &amp; Notifikasi Terkirim</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] shrink-0 tabular-nums">
                {filteredNotifications.length}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative sm:w-60">
                <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Cari judul atau penerima..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs text-white placeholder-[#63636E] focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'reminder', label: 'Pengingat' },
                  { id: 'announcement', label: 'Pengumuman' },
                  { id: 'alert', label: 'Alert' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTypeFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      typeFilter === tab.id
                        ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                        : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loading ? (
            <div className="p-2">
              <ListSkeleton items={5} />
            </div>
          ) : filteredNotifications.length === 0 ? (
            <div className="py-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-[#63636E]">
                <Bell className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-white">Belum ada notifikasi yang cocok</h4>
              <p className="text-xs text-[#63636E] mt-1">Klik tombol Buat Pengingat di atas untuk mengirim pengingat ke anak didik.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotifications.map((notification) => (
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
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          notification.is_read
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                            : 'bg-white/[0.05] border-white/[0.1] text-[#A1A1AA]'
                        }`}
                      >
                        {notification.is_read ? <Check className="w-2.5 h-2.5" /> : null}
                        {notification.is_read ? 'Sudah Dibaca' : 'Belum Dibaca'}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-[#A1A1AA] font-medium whitespace-pre-line break-words">
                      {notification.message}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-[#71717A] font-medium">
                      {notification.due_date && (
                        <span className="inline-flex items-center gap-1">
                          <CalendarIcon className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                          Batas: <strong className="text-white">{formatDate(notification.due_date)}</strong>
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                        Penerima:{' '}
                        <strong className="text-white">
                          {notification.recipient_name
                            ? `${notification.recipient_name}${notification.recipient_id ? ` (${notification.recipient_id})` : ''}`
                            : 'Semua'}
                        </strong>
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
                      disabled={deletingId === notification.notification_id}
                      onClick={() => handleDelete(notification.notification_id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E85432]/10 text-[#E85432] hover:bg-[#E85432]/20 border border-[#E85432]/30 text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Hapus Notifikasi"
                    >
                      {deletingId === notification.notification_id ? (
                        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{deletingId === notification.notification_id ? 'Menghapus...' : 'Hapus'}</span>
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
