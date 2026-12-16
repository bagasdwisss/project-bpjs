import React, { useState, useEffect, useContext, lazy, Suspense, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import userService from '../../services/userService';
import dashboardService from '../../services/DashboardService';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { getTimeGreeting } from '../../utils/trueTime';
import { CoordinatorDashboardSkeleton } from '../Common/PageSkeletons';
import AnimatedNumber from '../Common/AnimatedNumber';
import {
  GlowingLineChart,
  SegmentedRadialGauge,
  SegmentedBarComparison,
  HatchedDonutChart,
  AttendanceHeatmap
} from '../Common/BentoCharts';
import {
  Users, Award, RefreshCw, ChevronRight, MessageSquare,
  Sparkles, Check, X, ShieldAlert, ArrowUpRight, Bot,
  Database, ClipboardCheck, Loader2
} from 'lucide-react';

const LiveChatModal = lazy(() => import('../Common/LiveChatModal'));

const CoordinatorDashboard = () => {
  const { user } = useContext(AuthContext);
  const { toast } = useToast();
  const [participants, setParticipants] = useState([]);
  const [progressData, setProgressData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // AI Early Warning, BPU Queue & Leave Workflow States
  const [earlyWarnings, setEarlyWarnings] = useState([]);
  const [pendingLeaves, setPendingLeaves] = useState([]);
  const [pendingBpuCount, setPendingBpuCount] = useState(0);
  const [chatModalOpen, setChatModalOpen] = useState(false);
  const [chatRecipientId, setChatRecipientId] = useState(null);
  const [reviewModal, setReviewModal] = useState({
    isOpen: false,
    leave: null,
    status: 'Disetujui',
    note: '',
    submitting: false
  });
  const [liveStats, setLiveStats] = useState({
    attendanceRate: 0,
    targetAkuisisi: 20,
    passingMin: 75,
    activeBatchName: 'Batch Aktif'
  });
  const [weeklyBpuFromDb, setWeeklyBpuFromDb] = useState([]);
  const [heatmapFromDb, setHeatmapFromDb] = useState([]);

  const loadParticipants = async () => {
    try {
      setLoading(true);
      setError('');

      let participantsList = [];
      let fetchedTargetBpu = 20;
      try {
        const [myRes, cfgRes, dashRes, acqRes] = await Promise.all([
          userService.getMyParticipants(),
          api.get('/grading/configuration').catch(() => null),
          dashboardService.getCoordinatorDashboard().catch(() => null),
          api.get('/coordinator/acquisitions').catch(() => null)
        ]);
        const raw = myRes.data;
        participantsList = Array.isArray(raw?.data) ? raw.data : (Array.isArray(raw) ? raw : []);
        fetchedTargetBpu = Number(cfgRes?.data?.data?.targets?.max_akuisisi_bpu) || 20;
        const passingMin = Number(cfgRes?.data?.data?.cutoffs?.grade_b) || 75;
        const attRate = Number(dashRes?.data?.stats?.attendanceRate ?? dashRes?.data?.stats?.complianceRate ?? 0);
        const batchName = dashRes?.data?.stats?.activeBatchName || 'Batch Aktif';
        setLiveStats({
          attendanceRate: Number.isFinite(attRate) ? attRate : 0,
          targetAkuisisi: fetchedTargetBpu,
          passingMin,
          activeBatchName: batchName
        });
        setWeeklyBpuFromDb(Array.isArray(dashRes?.data?.weeklyBpuTrend) ? dashRes.data.weeklyBpuTrend : []);
        setHeatmapFromDb(Array.isArray(dashRes?.data?.attendanceHeatmap) ? dashRes.data.attendanceHeatmap : []);

        const acqList = Array.isArray(acqRes?.data?.data) ? acqRes.data.data : [];
        // Count only rows truly awaiting coordinator verification (not unsubmitted BARU DAFTAR prospects)
        const pendingBpu = acqList.filter((a) => {
          const st = String(a.status_pendaftaran || '').toUpperCase();
          const isVerified = ['PEMBAYARAN BERHASIL', 'SUDAH DAFTAR', 'LENGKAP'].includes(st);
          if (isVerified) return false;
          return st === 'MENUNGGU VERIFIKASI' || st === 'MENUNGGU_VERIFIKASI_KOORDINATOR' || Boolean(a.bukti_pembayaran_link);
        }).length;
        setPendingBpuCount(pendingBpu);
      } catch {
        const allUsersRes = await userService.getUsers();
        const raw = allUsersRes.data;
        const allList = Array.isArray(raw?.data) ? raw.data : (Array.isArray(raw) ? raw : []);
        participantsList = allList.filter((u) => u.role_id === 1 || (u.role && u.role.toLowerCase().includes('peserta')));
      }

      setParticipants(participantsList);

      const progressMap = {};
      try {
        const pSummaryRes = await userService.getProgressSummary();
        const summaryData = pSummaryRes?.data?.data || {};
        const target = fetchedTargetBpu;
        for (const p of participantsList) {
          const d = summaryData[p.user_id] || {};
          const pct = Math.min(100, Math.round(((d.hasil_akuisisi_bpu || 0) / target) * 100));
          progressMap[p.user_id] = {
            progress: pct,
            hasilAkuisisiBPU: d.hasil_akuisisi_bpu || 0,
            kunjunganBPU: d.kunjungan_bpu || 0,
            kunjunganPU: d.kunjungan_pu || 0,
            videoViralisasi: d.video_viralisasi || 0,
            kehadiranSeminar: d.kehadiran_seminar || 0,
            kehadiranSosialisasi: d.kehadiran_sosialisasi || 0,
            totalPoin: d.total_poin || 0,
            nilai: d.nilai || 0,
            grade: d.grade || '-'
          };
        }
      } catch (err) {
        console.error('Failed to load progress summary:', err);
      }
      setProgressData(progressMap);
    } catch (err) {
      console.error('Error loading coordinator dashboard:', err);
      setError('Gagal memuat data peserta.');
    } finally {
      setLoading(false);
    }
  };

  const loadEarlyWarnings = async () => {
    try {
      const res = await api.get('/coordinator/early-warning');
      if (res.data?.success) {
        setEarlyWarnings(res.data.data || []);
      }
    } catch (err) {
      console.error('Error loading early warnings:', err);
    }
  };

  const loadPendingLeaves = async () => {
    try {
      const res = await api.get('/leaves');
      if (res.data?.success) {
        const pending = (res.data.data || []).filter((l) => l.status === 'Pending');
        setPendingLeaves(pending);
      }
    } catch (err) {
      console.error('Error loading pending leaves:', err);
    }
  };

  useEffect(() => {
    loadParticipants();
    loadEarlyWarnings();
    loadPendingLeaves();
  }, []);

  useEffect(() => {
    if (!reviewModal.isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !reviewModal.submitting) {
        setReviewModal((p) => ({ ...p, isOpen: false }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reviewModal.isOpen, reviewModal.submitting]);

  const openReviewModal = (leave, status) => {
    setReviewModal({
      isOpen: true,
      leave,
      status,
      note:
        status === 'Disetujui'
          ? 'Permohonan disetujui, jaga kesehatan dan istirahat yang cukup.'
          : 'Dokumen pendukung kurang lengkap / mohon perbaiki.',
      submitting: false
    });
  };

  const handleConfirmReview = async (e) => {
    if (e) e.preventDefault();
    if (!reviewModal.leave || reviewModal.submitting) return;
    try {
      setReviewModal((prev) => ({ ...prev, submitting: true }));
      const res = await api.put(`/leaves/${reviewModal.leave.id}/status`, {
        status: reviewModal.status,
        coordinator_notes: reviewModal.note
      });
      if (res.data?.success) {
        toast.success(`Pengajuan ${reviewModal.leave.participant_name} berhasil di-${reviewModal.status.toLowerCase()}`);
        setReviewModal({ isOpen: false, leave: null, status: 'Disetujui', note: '', submitting: false });
        loadPendingLeaves();
      }
    } catch (err) {
      toast.error('Gagal memverifikasi pengajuan: ' + (err.response?.data?.message || err.message));
      setReviewModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const openChatWith = (participantId) => {
    setChatRecipientId(participantId);
    setChatModalOpen(true);
  };

  const totalCount = participants.length;
  const totalAkuisisi = participants.reduce((acc, p) => acc + (progressData[p.user_id]?.hasilAkuisisiBPU || 0), 0);
  const passingCount = participants.filter((p) => (progressData[p.user_id]?.nilai || 0) >= liveStats.passingMin).length;
  const attentionCount = Math.max(0, totalCount - passingCount);
  const passRatePct = totalCount > 0 ? Math.round((passingCount / totalCount) * 100) : 0;

  const kantorCount = participants.filter((p) => (p.penempatan || '').toLowerCase() === 'kantor').length;
  const lapanganCount = participants.filter((p) => (p.penempatan || '').toLowerCase() === 'lapangan').length;
  const unassignedCount = Math.max(0, totalCount - kantorCount - lapanganCount);

  const atRiskWarnings = earlyWarnings.filter((w) => w.riskLevel === 'Tinggi' || w.riskLevel === 'Sedang');

  // Weekly BPU trajectory strictly from live PostgreSQL weekly aggregation
  const weeklyBpu = useMemo(() => {
    if (Array.isArray(weeklyBpuFromDb) && weeklyBpuFromDb.length > 0) {
      return {
        labels: weeklyBpuFromDb.map((w) => w.label),
        data: weeklyBpuFromDb.map((w) => Number(w.value || 0))
      };
    }
    return {
      labels: ['Mgg -5', 'Mgg -4', 'Mgg -3', 'Mgg -2', 'Mgg -1', 'Minggu Ini'],
      data: [0, 0, 0, 0, 0, totalAkuisisi]
    };
  }, [weeklyBpuFromDb, totalAkuisisi]);

  // Attendance density heatmap (4 weeks x 6 days) strictly from live PostgreSQL aggregation
  const heatmapWeeks = useMemo(() => {
    if (Array.isArray(heatmapFromDb) && heatmapFromDb.length > 0) {
      return heatmapFromDb;
    }
    return [0, 1, 2, 3].map((wIdx) =>
      [0, 1, 2, 3, 4, 5].map((dIdx) =>
        dIdx === 5
          ? { isHoliday: true, tooltip: `Minggu ${wIdx + 1} • Akhir Pekan / Libur` }
          : { value: 0, tooltip: `Minggu ${wIdx + 1}, Hari ${dIdx + 1}: Belum ada data` }
      )
    );
  }, [heatmapFromDb]);

  if (loading && participants.length === 0) {
    return (
      <Layout>
        <CoordinatorDashboardSkeleton />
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
              Dashboard Koordinator — {getTimeGreeting()}, {user?.full_name?.split(' ')[0] || 'Koordinator'}
            </h1>
            <p className="text-xs text-[#A1A1AA] mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Membimbing <span className="font-semibold text-white tabular-nums">{totalCount} Anak Didik Aktif</span></span>
              <span className="text-[#63636E]">•</span>
              <span>{liveStats.activeBatchName}</span>
              <span className="text-[#63636E]">•</span>
              <span>Total Akuisisi <span className="font-semibold text-[#10B981] tabular-nums">{totalAkuisisi} BPU</span></span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setChatRecipientId(null);
                setChatModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] rounded-full text-xs font-medium text-[#A1A1AA] hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
              <span>Live Chat</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                if (loading) return;
                loadParticipants();
                loadEarlyWarnings();
                loadPendingLeaves();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] rounded-full text-xs font-medium text-[#A1A1AA] hover:text-white transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin text-[#10B981]' : ''}`} />
              <span>{loading ? 'Menyegarkan...' : 'Segarkan'}</span>
            </button>
            <Link
              to="/coordinator/grading"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white rounded-full text-xs font-semibold shadow-[0_0_18px_rgba(16,185,129,0.28)] transition whitespace-nowrap shrink-0 "
            >
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span>Kelola Penilaian</span>
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-[#E85432]/15 border border-[#E85432]/35 text-xs text-[#FCA5A5]">
            {error}
          </div>
        )}

        {/* =================================================================
            NEO-DARK BENTO 4-COLUMN GRID — KOORDINATOR (Spec Section 4C)
        ================================================================== */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch stagger-grid">
          {/* ROW 1 — KPI CARD 1: Total Anak Didik */}
          <div className="bento-card p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA] truncate">Total Anak Didik</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 shrink-0">
                Binaan Aktif
              </span>
            </div>
            <div className="my-3">
              <div className="text-[38px] font-normal text-white leading-[1.1] tabular-nums">
                <AnimatedNumber value={totalCount} />
              </div>
              <p className="text-[11px] text-[#63636E] mt-1.5 tabular-nums">
                Kantor <span className="text-white font-medium">{kantorCount}</span> • Lapangan <span className="text-[#10B981] font-medium">{lapanganCount}</span>
              </p>
            </div>
            <Link
              to="/coordinator/participants"
              className="text-[11px] font-medium text-[#10B981] hover:text-white inline-flex items-center gap-1"
            >
              <span>Kelola Daftar Peserta</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* ROW 1 — KPI CARD 2: Antrean Verifikasi BPU */}
          <div className="bento-card p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA] truncate">Antrean Verifikasi BPU</span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                pendingBpuCount > 0
                  ? 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
                  : 'bg-[#9AE636]/15 text-[#9AE636] border border-[#9AE636]/30'
              }`}>
                {pendingBpuCount > 0 ? 'Perlu Review' : 'Bersih'}
              </span>
            </div>
            <div className="my-3">
              <div className="text-[38px] font-normal text-white leading-[1.1] tabular-nums">
                <AnimatedNumber value={pendingBpuCount} />
              </div>
              <p className="text-[11px] text-[#63636E] mt-1.5">
                Bukti bayar &amp; kepesertaan menunggu validasi
              </p>
            </div>
            <Link
              to="/coordinator/bpu-acquisitions"
              className="text-[11px] font-medium text-[#A78BFA] hover:text-white inline-flex items-center gap-1"
            >
              <span>Buka Antrean BPU</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* ROW 1 — KPI CARD 3: Pengajuan Izin Pending (Balanced across md & xl, enriched with live status) */}
          <div className="bento-card p-5 md:col-span-2 xl:col-span-1 flex flex-col justify-between gap-3.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA] truncate">Pengajuan Izin Pending</span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                pendingLeaves.length > 0
                  ? 'bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/35'
                  : 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
              }`}>
                {pendingLeaves.length > 0 ? `${pendingLeaves.length} Menunggu` : 'Terkendali'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-3 items-center">
              <div>
                <div className="text-[38px] font-normal text-white leading-[1.1] tabular-nums">
                  <AnimatedNumber value={pendingLeaves.length} />
                </div>
                <p className="text-[11px] text-[#63636E] mt-1.5">
                  Izin / Sakit multi-hari (auto-override Alfa)
                </p>
              </div>

              <div className="bento-nested p-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#A1A1AA]">Batas Hari Kerja</span>
                  <span className="text-white font-semibold">Senin – Jumat</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#A1A1AA]">Status Antrean</span>
                  <span className={`font-semibold ${pendingLeaves.length > 0 ? 'text-[#F59E0B]' : 'text-[#10B981]'}`}>
                    {pendingLeaves.length > 0 ? 'Perlu Verifikasi' : 'Semua Terproses'}
                  </span>
                </div>
              </div>
            </div>

            <Link
              to="/coordinator/mentee-attendance"
              className="text-[11px] font-medium text-[#10B981] hover:text-white inline-flex items-center gap-1 transition-colors"
            >
              <span>Absensi &amp; Rekap A4</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* ROW 1-2 — COL 4 VERTICAL CARD: Heatmap Kehadiran Anak Didik + AI Forecast */}
          <div className="bento-card p-5 md:col-span-2 xl:col-span-1 xl:row-span-2 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-medium text-white truncate">Heatmap Kehadiran</h3>
                  <p className="text-[11px] text-[#A1A1AA] truncate">Kepadatan harian anak didik</p>
                </div>
                <span className="text-xs font-semibold text-[#10B981] tabular-nums shrink-0">
                  {liveStats.attendanceRate}%
                </span>
              </div>

              <AttendanceHeatmap weeks={heatmapWeeks} />

              {/* AI Forecast Callout */}
              <div className="p-3.5 rounded-xl bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#A78BFA]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>AI Forecast Tren Kehadiran</span>
                </div>
                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                  {liveStats.attendanceRate >= 85
                    ? `Kepatuhan presensi diproyeksikan stabil di kisaran ${liveStats.attendanceRate}% minggu depan. Hari Jumat cenderung sedikit menurun.`
                    : `Terdeteksi potensi penurunan kehadiran (${liveStats.attendanceRate}%). Disarankan kirim pengingat check-in sebelum 08:00 WIB.`}
                </p>
              </div>
            </div>

            <Link
              to="/coordinator/mentee-attendance"
              className="w-full py-2.5 px-4 rounded-xl bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.1] text-white font-semibold text-xs transition flex items-center justify-center gap-1.5"
            >
              <ClipboardCheck className="w-4 h-4 text-[#10B981]" />
              <span>Pantau &amp; Cetak Rekap A4</span>
            </Link>
          </div>

          {/* ROW 2 — COLS 1-2: Grafik Capaian BPU Lintas Minggu (Glowing Line/Area Chart) */}
          <div className="bento-card p-5 md:col-span-2 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-white truncate">Capaian Akuisisi BPU Lintas Minggu</h3>
                <p className="text-[11px] text-[#A1A1AA] truncate">Akumulasi akuisisi seluruh anak didik binaan</p>
              </div>
              <span className="text-[11px] font-semibold text-[#9AE636] bg-[#9AE636]/10 border border-[#9AE636]/30 px-2.5 py-1 rounded-full tabular-nums shrink-0">
                {totalAkuisisi} Total
              </span>
            </div>
            <GlowingLineChart
              labels={weeklyBpu.labels}
              data={weeklyBpu.data}
              label="Akuisisi BPU"
              accent="emerald"
              height={196}
              unit="peserta"
            />
          </div>

          {/* ROW 2 — COL 3: AI-Derived Early Warning Drop-Off */}
          <div className="bento-card p-5 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <ShieldAlert className="w-4 h-4 text-[#A78BFA] shrink-0" />
                <h3 className="text-sm font-medium text-white truncate">Early Warning AI</h3>
              </div>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                attentionCount > 0 || atRiskWarnings.length > 0
                  ? 'bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/35'
                  : 'bg-[#9AE636]/15 text-[#9AE636] border border-[#9AE636]/30'
              }`}>
                {Math.max(attentionCount, atRiskWarnings.length)} Perhatian
              </span>
            </div>

            <SegmentedBarComparison
              blocks={10}
              items={[
                {
                  label: `Optimal (≥${liveStats.passingMin})`,
                  value: passingCount,
                  target: Math.max(1, totalCount),
                  accent: 'positive',
                  displayValue: `${passingCount} org`
                },
                {
                  label: `Perhatian (<${liveStats.passingMin})`,
                  value: attentionCount,
                  target: Math.max(1, totalCount),
                  accent: 'negative',
                  displayValue: `${attentionCount} org`
                }
              ]}
            />

            {/* Warning Callout */}
            <div className="p-3 rounded-xl bg-[#E85432]/10 border border-[#E85432]/30 space-y-2">
              {atRiskWarnings.length > 0 ? (
                <>
                  <p className="text-[11px] font-semibold text-[#FCA5A5] truncate">
                    Prioritas Bimbingan: {atRiskWarnings[0].name}
                  </p>
                  <button
                    type="button"
                    onClick={() => openChatWith(atRiskWarnings[0].userId)}
                    className="text-[11px] font-semibold text-white hover:text-[#10B981] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>Hubungi via Chat Sekarang</span>
                  </button>
                </>
              ) : (
                <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                  Seluruh anak didik binaan berada pada jalur capaian yang terpantau aman.
                </p>
              )}
            </div>
          </div>

          {/* ROW 3 — COL 1: AI Spotlight Card */}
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
                Ringkasan Anomali Binaan
              </h3>
              <p className="text-xs text-white/85 leading-relaxed">
                Tanyakan ke Agent siapa anak didik yang paling butuh pendampingan BPU atau cek antrean izin &amp; sertifikat secara instan.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('open-bpjstk-ai', {
                    detail: { prompt: 'Ringkasan anak didik & pending approval' }
                  })
                )
              }
              className="w-full py-2.5 px-4 rounded-xl bg-white text-[#09090B] hover:bg-white/90 font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer "
            >
              <span>Tanya BPJSTK Agent</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* ROW 3 — COLS 2-3: Distribusi Penempatan Kantor vs Lapangan (Hatched Donut) + Quick Pending Leaves */}
          <div className="bento-card p-5 md:col-span-2 flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-white truncate">Distribusi Penempatan Kantor vs Lapangan</h3>
                <p className="text-[11px] text-[#A1A1AA] truncate">Sebaran penugasan &amp; persetujuan izin cepat</p>
              </div>
              <Link to="/coordinator/certificates" className="text-[11px] font-medium text-[#A78BFA] hover:text-white shrink-0">
                Sertifikat →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <HatchedDonutChart
                size={136}
                centerValue={totalCount}
                centerLabel="Peserta"
                segments={[
                  { label: 'Lapangan (BPU)', value: lapanganCount, color: '#10B981' },
                  { label: 'Kantor Cabang', value: kantorCount, color: '#8B5CF6' },
                  ...(unassignedCount > 0 ? [{ label: 'Lainnya', value: unassignedCount, color: '#1E1E24', hatched: true }] : [])
                ]}
              />

              {/* Quick Leave Approval Queue */}
              <div className="bento-nested p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-white">Antrean Izin Cepat</span>
                  <span className="text-[10px] text-[#A1A1AA] tabular-nums">{pendingLeaves.length} pending</span>
                </div>
                {pendingLeaves.length === 0 ? (
                  <p className="text-[11px] text-[#63636E] py-3 text-center">
                    Tidak ada pengajuan izin yang menunggu.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-40 overflow-y-auto overscroll-contain pr-1">
                    {pendingLeaves.slice(0, 4).map((lv) => (
                      <div key={lv.id} className="p-2.5 rounded-lg bg-[#121216] border border-white/[0.06] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{lv.participant_name}</p>
                          <p className="text-[10px] text-[#A1A1AA] truncate">{lv.leave_type} • {String(lv.start_date).slice(0, 10)}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openReviewModal(lv, 'Disetujui')}
                            aria-label="Setujui izin"
                            className="p-1.5 rounded-lg bg-[#10B981]/20 hover:bg-[#10B981] text-[#10B981] hover:text-[#09090B] transition cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openReviewModal(lv, 'Ditolak')}
                            aria-label="Tolak izin"
                            className="p-1.5 rounded-lg bg-[#E85432]/20 hover:bg-[#E85432] text-[#E85432] hover:text-white transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ROW 3 — COL 4: Radial Gauge Kelulusan Batch */}
          <div className="bento-card p-5 md:col-span-2 xl:col-span-1 flex flex-col items-center justify-between gap-2 min-w-0">
            <div className="w-full flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-white truncate">Kelulusan Batch</h3>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 tabular-nums">
                ≥ {liveStats.passingMin}
              </span>
            </div>
            <SegmentedRadialGauge
              value={passRatePct}
              max={100}
              segments={20}
              accent={passRatePct >= 75 ? 'emerald' : 'violet'}
              centerLabel={`${passRatePct}%`}
              subLabel={`${passingCount}/${totalCount} Lulus`}
              size={168}
            />
            <Link
              to="/coordinator/analysis"
              className="text-[11px] font-medium text-[#A1A1AA] hover:text-white inline-flex items-center gap-1"
            >
              <span>Analisis Metrik</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* Leave Review Modal via Portal */}
        {reviewModal.isOpen && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-50 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Verifikasi Pengajuan Izin"
            onClick={(e) => { if (e.target === e.currentTarget && !reviewModal.submitting) setReviewModal((p) => ({ ...p, isOpen: false })); }}
          >
            <div className="bg-[#121216] text-white border border-white/[0.12] rounded-[20px] max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08]">
                <h3 className="text-sm sm:text-base font-semibold text-white truncate">
                  {reviewModal.status === 'Disetujui' ? 'Setujui Pengajuan Izin' : 'Tolak Pengajuan Izin'}
                </h3>
                <button
                  type="button"
                  onClick={() => setReviewModal((p) => ({ ...p, isOpen: false }))}
                  aria-label="Tutup dialog"
                  className="w-8 h-8 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleConfirmReview} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                  <div className="bento-nested p-3 text-xs space-y-1">
                    <p className="font-semibold text-white">{reviewModal.leave?.participant_name}</p>
                    <p className="text-[#A1A1AA]">{reviewModal.leave?.leave_type}: {reviewModal.leave?.reason}</p>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1.5">Catatan Koordinator</label>
                    <textarea
                      rows={3}
                      value={reviewModal.note}
                      onChange={(e) => setReviewModal((p) => ({ ...p, note: e.target.value }))}
                      className="w-full rounded-xl bg-[#18181D] border border-white/[0.1] p-3 text-xs text-white focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                </div>
                <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewModal((p) => ({ ...p, isOpen: false }))}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#1E1E24] text-[#A1A1AA] hover:text-white text-xs font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={reviewModal.submitting}
                    className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition ${
                      reviewModal.status === 'Disetujui' ? 'bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B]' : 'bg-[#E85432] hover:bg-[#d64524]'
                    }`}
                  >
                    {reviewModal.submitting && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>{reviewModal.submitting ? 'Menyimpan...' : `Konfirmasi ${reviewModal.status}`}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

        {/* Live Chat Modal */}
        <Suspense fallback={null}>
          {chatModalOpen && (
            <LiveChatModal
              isOpen={chatModalOpen}
              onClose={() => setChatModalOpen(false)}
              defaultRecipientId={chatRecipientId}
            />
          )}
        </Suspense>
      </div>
    </Layout>
  );
};

export default CoordinatorDashboard;
