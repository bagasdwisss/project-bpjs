import React, { useState, useEffect, useContext, useMemo } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import dashboardService from '../../services/DashboardService';
import api from '../../services/api';
import SecurityPinModal from '../Common/SecurityPinModal';
import AnimatedNumber from '../Common/AnimatedNumber';
import { AdminDashboardSkeleton } from '../Common/PageSkeletons';
import { getTimeGreeting } from '../../utils/trueTime';
import {
  GlowingLineChart,
  SegmentedRadialGauge,
  SegmentedBarComparison,
  HatchedDonutChart
} from '../Common/BentoCharts';
import {
  RefreshCw, ShieldCheck, ShieldAlert, Wrench, Archive,
  Database, ArrowUpRight, Sparkles, Bot, ChevronRight,
  Lock, Activity, CheckCircle2, AlertTriangle, Loader2
} from 'lucide-react';

const AdminDashboard = () => {
  const { user } = useContext(AuthContext);
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState(null);

  // Enterprise Hardening, Security & Forensics Pulse States
  const [maintenance, setMaintenance] = useState({ is_active: false, message: '', estimated_end: null });
  const [updatingMaintenance, setUpdatingMaintenance] = useState(false);
  const [merkleStatus, setMerkleStatus] = useState(null);
  const [verifyingMerkle, setVerifyingMerkle] = useState(false);
  const [securityPinOpen, setSecurityPinOpen] = useState(false);
  const [pendingDangerousAction, setPendingDangerousAction] = useState(null);
  const [runningDangerousAction, setRunningDangerousAction] = useState(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState(null);

  // Live Telemetry, Circuit Breaker, Reissue, Comparison, Honeytoken & Jailed IPs
  const [healthInfo, setHealthInfo] = useState({ status: 'healthy', circuitState: 'CLOSED' });
  const [reissuePendingCount, setReissuePendingCount] = useState(0);
  const [securityCounts, setSecurityCounts] = useState({ honeytokens: 0, jailedIps: 0 });
  const [coordComparison, setCoordComparison] = useState([]);
  const [telemetrySeries, setTelemetrySeries] = useState([28, 34, 26, 41, 30, 24]);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const [dashRes, healthRes, reissueRes, honeyRes, jailRes, compRes, telRes] = await Promise.all([
        dashboardService.getAdminDashboard(),
        api.get('/health').catch(() => null),
        api.get('/admin/certificates/reissue-requests').catch(() => null),
        api.get('/admin/security/honeytoken-traps').catch(() => null),
        api.get('/admin/security/jailed-ips').catch(() => null),
        api.get('/admin/comparison').catch(() => null),
        api.get('/admin/telemetry/metrics').catch(() => null)
      ]);

      if (dashRes.success && dashRes.data) {
        setDashboardData(dashRes.data);
      }

      if (healthRes?.data) {
        setHealthInfo({
          status: healthRes.data.status || 'healthy',
          circuitState: healthRes.data.circuitBreaker?.state || 'CLOSED'
        });
      }

      const reissueList = Array.isArray(reissueRes?.data?.data) ? reissueRes.data.data : [];
      setReissuePendingCount(reissueList.length);

      const honeyList = Array.isArray(honeyRes?.data?.data) ? honeyRes.data.data : [];
      const jailList = Array.isArray(jailRes?.data?.data) ? jailRes.data.data : [];
      setSecurityCounts({ honeytokens: honeyList.length, jailedIps: jailList.length });

      const compPayload = compRes?.data?.data;
      const compList = Array.isArray(compPayload)
        ? compPayload
        : (Array.isArray(compPayload?.coordinatorComparison) && compPayload.coordinatorComparison.length > 0
          ? compPayload.coordinatorComparison
          : (Array.isArray(compPayload?.batchComparison) ? compPayload.batchComparison : []));
      setCoordComparison(compList.slice(0, 5));

      const perf = telRes?.data?.data?.performance || telRes?.data?.data || {};
      const p50 = Number(perf.p50LatencyMs ?? perf.avgLatencyMs ?? 0);
      const avg = Number(perf.avgLatencyMs ?? p50 ?? 0);
      const p95 = Number(perf.p95LatencyMs ?? avg ?? 0);
      const p99 = Number(perf.p99LatencyMs ?? p95 ?? 0);
      const maxL = Number(perf.maxLatencyMs ?? p99 ?? 0);
      const minL = Number(perf.minLatencyMs ?? Math.min(p50, avg) ?? 0);
      if (p95 > 0 || avg > 0) {
        setTelemetrySeries([
          Math.max(1, Math.round(minL || avg)),
          Math.max(1, Math.round(p50 || avg)),
          Math.max(1, Math.round(avg || p50)),
          Math.max(1, Math.round(p95 || avg)),
          Math.max(1, Math.round(p99 || p95)),
          Math.max(1, Math.round(p95 || maxL || avg))
        ]);
      }
    } catch (err) {
      console.error('Error fetching admin dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMaintenance = async () => {
    try {
      const res = await api.get('/admin/system/maintenance');
      if (res.data?.success) {
        setMaintenance(res.data.data);
      }
    } catch (e) {
      console.warn('Could not load maintenance settings:', e);
    }
  };

  useEffect(() => {
    fetchDashboard();
    fetchMaintenance();
  }, []);

  const handleToggleMaintenance = async () => {
    if (updatingMaintenance) return;
    const nextState = !maintenance.is_active;
    setUpdatingMaintenance(true);
    try {
      const res = await api.put('/admin/system/maintenance', {
        is_active: nextState,
        message: maintenance.message || 'Sistem Absensi & Nilai BPJSTK sedang dalam pemeliharaan berkala untuk peningkatan infrastruktur.',
        estimated_end: maintenance.estimated_end
      });
      if (res.data?.success) {
        setMaintenance(res.data.data);
        setActionSuccessMsg(`Mode Pemeliharaan berhasil ${nextState ? 'diaktifkan' : 'dinonaktifkan'}.`);
        setTimeout(() => setActionSuccessMsg(null), 4000);
      }
    } catch (err) {
      console.error('Failed to toggle maintenance mode:', err);
    } finally {
      setUpdatingMaintenance(false);
    }
  };

  const handleVerifyMerkle = async () => {
    if (verifyingMerkle) return;
    setVerifyingMerkle(true);
    try {
      const res = await api.get('/admin/audit-trail/verify');
      if (res.data?.success) {
        setMerkleStatus(res.data.data);
      }
    } catch (err) {
      console.error('Failed to verify Merkle chain:', err);
    } finally {
      setVerifyingMerkle(false);
    }
  };

  const executeDangerousAction = async (actionType, pinToken) => {
    if (runningDangerousAction) return;
    setRunningDangerousAction(actionType);
    const authHeaders = pinToken ? { headers: { 'x-security-pin': pinToken } } : {};
    try {
      if (actionType === 'VACUUM') {
        const res = await api.post('/admin/maintenance/vacuum', {}, authHeaders);
        if (res.data?.success) {
          setActionSuccessMsg(res.data.message);
          toast.success(res.data.message || 'VACUUM & optimasi database selesai.');
          setTimeout(() => setActionSuccessMsg(null), 5000);
        } else {
          toast.error(res.data?.message || 'Gagal menjalankan VACUUM database.');
        }
      } else if (actionType === 'ARCHIVE') {
        const res = await api.post(
          '/admin/maintenance/archive',
          { chatRetentionDays: 90, logRetentionDays: 180 },
          authHeaders
        );
        if (res.data?.success) {
          setActionSuccessMsg(res.data.message);
          toast.success(res.data.message || 'Cold Storage Archival berhasil dijalankan.');
          setTimeout(() => setActionSuccessMsg(null), 5000);
        } else {
          toast.error(res.data?.message || 'Gagal menjalankan Cold Storage Archival.');
        }
      }
    } catch (e) {
      console.error(`${actionType} error:`, e);
      toast.error(
        e.response?.data?.message ||
        (actionType === 'VACUUM' ? 'Gagal menjalankan VACUUM database.' : 'Gagal menjalankan Cold Storage Archival.')
      );
    } finally {
      setRunningDangerousAction(null);
    }
  };

  const stats = dashboardData?.stats || {
    totalUsers: 0,
    activeParticipants: 0,
    totalCoordinators: 0,
    totalAdmins: 1,
    totalBatches: 0,
    attendanceRate: 0,
    terlambatCount: 0,
    izinSakitCount: 0,
    passRate: 0
  };

  const activities = dashboardData?.recent_activities || [];

  const isMerkleValid = merkleStatus ? Boolean(merkleStatus.isValid ?? merkleStatus.valid) : null;

  const systemHealthScore = useMemo(() => {
    let score = 100;
    if (healthInfo.circuitState !== 'CLOSED') score -= 35;
    if (maintenance.is_active) score -= 10;
    if (isMerkleValid === false) score -= 30;
    if (securityCounts.jailedIps > 10) score -= 5;
    return Math.max(20, score);
  }, [healthInfo, maintenance.is_active, isMerkleValid, securityCounts.jailedIps]);

  const coordinatorBars = useMemo(() => {
    if (coordComparison.length > 0) {
      return coordComparison.map((c) => {
        const scoreVal = Math.round(Number(c.avg_score ?? c.avgScore ?? c.average_score ?? c.avg_nilai ?? 0));
        return {
          label: c.coordinator_name || c.batchName || c.full_name || 'Koordinator',
          value: scoreVal,
          target: 100,
          displayValue: c.mentees_count !== undefined ? `${scoreVal} (${c.mentees_count} org)` : `${scoreVal}`
        };
      });
    }
    return [
      { label: 'Tingkat Kelulusan', value: Number(stats.passRate || 0), target: 100, displayValue: `${stats.passRate || 0}%` },
      { label: 'Kepatuhan Presensi', value: Number(stats.attendanceRate || 0), target: 100, displayValue: `${stats.attendanceRate || 0}%` },
      { label: 'Aktivitas Batch', value: Math.min(100, Number(stats.totalBatches || 1) * 40), target: 100, displayValue: `${stats.totalBatches || 0} batch` }
    ];
  }, [coordComparison, stats]);

  if (loading && !dashboardData) {
    return (
      <Layout>
        <AdminDashboardSkeleton />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Top Greeting & System Status Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-1">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-[22px] font-semibold text-white tracking-tight leading-snug">
              Dashboard Administrator — {getTimeGreeting()}, {user?.full_name?.split(' ')[0] || 'Admin'}
            </h1>
            <p className="text-xs text-[#A1A1AA] mt-1 tabular-nums leading-relaxed">
              <span className="font-semibold text-white">{stats.totalUsers} Akun Terdaftar</span> • <span className="font-semibold text-[#10B981]">{stats.activeParticipants} Peserta Aktif</span> • {stats.totalBatches} Batch • Circuit Breaker <span className="font-mono text-[#10B981]">{healthInfo.circuitState}</span>
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={fetchDashboard}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] rounded-full text-xs font-medium text-[#A1A1AA] hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#10B981]' : ''}`} />
              <span>{loading ? 'Menyegarkan...' : 'Segarkan'}</span>
            </button>
            <div className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 border ${
              healthInfo.circuitState === 'CLOSED'
                ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/35'
                : 'bg-[#E85432]/15 text-[#E85432] border-[#E85432]/35'
            }`}>
              <span className={`w-2 h-2 rounded-full ${
                healthInfo.circuitState === 'CLOSED' ? 'bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.8)]' : 'bg-[#E85432]'
              }`} />
              <span>{healthInfo.circuitState === 'CLOSED' ? 'Sistem Online' : 'Degraded'}</span>
            </div>
          </div>
        </div>

        {actionSuccessMsg && (
          <div className="p-3.5 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 text-[#6EE7B7] text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
            <span>{actionSuccessMsg}</span>
          </div>
        )}

        {/* =================================================================
            NEO-DARK BENTO 4-COLUMN GRID — ADMINISTRATOR (Spec Section 4D)
        ================================================================== */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch stagger-grid">
          {/* ROW 1 — KPI CARD 1: Pengguna Aktif */}
          <div className="bento-card p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA] truncate">Pengguna Aktif</span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 tabular-nums shrink-0">
                {stats.totalBatches} Batch
              </span>
            </div>
            <div className="my-3">
              <div className="text-[38px] font-normal text-white leading-[1.1] tabular-nums">
                <AnimatedNumber value={stats.totalUsers} />
              </div>
              <p className="text-[11px] text-[#63636E] mt-1.5 tabular-nums">
                Peserta <span className="text-white font-medium">{stats.activeParticipants}</span> • Koor <span className="text-[#A78BFA] font-medium">{stats.totalCoordinators}</span> • Admin <span className="text-[#10B981] font-medium">{stats.totalAdmins ?? 1}</span>
              </p>
            </div>
            <Link
              to="/admin/users"
              className="text-[11px] font-medium text-[#10B981] hover:text-white inline-flex items-center gap-1"
            >
              <span>Kelola Pengguna</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* ROW 1 — KPI CARD 2: Presensi Hari Ini */}
          <div className="bento-card p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA] truncate">Presensi Hari Ini</span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                (stats.attendanceRate ?? 0) >= 85
                  ? 'bg-[#9AE636]/15 text-[#9AE636] border border-[#9AE636]/30'
                  : 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
              }`}>
                Target 95%
              </span>
            </div>
            <div className="my-3">
              <div className="text-[38px] font-normal text-white leading-[1.1] tabular-nums">
                <AnimatedNumber value={stats.attendanceRate ?? 0} />%
              </div>
              <p className="text-[11px] text-[#63636E] mt-1.5 tabular-nums">
                Terlambat <span className="text-[#F59E0B] font-medium">{stats.terlambatCount ?? 0}</span> • Izin/Sakit <span className="text-white font-medium">{stats.izinSakitCount ?? 0}</span>
              </p>
            </div>
            <Link
              to="/admin/work-schedule"
              className="text-[11px] font-medium text-[#10B981] hover:text-white inline-flex items-center gap-1"
            >
              <span>Atur Jadwal &amp; Libur</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* ROW 1 — KPI CARD 3: Permohonan Reissue Sertifikat */}
          <div className="bento-card p-5 md:col-span-2 xl:col-span-1 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#A1A1AA] truncate">Reissue Sertifikat</span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums shrink-0 ${
                reissuePendingCount > 0
                  ? 'bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/35'
                  : 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30'
              }`}>
                {reissuePendingCount > 0 ? 'Butuh Aksi' : 'Nol Antrean'}
              </span>
            </div>
            <div className="my-3">
              <div className="text-[38px] font-normal text-white leading-[1.1] tabular-nums">
                <AnimatedNumber value={reissuePendingCount} />
              </div>
              <p className="text-[11px] text-[#63636E] mt-1.5">
                Protokol hapus bersih anti-fraud sertifikat
              </p>
            </div>
            <Link
              to="/admin/monitoring"
              className="text-[11px] font-medium text-[#A78BFA] hover:text-white inline-flex items-center gap-1"
            >
              <span>Tinjau di Monitoring</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* ROW 1-2 — COL 4 VERTICAL CARD: Security & Forensics Pulse */}
          <div className="bento-card p-5 md:col-span-2 xl:col-span-1 xl:row-span-2 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-3.5 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-white truncate">Security &amp; Forensics Pulse</h3>
                <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
              </div>

              {/* Merkle Hash Chain Status */}
              <div className="bento-nested p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#A1A1AA] font-medium">Merkle Hash Chain</span>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                    isMerkleValid === false
                      ? 'bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/35'
                      : 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35'
                  }`}>
                    {merkleStatus ? (isMerkleValid ? 'Verified Utuh' : 'Tamper Alert!') : 'Siap Audit'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleVerifyMerkle}
                  disabled={verifyingMerkle}
                  className="w-full py-2 px-3 rounded-lg bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] text-[11px] font-semibold text-white transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed multiline whitespace-normal text-center inline-flex items-center justify-center gap-1.5"
                >
                  {verifyingMerkle && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-[#10B981]" />}
                  <span>{verifyingMerkle ? 'Memverifikasi SHA-256...' : 'Verifikasi Rantai Audit'}</span>
                </button>
              </div>

              {/* Neon DB Circuit Breaker & Intrusion Counters */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="bento-nested p-3 min-w-0">
                  <p className="text-[10px] text-[#63636E] uppercase tracking-wider truncate">Circuit DB</p>
                  <p className={`text-sm font-semibold font-mono mt-1 truncate ${
                    healthInfo.circuitState === 'CLOSED' ? 'text-[#10B981]' : 'text-[#E85432]'
                  }`}>
                    {healthInfo.circuitState}
                  </p>
                </div>
                <div className="bento-nested p-3 min-w-0">
                  <p className="text-[10px] text-[#63636E] uppercase tracking-wider truncate">Honeytoken</p>
                  <p className="text-sm font-semibold text-[#F59E0B] tabular-nums mt-1 truncate">
                    {securityCounts.honeytokens} <span className="text-[10px] font-normal text-[#63636E]">trap</span>
                  </p>
                </div>
                <div className="bento-nested p-3 col-span-2 flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldAlert className="w-4 h-4 text-[#E85432] shrink-0" />
                    <span className="text-xs text-[#A1A1AA] truncate">IP Terblokir (Jailed IPs)</span>
                  </div>
                  <span className="text-sm font-semibold text-white tabular-nums shrink-0">{securityCounts.jailedIps}</span>
                </div>
              </div>

              {/* High-Risk Admin Controls (Maintenance + PIN-protected DB Ops) */}
              <div className="bento-nested p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-white flex items-center gap-1.5 min-w-0">
                    <Wrench className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                    <span className="truncate">Maintenance Mode</span>
                  </span>
                  <button
                    type="button"
                    disabled={updatingMaintenance}
                    onClick={handleToggleMaintenance}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition cursor-pointer shrink-0 inline-flex items-center gap-1 disabled:opacity-60 disabled:cursor-not-allowed ${
                      maintenance.is_active
                        ? 'bg-[#E85432] text-white'
                        : 'bg-[#1E1E24] text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {updatingMaintenance && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                    <span>{updatingMaintenance ? 'Menyimpan...' : (maintenance.is_active ? 'AKTIF' : 'OFF')}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={Boolean(runningDangerousAction)}
                    onClick={() => {
                      if (runningDangerousAction) return;
                      setPendingDangerousAction('VACUUM');
                      setSecurityPinOpen(true);
                    }}
                    className="py-2 px-2.5 rounded-lg bg-[#121216] hover:bg-[#E85432]/15 border border-white/[0.08] hover:border-[#E85432]/40 text-[11px] font-medium text-[#A1A1AA] hover:text-white transition flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {runningDangerousAction === 'VACUUM' ? (
                      <Loader2 className="w-3 h-3 text-[#E85432] animate-spin shrink-0" />
                    ) : (
                      <Database className="w-3 h-3 text-[#E85432] shrink-0" />
                    )}
                    <span>{runningDangerousAction === 'VACUUM' ? 'Memproses...' : 'VACUUM'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(runningDangerousAction)}
                    onClick={() => {
                      if (runningDangerousAction) return;
                      setPendingDangerousAction('ARCHIVE');
                      setSecurityPinOpen(true);
                    }}
                    className="py-2 px-2.5 rounded-lg bg-[#121216] hover:bg-[#E85432]/15 border border-white/[0.08] hover:border-[#E85432]/40 text-[11px] font-medium text-[#A1A1AA] hover:text-white transition flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {runningDangerousAction === 'ARCHIVE' ? (
                      <Loader2 className="w-3 h-3 text-[#F59E0B] animate-spin shrink-0" />
                    ) : (
                      <Archive className="w-3 h-3 text-[#F59E0B] shrink-0" />
                    )}
                    <span>{runningDangerousAction === 'ARCHIVE' ? 'Mengarsip...' : 'Archive'}</span>
                  </button>
                </div>
              </div>
            </div>

            <Link
              to="/admin/monitoring"
              className="w-full py-2.5 px-4 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white font-semibold text-xs transition flex items-center justify-center gap-1.5 text-center"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Buka Pusat Forensik</span>
            </Link>
          </div>

          {/* ROW 2 — COLS 1-2: Telemetri Latensi API & Aktivitas Sistem (Glowing Line Chart) */}
          <div className="bento-card p-5 md:col-span-2 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-white truncate">Telemetri Latensi API &amp; Aktivitas Sistem</h3>
                <p className="text-[11px] text-[#A1A1AA] truncate">Profil respons Serverless API &amp; Neon PostgreSQL (ms)</p>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A78BFA] bg-[#8B5CF6]/15 border border-[#8B5CF6]/35 px-2.5 py-1 rounded-full tabular-nums shrink-0">
                <Activity className="w-3 h-3 shrink-0" />
                {telemetrySeries[telemetrySeries.length - 1]} ms
              </span>
            </div>
            <GlowingLineChart
              labels={['Min', 'P50', 'Avg', 'P95', 'P99', 'Live']}
              data={telemetrySeries}
              label="Latensi API"
              accent="violet"
              height={196}
              unit="ms"
            />
          </div>

          {/* ROW 2 — COL 3: Komparasi Performa Koordinator (Segmented Bars) */}
          <div className="bento-card p-5 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-white truncate">Performa Koordinator</h3>
              <Link to="/admin/reports" className="text-[11px] text-[#10B981] hover:underline shrink-0">
                Laporan
              </Link>
            </div>
            <SegmentedBarComparison items={coordinatorBars} blocks={10} />
          </div>

          {/* ROW 3 — COL 1: AI System Summary Spotlight */}
          <div className="bento-ai-spotlight p-5 flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider bg-black/25 px-2.5 py-1 rounded-full text-white">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  AI System Summary
                </span>
                <Bot className="w-4 h-4 text-white/80 shrink-0" />
              </div>
              <h3 className="text-base font-semibold text-white leading-snug">
                Asisten Audit &amp; Operasional Admin
              </h3>
              <p className="text-xs text-white/85 leading-relaxed">
                Dapatkan rangkuman harian anomali keamanan 24 jam, status reissue sertifikat, dan kepatuhan jadwal langsung dari database.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('open-bpjstk-ai', {
                    detail: { prompt: 'Ringkasan sistem, anomali & reissue hari ini' }
                  })
                )
              }
              className="w-full py-2.5 px-4 rounded-xl bg-white text-[#09090B] hover:bg-white/90 font-semibold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer multiline whitespace-normal text-center"
            >
              <span>Jalankan Audit AI</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>

          {/* ROW 3 — COLS 2-3: Distribusi Role & Batch (Donut Chart) + Recent Activity */}
          <div className="bento-card p-5 md:col-span-2 flex flex-col justify-between gap-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-white truncate">Distribusi Role &amp; Log Aktivitas Terkini</h3>
                <p className="text-[11px] text-[#A1A1AA] truncate">Komposisi akun terverifikasi &amp; jejak forensik terbaru</p>
              </div>
              <Link to="/admin/batches" className="text-[11px] font-medium text-[#10B981] hover:text-white shrink-0">
                Kelola Batch →
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="min-w-0">
                <HatchedDonutChart
                  size={136}
                  centerValue={stats.totalUsers}
                  centerLabel="Akun"
                  segments={[
                    { label: 'Peserta Magang', value: stats.activeParticipants || 0, color: '#10B981' },
                    { label: 'Koordinator', value: stats.totalCoordinators || 0, color: '#8B5CF6' },
                    { label: 'Administrator', value: stats.totalAdmins ?? 1, color: '#F59E0B', hatched: false }
                  ]}
                />
              </div>

              {/* Compact Recent Forensic Activity List */}
              <div className="bento-nested p-3.5 space-y-2 min-w-0">
                <span className="text-[11px] font-semibold text-white block">Aktivitas Terbaru</span>
                {activities.length === 0 ? (
                  <p className="text-[11px] text-[#63636E] py-3 text-center">Belum ada log aktivitas baru.</p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto overscroll-contain pr-1">
                    {activities.slice(0, 4).map((act, idx) => (
                      <div key={act.log_id || idx} className="p-2 rounded-lg bg-[#121216] border border-white/[0.06] flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-white truncate">{act.activity_type || 'SYSTEM_EVENT'}</p>
                          <p className="text-[10px] text-[#A1A1AA] truncate">{act.full_name || act.details || '-'}</p>
                        </div>
                        {act.is_anomaly && <AlertTriangle className="w-3.5 h-3.5 text-[#E85432] shrink-0" />}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ROW 3 — COL 4: System Health Score (Segmented Radial Gauge) */}
          <div className="bento-card p-5 md:col-span-2 xl:col-span-1 flex flex-col items-center justify-between gap-2 min-w-0">
            <div className="w-full flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-white truncate">System Health</h3>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 shrink-0">
                Enterprise
              </span>
            </div>
            <SegmentedRadialGauge
              value={systemHealthScore}
              max={100}
              segments={20}
              accent={systemHealthScore >= 85 ? 'emerald' : 'violet'}
              centerLabel={`${systemHealthScore}%`}
              subLabel={healthInfo.circuitState === 'CLOSED' ? 'Optimal' : 'Perlu Cek'}
              size={168}
            />
            <Link
              to="/admin/backup"
              className="text-[11px] font-medium text-[#A1A1AA] hover:text-white inline-flex items-center gap-1"
            >
              <span>Backup &amp; Sandbox</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        {/* High-Risk Two-Person Rule Security PIN Modal */}
        <SecurityPinModal
          isOpen={securityPinOpen}
          actionType={pendingDangerousAction || 'ANY'}
          onClose={() => {
            setSecurityPinOpen(false);
            setPendingDangerousAction(null);
          }}
          onSuccess={(pinToken) => {
            if (pendingDangerousAction) executeDangerousAction(pendingDangerousAction, pinToken);
          }}
          title={pendingDangerousAction === 'VACUUM' ? 'Otorisasi VACUUM Database Neon' : 'Otorisasi Cold Storage Archival'}
          actionDescription={
            pendingDangerousAction === 'VACUUM'
              ? 'Menjalankan operasi pembersihan blok mati dan optimasi tabel PostgreSQL secara langsung.'
              : 'Memindahkan log aktivitas dan pesan lama ke tabel arsip Cold Storage.'
          }
        />
      </div>
    </Layout>
  );
};

export default AdminDashboard;
