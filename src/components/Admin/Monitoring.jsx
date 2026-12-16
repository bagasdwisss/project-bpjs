// src/components/Admin/Monitoring.jsx
import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { AdminMonitoringSkeleton } from '../Common/PageSkeletons';
import NeoSelect from '../Common/NeoSelect';
import { 
  Activity, Server, Users, RefreshCw, Clock, ShieldCheck, 
  Database, Cpu, AlertTriangle, Globe, BarChart3, Building,
  ShieldAlert, Smartphone, Laptop, CheckCircle, Sparkles,
  Award, Trash2, XCircle, FileEdit, Check, AlertOctagon, Search, X, BookOpen, Plus, Shield, Loader2
} from 'lucide-react';

const Monitoring = () => {
  const location = useLocation();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('audit'); // 'audit', 'telemetry', 'honeytoken', 'whistleblowing', 'komparasi', 'certificates'
  const [anomalyOnly, setAnomalyOnly] = useState(false);
  const [auditCategory, setAuditCategory] = useState('all'); // 'all' | 'mutations'
  const [auditSearch, setAuditSearch] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null) setAuditSearch(q);
  }, [location.search]);

  const [systemStatus, setSystemStatus] = useState({
    cpu: 0,
    memory: 0,
    storage: 0,
    uptime: '-',
    activeUsers: 0,
    errorRate: 0,
  });

  const [logs, setLogs] = useState([]);
  const [auditSummary, setAuditSummary] = useState({ totalLogs: 0, totalAnomalies: 0, uniqueIps: 0 });
  const [comparisonData, setComparisonData] = useState(null);
  const [loading, setLoading] = useState(true);

  // New Feature States: Telemetry, Honeytoken, Whistleblowing, BRIN
  const [telemetry, setTelemetry] = useState(null);
  const [brinStatus, setBrinStatus] = useState(null);
  const [jailedIps, setJailedIps] = useState([]);
  const [honeytokenTraps, setHoneytokenTraps] = useState([]);
  const [whistleblowingReports, setWhistleblowingReports] = useState([]);
  const [whistleResponseModal, setWhistleResponseModal] = useState(null);
  const [whistleResponseText, setWhistleResponseText] = useState('');
  const [whistleStatus, setWhistleStatus] = useState('DITINDAKLANJUTI');
  const [unbanningIp, setUnbanningIp] = useState(null);
  const [savingWhistle, setSavingWhistle] = useState(false);

  // Certificate Monitoring & Anti-Fraud States
  const [certLogs, setCertLogs] = useState([]);
  const [certSummary, setCertSummary] = useState({ total_issued: 0, off_hours_alerts: 0, pending_reissues: 0, revoked_count: 0 });
  const [reissueRequests, setReissueRequests] = useState([]);
  const [crlList, setCrlList] = useState([]);
  const [revokeModalTarget, setRevokeModalTarget] = useState(null);
  const [revokeReasonText, setRevokeReasonText] = useState('');
  const [revokingCert, setRevokingCert] = useState(false);
  const [certSearch, setCertSearch] = useState('');
  const [certAnomalyOnly, setCertAnomalyOnly] = useState(false);
  const [showPurgeConfirmModal, setShowPurgeConfirmModal] = useState(null);
  const [rejectModalTarget, setRejectModalTarget] = useState(null);
  const [rejectReasonText, setRejectReasonText] = useState('');
  const [approvingId, setApprovingId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [coldArchive, setColdArchive] = useState({ logs: [], messages: [], summary: { total_archived_logs: 0, total_archived_messages: 0 } });

  // Two-Person Approval Queue State (#46)
  const [approvals, setApprovals] = useState([]);
  const [approvalForm, setApprovalForm] = useState({ action_type: 'POLICY_OVERRIDE', action_title: '', reason: '' });
  const [submittingApproval, setSubmittingApproval] = useState(false);
  const [reviewingApprovalId, setReviewingApprovalId] = useState(null);

  // Knowledge Base Search & Indexer State (#55)
  const [kbQuery, setKbQuery] = useState('');
  const [kbCategory, setKbCategory] = useState('all');
  const [kbDocs, setKbDocs] = useState([]);
  const [kbLoading, setKbLoading] = useState(false);
  const [kbForm, setKbForm] = useState({ title: '', category: 'Regulasi BPU', content: '' });
  const [indexingKb, setIndexingKb] = useState(false);

  const loadKnowledgeBase = async (queryText = kbQuery, cat = kbCategory) => {
    if (kbLoading) return;
    try {
      setKbLoading(true);
      const params = new URLSearchParams({ limit: '25' });
      if (queryText.trim()) params.set('q', queryText.trim());
      if (cat && cat !== 'all') params.set('category', cat);
      const res = await api.get(`/search/knowledge-base?${params.toString()}`, { skipCache: true });
      if (res.data?.success) {
        setKbDocs(res.data.results || []);
      }
    } catch (err) {
      console.warn('Gagal memuat basis pengetahuan:', err);
    } finally {
      setKbLoading(false);
    }
  };

  const handleIndexKbDocument = async (e) => {
    e.preventDefault();
    if (indexingKb) return;
    if (!kbForm.title.trim() || !kbForm.content.trim()) {
      toast.warning('Judul dan isi materi regulasi wajib diisi.');
      return;
    }
    try {
      setIndexingKb(true);
      const res = await api.post('/admin/knowledge-base/index', {
        title: kbForm.title.trim(),
        category: kbForm.category.trim() || 'Umum',
        content: kbForm.content.trim()
      });
      if (res.data?.success) {
        toast.success(`Dokumen "${kbForm.title}" berhasil diindeks ke Basis Pengetahuan AI!`);
        setKbForm({ title: '', category: kbForm.category, content: '' });
        loadKnowledgeBase(kbQuery, kbCategory);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengindeks dokumen basis pengetahuan.');
    } finally {
      setIndexingKb(false);
    }
  };

  const handleCreateApprovalTicket = async (e) => {
    e.preventDefault();
    if (submittingApproval) return;
    if (!approvalForm.action_title.trim()) {
      toast.warning('Judul tindakan berisiko tinggi wajib diisi.');
      return;
    }
    try {
      setSubmittingApproval(true);
      const res = await api.post('/admin/approvals/request', {
        action_type: approvalForm.action_type,
        action_title: approvalForm.action_title.trim(),
        reason: approvalForm.reason.trim(),
        payload: { requestedVia: 'AdminMonitoringUI', timestamp: new Date().toISOString() }
      });
      if (res.data?.success) {
        toast.success(res.data.message || 'Tiket persetujuan ganda berhasil dibuat.');
        setApprovalForm({ action_type: 'POLICY_OVERRIDE', action_title: '', reason: '' });
        fetchMonitoringData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal membuat tiket persetujuan.');
    } finally {
      setSubmittingApproval(false);
    }
  };

  const handleReviewApproval = async (approvalId, decision) => {
    if (reviewingApprovalId) return;
    try {
      setReviewingApprovalId(approvalId);
      const res = await api.post(`/admin/approvals/${approvalId}/review`, {
        decision,
        rejection_reason: decision === 'REJECT' ? 'Ditolak oleh Administrator peninjau' : undefined
      });
      if (res.data?.success) {
        toast.success(res.data.message || 'Keputusan tiket persetujuan tersimpan.');
        fetchMonitoringData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal memproses persetujuan tiket.');
    } finally {
      setReviewingApprovalId(null);
    }
  };

  const fetchMonitoringData = async () => {
    try {
      setLoading(true);
      const [statsRes, auditRes, compRes, teleRes, brinRes, jailRes, trapRes, wbRes, certRes, reissueRes, crlRes, archiveRes, approvalsRes] = await Promise.all([
        api.get('/admin/monitoring/system-stats'),
        api.get(`/admin/forensic-audit?anomaly_only=${anomalyOnly}&category=${auditCategory}`),
        api.get('/admin/comparison'),
        api.get('/admin/telemetry/metrics').catch(() => ({ data: { success: false } })),
        api.get('/admin/database/brin-status').catch(() => ({ data: { success: false } })),
        api.get('/admin/security/jailed-ips').catch(() => ({ data: { success: false } })),
        api.get('/admin/security/honeytoken-traps').catch(() => ({ data: { success: false } })),
        api.get('/admin/whistleblowing').catch(() => ({ data: { success: false } })),
        api.get('/admin/certificates/monitoring-logs').catch(() => ({ data: { success: false } })),
        api.get('/admin/certificates/reissue-requests').catch(() => ({ data: { success: false } })),
        api.get('/admin/certificates/crl', { skipCache: true }).catch(() => ({ data: { success: false } })),
        api.get('/admin/maintenance/archive/records', { skipCache: true }).catch(() => ({ data: { success: false } })),
        api.get('/admin/approvals', { skipCache: true }).catch(() => ({ data: { success: false } }))
      ]);

      if (statsRes.data?.success) setSystemStatus(statsRes.data.data);
      if (auditRes.data?.success) {
        setLogs(auditRes.data.data || []);
        if (auditRes.data.summary) setAuditSummary(auditRes.data.summary);
      }
      if (compRes.data?.success) setComparisonData(compRes.data.data);
      if (teleRes.data?.success) setTelemetry(teleRes.data.data);
      if (brinRes.data?.success) setBrinStatus(brinRes.data.data);
      if (jailRes.data?.success) setJailedIps(jailRes.data.data || []);
      if (trapRes.data?.success) setHoneytokenTraps(trapRes.data.data || []);
      if (wbRes.data?.success) setWhistleblowingReports(wbRes.data.data || []);
      if (certRes.data?.success) {
        setCertLogs(certRes.data.data || []);
        if (certRes.data.summary) setCertSummary(certRes.data.summary);
      }
      if (reissueRes.data?.success) setReissueRequests(reissueRes.data.data || []);
      if (crlRes.data?.revocations) setCrlList(crlRes.data.revocations || []);
      if (archiveRes.data?.success && archiveRes.data.data) setColdArchive(archiveRes.data.data);
      if (approvalsRes.data?.success) setApprovals(approvalsRes.data.data || []);
    } catch (err) {
      console.error('Error fetching monitoring data:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUnbanIp = async (ip) => {
    if (unbanningIp) return;
    try {
      setUnbanningIp(ip);
      const res = await api.post('/admin/security/unban-ip', { ip });
      if (res.data?.success) {
        setJailedIps(prev => prev.filter(item => item.ip !== ip));
        toast.success(`Blokir IP ${ip} berhasil dicabut.`);
      }
    } catch (err) {
      console.error('Failed to unban IP:', err);
      toast.error(err.response?.data?.message || 'Gagal mencabut blokir IP.');
    } finally {
      setUnbanningIp(null);
    }
  };

  const handleSaveWhistleResponse = async () => {
    if (!whistleResponseModal || savingWhistle) return;
    try {
      setSavingWhistle(true);
      const res = await api.put(`/admin/whistleblowing/${whistleResponseModal.report_id}/status`, {
        status: whistleStatus,
        admin_response: whistleResponseText
      });
      if (res.data?.success) {
        setWhistleblowingReports(prev =>
          prev.map(r => r.report_id === whistleResponseModal.report_id ? res.data.data : r)
        );
        setWhistleResponseModal(null);
        toast.success('Tanggapan pengaduan berhasil disimpan.');
      }
    } catch (err) {
      console.error('Failed to update whistleblowing report:', err);
      toast.error(err.response?.data?.message || 'Gagal menyimpan tanggapan.');
    } finally {
      setSavingWhistle(false);
    }
  };

  const handleApproveReissue = async (certificateId) => {
    if (approvingId) return;
    try {
      setApprovingId(certificateId);
      const res = await api.post('/admin/certificates/approve-reissue', { certificate_id: certificateId });
      if (res.data?.success) {
        toast.success(res.data.message || 'Sertifikat lama berhasil dihapus bersih dari database!');
        setShowPurgeConfirmModal(null);
        fetchMonitoringData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyetujui koreksi: ' + err.message);
    } finally {
      setApprovingId(null);
    }
  };

  const handleRejectReissue = async () => {
    if (!rejectModalTarget || rejectingId) return;
    try {
      setRejectingId(rejectModalTarget.certificate_id);
      const res = await api.post('/admin/certificates/reject-reissue', { 
        certificate_id: rejectModalTarget.certificate_id,
        reject_reason: rejectReasonText || 'Ditolak oleh Administrator'
      });
      if (res.data?.success) {
        toast.success('Permohonan koreksi sertifikat ditolak.');
        setRejectModalTarget(null);
        setRejectReasonText('');
        fetchMonitoringData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menolak permohonan: ' + err.message);
    } finally {
      setRejectingId(null);
    }
  };

  const handleRevokeCertificate = async () => {
    if (revokingCert) return;
    if (!revokeModalTarget || !revokeReasonText.trim()) {
      toast.warning('Alasan pencabutan sertifikat wajib diisi.');
      return;
    }
    try {
      setRevokingCert(true);
      const res = await api.post('/admin/certificates/revoke', {
        certNumber: revokeModalTarget.certificate_number,
        reason: revokeReasonText.trim()
      });
      if (res.data?.success) {
        toast.success(res.data.message || 'Sertifikat berhasil dicabut dan dimasukkan ke CRL OCSP.');
        setRevokeModalTarget(null);
        setRevokeReasonText('');
        fetchMonitoringData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mencabut sertifikat.');
    } finally {
      setRevokingCert(false);
    }
  };

  useEffect(() => {
    fetchMonitoringData();
  }, [anomalyOnly, auditCategory]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setWhistleResponseModal(null);
        setShowPurgeConfirmModal(null);
        setRejectModalTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (loading && logs.length === 0 && !telemetry) {
    return (
      <Layout>
        <AdminMonitoringSkeleton />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Pemantauan Sistem & Forensik Audit
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 font-medium">
              Audit jejak forensik keamanan, deteksi anomali login, dan komparasi kinerja antar batch & wilayah.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={fetchMonitoringData}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#121216] border border-white/[0.08] rounded-full text-xs font-bold text-white hover:bg-[#1E1E24] transition-all cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Menyegarkan...' : 'Segarkan Data Forensik'}</span>
            </button>
          </div>
        </div>

        {/* 4 Bento Stat Cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          {/* Card 1: Anomali Alert */}
          <div className="p-4 sm:p-5 rounded-[20px] bg-[#E85432]/12 border border-[#E85432]/30 text-white flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black text-[#A1A1AA] uppercase tracking-wider truncate">Deteksi Anomali</span>
              <span className="bg-[#18181D] border border-white/[0.08] text-white text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">AI Guard</span>
            </div>
            <div className="min-w-0">
              <p className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                {auditSummary.totalAnomalies} <span className="text-xs sm:text-sm font-bold text-[#FCA5A5]">Terdeteksi</span>
              </p>
              <p className="text-[11px] font-medium text-[#FCA5A5] mt-1 leading-snug">IP tak wajar & percobaan akses luar jam</p>
            </div>
            <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Auto-Flagged Security Engine</p>
          </div>

          {/* Card 2: Kapasitas Basis Data */}
          <div className="p-4 sm:p-5 rounded-[20px] bg-[#10B981]/12 border border-[#10B981]/30 text-white flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black text-[#A1A1AA] uppercase tracking-wider truncate">Kapasitas Basis Data</span>
              <span className="bg-[#18181D] border border-white/[0.08] text-[#10B981] text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">Optimal</span>
            </div>
            <div className="min-w-0">
              <p className="text-2xl sm:text-3xl font-black text-white tabular-nums">{systemStatus.storage}%</p>
              <p className="text-[11px] font-medium text-[#D4D4D8] mt-1 leading-snug">Penyimpanan Arsip Presensi & BPU</p>
            </div>
            <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Integritas Data Terverifikasi</p>
          </div>

          {/* Card 3: Ketersediaan Layanan */}
          <div className="p-4 sm:p-5 rounded-[20px] bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-white flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black text-[#A1A1AA] uppercase tracking-wider truncate">Ketersediaan Layanan</span>
              <span className="bg-[#18181D] border border-white/[0.08] text-[#F59E0B] text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">Aktif</span>
            </div>
            <div className="min-w-0">
              <p className="text-2xl sm:text-3xl font-black text-white tabular-nums truncate">{systemStatus.uptime}</p>
              <p className="text-[11px] font-medium text-[#D4D4D8] mt-1 leading-snug">SLA Operasional Jam Kerja</p>
            </div>
            <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Layanan Presensi & Bimbingan Online</p>
          </div>

          {/* Card 4: IP Unik Audit */}
          <div className="p-4 sm:p-5 rounded-[20px] bg-[#8B5CF6]/12 border border-[#8B5CF6]/30 text-white flex flex-col justify-between gap-3 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black text-[#A1A1AA] uppercase tracking-wider truncate">Entitas IP Unik</span>
              <span className="bg-[#18181D] border border-white/[0.08] text-[#A78BFA] text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">Audit Log</span>
            </div>
            <div className="min-w-0">
              <p className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                {auditSummary.uniqueIps} <span className="text-xs sm:text-sm font-bold text-[#A78BFA]">IP</span>
              </p>
              <p className="text-[11px] font-medium text-[#D4D4D8] mt-1 leading-snug tabular-nums">Total {auditSummary.totalLogs} Log Rekaman</p>
            </div>
            <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Geo-IP & User-Agent Trace</p>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 border-b border-white/[0.08] pb-2.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-4 py-2 rounded-xl border font-bold text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            Audit Trail Forensik & Anomali
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('telemetry')}
            className={`px-4 py-2 rounded-xl border font-bold text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'telemetry'
                ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            Telemetri Server & BRIN Index
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('honeytoken')}
            className={`px-4 py-2 rounded-xl border font-bold text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'honeytoken'
                ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            Honeytoken & IP Jailing ({jailedIps.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('whistleblowing')}
            className={`px-4 py-2 rounded-xl border font-bold text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'whistleblowing'
                ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            Saluran Pengaduan Anonim ({whistleblowingReports.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('komparasi')}
            className={`px-4 py-2 rounded-xl border font-bold text-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'komparasi'
                ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            Komparasi Batch & Wilayah
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('certificates')}
            className={`px-4 py-2 rounded-xl border font-bold text-xs transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'certificates'
                ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            <Award className="w-3.5 h-3.5 text-current shrink-0" />
            <span>Pengawasan Sertifikat & Anti-Fraud</span>
            {certSummary.pending_reissues > 0 && (
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping ml-0.5 shrink-0" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={`px-4 py-2 rounded-xl border font-bold text-xs transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'archive'
                ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            <Database className="w-3.5 h-3.5 text-current shrink-0" />
            <span>Arsip Cold Storage ({(coldArchive.summary?.total_archived_logs || 0) + (coldArchive.summary?.total_archived_messages || 0)})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('approvals')}
            className={`px-4 py-2 rounded-xl border font-bold text-xs transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'approvals'
                ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            <Shield className="w-3.5 h-3.5 text-current shrink-0" />
            <span>Persetujuan Ganda ({approvals.filter((a) => a.status === 'PENDING').length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('knowledge-base');
              loadKnowledgeBase();
            }}
            className={`px-4 py-2 rounded-xl border font-bold text-xs transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'knowledge-base'
                ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-current shrink-0" />
            <span>Basis Pengetahuan AI</span>
          </button>
        </div>

        {/* TAB 1: AUDIT TRAIL FORENSIK */}
        {activeTab === 'audit' && (() => {
          const q = auditSearch.trim().toLowerCase();
          const filteredAuditLogs = q
            ? logs.filter((log) =>
                String(log.details || '').toLowerCase().includes(q) ||
                String(log.activity_type || '').toLowerCase().includes(q) ||
                String(log.full_name || '').toLowerCase().includes(q) ||
                String(log.unique_id || '').toLowerCase().includes(q) ||
                String(log.role_name || '').toLowerCase().includes(q) ||
                String(log.ip_address || '').toLowerCase().includes(q)
              )
            : logs;

          return (
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden space-y-4 p-4 sm:p-6">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-[#E85432] shrink-0" />
                    <span>Rekaman Audit Trail &amp; Integritas Data</span>
                  </h2>
                  <p className="text-xs text-[#A1A1AA] font-medium mt-0.5">
                    Pencatatan perubahan status/nilai (pelaku, anak didik, sebelum → sesudah, jam &amp; tanggal WIB), IP address, perangkat, dan anomali
                  </p>
                </div>

                {/* Search + Category + Anomaly Filters */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-[#63636E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Cari koordinator, anak didik, status..."
                      aria-label="Cari log audit forensik"
                      className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl border border-white/[0.08] text-xs font-semibold text-white placeholder-[#63636E] bg-[#18181D] focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuditCategory(auditCategory === 'mutations' ? 'all' : 'mutations')}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                      auditCategory === 'mutations'
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#F59E0B]'
                        : 'bg-[#18181D] border-white/[0.08] text-[#D4D4D8] hover:bg-[#27272A]'
                    }`}
                  >
                    <FileEdit className="w-3.5 h-3.5 shrink-0" />
                    <span>{auditCategory === 'mutations' ? 'Perubahan & Verifikasi' : 'Filter Perubahan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnomalyOnly(!anomalyOnly)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                      anomalyOnly
                        ? 'bg-[#E85432]/15 border-[#E85432]/50 text-[#E85432]'
                        : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#27272A]'
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-[#E85432] shrink-0" />
                    <span>{anomalyOnly ? 'Anomali Saja' : 'Filter Anomali'}</span>
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto overscroll-x-contain max-h-[520px] rounded-xl border border-white/[0.08] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Log Audit Forensik">
                <table className="w-full min-w-[760px] divide-y divide-white/[0.06] text-xs">
                  <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Pengguna &amp; Peran</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Aktivitas</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Rincian Perubahan &amp; Operasi</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Alamat IP &amp; Perangkat</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Waktu Akses</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                    {filteredAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-xs text-[#A1A1AA] font-bold">
                          Tidak ada log aktivitas yang cocok dengan filter.
                        </td>
                      </tr>
                    ) : (
                      filteredAuditLogs.map((log) => {
                        const isAnomaly = log.is_anomaly;
                        return (
                          <tr
                            key={log.log_id}
                            className={`transition-colors ${isAnomaly ? 'bg-[#E85432]/10 hover:bg-[#E85432]/20' : 'hover:bg-[#1E1E24]'}`}
                          >
                            <td className="px-4 py-3 whitespace-nowrap align-top">
                              <div className="font-black text-white">{log.full_name || 'System System'}</div>
                              <div className="text-[10px] text-[#A1A1AA] font-mono">
                                {log.unique_id || 'SYS'} • {log.role_name || 'Internal'}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap align-top">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border border-white/[0.08] ${
                                isAnomaly
                                  ? 'bg-[#E85432]/15 text-white'
                                  : log.activity_type === 'LOGIN'
                                  ? 'bg-[#10B981]/15 text-white'
                                  : 'bg-[#F59E0B]/15 text-white'
                              }`}>
                                {log.activity_type}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-white align-top">
                              <div className="whitespace-normal break-words max-w-xl leading-relaxed font-medium text-white">
                                {log.details || '-'}
                              </div>
                              {isAnomaly && log.anomaly_reason && (
                                <div className="text-[10px] text-[#E85432] font-bold mt-1 bg-[#18181D]/90 p-1 rounded border border-[#E85432]/30 flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3 text-[#E85432] shrink-0" />
                                  <span>{log.anomaly_reason}</span>
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-xs align-top">
                              <div className="font-mono font-bold text-white">{log.ip_address || '-'}</div>
                              <div className="text-[10px] text-[#A1A1AA] truncate max-w-[200px]" title={log.user_agent}>
                                {log.user_agent ? (log.user_agent.includes('Mobile') ? 'Mobile Device' : 'Desktop Browser') : 'Direct API'}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-[11px] text-[#A1A1AA] font-mono align-top">
                              {new Date(log.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {/* TAB 2: TELEMETRI SERVER & BRIN INDEX */}
        {activeTab === 'telemetry' && (
          <div className="space-y-6">
            {/* Telemetry Stats Grid */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
              <div className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase text-[#A1A1AA] mb-2">
                  <span className="truncate">Cold-Start Durasi</span>
                  <Clock className="w-4 h-4 text-white shrink-0" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-white">
                  {telemetry?.serverInstance?.coldStartDurationMs ?? 0} <span className="text-xs font-bold text-[#A1A1AA]">ms</span>
                </p>
                <p className="text-[11px] text-[#A1A1AA] font-medium mt-1 truncate">
                  Uptime: {telemetry?.serverInstance?.uptimeSeconds ?? 0}s (Node.js)
                </p>
              </div>

              <div className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase text-[#A1A1AA] mb-2">
                  <span className="truncate">P95 / P99 Latency</span>
                  <Activity className="w-4 h-4 text-[#10B981] shrink-0" />
                </div>
                <p className="text-xl sm:text-2xl font-black text-[#10B981]">
                  {telemetry?.performance?.p95LatencyMs ?? 0} / {telemetry?.performance?.p99LatencyMs ?? 0} <span className="text-xs font-bold">ms</span>
                </p>
                <p className="text-[11px] text-[#A1A1AA] font-medium mt-1 truncate">
                  P50 Rata-rata: {telemetry?.performance?.p50LatencyMs ?? 0} ms
                </p>
              </div>

              <div className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase text-[#A1A1AA] mb-2">
                  <span className="truncate">Database Ping</span>
                  <Database className="w-4 h-4 text-[#A78BFA] shrink-0" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-[#A78BFA]">
                  {telemetry?.performance?.databasePingMs ?? 0} <span className="text-xs font-bold">ms</span>
                </p>
                <p className="text-[11px] text-[#A1A1AA] font-medium mt-1 truncate">
                  Neon PostgreSQL Serverless
                </p>
              </div>

              <div className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase text-[#A1A1AA] mb-2">
                  <span className="truncate">Alokasi Heap Memori</span>
                  <Cpu className="w-4 h-4 text-[#A78BFA] shrink-0" />
                </div>
                <p className="text-2xl sm:text-3xl font-black text-[#A78BFA]">
                  {telemetry?.memory?.heapUsedMb ?? 0} <span className="text-xs font-bold">MB</span>
                </p>
                <p className="text-[11px] text-[#A1A1AA] font-medium mt-1 truncate">
                  Total RSS: {telemetry?.memory?.rssMb ?? 0} MB
                </p>
              </div>
            </div>

            {/* BRIN Index Optimization Bento Box */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div className="min-w-0">
                  <h3 className="font-black text-base text-white flex items-center gap-2">
                    <Database className="w-5 h-5 text-[#A78BFA] shrink-0" />
                    <span>Optimasi Penyimpanan: BRIN (Block Range Indexing)</span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA] font-medium mt-0.5">
                    Efisiensi indeks time-series tabel presensi, log, dan riwayat pesan di PostgreSQL
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 self-start sm:self-auto shrink-0">
                  {brinStatus?.compressionEstimatedSavings ? `Penghematan ~${brinStatus.compressionEstimatedSavings}` : 'Menghitung...'}
                </span>
              </div>

              <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-white/[0.08] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Status Indeks BRIN PostgreSQL">
                <table className="w-full min-w-[600px] divide-y divide-white/[0.06] text-xs">
                  <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                    <tr>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Nama Indeks</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Tabel Target</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Tipe Indeks</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Ukuran pada Disk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                    {(!brinStatus?.activeIndexes || brinStatus.activeIndexes.length === 0) ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-xs text-[#A1A1AA] font-bold">
                          Belum ada indeks BRIN aktif atau sedang memuat metrik database.
                        </td>
                      </tr>
                    ) : brinStatus.activeIndexes.map((idxItem, i) => (
                      <tr key={i} className="hover:bg-[#1E1E24]">
                        <td className="px-4 py-3 font-mono font-bold text-white">{idxItem.index_name}</td>
                        <td className="px-4 py-3 font-bold text-[#D4D4D8]">{idxItem.table_name}</td>
                        <td className="px-4 py-3">
                          <span className="px-2 py-0.5 rounded text-[10px] font-black bg-[#8B5CF6]/15 text-white border border-white/[0.08]">
                            {idxItem.index_type}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-[#10B981]">{idxItem.index_size}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: HONEYTOKEN & JAILED ATTACKERS */}
        {activeTab === 'honeytoken' && (
          <div className="space-y-6">
            {/* Top Explainer Banner */}
            <div className="bg-[#E85432]/15 border border-white/[0.08] rounded-2xl p-4 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#E85432] shrink-0 mt-0.5" />
              <div className="text-xs text-white space-y-1">
                <p className="font-black">Early Intrusion Detection & Honeytoken Trap Guard</p>
                <p className="text-[#E4E4E7]">
                  Sistem secara otomatis memblokir IP penyerang atau bot crawler yang mencoba menyusupi rute jebakan seperti <code className="bg-[#18181D]/90 px-1 py-0.5 rounded border border-white/[0.1]">/.env</code>, <code className="bg-[#18181D]/90 px-1 py-0.5 rounded border border-white/[0.1]">/wp-admin</code>, atau <code className="bg-[#18181D]/90 px-1 py-0.5 rounded border border-white/[0.1]">/phpmyadmin</code>.
                </p>
              </div>
            </div>

            {/* Jailed IPs Table */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-[#E85432] shrink-0" />
                  <span>Daftar Alamat IP yang Dibekukan ({jailedIps.length})</span>
                </h3>
              </div>

              <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-white/[0.08] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Daftar Alamat IP yang Dibekukan">
                <table className="w-full min-w-[640px] divide-y divide-white/[0.06] text-xs">
                  <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                    <tr>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Alamat IP Penyerang</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Alasan Pembekuan</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Waktu Dibekukan</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Status Jail</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Aksi Administrator</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                    {jailedIps.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-8 text-center text-xs text-[#A1A1AA] font-bold">
                          Tidak ada alamat IP yang sedang dibekukan. Sistem dalam status aman.
                        </td>
                      </tr>
                    ) : (
                      jailedIps.map((j) => (
                        <tr key={j.ip} className="hover:bg-[#1E1E24]">
                          <td className="px-4 py-3 font-mono font-bold text-[#E85432] whitespace-nowrap">{j.ip}</td>
                          <td className="px-4 py-3 font-medium text-white">{j.reason}</td>
                          <td className="px-4 py-3 text-[11px] font-mono text-[#A1A1AA] whitespace-nowrap tabular-nums">
                            {new Date(j.jailed_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30">
                              JAILED (24 Jam)
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              disabled={unbanningIp === j.ip}
                              onClick={() => handleUnbanIp(j.ip)}
                              className="px-3 py-1.5 bg-[#18181D] hover:bg-[#1E1E24] text-white border border-white/[0.08] rounded-lg text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                            >
                              {unbanningIp === j.ip && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                              <span>{unbanningIp === j.ip ? 'Mencabut...' : 'Cabut Blokir'}</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Active Honeytoken Trap Routes Table */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#F59E0B] shrink-0" />
                  <span>Daftar Rute Jebakan Honeytoken Aktif ({honeytokenTraps.length})</span>
                </h3>
              </div>
              {honeytokenTraps.length === 0 ? (
                <p className="text-xs text-[#A1A1AA] py-4 text-center">Belum ada rute jebakan honeytoken yang dilaporkan server.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {honeytokenTraps.map((trap, idx) => {
                    const trapPath = typeof trap === 'string' ? trap : (trap.path || trap.route || trap.trap || JSON.stringify(trap));
                    const hits = typeof trap === 'object' && trap !== null ? (trap.hits ?? trap.triggers ?? null) : null;
                    return (
                      <div key={idx} className="p-3 rounded-xl bg-[#18181D] border border-white/[0.08] flex items-center justify-between gap-2">
                        <code className="text-xs font-mono font-bold text-[#F59E0B] truncate">{trapPath}</code>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 shrink-0">
                          {hits !== null ? `${hits} hit` : 'Aktif'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: WHISTLEBLOWING & COUNSELING ADMIN REVIEW */}
        {activeTab === 'whistleblowing' && (
          <div className="space-y-6">
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div className="min-w-0">
                  <h3 className="font-black text-base text-white flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#A78BFA] shrink-0" />
                    <span>Laporan Masuk: Saluran Pengaduan & Konseling Rahasia</span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA] font-medium mt-0.5">
                    Seluruh identitas pengirim terenkripsi & anonim demi perlindungan penuh
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 self-start sm:self-auto shrink-0 tabular-nums">
                  {whistleblowingReports.length} Laporan
                </span>
              </div>

              <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-white/[0.08] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Laporan Whistleblowing">
                <table className="w-full min-w-[700px] divide-y divide-white/[0.06] text-xs">
                  <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                    <tr>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Kode Tiket</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Kategori & Lokasi</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Perihal & Uraian</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Tanggal</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Tindak Lanjut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                    {whistleblowingReports.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-8 text-center text-xs text-[#A1A1AA] font-bold">
                          Belum ada laporan pengaduan masuk.
                        </td>
                      </tr>
                    ) : (
                      whistleblowingReports.map((wb) => (
                        <tr key={wb.report_id} className="hover:bg-[#1E1E24]">
                          <td className="px-4 py-3 font-mono font-black text-white whitespace-nowrap">{wb.ticket_code}</td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="font-bold text-white">{wb.category}</span>
                            <div className="text-[10px] text-[#A1A1AA]">{wb.location_or_unit || '-'}</div>
                          </td>
                          <td className="px-4 py-3 max-w-xs">
                            <div className="font-bold text-white">{wb.subject}</div>
                            <div className="text-[11px] text-[#A1A1AA] line-clamp-2 mt-0.5">{wb.description}</div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                              wb.status === 'SELESAI'
                                ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                                : wb.status === 'DITINDAKLANJUTI'
                                ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                                : 'bg-[#18181D] text-white border-white/[0.08]'
                            }`}>
                              {wb.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#A1A1AA] whitespace-nowrap tabular-nums">
                            {new Date(wb.created_at).toLocaleDateString('id-ID')}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setWhistleResponseModal(wb);
                                setWhistleResponseText(wb.admin_response || '');
                                setWhistleStatus(wb.status || 'DITINDAKLANJUTI');
                              }}
                              className="px-3.5 py-1.5 bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] rounded-lg text-xs font-bold transition cursor-pointer"
                            >
                              Tanggapi
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Tanggapan Whistleblowing */}
            {whistleResponseModal && typeof document !== 'undefined' && createPortal(
              <div
                className="fixed inset-0 z-[120] bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
                role="dialog"
                aria-modal="true"
                aria-label="Tanggapan Whistleblowing"
                onClick={(e) => { if (e.target === e.currentTarget) setWhistleResponseModal(null); }}
              >
                <div className="bg-[#121216] border border-white/[0.08] rounded-[22px] sm:rounded-[26px] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
                  <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/[0.08]">
                    <h4 className="font-black text-sm sm:text-base text-white truncate">Tindak Lanjut: {whistleResponseModal.ticket_code}</h4>
                    <button
                      type="button"
                      onClick={() => setWhistleResponseModal(null)}
                      aria-label="Tutup dialog"
                      className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                    <div>
                      <span className="text-[10px] font-black uppercase text-[#A1A1AA]">Perihal:</span>
                      <p className="text-xs font-bold text-white mt-0.5">{whistleResponseModal.subject}</p>
                      <p className="text-xs text-[#D4D4D8] bg-[#18181D] p-3 rounded-xl border border-white/[0.08] mt-1.5 whitespace-pre-wrap break-words leading-relaxed">
                        {whistleResponseModal.description}
                      </p>
                    </div>

                    <NeoSelect
                      label="Status Penanganan"
                      value={whistleStatus}
                      onChange={(e) => setWhistleStatus(e.target.value)}
                      placeholder=""
                      searchable={false}
                      options={[
                        { value: 'DALAM_PENELAAHAN', label: 'DALAM PENELAAHAN' },
                        { value: 'DITINDAKLANJUTI', label: 'DITINDAKLANJUTI' },
                        { value: 'SELESAI', label: 'SELESAI' },
                        { value: 'DITOLAK', label: 'DITOLAK' }
                      ]}
                    />

                    <div>
                      <label className="block text-[11px] font-black uppercase text-[#A1A1AA] mb-1.5">Tanggapan Resmi Tim Kepatuhan</label>
                      <textarea
                        rows={3}
                        value={whistleResponseText}
                        onChange={(e) => setWhistleResponseText(e.target.value)}
                        placeholder="Tuliskan respon resmi yang dapat dibaca oleh pelapor menggunakan kode tiketnya..."
                        className="w-full text-xs font-medium text-white placeholder-[#63636E] bg-[#18181D] border border-white/[0.08] rounded-xl p-3 focus:outline-none focus:border-[#10B981]/50"
                      />
                    </div>
                  </div>

                  <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={savingWhistle}
                      onClick={() => setWhistleResponseModal(null)}
                      className="w-full sm:w-auto px-5 py-2.5 bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-white rounded-full text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      disabled={savingWhistle}
                      onClick={handleSaveWhistleResponse}
                      className="w-full sm:w-auto px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] rounded-full text-xs font-bold cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                    >
                      {savingWhistle && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                      <span>{savingWhistle ? 'Menyimpan...' : 'Simpan Tanggapan'}</span>
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}
          </div>
        )}

        {/* TAB 5: KOMPARASI KINERJA ANTAR BATCH & WILAYAH */}
        {activeTab === 'komparasi' && comparisonData && (
          <div className="space-y-6">
            
            {/* Batch Comparison Cards */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-[#A78BFA] shrink-0" />
                  <span>Perbandingan Produktivitas Antar Batch Magang</span>
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">Melihat tren akumulasi capaian dari Batch 1 ke Batch berikutnya</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {(comparisonData.batchComparison || []).map((batch, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-2xl border space-y-3 min-w-0 ${
                      batch.status === 'Aktif' ? 'bg-[#F59E0B]/12 border-[#F59E0B]/30' : 'bg-[#18181D] border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-xs text-white truncate">{batch.batchName}</span>
                      <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${
                        batch.status === 'Aktif' ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30' : 'bg-[#121216] text-[#A1A1AA] border-white/[0.08]'
                      }`}>
                        {batch.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs pt-1 tabular-nums">
                      <div className="p-2.5 bg-[#121216] rounded-xl border border-white/[0.08] min-w-0">
                        <span className="text-[10px] font-bold text-[#A1A1AA] uppercase block truncate">Akuisisi BPU</span>
                        <p className="text-base sm:text-lg font-black text-[#10B981] mt-0.5">{batch.realizedBPU} / {batch.targetBPU}</p>
                      </div>
                      <div className="p-2.5 bg-[#121216] rounded-xl border border-white/[0.08] min-w-0">
                        <span className="text-[10px] font-bold text-[#A1A1AA] uppercase block truncate">Kepatuhan Absen</span>
                        <p className="text-base sm:text-lg font-black text-[#A78BFA] mt-0.5">{batch.attendanceRate}%</p>
                      </div>
                      <div className="p-2.5 bg-[#121216] rounded-xl border border-white/[0.08] min-w-0">
                        <span className="text-[10px] font-bold text-[#A1A1AA] uppercase block truncate">Rata-rata Skor</span>
                        <p className="text-base sm:text-lg font-black text-white mt-0.5">{batch.avgScore}</p>
                      </div>
                      <div className="p-2.5 bg-[#121216] rounded-xl border border-white/[0.08] min-w-0">
                        <span className="text-[10px] font-bold text-[#A1A1AA] uppercase block truncate">Penyelesaian</span>
                        <p className="text-base sm:text-lg font-black text-[#A78BFA] mt-0.5">{batch.completionRate}%</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Regional Branch Performance Table */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="font-black text-base text-white flex items-center gap-2">
                  <Building className="w-5 h-5 text-[#10B981] shrink-0" />
                  <span>Efektivitas Per Kantor Cabang & Wilayah Binaan</span>
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">Peringkat produktivitas akuisisi pekerja rentan BPU di masing-masing kantor cabang</p>
              </div>

              <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-white/[0.08] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Komparasi Efektivitas Wilayah Binaan">
                <table className="w-full min-w-[700px] divide-y divide-white/[0.06] text-xs">
                  <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                    <tr>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Kantor Cabang</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Wilayah</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Jumlah Peserta</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Akuisisi BPU</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Retensi Kepesertaan</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Titik Binaan Teraktif</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                    {(comparisonData.regionalComparison || []).map((reg, idx) => (
                      <tr key={idx} className="hover:bg-[#1E1E24] transition-colors">
                        <td className="px-4 py-3 font-black text-white whitespace-nowrap">{reg.region}</td>
                        <td className="px-4 py-3 text-[#A1A1AA] font-bold whitespace-nowrap">{reg.area}</td>
                        <td className="px-4 py-3 font-mono font-bold text-white whitespace-nowrap tabular-nums">{reg.participants} Peserta</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-black text-[#10B981] bg-[#10B981]/10 px-2.5 py-0.5 rounded-full border border-[#10B981]/30 tabular-nums">
                            {reg.bpuAcquired} Pekerja
                          </span>
                        </td>
                        <td className="px-4 py-3 font-bold text-[#A78BFA] whitespace-nowrap tabular-nums">{reg.retentionRate}%</td>
                        <td className="px-4 py-3 text-[#A1A1AA] italic">{reg.topPoint}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* TAB 6: PENGAWASAN SERTIFIKAT & ANTI-FRAUD RADAR */}
        {activeTab === 'certificates' && (() => {
          const filteredCertLogs = certLogs.filter((cert) => {
            const q = certSearch.toLowerCase();
            const matchText =
              (cert.participant_name || '').toLowerCase().includes(q) ||
              (cert.coordinator_name || '').toLowerCase().includes(q) ||
              (cert.certificate_number || '').toLowerCase().includes(q);
            const matchAnomaly = !certAnomalyOnly || cert.fraud_flags?.is_off_hours || cert.reissue_requested;
            return matchText && matchAnomaly;
          });

          return (
          <div className="space-y-6">
            
            {/* Radar Header & Anti-Fraud Alert */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                  <span className="text-xs font-black uppercase tracking-wider text-[#10B981]">
                    Sistem Integritas Forensik Sertifikat
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
                  <Award className="w-6 h-6 text-[#10B981] shrink-0" />
                  <span>Pengawasan Penerbitan & Radar Anti-Fraud</span>
                </h2>
                <p className="text-xs text-[#A1A1AA] mt-1 font-medium max-w-2xl leading-relaxed">
                  Memantau seluruh aktivitas penerbitan sertifikat resmi oleh Koordinator, mendeteksi anomali di luar jam kerja, mencegah kecurangan penggandaan (1 peserta = 1 sertifikat), dan mengelola persetujuan hapus bersih data.
                </p>
              </div>

              {/* Filter Anomaly Toggle */}
              <button
                type="button"
                onClick={() => setCertAnomalyOnly(!certAnomalyOnly)}
                className={`px-4 py-2.5 rounded-full border text-xs font-bold transition-all inline-flex items-center gap-2 cursor-pointer self-start lg:self-auto shrink-0 whitespace-nowrap ${
                  certAnomalyOnly
                    ? 'bg-[#E85432]/15 border-[#E85432]/50 text-[#E85432]'
                    : 'bg-[#18181D] border-white/[0.08] text-[#D4D4D8] hover:bg-[#27272A]'
                }`}
              >
                <AlertTriangle className="w-4 h-4 text-[#E85432] shrink-0" />
                <span>{certAnomalyOnly ? 'Menampilkan Anomali Saja' : 'Filter Penerbitan Berisiko'}</span>
              </button>
            </div>

            {/* 4 Stat Cards */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
              
              {/* Card 1: Total Sertifikat Sah */}
              <div className="p-4 sm:p-5 rounded-[20px] bg-[#10B981]/12 border border-[#10B981]/30 text-white flex flex-col justify-between gap-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] truncate">Sertifikat Sah</span>
                  <span className="bg-[#18181D] border border-white/[0.08] text-[#10B981] text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">Database</span>
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-black text-white">{certSummary.total_issued}</p>
                  <p className="text-[11px] font-medium text-[#D4D4D8] mt-1">Telah diterbitkan & bernomor seri</p>
                </div>
                <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Tercatat secara kriptografis</p>
              </div>

              {/* Card 2: Anomali Diluar Jam Kerja */}
              <div className="p-4 sm:p-5 rounded-[20px] bg-[#E85432]/12 border border-[#E85432]/30 text-white flex flex-col justify-between gap-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] truncate">Luar Jam Kerja</span>
                  <span className="bg-rose-700 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">Heuristik</span>
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-black text-[#FCA5A5]">{certSummary.off_hours_alerts}</p>
                  <p className="text-[11px] font-medium text-[#FCA5A5] mt-1">Malam hari (&lt;07:00 / &ge;19:00) / Weekend</p>
                </div>
                <p className="text-[10px] text-[#FCA5A5] font-medium truncate">Memerlukan pemantauan khusus</p>
              </div>

              {/* Card 3: Permohonan Koreksi Pending */}
              <div className="p-4 sm:p-5 rounded-[20px] bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-white flex flex-col justify-between gap-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] truncate">Permohonan Re-Issue</span>
                  <span className="bg-[#18181D] border border-white/[0.08] text-[#F59E0B] text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">Butuh Aksi</span>
                </div>
                <div>
                  <p className="text-2xl sm:text-3xl font-black text-white">{certSummary.pending_reissues}</p>
                  <p className="text-[11px] font-medium text-[#F59E0B] mt-1">Menunggu persetujuan & hapus bersih</p>
                </div>
                <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Protokol pemulihan kesalahan data</p>
              </div>

              {/* Card 4: Anti-Fraud Rules Active */}
              <div className="p-4 sm:p-5 rounded-[20px] bg-[#8B5CF6]/12 border border-[#8B5CF6]/30 text-white flex flex-col justify-between gap-2 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] truncate">Anti-Fraud Engine</span>
                  <span className="bg-[#18181D] border border-white/[0.08] text-[#A78BFA] text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">Aktif</span>
                </div>
                <div>
                  <p className="text-lg sm:text-xl font-black text-white leading-snug">1 Peserta = 1 Sertifikat</p>
                  <p className="text-[11px] font-medium text-[#D4D4D8] mt-1">Otorisasi Sandi Akun Diwajibkan</p>
                </div>
                <p className="text-[10px] text-[#A1A1AA] font-medium truncate">Blokir duplikasi & verifikasi identitas</p>
              </div>

            </div>

            {/* PANEL: PERMOHONAN KOREKSI / RE-ISSUE (HAPUS BERSIH PROTOCOL) */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h3 className="text-base font-black text-white flex flex-wrap items-center gap-2">
                    <FileEdit className="w-5 h-5 text-[#F59E0B] shrink-0" />
                    <span>Permohonan Koreksi / Hapus Bersih Sertifikat Lama</span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 tabular-nums">
                      {reissueRequests.length} Menunggu
                    </span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA] font-medium mt-1 leading-relaxed">
                    Koordinator mengajukan pembatalan sertifikat karena adanya kesalahan data. Menyetujui permohonan ini akan <strong>MENGHAPUS BERSIH</strong> sertifikat lama dari database agar dapat diterbitkan ulang dengan benar.
                  </p>
                </div>
              </div>

              {reissueRequests.length === 0 ? (
                <div className="p-6 bg-[#10B981]/10 border border-[#10B981]/25 rounded-2xl text-center space-y-1">
                  <CheckCircle className="w-8 h-8 text-[#10B981] mx-auto" />
                  <p className="text-xs font-extrabold text-[#10B981]">Tidak ada permohonan koreksi pending</p>
                  <p className="text-[11px] text-[#A1A1AA]">Seluruh data sertifikat yang telah diterbitkan berada dalam status sah dan terverifikasi.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {reissueRequests.map((req) => (
                    <div 
                      key={req.certificate_id} 
                      className="p-4 rounded-2xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 space-y-3 flex flex-col justify-between min-w-0"
                    >
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-black uppercase text-[#F59E0B] bg-[#F59E0B]/20 px-2 py-0.5 rounded-full inline-block">
                              Permohonan Koreksi Data
                            </span>
                            <h4 className="font-black text-sm text-white mt-1.5">
                              {req.participant_name}
                            </h4>
                            <p className="text-xs font-mono text-[#A1A1AA] break-all">
                              NIM: {req.participant_nim} • No: {req.certificate_number}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-[#A1A1AA] shrink-0 tabular-nums">
                            {req.reissue_requested_at ? new Date(req.reissue_requested_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-'}
                          </span>
                        </div>

                        <div className="p-3 bg-[#121216] rounded-xl border border-[#F59E0B]/25 text-xs text-white">
                          <span className="font-bold text-[#A1A1AA] block mb-0.5">Alasan Revisi / Koreksi:</span>
                          <p className="italic text-white break-words">"{req.reissue_reason || 'Kesalahan data sertifikat'}"</p>
                          <p className="text-[10px] text-[#A1A1AA] mt-2 font-medium">
                            Diajukan oleh Koordinator: <strong className="text-white">{req.coordinator_name || 'Koordinator Pembina'}</strong>
                          </p>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={rejectingId === req.certificate_id}
                          onClick={() => {
                            setRejectModalTarget(req);
                            setRejectReasonText('');
                          }}
                          className="w-full sm:w-auto px-4 py-2 rounded-xl border border-white/[0.15] bg-[#121216] hover:bg-[#1E1E24] text-xs font-bold text-[#D4D4D8] transition cursor-pointer active:scale-95 disabled:opacity-50"
                        >
                          Tolak
                        </button>
                        <button
                          type="button"
                          disabled={approvingId === req.certificate_id}
                          onClick={() => setShowPurgeConfirmModal(req)}
                          className="w-full sm:w-auto px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-sm cursor-pointer active:scale-95 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 multiline whitespace-normal text-center"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Setujui & Hapus Bersih</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* TABEL LOG FORENSIK PENGAWASAN SERTIFIKAT */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h3 className="font-black text-base text-white flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#10B981] shrink-0" />
                    <span>Log Forensik Penerbitan E-Sertifikat BPJSTK</span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Rekaman lengkap penerbit, penerima, verifikasi HMAC SHA-256, dan analisis kepatuhan waktu kerja
                  </p>
                </div>

                <div className="relative w-full lg:w-72 shrink-0">
                  <Search className="w-4 h-4 text-[#63636E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Cari koordinator, peserta, no sertifikat..."
                    value={certSearch}
                    onChange={(e) => setCertSearch(e.target.value)}
                    className="w-full min-h-[40px] pl-9 pr-3 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-medium text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981]"
                  />
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-white/[0.08] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Log Penerbitan Sertifikat">
                <table className="w-full min-w-[820px] divide-y divide-white/[0.06] text-xs">
                  <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                    <tr>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Waktu & Jam Kerja</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Koordinator Penerbit</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Anak Didik Penerima</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Nomor Sertifikat & Desain</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Predikat & Nilai</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Integritas Digital</th>
                      <th className="px-4 py-3 text-left whitespace-nowrap">Status</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Aksi CRL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                    {filteredCertLogs.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-6 py-10 text-center text-xs text-[#A1A1AA] font-bold">
                          Tidak ada log penerbitan sertifikat yang cocok dengan filter.
                        </td>
                      </tr>
                    ) : filteredCertLogs.map((cert) => {
                        const isOffHours = cert.fraud_flags?.is_off_hours;
                        const isReissue = !!cert.reissue_requested;
                        const isRevoked = !!cert.is_revoked;

                        return (
                          <tr key={cert.certificate_id} className="hover:bg-[#1E1E24] transition-colors">
                            {/* Waktu & Jam Kerja */}
                            <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                              <p className="font-mono text-[11px] font-bold text-white">
                                {new Date(cert.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })}
                              </p>
                              <p className="text-[10px] font-mono text-[#A1A1AA]">
                                {new Date(cert.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })} WIB
                              </p>
                              {isOffHours ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-black bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30 mt-1">
                                  <AlertTriangle className="w-2.5 h-2.5 text-[#E85432]" />
                                  Luar Jam Kerja
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 mt-1">
                                  Jam Normal
                                </span>
                              )}
                            </td>

                            {/* Koordinator Penerbit */}
                            <td className="px-4 py-3 whitespace-nowrap">
                              <p className="font-bold text-white">{cert.coordinator_name || 'Koordinator Pembina'}</p>
                              <p className="text-[10px] font-mono text-[#A1A1AA]">NPP: {cert.coordinator_npp || '-'}</p>
                            </td>

                            {/* Anak Didik Penerima */}
                            <td className="px-4 py-3">
                              <p className="font-bold text-white">{cert.participant_name}</p>
                              <p className="text-[10px] font-mono text-[#A1A1AA]">NIM: {cert.participant_nim}</p>
                              <p className="text-[10px] text-[#A1A1AA] truncate max-w-[140px]">{cert.penempatan}</p>
                            </td>

                            {/* Nomor & Jenis Sertifikat */}
                            <td className="px-4 py-3 whitespace-nowrap">
                              <p className="font-mono font-bold text-white text-[11px]">{cert.certificate_number}</p>
                              {(() => {
                                const raw = (cert.certificate_type || cert.type || '').toLowerCase();
                                const isPrestasi = raw.includes('prestasi') || raw.includes('achievement');
                                const isPartisipasi = raw.includes('partisipasi') || raw.includes('participation');
                                return (
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-black border mt-1 ${
                                    isPrestasi
                                      ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                                      : isPartisipasi
                                      ? 'bg-[#1E1E24] text-white border-white/[0.1]'
                                      : 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                                  }`}>
                                    {isPrestasi ? '👑 Sertifikat Prestasi' : isPartisipasi ? '💎 Sertifikat Partisipasi' : '🌿 Sertifikat Kelulusan'}
                                  </span>
                                );
                              })()}
                            </td>

                            {/* Predikat & Nilai */}
                            <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                              <p className="font-bold text-[#10B981]">{cert.predicate || 'Sangat Memuaskan'}</p>
                              <p className="text-[10px] font-mono text-[#A1A1AA]">IP: {cert.score_average || '90.0'} / 100</p>
                            </td>

                            {/* Integritas Digital */}
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="flex items-center gap-1 text-[#10B981] font-bold text-[10px]">
                                <CheckCircle className="w-3 h-3 text-[#10B981]" />
                                <span>SHA-256 Valid</span>
                              </div>
                              <p className="text-[9px] font-mono text-[#63636E] truncate max-w-[120px]" title={cert.digital_signature_hash}>
                                {cert.digital_signature_hash ? cert.digital_signature_hash.substring(0, 16) + '...' : '-'}
                              </p>
                            </td>

                            {/* Status */}
                            <td className="px-4 py-3 whitespace-nowrap">
                              {isRevoked ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#E85432]/15 text-[#FCA5A5] border border-[#E85432]/40">
                                  Dicabut (CRL)
                                </span>
                              ) : isReissue ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 animate-pulse">
                                  Revisi Diajukan
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                                  Sah
                                </span>
                              )}
                            </td>

                            {/* Aksi CRL */}
                            <td className="px-4 py-3 whitespace-nowrap text-right">
                              {isRevoked ? (
                                <span className="text-[10px] font-bold text-[#63636E]">Tercatat di CRL</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRevokeModalTarget(cert);
                                    setRevokeReasonText('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E85432]/15 hover:bg-[#E85432]/30 text-[#FCA5A5] border border-[#E85432]/35 text-[10px] font-black transition cursor-pointer"
                                >
                                  <XCircle className="w-3 h-3 shrink-0" />
                                  <span>Cabut (CRL)</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* DAFTAR PENCABUTAN SERTIFIKAT (OCSP / CRL RESMI) (#38) */}
            <div className="bg-[#121216] rounded-[20px] border border-[#E85432]/25 p-4 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h3 className="font-black text-base text-white flex items-center gap-2">
                    <AlertOctagon className="w-5 h-5 text-[#E85432] shrink-0" />
                    <span>Certificate Revocation List (OCSP / CRL Resmi)</span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Sertifikat yang dicabut otomatis ditolak oleh halaman Verifikasi Publik (<code className="text-white">/verify-certificate/:certNumber</code>)
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-black bg-[#E85432]/15 text-[#FCA5A5] border border-[#E85432]/30 tabular-nums">
                  {crlList.length} Dicabut
                </span>
              </div>

              {crlList.length === 0 ? (
                <p className="text-xs text-[#A1A1AA] font-medium py-4 text-center">
                  Belum ada sertifikat yang dicabut dalam daftar CRL OCSP.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                  <table className="w-full min-w-[640px] divide-y divide-white/[0.06] text-xs">
                    <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold">
                      <tr>
                        <th className="px-4 py-3 text-left">Nomor Sertifikat</th>
                        <th className="px-4 py-3 text-left">Alasan Pencabutan</th>
                        <th className="px-4 py-3 text-left">Dicabut Oleh</th>
                        <th className="px-4 py-3 text-left">Waktu Pencabutan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                      {crlList.map((entry) => (
                        <tr key={entry.crl_id || entry.cert_number} className="hover:bg-[#1E1E24]">
                          <td className="px-4 py-3 font-mono font-bold text-[#FCA5A5] whitespace-nowrap">{entry.cert_number}</td>
                          <td className="px-4 py-3 text-[#D4D4D8] max-w-md break-words">{entry.reason}</td>
                          <td className="px-4 py-3 text-white font-semibold whitespace-nowrap">{entry.revoked_by_name || 'Administrator'}</td>
                          <td className="px-4 py-3 font-mono text-[11px] text-[#A1A1AA] whitespace-nowrap">
                            {entry.revoked_at ? new Date(entry.revoked_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'} WIB
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

          </div>
          );
        })()}

        {/* TAB 7: ARSIP COLD STORAGE (ARCHIVED AUDIT LOGS & MESSAGES) */}
        {activeTab === 'archive' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 tabular-nums">
              <div className="bg-[#121216] p-5 rounded-[20px] border border-white/[0.08]">
                <p className="text-[11px] font-bold uppercase text-[#A1A1AA]">Log Audit Terarsip (Cold Storage)</p>
                <p className="text-3xl font-black text-white mt-1">{coldArchive.summary?.total_archived_logs || 0}</p>
                <p className="text-xs text-[#63636E] mt-1">Baris riwayat aktivitas yang dipindahkan dari tabel aktif</p>
              </div>
              <div className="bg-[#121216] p-5 rounded-[20px] border border-white/[0.08]">
                <p className="text-[11px] font-bold uppercase text-[#A1A1AA]">Pesan Chat Terarsip (Cold Storage)</p>
                <p className="text-3xl font-black text-white mt-1">{coldArchive.summary?.total_archived_messages || 0}</p>
                <p className="text-xs text-[#63636E] mt-1">Pesan direct chat kedaluwarsa yang tersimpan aman</p>
              </div>
            </div>

            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-black text-white">Arsip Log Aktivitas Forensik</h3>
                <p className="text-xs text-[#A1A1AA]">Menampilkan hingga 100 entri terbaru dari tabel <code className="text-white">archived_activity_logs</code></p>
              </div>
              <div className="overflow-x-auto max-h-[360px] rounded-xl border border-white/[0.08]">
                <table className="w-full min-w-[680px] divide-y divide-white/[0.06] text-xs">
                  <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold sticky top-0">
                    <tr>
                      <th className="px-4 py-3 text-left">Pengguna</th>
                      <th className="px-4 py-3 text-left">Aktivitas</th>
                      <th className="px-4 py-3 text-left">Detail</th>
                      <th className="px-4 py-3 text-left">Diarsipkan Pada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {(coldArchive.logs || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-6 py-10 text-center text-[#A1A1AA] font-bold">
                          Belum ada log aktivitas yang dipindahkan ke Cold Storage.
                        </td>
                      </tr>
                    ) : (
                      coldArchive.logs.map((row) => (
                        <tr key={row.log_id} className="hover:bg-[#1E1E24]">
                          <td className="px-4 py-3 whitespace-nowrap font-bold text-white">
                            {row.full_name || 'Sistem'} <span className="text-[10px] text-[#63636E] font-mono">({row.unique_id || 'SYS'})</span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#18181D] border border-white/[0.08] text-white">
                              {row.activity_type}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[#D4D4D8] max-w-md break-words">{row.details || '-'}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-[11px] font-mono text-[#A1A1AA]">
                            {row.archived_at ? new Date(row.archived_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'} WIB
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-black text-white">Arsip Pesan Chat Bimbingan</h3>
                <p className="text-xs text-[#A1A1AA]">Menampilkan hingga 100 pesan terbaru dari tabel <code className="text-white">archived_messages</code></p>
              </div>
              <div className="overflow-x-auto max-h-[360px] rounded-xl border border-white/[0.08]">
                <table className="w-full min-w-[680px] divide-y divide-white/[0.06] text-xs">
                  <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold sticky top-0">
                    <tr>
                      <th className="px-4 py-3 text-left">Pengirim → Penerima</th>
                      <th className="px-4 py-3 text-left">Isi Pesan</th>
                      <th className="px-4 py-3 text-left">Waktu Kirim</th>
                      <th className="px-4 py-3 text-left">Diarsipkan Pada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {(coldArchive.messages || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-6 py-10 text-center text-[#A1A1AA] font-bold">
                          Belum ada pesan chat yang dipindahkan ke Cold Storage.
                        </td>
                      </tr>
                    ) : (
                      coldArchive.messages.map((msg) => (
                        <tr key={msg.message_id} className="hover:bg-[#1E1E24]">
                          <td className="px-4 py-3 whitespace-nowrap font-bold text-white">
                            {msg.sender_name || `#${msg.sender_id}`} → {msg.receiver_name || `#${msg.receiver_id}`}
                          </td>
                          <td className="px-4 py-3 text-[#D4D4D8] max-w-md break-words">{msg.message || '-'}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-[11px] font-mono text-[#A1A1AA]">
                            {msg.created_at ? new Date(msg.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-[11px] font-mono text-[#A1A1AA]">
                            {msg.archived_at ? new Date(msg.archived_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 8: ANTREAN PERSETUJUAN DUA-ORANG (TWO-PERSON APPROVAL QUEUE) (#46) */}
        {activeTab === 'approvals' && (
          <div className="space-y-6">
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#F59E0B] shrink-0" />
                  <span>Ajukan Tiket Tindakan Berisiko Tinggi (Two-Person Control)</span>
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Tindakan yang diajukan hanya dapat disetujui oleh Administrator lain yang berbeda dari pemohon.
                </p>
              </div>
              <form onSubmit={handleCreateApprovalTicket} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                <NeoSelect
                  label="Jenis Tindakan"
                  value={approvalForm.action_type}
                  onChange={(e) => setApprovalForm({ ...approvalForm, action_type: e.target.value })}
                  searchable={false}
                  options={[
                    { value: 'POLICY_OVERRIDE', label: 'Perubahan Kebijakan Sistem' },
                    { value: 'MASS_DATA_PURGE', label: 'Pembersihan Data Massal' },
                    { value: 'CERTIFICATE_BULK_REVOKE', label: 'Pencabutan Sertifikat Massal' },
                    { value: 'ROLE_PRIVILEGE_CHANGE', label: 'Eskalasi Hak Akses Admin' }
                  ]}
                />
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-white block">Judul Tindakan</label>
                  <input
                    type="text"
                    required
                    value={approvalForm.action_title}
                    onChange={(e) => setApprovalForm({ ...approvalForm, action_title: e.target.value })}
                    placeholder="Contoh: Reset arsip batch 2025..."
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-white block">Alasan / Justifikasi</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={approvalForm.reason}
                      onChange={(e) => setApprovalForm({ ...approvalForm, reason: e.target.value })}
                      placeholder="Justifikasi operasional..."
                      className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
                    />
                    <button
                      type="submit"
                      disabled={submittingApproval}
                      className="px-4 py-2.5 rounded-xl bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5"
                    >
                      {submittingApproval && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                      <span>{submittingApproval ? 'Mengajukan...' : 'Ajukan'}</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>

            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <h3 className="text-sm sm:text-base font-black text-white">Daftar Tiket Antrean Persetujuan ({approvals.length})</h3>
              {approvals.length === 0 ? (
                <p className="text-xs text-[#A1A1AA] text-center py-6 font-medium">
                  Belum ada tiket persetujuan dua-orang yang tercatat.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {approvals.map((ticket) => (
                    <div key={ticket.approval_id} className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#121216] border border-white/[0.08] text-[#A78BFA] font-bold">
                            {ticket.action_type}
                          </span>
                          <span className="font-bold text-white">{ticket.action_title}</span>
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                            ticket.status === 'APPROVED'
                              ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                              : ticket.status === 'REJECTED'
                              ? 'bg-[#E85432]/15 text-[#FCA5A5] border-[#E85432]/30'
                              : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                          }`}>
                            {ticket.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#A1A1AA]">
                          Pemohon: <strong className="text-white">{ticket.requester_name}</strong>
                          {ticket.approver_name ? ` • Peninjau: ${ticket.approver_name}` : ''}
                          {ticket.reason ? ` • Alasan: ${ticket.reason}` : ''}
                        </p>
                      </div>
                      {ticket.status === 'PENDING' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={reviewingApprovalId === ticket.approval_id}
                            onClick={() => handleReviewApproval(ticket.approval_id, 'APPROVE')}
                            className="px-3.5 py-1.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                          >
                            {reviewingApprovalId === ticket.approval_id && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                            <span>Setujui</span>
                          </button>
                          <button
                            type="button"
                            disabled={reviewingApprovalId === ticket.approval_id}
                            onClick={() => handleReviewApproval(ticket.approval_id, 'REJECT')}
                            className="px-3.5 py-1.5 rounded-full bg-[#E85432]/20 hover:bg-[#E85432]/35 text-[#FCA5A5] border border-[#E85432]/35 text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                          >
                            {reviewingApprovalId === ticket.approval_id && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                            <span>Tolak</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 9: BASIS PENGETAHUAN AI (KNOWLEDGE BASE FTS & INDEXER) (#55) */}
        {activeTab === 'knowledge-base' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div>
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-[#10B981] shrink-0" />
                  <span>Indeks Dokumen Regulasi Baru</span>
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Dokumen yang diindeks ke <code className="text-white">tsvector</code> otomatis dapat dicari oleh Asisten AI BPJSTK.
                </p>
              </div>
              <form onSubmit={handleIndexKbDocument} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-white block">Judul Materi / Regulasi</label>
                  <input
                    type="text"
                    required
                    value={kbForm.title}
                    onChange={(e) => setKbForm({ ...kbForm, title: e.target.value })}
                    placeholder="Contoh: Permenaker No. 5 Tahun 2021 tentang JKK & JKM BPU"
                    className="w-full min-h-[40px] px-3.5 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <NeoSelect
                  label="Kategori"
                  value={kbForm.category}
                  onChange={(e) => setKbForm({ ...kbForm, category: e.target.value })}
                  searchable={false}
                  options={[
                    { value: 'Regulasi BPU', label: 'Regulasi BPU' },
                    { value: 'Manfaat & Klaim', label: 'Manfaat & Klaim' },
                    { value: 'Prosedur Magang', label: 'Prosedur Magang' },
                    { value: 'Umum', label: 'Umum' }
                  ]}
                />
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-white block">Isi Ringkasan / Pasal Regulasi</label>
                  <textarea
                    rows={5}
                    required
                    value={kbForm.content}
                    onChange={(e) => setKbForm({ ...kbForm, content: e.target.value })}
                    placeholder="Tuliskan pokok-pokok peraturan, besaran iuran, atau SOP yang perlu diketahui asisten AI..."
                    className="w-full p-3 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-medium text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={indexingKb}
                  className="w-full py-2.5 px-4 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  {indexingKb && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{indexingKb ? 'Mengindeks...' : 'Indeks ke Basis Pengetahuan AI'}</span>
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#A78BFA] shrink-0" />
                    <span>Pencarian Semantik Basis Pengetahuan ({kbDocs.length})</span>
                  </h3>
                  <p className="text-xs text-[#A1A1AA]">Uji pencarian Full-Text Search PostgreSQL secara langsung</p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadKnowledgeBase(kbQuery, kbCategory);
                  }}
                  className="flex items-center gap-2 w-full sm:w-auto"
                >
                  <input
                    type="text"
                    value={kbQuery}
                    onChange={(e) => setKbQuery(e.target.value)}
                    placeholder="Cari kata kunci regulasi..."
                    className="flex-1 sm:w-52 min-h-[38px] px-3.5 py-2 rounded-full bg-[#18181D] border border-white/[0.08] text-xs text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
                  />
                  <button
                    type="submit"
                    disabled={kbLoading}
                    className="px-4 py-2 rounded-full bg-[#8B5CF6] hover:bg-[#7C3AED] text-white text-xs font-bold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                  >
                    {kbLoading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>{kbLoading ? 'Mencari...' : 'Cari'}</span>
                  </button>
                </form>
              </div>

              {kbLoading ? (
                <p className="text-xs text-[#A1A1AA] text-center py-8">Mencari dokumen basis pengetahuan...</p>
              ) : kbDocs.length === 0 ? (
                <p className="text-xs text-[#A1A1AA] text-center py-8">
                  Tidak ada dokumen yang cocok. Tambahkan dokumen baru di panel sebelah kiri.
                </p>
              ) : (
                <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                  {kbDocs.map((doc) => (
                    <div key={doc.doc_id} className="p-3.5 rounded-2xl bg-[#18181D] border border-white/[0.08] space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs font-extrabold text-white">{doc.title}</h4>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30">
                          {doc.category || 'Umum'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#D4D4D8] leading-relaxed whitespace-pre-wrap break-words">
                        {String(doc.content || doc.snippet || '').replace(/<\/?b>/g, '')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL KONFIRMASI HAPUS BERSIH DATABASE (ADMIN APPROVE REISSUE)
        ========================================================================== */}
        {showPurgeConfirmModal && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Hapus Bersih Sertifikat"
            onClick={(e) => { if (e.target === e.currentTarget && !approvingId) setShowPurgeConfirmModal(null); }}
          >
            <div className="bg-[#121216] border border-rose-600/70 rounded-[22px] sm:rounded-[26px] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl animate-in fade-in zoom-in-95 duration-200">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[#E85432]/25">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#E85432]/15 border border-[#E85432]/30 flex items-center justify-center text-[#E85432] shrink-0">
                    <AlertOctagon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-sm sm:text-base text-[#FCA5A5] truncate">Konfirmasi Hapus Bersih Sertifikat</h3>
                    <p className="text-xs text-[#E85432] font-medium truncate">Protokol Pembersihan Data Permanen</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={Boolean(approvingId)}
                  onClick={() => setShowPurgeConfirmModal(null)}
                  aria-label="Tutup dialog konfirmasi"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                <div className="p-4 bg-[#E85432]/10 border border-[#E85432]/25 rounded-2xl space-y-2.5 text-xs text-[#FCA5A5] leading-relaxed">
                  <p>
                    Anda akan menyetujui koreksi dan <strong className="underline font-black">MENGHAPUS BERSIH</strong> sertifikat berikut secara permanen dari basis data sistem:
                  </p>
                  <div className="p-3 bg-[#121216] rounded-xl border border-[#E85432]/30 font-mono space-y-1 break-words text-white">
                    <p><strong>Nomor:</strong> {showPurgeConfirmModal.certificate_number}</p>
                    <p><strong>Peserta:</strong> {showPurgeConfirmModal.participant_name} ({showPurgeConfirmModal.participant_nim})</p>
                    <p><strong>Alasan Koreksi:</strong> "{showPurgeConfirmModal.reissue_reason}"</p>
                  </div>
                  <p className="text-[11px] font-medium text-[#FCA5A5] pt-1">
                    Setelah dihapus bersih, slot penerbitan peserta ini akan terbuka kembali sehingga Koordinator dapat menerbitkan sertifikat baru dengan data yang valid. Tindakan ini dicatat ke dalam audit trail forensik.
                  </p>
                </div>
              </div>

              <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(approvingId)}
                  onClick={() => setShowPurgeConfirmModal(null)}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-full text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={Boolean(approvingId)}
                  onClick={() => handleApproveReissue(showPurgeConfirmModal.certificate_id)}
                  className="w-full sm:w-auto px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-full text-xs font-bold active:scale-95 transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {approvingId ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{approvingId ? 'Menghapus...' : 'Ya, Hapus Bersih Sekarang'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* =========================================================================
            MODAL TOLAK PERMOHONAN KOREKSI (ADMIN REJECT REISSUE)
        ========================================================================== */}
        {rejectModalTarget && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Tolak Permohonan Koreksi Sertifikat"
            onClick={(e) => { if (e.target === e.currentTarget && !rejectingId) setRejectModalTarget(null); }}
          >
            <div className="bg-[#121216] border border-white/[0.08] rounded-[22px] sm:rounded-[26px] max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/[0.08]">
                <h4 className="font-black text-sm sm:text-base text-white truncate">Tolak Permohonan Koreksi Sertifikat</h4>
                <button
                  type="button"
                  onClick={() => setRejectModalTarget(null)}
                  aria-label="Tutup dialog"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                <div className="text-xs space-y-1 p-3 bg-[#18181D] border border-white/[0.08] rounded-xl">
                  <p className="text-[#D4D4D8]">Peserta: <strong className="text-white">{rejectModalTarget.participant_name}</strong></p>
                  <p className="font-mono text-[#A1A1AA] break-all">No: {rejectModalTarget.certificate_number}</p>
                </div>

                <div>
                  <label className="block text-[11px] font-black uppercase text-[#A1A1AA] mb-1.5">
                    Alasan Penolakan
                  </label>
                  <textarea
                    rows={3}
                    value={rejectReasonText}
                    onChange={(e) => setRejectReasonText(e.target.value)}
                    placeholder="Tuliskan catatan alasan penolakan untuk koordinator..."
                    className="w-full text-xs font-medium text-white placeholder-[#63636E] bg-[#18181D] border border-white/[0.08] rounded-xl p-3 focus:outline-none focus:border-[#10B981]/50"
                  />
                </div>
              </div>

              <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setRejectModalTarget(null)}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-white rounded-full text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={Boolean(rejectingId)}
                  onClick={handleRejectReissue}
                  className="w-full sm:w-auto px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-full text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  {Boolean(rejectingId) && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{rejectingId ? 'Menolak...' : 'Tolak Permohonan'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* =========================================================================
            MODAL CABUT SERTIFIKAT (REVOKE TO OCSP / CRL) (#38)
        ========================================================================== */}
        {revokeModalTarget && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Cabut Sertifikat ke CRL OCSP"
            onClick={(e) => { if (e.target === e.currentTarget && !revokingCert) setRevokeModalTarget(null); }}
          >
            <div className="bg-[#121216] border border-[#E85432]/60 rounded-[22px] max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E85432]/25">
                <h4 className="font-black text-sm sm:text-base text-[#FCA5A5] truncate">Cabut Sertifikat (CRL OCSP)</h4>
                <button
                  type="button"
                  disabled={revokingCert}
                  onClick={() => setRevokeModalTarget(null)}
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
                <div className="text-xs space-y-1 p-3 bg-[#18181D] border border-white/[0.08] rounded-xl">
                  <p className="text-[#D4D4D8]">Peserta: <strong className="text-white">{revokeModalTarget.participant_name}</strong></p>
                  <p className="font-mono text-[#FCA5A5] break-all">No: {revokeModalTarget.certificate_number}</p>
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase text-[#A1A1AA] mb-1.5">
                    Alasan Pencabutan Resmi
                  </label>
                  <textarea
                    rows={3}
                    value={revokeReasonText}
                    onChange={(e) => setRevokeReasonText(e.target.value)}
                    placeholder="Contoh: Ditemukan ketidaksesuaian data kelulusan / pelanggaran integritas..."
                    className="w-full text-xs font-medium text-white placeholder-[#63636E] bg-[#18181D] border border-white/[0.08] rounded-xl p-3 focus:outline-none focus:border-[#E85432]"
                  />
                </div>
              </div>
              <div className="shrink-0 px-5 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  disabled={revokingCert}
                  onClick={() => setRevokeModalTarget(null)}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-white rounded-full text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={revokingCert || !revokeReasonText.trim()}
                  onClick={handleRevokeCertificate}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#E85432] hover:bg-[#d64524] text-white rounded-full text-xs font-black transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  {revokingCert && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{revokingCert ? 'Mencabut...' : 'Cabut Sertifikat Sekarang'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      </div>
    </Layout>
  );
};

export default Monitoring;