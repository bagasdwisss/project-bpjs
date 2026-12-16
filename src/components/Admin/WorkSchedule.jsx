// src/components/Admin/WorkSchedule.jsx
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import api, { clearApiCache } from '../../services/api';
import { syncInactivitySettingsToStorage, markSessionActive } from '../../services/tokenStore';
import { useToast } from '../../context/ToastContext';
import NeoSelect from '../Common/NeoSelect';
import { 
  Clock, 
  Calendar, 
  ShieldCheck, 
  Plus, 
  Trash2, 
  Edit3, 
  CheckCircle, 
  AlertTriangle, 
  Info, 
  Save, 
  RefreshCw, 
  Sparkles, 
  X,
  Search,
  Check,
  CalendarOff,
  Loader2
} from 'lucide-react';
import NeoDatePicker from '../Common/NeoDatePicker';
import HolidayDetailCard from '../Common/HolidayDetailCard';
import { TableSkeleton, FormPageSkeleton } from '../Common/Skeleton';

const WorkSchedule = () => {
  const { toast, confirm } = useToast();
  const [activeTab, setActiveTab] = useState('jam-kerja'); // 'jam-kerja' | 'hari-libur'
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [deletingHolidayId, setDeletingHolidayId] = useState(null);

  // Settings State
  const [settings, setSettings] = useState({
    work_start_time: '07:00',
    work_ontime_limit: '08:00',
    work_end_time: '17:00',
    allow_weekend: false,
    late_tolerance_minutes: '0',
    inactivity_timeout_enabled: true,
    inactivity_timeout_minutes: '15',
    weekend_message: 'Hari ini adalah hari libur akhir pekan (Sabtu/Minggu). Presensi dinonaktifkan.',
    before_start_message: 'Presensi belum dibuka. Jam masuk dimulai pukul {start_time}.',
    after_end_message: 'Presensi hari ini telah ditutup pada pukul {end_time}.',
    max_leave_days_per_batch: '3',
    allowed_leave_types: 'Sakit,Izin,Cuti,Keperluan Mendesak'
  });

  // Remember last active timeout duration so toggling OFF -> ON restores it smoothly
  const [lastActiveTimeoutMinutes, setLastActiveTimeoutMinutes] = useState(() => {
    try {
      const saved = parseInt(localStorage.getItem('bpjstk_last_inactivity_minutes') || '15', 10);
      return Number.isFinite(saved) && saved >= 1 && saved <= 1440 ? saved : 15;
    } catch {
      return 15;
    }
  });

  // Holidays State
  const [holidays, setHolidays] = useState([]);
  const [loadingHolidays, setLoadingHolidays] = useState(true);
  const [syncingOfficial, setSyncingOfficial] = useState(false);
  const [previewHoliday, setPreviewHoliday] = useState(null);
  const [searchHoliday, setSearchHoliday] = useState('');
  const [yearFilter, setYearFilter] = useState('all');

  // Modal State for Holiday
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingHoliday, setEditingHoliday] = useState(null);
  const [holidayForm, setHolidayForm] = useState({
    holiday_date: '',
    holiday_name: '',
    description: '',
    custom_message: ''
  });
  const [submittingHoliday, setSubmittingHoliday] = useState(false);

  // Fetch settings from API
  const fetchSettings = async () => {
    try {
      setLoadingSettings(true);
      const [res, leaveRes] = await Promise.all([
        api.get('/admin/attendance-settings', { skipCache: true }),
        api.get('/leaves/settings', { skipCache: true }).catch(() => ({ data: { data: {} } }))
      ]);
      const lRaw = leaveRes.data?.data?.raw || leaveRes.data?.data || {};
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        const rawInactivity = d.inactivity_timeout_minutes;
        const parsedInactivity =
          rawInactivity === null || rawInactivity === undefined
            ? 15
            : Math.max(0, Number.isFinite(parseInt(rawInactivity, 10)) ? parseInt(rawInactivity, 10) : 15);
        const inactivityEnabled =
          typeof d.inactivity_timeout_enabled === 'boolean'
            ? d.inactivity_timeout_enabled && parsedInactivity > 0
            : parsedInactivity > 0;

        if (inactivityEnabled && parsedInactivity > 0) {
          setLastActiveTimeoutMinutes(parsedInactivity);
          try {
            localStorage.setItem('bpjstk_last_inactivity_minutes', String(parsedInactivity));
          } catch {}
        }

        const fallbackDisplayMinutes = inactivityEnabled
          ? parsedInactivity
          : lastActiveTimeoutMinutes;

        setSettings({
          work_start_time: (d.work_start_time || '07:00').substring(0, 5),
          work_ontime_limit: (d.work_ontime_limit || '08:00').substring(0, 5),
          work_end_time: (d.work_end_time || '17:00').substring(0, 5),
          allow_weekend: Boolean(d.allow_weekend),
          late_tolerance_minutes: String(Math.max(0, parseInt(d.late_tolerance_minutes, 10) || 0)),
          inactivity_timeout_enabled: inactivityEnabled,
          inactivity_timeout_minutes: String(fallbackDisplayMinutes),
          weekend_message: d.weekend_message || 'Hari ini adalah hari libur akhir pekan (Sabtu/Minggu). Presensi dinonaktifkan.',
          before_start_message: d.before_start_message || 'Presensi belum dibuka. Jam masuk dimulai pukul {start_time}.',
          after_end_message: d.after_end_message || 'Presensi hari ini telah ditutup pada pukul {end_time}.',
          max_leave_days_per_batch: String(parseInt(lRaw.max_leave_days_per_batch ?? lRaw.max_monthly_quota, 10) || 3),
          allowed_leave_types: lRaw.allowed_leave_types || (Array.isArray(lRaw.allowed_types) ? lRaw.allowed_types.join(',') : 'Sakit,Izin,Cuti,Keperluan Mendesak')
        });
        syncInactivitySettingsToStorage(parsedInactivity, inactivityEnabled);
      }
    } catch (err) {
      console.error('Error fetching settings:', err);
      toast.error('Gagal memuat pengaturan jam kerja: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoadingSettings(false);
    }
  };

  // Fetch holidays from API
  const fetchHolidays = async () => {
    try {
      setLoadingHolidays(true);
      const res = await api.get('/admin/holidays');
      if (res.data?.success) {
        setHolidays(res.data.data || []);
      }
    } catch (err) {
      console.error('Error fetching holidays:', err);
      toast.error('Gagal memuat daftar hari libur: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoadingHolidays(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchHolidays();
  }, []);

  useEffect(() => {
    if (!isModalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submittingHoliday) setIsModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModalOpen, submittingHoliday]);

  // Toggle Inactivity Auto-Logout
  const handleToggleInactivity = (nextEnabled) => {
    if (nextEnabled) {
      const parsedCurrent = parseInt(settings.inactivity_timeout_minutes, 10);
      const restoredMinutes =
        Number.isFinite(parsedCurrent) && parsedCurrent >= 1 && parsedCurrent <= 1440
          ? parsedCurrent
          : lastActiveTimeoutMinutes;
      setSettings((prev) => ({
        ...prev,
        inactivity_timeout_enabled: true,
        inactivity_timeout_minutes: String(restoredMinutes)
      }));
    } else {
      const parsedCurrent = parseInt(settings.inactivity_timeout_minutes, 10);
      if (Number.isFinite(parsedCurrent) && parsedCurrent >= 1 && parsedCurrent <= 1440) {
        setLastActiveTimeoutMinutes(parsedCurrent);
        try {
          localStorage.setItem('bpjstk_last_inactivity_minutes', String(parsedCurrent));
        } catch {}
      }
      setSettings((prev) => ({
        ...prev,
        inactivity_timeout_enabled: false
      }));
    }
  };

  // Save Settings
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (savingSettings) return;

    const parsedLateTolerance =
      String(settings.late_tolerance_minutes).trim() === ''
        ? 0
        : parseInt(settings.late_tolerance_minutes, 10);
    if (!Number.isFinite(parsedLateTolerance) || parsedLateTolerance < 0 || parsedLateTolerance > 120) {
      toast.warning('Toleransi keterlambatan harus berupa angka antara 0 hingga 120 menit.');
      return;
    }

    const parsedLeaveQuota = parseInt(settings.max_leave_days_per_batch, 10);
    if (!Number.isFinite(parsedLeaveQuota) || parsedLeaveQuota < 1 || parsedLeaveQuota > 30) {
      toast.warning('Kuota izin/cuti bulanan harus berupa angka antara 1 hingga 30 hari.');
      return;
    }

    let effectiveInactivityMinutes = 0;
    if (settings.inactivity_timeout_enabled) {
      const parsedTimeout = parseInt(settings.inactivity_timeout_minutes, 10);
      if (!Number.isFinite(parsedTimeout) || parsedTimeout < 1 || parsedTimeout > 1440) {
        toast.warning('Batas waktu inaktivitas harus antara 1 hingga 1440 menit (24 jam) saat diaktifkan.');
        return;
      }
      effectiveInactivityMinutes = parsedTimeout;
    }

    try {
      setSavingSettings(true);
      const payload = {
        work_start_time: settings.work_start_time + ':00',
        work_ontime_limit: settings.work_ontime_limit + ':00',
        work_end_time: settings.work_end_time + ':00',
        allow_weekend: Boolean(settings.allow_weekend),
        late_tolerance_minutes: parsedLateTolerance,
        inactivity_timeout_enabled: Boolean(settings.inactivity_timeout_enabled),
        inactivity_timeout_minutes: effectiveInactivityMinutes,
        weekend_message: settings.weekend_message.trim(),
        before_start_message: settings.before_start_message.trim(),
        after_end_message: settings.after_end_message.trim()
      };

      const [res, leaveSaveRes] = await Promise.all([
        api.put('/admin/attendance-settings', payload),
        api.put('/leaves/settings', {
          max_leave_days_per_batch: parsedLeaveQuota,
          allowed_leave_types: String(settings.allowed_leave_types || 'Sakit,Izin,Cuti,Keperluan Mendesak').trim()
        })
      ]);

      if (res.data?.success && leaveSaveRes.data?.success) {
        const saved = res.data.data || {};
        const savedMinutes =
          saved.inactivity_timeout_minutes !== undefined && saved.inactivity_timeout_minutes !== null
            ? Math.max(0, parseInt(saved.inactivity_timeout_minutes, 10) || 0)
            : effectiveInactivityMinutes;
        const savedEnabled =
          typeof saved.inactivity_timeout_enabled === 'boolean'
            ? saved.inactivity_timeout_enabled && savedMinutes > 0
            : savedMinutes > 0;

        if (savedEnabled && savedMinutes > 0) {
          setLastActiveTimeoutMinutes(savedMinutes);
          try {
            localStorage.setItem('bpjstk_last_inactivity_minutes', String(savedMinutes));
          } catch {}
        }

        setSettings((prev) => ({
          ...prev,
          late_tolerance_minutes: String(parsedLateTolerance),
          max_leave_days_per_batch: String(parsedLeaveQuota),
          inactivity_timeout_enabled: savedEnabled,
          inactivity_timeout_minutes: savedEnabled ? String(savedMinutes) : prev.inactivity_timeout_minutes
        }));

        syncInactivitySettingsToStorage(savedMinutes, savedEnabled);
        markSessionActive();
        clearApiCache();

        toast.success(
          savedEnabled
            ? `Pengaturan berhasil disimpan! Auto-logout inaktivitas aktif (${savedMinutes} menit).`
            : 'Pengaturan berhasil disimpan! Auto-logout inaktivitas sesi dinonaktifkan.'
        );
      } else {
        toast.error(res.data?.message || leaveSaveRes.data?.message || 'Sebagian pengaturan gagal disimpan.');
      }
    } catch (err) {
      console.error('Error saving settings:', err);
      toast.error('Gagal menyimpan pengaturan: ' + (err.response?.data?.message || err.message));
    } finally {
      setSavingSettings(false);
    }
  };

  // Open Modal for Create or Edit Holiday
  const handleOpenModal = (holiday = null) => {
    if (holiday) {
      setEditingHoliday(holiday);
      // Format date to YYYY-MM-DD in WIB
      const dateStr = holiday.holiday_date
        ? (typeof holiday.holiday_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(holiday.holiday_date)
          ? holiday.holiday_date
          : new Date(holiday.holiday_date).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }))
        : '';
      setHolidayForm({
        holiday_date: dateStr,
        holiday_name: holiday.holiday_name || '',
        description: holiday.description || '',
        custom_message: holiday.custom_message || ''
      });
    } else {
      setEditingHoliday(null);
      setHolidayForm({
        holiday_date: '',
        holiday_name: '',
        description: '',
        custom_message: ''
      });
    }
    setIsModalOpen(true);
  };

  // Submit Holiday Form
  const handleSubmitHoliday = async (e) => {
    e.preventDefault();
    if (submittingHoliday) return;
    if (!holidayForm.holiday_date || !holidayForm.holiday_name.trim()) {
      toast.warning('Tanggal libur dan nama hari libur wajib diisi!');
      return;
    }

    try {
      setSubmittingHoliday(true);
      if (editingHoliday) {
        const res = await api.put(`/admin/holidays/${editingHoliday.holiday_id}`, holidayForm);
        if (res.data?.success) {
          toast.success(`Hari libur "${holidayForm.holiday_name}" berhasil diperbarui!`);
          setIsModalOpen(false);
          fetchHolidays();
        }
      } else {
        const res = await api.post('/admin/holidays', holidayForm);
        if (res.data?.success) {
          toast.success(`Hari libur "${holidayForm.holiday_name}" berhasil ditambahkan!`);
          setIsModalOpen(false);
          fetchHolidays();
        }
      }
    } catch (err) {
      console.error('Error saving holiday:', err);
      toast.error('Gagal menyimpan hari libur: ' + (err.response?.data?.message || err.message));
    } finally {
      setSubmittingHoliday(false);
    }
  };

  // Sync Official SKB 3 Menteri Holidays
  const handleSyncOfficialHolidays = async () => {
    if (syncingOfficial) return;
    try {
      setSyncingOfficial(true);
      const res = await api.post('/admin/holidays/sync-official');
      if (res.data?.success) {
        setHolidays(res.data.data || []);
        toast.success(res.data.message || 'Hari Libur Nasional SKB 3 Menteri berhasil disinkronkan!');
      }
    } catch (err) {
      toast.error('Gagal menyinkronkan hari libur resmi: ' + (err.response?.data?.message || err.message));
    } finally {
      setSyncingOfficial(false);
    }
  };

  // Delete Holiday
  const handleDeleteHoliday = async (holiday) => {
    if (deletingHolidayId) return;
    const isConfirmed = await confirm({
      title: 'Hapus Hari Libur Nasional?',
      message: `Apakah Anda yakin ingin menghapus hari libur "${holiday.holiday_name}" (${new Date(holiday.holiday_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })})? Peserta akan diizinkan absen di tanggal tersebut.`,
      confirmText: 'Ya, Hapus Libur',
      cancelText: 'Batal',
      type: 'danger'
    });

    if (!isConfirmed) return;

    try {
      setDeletingHolidayId(holiday.holiday_id);
      const res = await api.delete(`/admin/holidays/${holiday.holiday_id}`);
      if (res.data?.success) {
        toast.success(`Hari libur "${holiday.holiday_name}" berhasil dihapus.`);
        await fetchHolidays();
      }
    } catch (err) {
      console.error('Error deleting holiday:', err);
      toast.error('Gagal menghapus hari libur: ' + (err.response?.data?.message || err.message));
    } finally {
      setDeletingHolidayId(null);
    }
  };

  // Filtered Holidays
  const filteredHolidays = holidays.filter((h) => {
    const matchSearch = (h.holiday_name || '').toLowerCase().includes(searchHoliday.toLowerCase()) ||
                        (h.description || '').toLowerCase().includes(searchHoliday.toLowerCase());
    if (yearFilter === 'all') return matchSearch;
    const itemYear = new Date(h.holiday_date).getFullYear().toString();
    return matchSearch && itemYear === yearFilter;
  });

  if (loadingSettings) {
    return (
      <Layout>
        <FormPageSkeleton sections={2} fieldsPerSection={4} />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header Banner */}
        <div className="bg-[#8B5CF6]/12 border border-[#8B5CF6]/30 rounded-[20px] p-4 sm:p-6 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[#A78BFA] text-[11px] font-black uppercase tracking-wider mb-2">
                <Clock className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                <span>Panel Kendali Dinamis Administrator</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Aturan Jam Kerja & Hari Libur Nasional
              </h1>
              <p className="text-xs sm:text-sm text-[#D4D4D8] font-medium mt-1 max-w-2xl leading-relaxed">
                Atur jadwal buka dan tutup absensi, batas jam terlambat, toleransi menit, aturan libur akhir pekan (Senin–Jumat), serta daftar hari libur nasional secara dinamis tanpa perlu mengubah baris kode sistem.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={loadingSettings || loadingHolidays}
                onClick={() => {
                  fetchSettings();
                  fetchHolidays();
                }}
                className="px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] active:scale-95 text-xs font-bold text-white flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-white shrink-0 ${(loadingSettings || loadingHolidays) ? 'animate-spin' : ''}`} />
                <span>{(loadingSettings || loadingHolidays) ? 'Menyegarkan...' : 'Segarkan Data'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 sm:gap-3 border-b border-white/[0.08] pb-2.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('jam-kerja')}
            className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
              activeTab === 'jam-kerja'
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            <Clock className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <span>Jam Kerja & Presensi</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('hari-libur')}
            className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap shrink-0 ${
              activeTab === 'hari-libur'
                ? 'bg-[#E85432]/15 border-[#E85432]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            <CalendarOff className="w-4 h-4 text-[#E85432] shrink-0" />
            <span>Hari Libur Nasional ({holidays.length})</span>
          </button>
        </div>

        {/* ======================================================== */}
        {/* TAB 1: PENGATURAN JAM KERJA & ATURAN PRESENSI DINAMIS */}
        {/* ======================================================== */}
        {activeTab === 'jam-kerja' && (
          <form onSubmit={handleSaveSettings} className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
              {/* Kolom Kiri: Waktu & Jam Kerja */}
              <div className="space-y-6 min-w-0">
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5">
                  <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B] shrink-0">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black text-white uppercase tracking-wide">
                        Jadwal Jam Masuk, Batas Terlambat & Jam Pulang
                      </h2>
                      <p className="text-xs text-[#A1A1AA] font-medium">
                        Nilai ini langsung dievaluasi oleh server saat peserta menekan tombol absen.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                    {/* Jam Buka Absen */}
                    <div className="flex flex-col justify-between gap-1.5">
                      <label className="text-xs font-bold text-white flex items-center gap-1">
                        <span>Jam Buka Presensi Masuk</span>
                        <span className="text-[#E85432]">*</span>
                      </label>
                      <input
                        type="time"
                        required
                        value={settings.work_start_time}
                        onChange={(e) => setSettings({ ...settings, work_start_time: e.target.value })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-sm font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/40"
                      />
                      <p className="text-[11px] text-[#A1A1AA] font-medium">
                        Peserta tidak bisa absen sebelum jam ini.
                      </p>
                    </div>

                    {/* Jam Batas Tepat Waktu */}
                    <div className="flex flex-col justify-between gap-1.5">
                      <label className="text-xs font-bold text-white flex items-center gap-1">
                        <span>Batas Jam Tepat Waktu (Hadir)</span>
                        <span className="text-[#E85432]">*</span>
                      </label>
                      <input
                        type="time"
                        required
                        value={settings.work_ontime_limit}
                        onChange={(e) => setSettings({ ...settings, work_ontime_limit: e.target.value })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-sm font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40"
                      />
                      <p className="text-[11px] text-[#A1A1AA] font-medium">
                        Absen di atas jam ini berstatus <span className="text-[#F59E0B] font-bold">Terlambat</span>.
                      </p>
                    </div>

                    {/* Toleransi Keterlambatan */}
                    <div className="flex flex-col justify-between gap-1.5">
                      <label className="text-xs font-bold text-white">
                        Toleransi Keterlambatan (Menit)
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={3}
                          value={settings.late_tolerance_minutes}
                          onChange={(e) => {
                            const digits = e.target.value.replace(/\D/g, '');
                            setSettings({ ...settings, late_tolerance_minutes: digits });
                          }}
                          onBlur={() => {
                            const parsed = parseInt(settings.late_tolerance_minutes, 10);
                            const clamped = Number.isFinite(parsed) ? Math.min(120, Math.max(0, parsed)) : 0;
                            setSettings((prev) => ({ ...prev, late_tolerance_minutes: String(clamped) }));
                          }}
                          placeholder="0"
                          className="w-full min-h-[42px] pl-3.5 pr-16 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-sm font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/40"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#63636E] pointer-events-none">
                          Menit
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A1A1AA] font-medium">
                        Kompensasi toleransi sebelum dihitung Terlambat (Default: 0 menit).
                      </p>
                    </div>

                    {/* Jam Tutup Absen / Jam Pulang */}
                    <div className="flex flex-col justify-between gap-1.5">
                      <label className="text-xs font-bold text-white flex items-center gap-1">
                        <span>Jam Batas Akhir Presensi (Tutup)</span>
                        <span className="text-[#E85432]">*</span>
                      </label>
                      <input
                        type="time"
                        required
                        value={settings.work_end_time}
                        onChange={(e) => setSettings({ ...settings, work_end_time: e.target.value })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-sm font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#E85432]/40"
                      />
                      <p className="text-[11px] text-[#A1A1AA] font-medium">
                        Absensi ditutup setelah jam ini setiap harinya.
                      </p>
                    </div>

                    {/* Batas Waktu Inaktivitas Otomatis + Toggle Aktif/Nonaktif */}
                    <div className="sm:col-span-2 p-4 rounded-xl bg-[#18181D] border border-white/[0.08] space-y-3.5">
                      <div className="flex items-start sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="text-xs font-bold text-white">
                              Batas Waktu Inaktivitas Sesi Akun (Auto-Logout)
                            </label>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                settings.inactivity_timeout_enabled
                                  ? 'bg-[#10B981]/15 border-[#10B981]/30 text-[#10B981]'
                                  : 'bg-white/[0.06] border-white/[0.12] text-[#A1A1AA]'
                              }`}
                            >
                              {settings.inactivity_timeout_enabled ? 'Aktif' : 'Tidak Aktif'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#A1A1AA] font-medium mt-0.5 leading-relaxed">
                            {settings.inactivity_timeout_enabled
                              ? 'Sesi akun dikeluarkan otomatis bila tidak ada interaksi pengguna selama durasi di bawah.'
                              : 'Auto-logout inaktivitas dinonaktifkan — akun tetap masuk meski lama tidak berinteraksi.'}
                          </p>
                        </div>

                        <label className="relative inline-flex items-center cursor-pointer shrink-0 pt-0.5 sm:pt-0" title={settings.inactivity_timeout_enabled ? 'Nonaktifkan Auto-Logout Inaktivitas' : 'Aktifkan Auto-Logout Inaktivitas'}>
                          <input
                            type="checkbox"
                            role="switch"
                            aria-label="Aktifkan batas waktu inaktivitas sesi akun"
                            aria-checked={settings.inactivity_timeout_enabled}
                            checked={Boolean(settings.inactivity_timeout_enabled)}
                            onChange={(e) => handleToggleInactivity(e.target.checked)}
                            className="sr-only peer"
                          />
                          <div className="w-11 h-6 bg-[#27272E] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#008F4C] border border-white/[0.08]"></div>
                        </label>
                      </div>

                      {settings.inactivity_timeout_enabled ? (
                        <div className="space-y-2.5 pt-1 border-t border-white/[0.06]">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                            <div className="relative flex-1">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={4}
                                value={settings.inactivity_timeout_minutes}
                                onChange={(e) => {
                                  const digits = e.target.value.replace(/\D/g, '');
                                  setSettings({ ...settings, inactivity_timeout_minutes: digits });
                                }}
                                onBlur={() => {
                                  const parsed = parseInt(settings.inactivity_timeout_minutes, 10);
                                  if (!Number.isFinite(parsed) || parsed < 1) {
                                    setSettings((prev) => ({
                                      ...prev,
                                      inactivity_timeout_minutes: String(lastActiveTimeoutMinutes)
                                    }));
                                  } else {
                                    const clamped = Math.min(1440, parsed);
                                    setLastActiveTimeoutMinutes(clamped);
                                    setSettings((prev) => ({
                                      ...prev,
                                      inactivity_timeout_minutes: String(clamped)
                                    }));
                                  }
                                }}
                                placeholder="15"
                                className="w-full min-h-[42px] pl-3.5 pr-16 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-sm font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/40"
                              />
                              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#63636E] pointer-events-none">
                                Menit
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {[5, 15, 30, 60, 120].map((preset) => {
                                const isSelected = parseInt(settings.inactivity_timeout_minutes, 10) === preset;
                                return (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => {
                                      setLastActiveTimeoutMinutes(preset);
                                      setSettings({ ...settings, inactivity_timeout_minutes: String(preset) });
                                    }}
                                    className={`px-2.5 py-2 rounded-lg text-[11px] font-bold tabular-nums transition-all cursor-pointer border ${
                                      isSelected
                                        ? 'bg-[#F59E0B]/20 border-[#F59E0B]/50 text-[#F59E0B]'
                                        : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:border-white/[0.18]'
                                    }`}
                                  >
                                    {preset >= 60 ? `${preset / 60}j` : `${preset}m`}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                          <p className="text-[11px] text-[#A1A1AA] font-medium leading-relaxed">
                            Rentang yang didukung: <span className="text-white font-semibold">1 – 1440 menit</span> (hingga 24 jam). Default: 15 menit.
                          </p>
                        </div>
                      ) : (
                        <div className="p-3 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-start gap-2.5">
                          <Info className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
                          <p className="text-[11px] text-[#D4D4D8] font-medium leading-relaxed">
                            Timer inaktivitas sedang <span className="text-white font-bold">Nonaktif</span>. Klik tombol <span className="text-white font-bold">Simpan Pengaturan Jam Kerja Dinamis</span> untuk menerapkan perubahan ke seluruh pengguna.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Dynamic Simulation Box */}
                  <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.08] space-y-2 tabular-nums">
                    <span className="text-[10px] font-black uppercase text-[#A1A1AA] tracking-wider block">
                      Preview Aturan Status Otomatis:
                    </span>
                    <div className="flex flex-wrap gap-2 text-xs font-bold text-white">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981]">
                        ✓ Tepat Waktu: {settings.work_start_time} - {settings.work_ontime_limit} WIB
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B]">
                        ⚠ Terlambat: &gt; {settings.work_ontime_limit} s.d. {settings.work_end_time} WIB
                      </span>
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E85432]/15 border border-[#E85432]/30 text-[#E85432]">
                        ✕ Ditutup: &lt; {settings.work_start_time} atau &gt; {settings.work_end_time} WIB
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border ${
                        settings.inactivity_timeout_enabled
                          ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/30 text-[#C4B5FD]'
                          : 'bg-white/[0.05] border-white/[0.12] text-[#A1A1AA]'
                      }`}>
                        ⏱ Auto-Logout: {settings.inactivity_timeout_enabled ? `${settings.inactivity_timeout_minutes || 15} Menit` : 'Nonaktif'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Aturan Akhir Pekan (Sabtu & Minggu) */}
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] pb-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-black text-white uppercase tracking-wide">
                          Aturan Hari Kerja: Senin s.d. Jumat
                        </h2>
                        <p className="text-xs text-[#A1A1AA] font-medium">
                          Secara baku jam kantor hanya dari hari Senin hingga Jumat.
                        </p>
                      </div>
                    </div>

                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={settings.allow_weekend}
                        onChange={(e) => setSettings({ ...settings, allow_weekend: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-[#1E1E24] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#008F4C] border border-white/[0.08]"></div>
                    </label>
                  </div>

                  <div className={`p-4 rounded-xl border ${settings.allow_weekend ? 'bg-[#F59E0B]/10 border-[#F59E0B]/30' : 'bg-[#10B981]/10 border-[#10B981]/30'}`}>
                    <div className="flex items-start gap-3">
                      <Info className={`w-5 h-5 shrink-0 mt-0.5 ${settings.allow_weekend ? 'text-[#F59E0B]' : 'text-[#10B981]'}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-black text-white">
                          Status Akhir Pekan: {settings.allow_weekend ? 'Diizinkan Absen (Mode Khusus / Lembur)' : 'Hari Libur Terkunci (Peserta Tidak Bisa Absen)'}
                        </p>
                        <p className="text-[11px] text-[#D4D4D8] font-medium mt-0.5 leading-relaxed">
                          {settings.allow_weekend
                            ? 'Peringatan: Peserta magang saat ini dapat melakukan presensi pada hari Sabtu dan Minggu.'
                            : 'Sesuai regulasi, pada hari Sabtu dan Minggu tombol absen peserta akan dikunci dan menampilkan pesan libur otomatis.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Pesan Kustom Libur Akhir Pekan */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-white">
                      Pesan Pop-up Saat Peserta Coba Absen di Akhir Pekan (Sabtu / Minggu)
                    </label>
                    <textarea
                      rows={2}
                      value={settings.weekend_message}
                      onChange={(e) => setSettings({ ...settings, weekend_message: e.target.value })}
                      placeholder="Masukkan kata-kata pesan kustom..."
                      className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]/40"
                    />
                  </div>
                </div>

                {/* Kebijakan Kuota Izin & Cuti Bulanan (leave_settings) */}
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center text-[#A78BFA] shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black text-white uppercase tracking-wide">
                        Kuota Izin &amp; Cuti Bulanan
                      </h2>
                      <p className="text-xs text-[#A1A1AA] font-medium">
                        Terhubung ke Dashboard Peserta, Form Izin, &amp; Asisten AI.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">
                        Maks. Kuota Izin / Cuti per Bulan
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        value={settings.max_leave_days_per_batch}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '');
                          setSettings({ ...settings, max_leave_days_per_batch: digits });
                        }}
                        onBlur={() => {
                          const parsed = parseInt(settings.max_leave_days_per_batch, 10);
                          const clamped = Number.isFinite(parsed) ? Math.min(30, Math.max(1, parsed)) : 3;
                          setSettings((prev) => ({ ...prev, max_leave_days_per_batch: String(clamped) }));
                        }}
                        placeholder="3"
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white tabular-nums focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/40"
                      />
                      <p className="text-[11px] text-[#63636E]">Berlaku untuk tipe Izin &amp; Cuti (Sakit tidak mengurangi kuota).</p>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">
                        Jenis Izin Diizinkan (pisahkan koma)
                      </label>
                      <input
                        type="text"
                        value={settings.allowed_leave_types}
                        onChange={(e) => setSettings({ ...settings, allowed_leave_types: e.target.value })}
                        placeholder="Sakit,Izin,Cuti,Keperluan Mendesak"
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/40"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Kolom Kanan: Pesan Kustom Jam & Tombol Simpan */}
              <div className="space-y-6 min-w-0 lg:sticky lg:top-6">
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5">
                  <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#E85432]/15 border border-[#E85432]/30 flex items-center justify-center text-[#E85432] shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black text-white uppercase tracking-wide">
                        Kustomisasi Pesan Notifikasi Waktu
                      </h2>
                      <p className="text-xs text-[#A1A1AA] font-medium">
                        Dinamis ditampilkan ke peserta bila absen di luar jendela kerja.
                      </p>
                    </div>
                  </div>

                  {/* Pesan Sebelum Jam Buka */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-white flex flex-wrap items-center justify-between gap-2">
                      <span>Pesan Bila Absen Sebelum Jam Masuk</span>
                      <span className="text-[10px] text-[#A1A1AA] font-mono bg-[#18181D] px-2 py-0.5 rounded border border-white/[0.08]">Gunakan {'{start_time}'}</span>
                    </label>
                    <textarea
                      rows={2}
                      value={settings.before_start_message}
                      onChange={(e) => setSettings({ ...settings, before_start_message: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/40"
                    />
                    <p className="text-[11px] text-[#A1A1AA] font-medium">
                      Contoh hasil: {settings.before_start_message.replace('{start_time}', settings.work_start_time + ' WIB')}
                    </p>
                  </div>

                  {/* Pesan Setelah Jam Tutup */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-white flex flex-wrap items-center justify-between gap-2">
                      <span>Pesan Bila Absen Setelah Jam Tutup</span>
                      <span className="text-[10px] text-[#A1A1AA] font-mono bg-[#18181D] px-2 py-0.5 rounded border border-white/[0.08]">Gunakan {'{end_time}'}</span>
                    </label>
                    <textarea
                      rows={2}
                      value={settings.after_end_message}
                      onChange={(e) => setSettings({ ...settings, after_end_message: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:bg-[#1E1E24] focus:outline-none focus:ring-2 focus:ring-[#E85432]/40"
                    />
                    <p className="text-[11px] text-[#A1A1AA] font-medium">
                      Contoh hasil: {settings.after_end_message.replace('{end_time}', settings.work_end_time + ' WIB')}
                    </p>
                  </div>

                  {/* Tombol Simpan */}
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingSettings || loadingSettings}
                      className="w-full py-3 px-4 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] active:scale-[0.99] text-xs font-black text-white transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 multiline whitespace-normal text-center"
                    >
                      {savingSettings ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin text-current shrink-0" />
                          <span>Menyimpan Pengaturan...</span>
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4 text-current shrink-0" />
                          <span>Simpan Pengaturan Jam Kerja Dinamis</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Quick Info Box */}
                <div className="p-4 sm:p-5 rounded-[20px] bg-[#18181D] border border-white/[0.08] space-y-2">
                  <h3 className="text-xs font-black text-white uppercase tracking-wide flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>Pemberitahuan Sistem</span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA] font-medium leading-relaxed">
                    Perubahan pengaturan jam kerja langsung berlaku saat itu juga untuk seluruh peserta yang sedang mengakses laman presensi tanpa perlu restart server atau re-deploy kode.
                  </p>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* ======================================================== */}
        {/* TAB 2: MANAJEMEN HARI LIBUR NASIONAL & TANGGAL MERAH */}
        {/* ======================================================== */}
        {activeTab === 'hari-libur' && (
          <div className="space-y-6">
            {/* Filter and Action Bar */}
            <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
                {/* Search */}
                <div className="relative flex-1 min-w-0 sm:max-w-xs">
                  <Search className="w-4 h-4 text-[#63636E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Cari hari libur..."
                    value={searchHoliday}
                    onChange={(e) => setSearchHoliday(e.target.value)}
                    className="w-full min-h-[42px] pl-10 pr-3 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                  />
                </div>

                {/* Year Filter */}
                <div className="w-full sm:w-44 shrink-0">
                  <NeoSelect
                    ariaLabel="Filter Tahun Hari Libur"
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    placeholder=""
                    searchable={false}
                    options={[
                      { value: 'all', label: 'Semua Tahun' },
                      ...[-2, -1, 0, 1, 2].map((offset) => {
                        const yr = new Date().getFullYear() + offset;
                        return { value: String(yr), label: `Tahun ${yr}` };
                      })
                    ]}
                  />
                </div>
              </div>

              {/* Action Buttons: Sync Official SKB + Add Manual Holiday */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSyncOfficialHolidays}
                  disabled={syncingOfficial}
                  className="w-full sm:w-auto min-h-[42px] px-4 py-2.5 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-[#8B5CF6]/40 text-xs font-bold text-[#DDD6FE] flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncingOfficial ? 'animate-spin' : ''}`} />
                  <span>{syncingOfficial ? 'Menyinkronkan...' : 'Sinkronkan SKB 3 Menteri'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenModal()}
                  className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] active:scale-95 text-xs font-bold text-white flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Tambah Manual</span>
                </button>
              </div>
            </div>

            {/* Holiday Table */}
            <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-white/[0.08] bg-[#18181D] flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase text-white tracking-wider">
                    Daftar Hari Libur Nasional & Cuti Bersama
                  </h3>
                  <p className="text-[11px] text-[#A1A1AA] font-medium mt-0.5">
                    Pada tanggal-tanggal ini, presensi dinonaktifkan otomatis dengan pesan kustom yang Anda tentukan.
                  </p>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 shrink-0 tabular-nums">
                  {filteredHolidays.length} Hari Libur Terdaftar
                </span>
              </div>

              {loadingHolidays ? (
                <div className="p-4 sm:p-6">
                  <TableSkeleton rows={5} cols={6} title="Memuat daftar hari libur..." />
                </div>
              ) : filteredHolidays.length === 0 ? (
                <div className="p-12 text-center space-y-3">
                  <CalendarOff className="w-10 h-10 text-[#63636E] mx-auto" />
                  <p className="text-sm font-black text-white">Tidak Ada Hari Libur Ditemukan</p>
                  <p className="text-xs text-[#A1A1AA] max-w-sm mx-auto">
                    Belum ada hari libur yang cocok dengan pencarian. Klik tombol "+ Tambah Hari Libur Nasional" di atas.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Daftar Hari Libur Nasional">
                  <table className="w-full text-left text-xs min-w-[740px]">
                    <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] tracking-wider font-bold border-b border-white/[0.08]">
                      <tr>
                        <th className="py-3.5 px-4 whitespace-nowrap">Tanggal Libur</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Hari</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Nama Hari Libur</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Keterangan</th>
                        <th className="py-3.5 px-4 whitespace-nowrap">Pesan Pop-up Saat Absen</th>
                        <th className="py-3.5 px-4 text-center whitespace-nowrap">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] font-medium text-white">
                      {filteredHolidays.map((holiday) => {
                        const hDate = new Date(holiday.holiday_date);
                        const isPast = hDate < new Date().setHours(0, 0, 0, 0);
                        const isToday = hDate.toDateString() === new Date().toDateString();
                        const popupMsg = holiday.custom_message || `Hari ini adalah hari libur: ${holiday.holiday_name}. Presensi tidak dapat dilakukan.`;

                        return (
                          <tr key={holiday.holiday_id} className="hover:bg-[#1E1E24] transition-colors">
                            <td className="py-3.5 px-4 font-bold whitespace-nowrap tabular-nums">
                              <span className="flex items-center gap-2">
                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${isToday ? 'bg-red-500 animate-pulse' : isPast ? 'bg-[#63636E]' : 'bg-[#10B981]'}`}></span>
                                {hDate.toLocaleDateString('id-ID', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric'
                                })}
                                {isToday && (
                                  <span className="text-[10px] font-black bg-[#E85432]/15 text-[#E85432] px-2 py-0.5 rounded-full border border-[#E85432]/30">
                                    Hari Ini
                                  </span>
                                )}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 font-bold text-[#A1A1AA] whitespace-nowrap">
                              {hDate.toLocaleDateString('id-ID', { weekday: 'long' })}
                            </td>

                            <td className="py-3.5 px-4 font-bold">
                              <button
                                type="button"
                                onClick={() => setPreviewHoliday(holiday)}
                                className="text-left group cursor-pointer"
                                title="Klik untuk melihat keterangan resmi"
                              >
                                <span className="text-white group-hover:text-[#10B981] transition-colors block">
                                  {holiday.holiday_name}
                                </span>
                                <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                  holiday.is_official
                                    ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                                    : 'bg-[#F59E0B]/15 text-[#FDE68A] border-[#F59E0B]/30'
                                }`}>
                                  {holiday.is_official ? (holiday.holiday_type || 'Resmi Kemnaker') : 'Manual Admin'}
                                </span>
                              </button>
                            </td>

                            <td className="py-3.5 px-4 text-[#A1A1AA] max-w-[200px] truncate" title={holiday.description || '-'}>
                              {holiday.description || '-'}
                            </td>

                            <td className="py-3.5 px-4 text-[#D4D4D8] max-w-[260px] truncate italic" title={popupMsg}>
                              "{popupMsg}"
                            </td>

                            <td className="py-3.5 px-4 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenModal(holiday)}
                                  aria-label={`Edit ${holiday.holiday_name}`}
                                  className="w-8 h-8 rounded-lg border border-white/[0.08] bg-[#18181D] hover:bg-[#1E1E24] active:scale-95 text-white inline-flex items-center justify-center transition-all cursor-pointer"
                                  title="Edit Hari Libur"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingHolidayId === holiday.holiday_id}
                                  onClick={() => handleDeleteHoliday(holiday)}
                                  aria-label={`Hapus ${holiday.holiday_name}`}
                                  className="w-8 h-8 rounded-lg border border-[#E85432]/25 bg-[#E85432]/15 hover:bg-[#E85432]/25 active:scale-95 text-[#E85432] inline-flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                  title="Hapus Hari Libur"
                                >
                                  {deletingHolidayId === holiday.holiday_id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}


        {/* Modal Tambah / Edit Hari Libur */}
        {isModalOpen && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-[#09090B]/78 backdrop-blur-[8px] animate-in fade-in duration-150 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label={editingHoliday ? 'Edit Hari Libur Nasional' : 'Tambah Hari Libur Nasional Baru'}
            onClick={(e) => { if (e.target === e.currentTarget && !submittingHoliday) setIsModalOpen(false); }}
          >
            <div className="bg-[#121216] border border-white/[0.08] rounded-[22px] sm:rounded-[26px] w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
              <div className="shrink-0 px-4 sm:px-6 py-4 bg-[#F59E0B]/12 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Calendar className="w-5 h-5 text-[#F59E0B] shrink-0" />
                  <h3 className="text-sm font-black text-white uppercase tracking-wide truncate">
                    {editingHoliday ? 'Edit Hari Libur Nasional' : 'Tambah Hari Libur Nasional Baru'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Tutup dialog hari libur"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] transition-all text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer shrink-0 touch-target"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form id="holiday-modal-form" onSubmit={handleSubmitHoliday} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                {/* Tanggal Libur — Custom NeoDatePicker */}
                <NeoDatePicker
                  label="Tanggal Hari Libur"
                  required
                  value={holidayForm.holiday_date}
                  onChange={(e) => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })}
                  holidays={holidays}
                />

                {/* Nama Libur */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-white flex items-center gap-1">
                    <span>Nama Hari Libur / Peringatan</span>
                    <span className="text-[#E85432]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Hari Kemerdekaan RI, Cuti Bersama Idul Fitri"
                    value={holidayForm.holiday_name}
                    onChange={(e) => {
                      const name = e.target.value;
                      setHolidayForm({
                        ...holidayForm,
                        holiday_name: name,
                        custom_message: holidayForm.custom_message ? holidayForm.custom_message : 'Kehadiran dan laporan harian tidak perlu diisi.'
                      });
                    }}
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                  />
                </div>

                {/* Keterangan */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-white">
                    Keterangan Opsional
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Berdasarkan SKB 3 Menteri"
                    value={holidayForm.description}
                    onChange={(e) => setHolidayForm({ ...holidayForm, description: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                  />
                </div>

                {/* Pesan Kustom Saat Absen */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-white flex items-center justify-between gap-2">
                    <span>Pesan Pop-up Saat Peserta Mencoba Absen</span>
                    <span className="text-[10px] text-[#A1A1AA] font-bold">Kustom</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Pesan yang akan tampil di layar peserta bila menekan tombol absen..."
                    value={holidayForm.custom_message}
                    onChange={(e) => setHolidayForm({ ...holidayForm, custom_message: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                  />
                </div>
              </form>

              {/* Pinned Modal Buttons */}
              <div className="shrink-0 px-4 sm:px-6 py-4 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-white/[0.08] bg-[#121216]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#18181D] hover:bg-[#1E1E24] text-xs font-bold text-white transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  form="holiday-modal-form"
                  disabled={submittingHoliday}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] active:scale-95 text-xs font-bold text-white transition-all cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {submittingHoliday ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>{editingHoliday ? 'Simpan Perubahan' : 'Tambahkan Hari Libur'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Official Holiday Preview Modal */}
        {previewHoliday && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[125] flex items-center justify-center p-3 sm:p-4 bg-[#09090B]/78 backdrop-blur-[8px] overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Detail Hari Libur"
            onClick={(e) => { if (e.target === e.currentTarget) setPreviewHoliday(null); }}
          >
            <div className="bg-[#121216] border border-white/[0.1] rounded-[22px] w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-white uppercase tracking-wide">Pratinjau Keterangan Hari Libur</h3>
                <button
                  type="button"
                  onClick={() => setPreviewHoliday(null)}
                  aria-label="Tutup pratinjau"
                  className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                <HolidayDetailCard holiday={previewHoliday} />
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    </Layout>
  );
};

export default WorkSchedule;
