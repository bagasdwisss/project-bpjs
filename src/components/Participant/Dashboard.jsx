import React, { useState, useEffect, useContext, lazy, Suspense, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { useDashboard } from '../../context/DashboardContext';
import {
  Calendar, TrendingUp, Award, Clock, CheckCircle,
  RefreshCw, AlertTriangle, ChevronRight, Check, MapPin,
  Calculator, QrCode, MessageSquare, Download, Sparkles,
  ShieldCheck, Bot, ArrowUpRight, Radio, Loader2
} from 'lucide-react';
import dashboardService from '../../services/DashboardService.js';
import api from '../../services/api';
import { getTimeGreeting, getAuthoritativeTime } from '../../utils/trueTime';
import { ParticipantDashboardSkeleton } from '../Common/PageSkeletons';
import CompanyCertificateModal from '../Common/CompanyCertificateModal';
import AnimatedNumber from '../Common/AnimatedNumber';
import { downloadCertificateDirectly } from '../../utils/certificateDownloader';
import {
  GlowingLineChart,
  SegmentedRadialGauge,
  SegmentedBarComparison
} from '../Common/BentoCharts';

const CalculatorModal = lazy(() => import('../Common/CalculatorModal'));
const QRCodeModal = lazy(() => import('../Common/QRCodeModal'));
const LiveChatModal = lazy(() => import('../Common/LiveChatModal'));

const ParticipantDashboard = () => {
  const { user, coordinator } = useContext(AuthContext);
  const { dashboardState, markAsRefreshed } = useDashboard();
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [certificate, setCertificate] = useState(null);
  const [showCertModal, setShowCertModal] = useState(false);
  const [downloadingCert, setDownloadingCert] = useState(false);

  // Additional live Bento data (Geofence, Leave Quota, Schedule)
  const [leaveQuota, setLeaveQuota] = useState({ used: 0, max: 3 });
  const [primaryGeofence, setPrimaryGeofence] = useState(null);
  const [workEndTime, setWorkEndTime] = useState('17:00');
  const [attendanceSchedule, setAttendanceSchedule] = useState(null);
  const [wibTime, setWibTime] = useState('');

  // Enterprise Feature Modals
  const [calcModalOpen, setCalcModalOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [chatModalOpen, setChatModalOpen] = useState(false);

  // Live TrueTime WIB Clock (tabular-nums)
  useEffect(() => {
    const updateClock = () => {
      const now = getAuthoritativeTime ? getAuthoritativeTime() : new Date();
      setWibTime(
        new Date(now).toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          timeZone: 'Asia/Jakarta'
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchDashboardData = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const [result, certRes, leaveRes, leaveCfgRes, geoRes, attCfgRes] = await Promise.all([
        dashboardService.getParticipantDashboard(),
        api.get('/certificates/my').catch(() => ({ data: { success: false } })),
        api.get('/leaves/my').catch(() => ({ data: { data: [] } })),
        api.get('/leaves/settings').catch(() => ({ data: { data: { max_monthly_leaves: 3 } } })),
        api.get('/geofences').catch(() => ({ data: { data: [] } })),
        api.get('/participant/attendance/settings').catch(() => ({ data: { data: {} } }))
      ]);

      if (result.success) {
        setDashboardData(result.data);
      } else {
        setError(result.message || 'Gagal memuat data dashboard');
      }

      if (certRes.data?.success && certRes.data?.data) {
        setCertificate(certRes.data.data);
      }

      // Compute monthly leave quota directly from authoritative /leaves/settings (Cuti & Izin only, Sakit does not consume quota)
      const leaveCfg = leaveCfgRes.data?.data || {};
      const maxLeaves = Number(
        leaveCfg.max_monthly_quota ??
        leaveCfg.max_leave_days ??
        leaveCfg.max_leave_days_per_batch ??
        3
      );
      let usedThisMonth;
      if (leaveCfg.used_this_month !== undefined || leaveCfg.used_leave_days !== undefined) {
        usedThisMonth = Number(leaveCfg.used_this_month ?? leaveCfg.used_leave_days ?? 0);
      } else {
        const nowWib = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' }));
        const ym = `${nowWib.getFullYear()}-${String(nowWib.getMonth() + 1).padStart(2, '0')}`;
        const leavesList = Array.isArray(leaveRes.data?.data) ? leaveRes.data.data : [];
        usedThisMonth = leavesList.filter(
          (l) =>
            ['cuti', 'izin'].includes(String(l.leave_type || '').toLowerCase()) &&
            ['Pending', 'Disetujui'].includes(l.status) &&
            String(l.start_date || '').startsWith(ym)
        ).length;
      }
      setLeaveQuota({ used: usedThisMonth, max: maxLeaves > 0 ? maxLeaves : 3 });

      const geos = Array.isArray(geoRes.data?.data) ? geoRes.data.data : [];
      const activeOffice = geos.find((g) => g.is_active !== false && String(g.category || '').toLowerCase() === 'kantor')
        || geos.find((g) => g.is_active !== false)
        || geos[0]
        || null;
      if (activeOffice) setPrimaryGeofence(activeOffice);

      const attSchedulePayload = attCfgRes.data?.data || null;
      setAttendanceSchedule(attSchedulePayload);
      const endStr = attSchedulePayload?.settings?.work_end_time || '17:00:00';
      setWorkEndTime(String(endStr).slice(0, 5));
    } catch (err) {
      setError('Terjadi kesalahan tak terduga.');
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    return () => {
      if (dashboardState.needsRefresh) markAsRefreshed();
    };
  }, []);

  useEffect(() => {
    if (dashboardState.needsRefresh) {
      fetchDashboardData();
      markAsRefreshed();
    }
  }, [dashboardState.needsRefresh]);

  const stats = dashboardData?.stats || {};
  const effectiveEvents = dashboardData?.upcomingEvents || dashboardData?.upcoming_events || [];
  const gradingCfg = dashboardData?.gradingConfig || {};

  const attendance = stats.attendance || {};
  const attTotal = attendance.total || 0;
  const attPresent = attendance.present ?? attendance.hadir ?? attendance.effectivePresent ?? 0;
  const attLate = attendance.late ?? attendance.terlambat ?? 0;
  const attAbsent = attendance.absent ?? attendance.alfa ?? 0;
  const attPercentage =
    attendance.rate ?? attendance.percentage ?? (attTotal > 0 ? Math.round(((attPresent + attLate) / attTotal) * 100) : 100);

  const targetAkuisisi = Number(stats.targetAkuisisi || gradingCfg.target_akuisisi_bpu || 20);
  const akuisisiBPU = Number(stats.hasilAkuisisiBPU ?? stats.akuisisiBPU ?? 0);
  const progressPct = Math.min(100, Math.round((akuisisiBPU / Math.max(1, targetAkuisisi)) * 100));

  const finalScore = Number(
    stats.nilaiAkhir ?? stats.nilai ?? stats.averageScore ?? (progressPct > 0 ? progressPct : 0)
  );
  const cutA = Number(gradingCfg.grade_a_cutoff) || 85;
  const cutB = Number(gradingCfg.grade_b_cutoff) || 75;
  const cutC = Number(gradingCfg.grade_c_cutoff) || 65;
  const cutD = Number(gradingCfg.grade_d_cutoff) || 50;
  const dynamicGrade =
    finalScore <= 0 && (!stats.grade || stats.grade === '-' || stats.grade === 'E')
      ? 'Belum Dinilai'
      : stats.grade && stats.grade !== '-'
        ? `Grade ${String(stats.grade).replace(/^Grade\s*/i, '')}`
        : finalScore >= cutA
          ? 'Grade A'
          : finalScore >= cutB
            ? 'Grade B'
            : finalScore >= cutC
              ? 'Grade C'
              : finalScore >= cutD
                ? 'Grade D'
                : 'Grade E';

  const kpiItems = useMemo(() => {
    const p = stats.progressDetail || stats;
    return [
      {
        label: 'Akuisisi BPU',
        value: Number(p.hasil_akuisisi_bpu ?? akuisisiBPU ?? 0),
        target: Number(gradingCfg.target_akuisisi_bpu || targetAkuisisi || 20)
      },
      {
        label: 'Kunjungan BPU',
        value: Number(p.kunjungan_bpu ?? stats.kunjunganBPU ?? 0),
        target: Number(gradingCfg.target_kunjungan_bpu || 30)
      },
      {
        label: 'Kunjungan PU',
        value: Number(p.kunjungan_pu ?? stats.kunjunganPU ?? 0),
        target: Number(gradingCfg.target_kunjungan_pu || 7)
      },
      {
        label: 'Video Viralisasi',
        value: Number(p.video_viralisasi ?? stats.videoViralisasi ?? 0),
        target: Number(gradingCfg.target_video || 1)
      },
      {
        label: 'Seminar',
        value: Number(p.kehadiran_seminar ?? stats.kehadiranSeminar ?? 0),
        target: Number(gradingCfg.target_seminar || 2)
      },
      {
        label: 'Sosialisasi',
        value: Number(p.kehadiran_sosialisasi ?? stats.kehadiranSosialisasi ?? 0),
        target: Number(gradingCfg.target_sosialisasi || 1)
      }
    ];
  }, [stats, gradingCfg, akuisisiBPU, targetAkuisisi]);

  // Build trend line series strictly from real database weekly BPU trajectory (no synthetic multipliers)
  const trendChart = useMemo(() => {
    const weekly = dashboardData?.weeklyTrend || dashboardData?.monthlyTrend;
    if (Array.isArray(weekly) && weekly.length > 0) {
      return {
        labels: weekly.map((w) => w.label || w.week || w.month),
        data: weekly.map((w) => Number(w.value ?? w.count ?? 0))
      };
    }
    return {
      labels: ['Mgg -5', 'Mgg -4', 'Mgg -3', 'Mgg -2', 'Mgg -1', 'Minggu Ini'],
      data: [0, 0, 0, 0, 0, akuisisiBPU]
    };
  }, [dashboardData, akuisisiBPU]);

  const remainingLeaves = Math.max(0, leaveQuota.max - leaveQuota.used);
  const todayAttendance = dashboardData?.todayAttendance || null;

  const todayPresenceState = useMemo(() => {
    const rawStatus = String(todayAttendance?.status || '').trim();
    const statusLower = rawStatus.toLowerCase();
    const checkInFormatted = todayAttendance?.check_in_time
      ? String(todayAttendance.check_in_time).slice(0, 5)
      : null;

    if (todayAttendance) {
      if (statusLower === 'hadir') {
        return {
          kind: 'checked_in',
          badgeLabel: 'Sudah Presensi',
          badgeClass: 'text-[#10B981] bg-[#10B981]/15 border-[#10B981]/35',
          statusTitle: 'Hadir Tepat Waktu',
          checkInTime: checkInFormatted,
          noteTitle: `Kehadiran Tercatat • ${checkInFormatted ? `${checkInFormatted} WIB` : 'Hari Ini'}`,
          noteBody: 'Presensi hari ini telah diverifikasi dan tersimpan. Status Anda aman dari penerbitan Alfa otomatis hari ini.',
          noteBoxClass: 'bg-[#10B981]/10 border-[#10B981]/30',
          noteTitleClass: 'text-[#10B981]',
          ctaLabel: 'Sudah Presensi • Lihat Riwayat',
          ctaClass: 'bg-[#18181D] hover:bg-[#10B981] border border-[#10B981]/40 text-[#10B981] hover:text-[#09090B]'
        };
      }
      if (statusLower === 'terlambat') {
        return {
          kind: 'late',
          badgeLabel: 'Hadir (Terlambat)',
          badgeClass: 'text-[#F59E0B] bg-[#F59E0B]/15 border-[#F59E0B]/35',
          statusTitle: 'Hadir Terlambat',
          checkInTime: checkInFormatted,
          noteTitle: `Presensi Tercatat • ${checkInFormatted ? `${checkInFormatted} WIB` : 'Hari Ini'}`,
          noteBody: 'Check-in Anda hari ini telah tercatat dengan status Terlambat. Status Anda tidak akan diubah menjadi Alfa otomatis.',
          noteBoxClass: 'bg-[#F59E0B]/10 border-[#F59E0B]/30',
          noteTitleClass: 'text-[#FBBF24]',
          ctaLabel: 'Sudah Presensi • Lihat Riwayat',
          ctaClass: 'bg-[#18181D] hover:bg-[#F59E0B] border border-[#F59E0B]/40 text-[#FBBF24] hover:text-[#09090B]'
        };
      }
      if (statusLower === 'izin' || statusLower === 'sakit') {
        return {
          kind: 'excused',
          badgeLabel: rawStatus,
          badgeClass: 'text-[#A78BFA] bg-[#8B5CF6]/15 border-[#8B5CF6]/35',
          statusTitle: `Status ${rawStatus} Disetujui`,
          checkInTime: checkInFormatted,
          noteTitle: `Catatan AI • ${rawStatus} Hari Ini`,
          noteBody: `Permohonan ${rawStatus.toLowerCase()} Anda untuk hari ini telah tercatat di sistem. Anda tidak perlu melakukan check-in ulang.`,
          noteBoxClass: 'bg-[#8B5CF6]/10 border-[#8B5CF6]/30',
          noteTitleClass: 'text-[#A78BFA]',
          ctaLabel: 'Lihat Detail Presensi & Izin',
          ctaClass: 'bg-[#18181D] hover:bg-[#8B5CF6] border border-[#8B5CF6]/40 text-[#C4B5FD] hover:text-white'
        };
      }
      if (statusLower === 'alfa' || statusLower === 'alpa') {
        return {
          kind: 'absent',
          badgeLabel: 'Alfa Hari Ini',
          badgeClass: 'text-[#FCA5A5] bg-[#E85432]/15 border-[#E85432]/40',
          statusTitle: 'Alfa (Melewati Batas Jam Kerja)',
          checkInTime: checkInFormatted,
          noteTitle: `Catatan AI • Auto-Alfa ${workEndTime} WIB`,
          noteBody: `Batas jam kerja hari ini (${workEndTime} WIB) telah terlewati tanpa presensi masuk sehingga sistem menerbitkan status Alfa.`,
          noteBoxClass: 'bg-[#E85432]/10 border-[#E85432]/35',
          noteTitleClass: 'text-[#FCA5A5]',
          ctaLabel: 'Lihat Riwayat Presensi',
          ctaClass: 'bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.12] text-white'
        };
      }
    }

    if (attendanceSchedule && attendanceSchedule.isAllowedToday === false) {
      const reason = attendanceSchedule.blockReason;
      const isHoliday = reason === 'holiday';
      const isWeekend = reason === 'weekend' || reason === 'non_work_day';
      return {
        kind: 'closed',
        badgeLabel: isHoliday ? 'Hari Libur' : isWeekend ? 'Akhir Pekan' : reason === 'before_start' ? 'Belum Dibuka' : 'Ditutup',
        badgeClass: 'text-[#FDE68A] bg-[#F59E0B]/15 border-[#F59E0B]/35',
        statusTitle: isHoliday
          ? (attendanceSchedule.holiday?.holiday_name || 'Hari Libur Nasional')
          : isWeekend
            ? 'Hari Libur Akhir Pekan'
            : reason === 'before_start'
              ? 'Presensi Belum Dibuka'
              : 'Jam Presensi Berakhir',
        checkInTime: null,
        noteTitle: isHoliday ? 'Hari Libur Resmi (SKB 3 Menteri)' : isWeekend ? 'Di Luar Hari Kerja' : 'Status Jadwal Presensi',
        noteBody: attendanceSchedule.blockMessage || 'Presensi sedang tidak aktif di luar jadwal kerja resmi.',
        noteBoxClass: 'bg-[#F59E0B]/10 border-[#F59E0B]/30',
        noteTitleClass: 'text-[#FDE68A]',
        ctaLabel: 'Lihat Jadwal & Riwayat Presensi',
        ctaClass: 'bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.12] text-white'
      };
    }

    return {
      kind: 'pending',
      badgeLabel: 'Belum Presensi',
      badgeClass: 'text-[#FBBF24] bg-[#F59E0B]/15 border-[#F59E0B]/35',
      statusTitle: 'Menunggu Check-In Hari Ini',
      checkInTime: null,
      noteTitle: `Catatan AI • Auto-Alfa ${workEndTime} WIB`,
      noteBody: `Pastikan check-in di dalam radius sah sebelum pukul ${workEndTime} WIB agar sistem tidak menerbitkan status Alfa otomatis.`,
      noteBoxClass: 'bg-[#8B5CF6]/10 border-[#8B5CF6]/30',
      noteTitleClass: 'text-[#A78BFA]',
      ctaLabel: 'Isi Presensi Sekarang',
      ctaClass: 'bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white shadow-[0_0_20px_rgba(16,185,129,0.28)]'
    };
  }, [todayAttendance, attendanceSchedule, workEndTime]);

  if (loading) {
    return (
      <Layout>
        <ParticipantDashboardSkeleton />
      </Layout>
    );
  }

  if (error || !dashboardData) {
    return (
      <Layout>
        <div className="bento-card p-8 text-center max-w-md mx-auto my-12 space-y-4">
          <AlertTriangle className="w-10 h-10 text-[#E85432] mx-auto" />
          <h3 className="text-base font-semibold text-white">Gagal Memuat Dashboard</h3>
          <p className="text-xs text-[#A1A1AA]">{error || 'Data tidak tersedia saat ini.'}</p>
          <button
            type="button"
            onClick={() => fetchDashboardData(true)}
            className="px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white rounded-full text-xs font-semibold transition cursor-pointer "
          >
            Coba Segarkan
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-4 sm:space-y-5 w-full min-w-0">
        {/* Top Greeting & Action Header */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-1">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-[22px] font-medium text-white tracking-tight">
              {getTimeGreeting()}, {user?.full_name?.split(' ')[0] || 'Peserta'}
            </h1>
            <p className="text-xs text-[#A1A1AA] mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Penempatan: <span className="font-semibold text-white capitalize">{user?.penempatan || 'Kantor Cabang'}</span></span>
              <span className="text-[#63636E]">•</span>
              <span>Koordinator: <span className="font-semibold text-white">{dashboardData?.coordinator?.full_name || coordinator?.full_name || user?.coordinator_name || 'Belum Ditugaskan'}</span></span>
              <span className="text-[#63636E]">•</span>
              <span className="tabular-nums">Target BPU: <span className="font-semibold text-[#10B981]">{progressPct}%</span></span>
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setCalcModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] rounded-full text-xs font-medium text-[#A1A1AA] hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              <span>Simulasi Iuran</span>
            </button>
            <button
              type="button"
              onClick={() => setQrModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] rounded-full text-xs font-medium text-[#A1A1AA] hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
              <span>QR Referral</span>
            </button>
            <button
              type="button"
              onClick={() => setChatModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] rounded-full text-xs font-medium text-[#A1A1AA] hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
              <span>Chat Bimbingan</span>
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                if (!refreshing) fetchDashboardData(true);
              }}
              aria-label="Segarkan dashboard"
              className="p-2 bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] rounded-full text-[#A1A1AA] hover:text-white transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-[#10B981]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Celebratory Certificate Released Banner */}
        {certificate && (() => {
          const certTypeRaw = (certificate.certificate_type || certificate.type || 'Kelulusan').toLowerCase();
          const certTitleLabel = certTypeRaw.includes('prestasi')
            ? 'Sertifikat Prestasi'
            : certTypeRaw.includes('partisipasi')
              ? 'Sertifikat Partisipasi'
              : 'Sertifikat Kelulusan';
          const scoreLabel =
            certificate.score_average !== undefined && certificate.score_average !== null
              ? Number(certificate.score_average).toFixed(1)
              : '-';
          return (
            <div className="rounded-[20px] bg-gradient-to-r from-[#064E3B] via-[#008F4C] to-[#065F46] text-white p-4 sm:p-5 border border-[#10B981]/40 shadow-[0_0_28px_rgba(16,185,129,0.2)]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center text-[#9AE636] shrink-0">
                    <Award className="w-6 h-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#09090B]/40 text-[#9AE636] text-[10px] font-semibold uppercase tracking-wider mb-1">
                      <Check className="w-3 h-3 shrink-0" />
                      <span>{certTitleLabel} Resmi Diterbitkan</span>
                    </div>
                    <h2 className="text-sm sm:text-base font-semibold text-white break-words">
                      E-{certTitleLabel} Magang Resmi BPJSTK Anda Telah Terbit
                    </h2>
                    <p className="text-xs text-emerald-100/90 mt-0.5 tabular-nums break-words">
                      No. Seri: <strong className="font-mono text-white">{certificate.certificate_number}</strong> • Predikat: <strong className="text-[#9AE636]">{certificate.predicate || 'Sangat Memuaskan'}</strong> • Rata-Rata: <strong className="text-white">{scoreLabel}</strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowCertModal(true)}
                    className="px-4 py-2 rounded-full bg-white text-[#09090B] hover:bg-emerald-50 font-semibold text-xs transition flex items-center gap-1.5 cursor-pointer "
                  >
                    <Award className="w-3.5 h-3.5 text-[#008F4C]" />
                    <span>Lihat Sertifikat</span>
                  </button>
                  <button
                    type="button"
                    disabled={downloadingCert}
                    onClick={async () => {
                      if (downloadingCert) return;
                      try {
                        setDownloadingCert(true);
                        await downloadCertificateDirectly(certificate, {
                          recipientName: user?.full_name,
                          recipientNim: user?.unique_id,
                          penempatan: user?.penempatan
                        });
                      } catch (err) {
                        console.error('Certificate download failed:', err);
                      } finally {
                        setDownloadingCert(false);
                      }
                    }}
                    className="px-4 py-2 rounded-full bg-[#09090B]/45 hover:bg-[#09090B]/70 border border-white/25 text-white font-semibold text-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {downloadingCert ? (
                      <Loader2 className="w-3.5 h-3.5 text-[#9AE636] animate-spin shrink-0" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-[#9AE636] shrink-0" />
                    )}
                    <span>{downloadingCert ? 'Mengunduh...' : 'Unduh PDF/PNG'}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* =================================================================
            NEO-DARK BENTO 4-COLUMN GRID — PESERTA MAGANG (Spec Section 4B)
        ================================================================== */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch stagger-grid">
          {/* ROW 1 — KPI CARD 1: Kehadiran Bulan Ini (%) */}
          <div className="bento-card p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA] truncate">Kehadiran Bulan Ini</span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                attPercentage >= 85
                  ? 'bg-[#9AE636]/15 text-[#9AE636] border border-[#9AE636]/30'
                  : 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
              }`}>
                {attPercentage >= 85 ? 'Optimal' : 'Perlu Jaga'}
              </span>
            </div>
            <div className="my-3">
              <div className="text-[38px] font-normal text-white leading-[1.1] tabular-nums">
                <AnimatedNumber value={attPercentage} />%
              </div>
              <p className="text-[11px] text-[#63636E] mt-1.5 tabular-nums">
                Hadir <span className="text-white font-medium">{attPresent}</span> • Telat <span className="text-[#F59E0B] font-medium">{attLate}</span> • Alfa <span className="text-[#E85432] font-medium">{attAbsent}</span>
              </p>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[#1E1E24] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#10B981] shadow-[0_0_10px_rgba(16,185,129,0.6)]"
                style={{ width: `${Math.min(100, attPercentage)}%` }}
              />
            </div>
          </div>

          {/* ROW 1 — KPI CARD 2: Total Akuisisi BPU (Verified) */}
          <div className="bento-card p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA] truncate">Total Akuisisi BPU</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 tabular-nums shrink-0">
                {progressPct}% Target
              </span>
            </div>
            <div className="my-3">
              <div className="text-[38px] font-normal text-white leading-[1.1] tabular-nums">
                <AnimatedNumber value={akuisisiBPU} />
                <span className="text-base text-[#63636E] font-normal ml-1">/ {targetAkuisisi}</span>
              </div>
              <p className="text-[11px] text-[#63636E] mt-1.5">
                Kepesertaan pekerja mandiri terverifikasi
              </p>
            </div>
            <Link
              to="/participant/acquisition-result"
              className="text-[11px] font-medium text-[#10B981] hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <span>Input Akuisisi Baru</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* ROW 1 — KPI CARD 3: Sisa Kuota Izin (Balanced across md & xl, enriched with policy & quick action) */}
          <div className="bento-card p-5 md:col-span-2 xl:col-span-1 flex flex-col justify-between gap-3.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA] truncate">Sisa Kuota Izin</span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                remainingLeaves > 1
                  ? 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
                  : 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
              }`}>
                Bulan Ini
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-3 items-center">
              <div>
                <div className="text-[38px] font-normal text-white leading-[1.1] tabular-nums">
                  {remainingLeaves}
                  <span className="text-base text-[#63636E] font-normal ml-1">/ {leaveQuota.max}</span>
                </div>
                <p className="text-[11px] text-[#63636E] mt-1.5 tabular-nums">
                  Terpakai {leaveQuota.used} kali • Termasuk Izin/Cuti
                </p>
              </div>

              <div className="bento-nested p-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#A1A1AA]">Hari Kerja</span>
                  <span className="text-white font-semibold">Senin – Jumat</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#A1A1AA]">Status Kuota</span>
                  <span className={`font-semibold ${remainingLeaves > 0 ? 'text-[#10B981]' : 'text-[#E85432]'}`}>
                    {remainingLeaves > 0 ? 'Tersedia' : 'Habis Bulan Ini'}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex gap-1.5">
                {Array.from({ length: Math.min(6, Math.max(1, leaveQuota.max)) }).map((_, i) => (
                  <div
                    key={i}
                    className={`flex-1 h-2 rounded-full transition-all duration-300 ${
                      i < remainingLeaves
                        ? 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.45)]'
                        : 'pattern-hatch border border-white/[0.06]'
                    }`}
                  />
                ))}
              </div>
              <Link
                to="/participant/attendance"
                className="text-[11px] font-medium text-[#10B981] hover:text-white inline-flex items-center gap-1 transition-colors"
              >
                <span>Ajukan Izin / Cuti</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          {/* ROW 1-2 — COL 4 VERTICAL CARD: Presensi Cepat & Geofence Status */}
          <div className="bento-card p-5 md:col-span-2 xl:col-span-1 xl:row-span-2 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-white truncate">Presensi &amp; Geofence</h3>
                <span className={`inline-flex items-center gap-1.5 text-[10px] font-semibold border px-2 py-0.5 rounded-full shrink-0 ${todayPresenceState.badgeClass}`}>
                  {todayPresenceState.kind === 'checked_in' || todayPresenceState.kind === 'late' ? (
                    <CheckCircle className="w-3 h-3 shrink-0" />
                  ) : (
                    <Radio className="w-3 h-3 animate-pulse shrink-0" />
                  )}
                  {todayPresenceState.badgeLabel}
                </span>
              </div>

              {/* TrueTime WIB Clock Box */}
              <div className="bento-nested p-4 text-center space-y-1">
                <p className="text-[10px] uppercase tracking-widest text-[#63636E] font-semibold">
                  Waktu Server Otoritatif (WIB) • NTP Live
                </p>
                <div className="text-3xl font-medium text-white tracking-tight tabular-nums">
                  {wibTime || '--:--:--'}
                </div>
                <p className="text-[11px] text-[#10B981] font-medium">
                  Anti-Clock Tampering Aktif
                </p>
              </div>

              {/* Active Geofence & Today's Status */}
              <div className="bento-nested p-3.5 space-y-2">
                <div className="flex items-center gap-2 text-xs font-medium text-white">
                  <MapPin className="w-4 h-4 text-[#10B981] shrink-0" />
                  <span className="truncate">
                    {todayAttendance?.geofence_name || primaryGeofence?.name || 'Kantor Cabang BPJSTK'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] gap-2">
                  <span>Status Hari Ini</span>
                  <span className={`font-semibold truncate ${
                    todayPresenceState.kind === 'checked_in'
                      ? 'text-[#10B981]'
                      : todayPresenceState.kind === 'late'
                        ? 'text-[#FBBF24]'
                        : todayPresenceState.kind === 'absent'
                          ? 'text-[#FCA5A5]'
                          : 'text-white'
                  }`}>
                    {todayPresenceState.statusTitle}
                  </span>
                </div>
                {todayPresenceState.checkInTime ? (
                  <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] tabular-nums">
                    <span>Jam Check-In</span>
                    <span className="text-[#10B981] font-semibold">
                      {todayPresenceState.checkInTime} WIB
                      {Number.isFinite(Number(todayAttendance?.distance_meters)) ? ` (${Math.round(Number(todayAttendance.distance_meters))}m)` : ''}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] tabular-nums">
                    <span>Radius Validasi</span>
                    <span className="text-white font-semibold">{primaryGeofence?.radius_meters || 150} Meter</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[11px] text-[#A1A1AA]">
                  <span>Mode Verifikasi</span>
                  <span className="text-[#10B981] font-medium">GPS + Liveness</span>
                </div>
              </div>

              {/* Dynamic AI Note based on Today's Real Attendance & Schedule */}
              <div className={`p-3.5 rounded-xl border space-y-1 ${todayPresenceState.noteBoxClass}`}>
                <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${todayPresenceState.noteTitleClass}`}>
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{todayPresenceState.noteTitle}</span>
                </div>
                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                  {todayPresenceState.noteBody}
                </p>
              </div>
            </div>

            <Link
              to="/participant/attendance"
              className={`w-full py-3 px-4 rounded-xl font-semibold text-xs transition-all flex items-center justify-center gap-2 ${todayPresenceState.ctaClass}`}
            >
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{todayPresenceState.ctaLabel}</span>
            </Link>
          </div>

          {/* ROW 2 — COLS 1-2: Grafik Tren Aktivitas / Akuisisi BPU (Glowing Line Chart) */}
          <div className="bento-card p-5 md:col-span-2 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-white truncate">Tren Aktivitas &amp; Akuisisi BPU</h3>
                <p className="text-[11px] text-[#A1A1AA] truncate">Progres kumulatif kepesertaan BPU terverifikasi</p>
              </div>
              <span className="text-[11px] font-semibold text-[#10B981] bg-[#10B981]/10 border border-[#10B981]/30 px-2.5 py-1 rounded-full shrink-0 tabular-nums">
                +Live DB
              </span>
            </div>
            <GlowingLineChart
              labels={trendChart.labels}
              data={trendChart.data}
              label="Akuisisi BPU"
              accent="emerald"
              height={196}
              unit="peserta"
            />
          </div>

          {/* ROW 2 — COL 3: Perbandingan 6 KPI Magang (Segmented Horizontal Bars) */}
          <div className="bento-card p-5 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-white truncate">6 KPI Magang</h3>
              <Link to="/participant/progress" className="text-[11px] text-[#10B981] hover:underline shrink-0">
                Detail
              </Link>
            </div>
            <SegmentedBarComparison items={kpiItems} blocks={10} />
          </div>

          {/* ROW 3 — COL 1: AI Spotlight Card (Purple Gradient) */}
          <div className="bento-ai-spotlight p-5 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider bg-black/25 px-2.5 py-1 rounded-full text-white">
                  <Sparkles className="w-3 h-3" />
                  AI Spotlight
                </span>
                <Bot className="w-4 h-4 text-white/80" />
              </div>
              <h3 className="text-base font-semibold text-white leading-snug">
                Tanya BPJSTK Smart Agent
              </h3>
              <p className="text-xs text-white/85 leading-relaxed">
                Butuh simulasi iuran BPU 2/3 program atau evaluasi target magang bulan ini? Agent terhubung langsung ke data live Anda.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('open-bpjstk-ai', {
                    detail: { prompt: 'Cek absensi & progres saya bulan ini' }
                  })
                )
              }
              className="w-full py-2.5 px-4 rounded-xl bg-white text-[#09090B] hover:bg-white/90 font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer "
            >
              <span>Analisis Progres via AI</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* ROW 3 — COLS 2-3: Digital ID Card Preview & Status Sertifikat + Agenda */}
          <div className="bento-card p-5 md:col-span-2 flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-white truncate">Digital ID Card &amp; Status Sertifikat</h3>
                <p className="text-[11px] text-[#A1A1AA] truncate">Identitas magang Dynamic Rotating QR &amp; verifikasi kelulusan</p>
              </div>
              <Link
                to="/participant/id-card"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.1] text-[11px] font-semibold text-white transition shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Buka ID Card</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Mini Digital ID Preview */}
              <div className="bento-nested p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#10B981]">
                    Rotating QR Aktif
                  </span>
                  <p className="text-sm font-semibold text-white truncate">{user?.full_name || 'Peserta'}</p>
                  <p className="text-xs font-mono text-[#63636E] tabular-nums">{user?.unique_id || 'PES001'}</p>
                  <p className="text-[11px] text-[#A1A1AA] capitalize">{user?.penempatan || 'Lapangan / Kantor'}</p>
                </div>
                <Link
                  to="/participant/id-card"
                  className="w-12 h-12 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 flex items-center justify-center text-[#10B981] hover:bg-[#10B981] hover:text-[#09090B] transition shrink-0"
                  title="Lihat QR Dinamis"
                >
                  <QrCode className="w-6 h-6" />
                </Link>
              </div>

              {/* Certificate Status or Upcoming Event */}
              <div className="bento-nested p-4 flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                    Status E-Sertifikat
                  </span>
                  <Award className="w-4 h-4 text-[#A78BFA]" />
                </div>
                {certificate ? (
                  <>
                    <p className="text-xs font-semibold text-white truncate">{certificate.certificate_type || 'Sertifikat Kelulusan'}</p>
                    <p className="text-[11px] font-mono text-[#10B981] truncate tabular-nums">{certificate.certificate_number}</p>
                    <button
                      type="button"
                      onClick={() => setShowCertModal(true)}
                      className="text-[11px] font-semibold text-white hover:text-[#10B981] inline-flex items-center gap-1 cursor-pointer w-fit"
                    >
                      <span>Buka Pratinjau</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-xs font-medium text-[#A1A1AA]">
                      {effectiveEvents[0]
                        ? `Agenda: ${effectiveEvents[0].event_title}`
                        : 'Sertifikat akan terbit setelah evaluasi akhir koordinator.'}
                    </p>
                    <Link
                      to="/participant/scores"
                      className="text-[11px] font-semibold text-[#A78BFA] hover:text-white inline-flex items-center gap-1 w-fit"
                    >
                      <span>Cek Transkrip Nilai</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* ROW 3 — COL 4: Segmented Radial Gauge (Grade / Skor Akhir Magang) */}
          <div className="bento-card p-5 md:col-span-2 xl:col-span-1 flex flex-col items-center justify-between gap-2 min-w-0">
            <div className="w-full flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-white truncate">Skor Akhir</h3>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                {dynamicGrade}
              </span>
            </div>
            <SegmentedRadialGauge
              value={finalScore}
              max={100}
              segments={20}
              accent={finalScore >= 75 ? 'emerald' : 'violet'}
              centerLabel={`${Math.round(finalScore)}%`}
              subLabel={dynamicGrade}
              size={168}
            />
            <Link
              to="/participant/scores"
              className="text-[11px] font-medium text-[#A1A1AA] hover:text-white inline-flex items-center gap-1"
            >
              <span>Rincian Penilaian</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Modals */}
        <Suspense fallback={null}>
          {calcModalOpen && <CalculatorModal isOpen={calcModalOpen} onClose={() => setCalcModalOpen(false)} />}
          {qrModalOpen && <QRCodeModal isOpen={qrModalOpen} onClose={() => setQrModalOpen(false)} user={user} />}
          {chatModalOpen && <LiveChatModal isOpen={chatModalOpen} onClose={() => setChatModalOpen(false)} />}
        </Suspense>

        {certificate && (
          <CompanyCertificateModal
            isOpen={showCertModal}
            onClose={() => setShowCertModal(false)}
            certificate={certificate}
            participant={user}
          />
        )}
      </div>
    </Layout>
  );
};

export default ParticipantDashboard;
