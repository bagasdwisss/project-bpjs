// src/components/Coordinator/Certificates.jsx
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import reportService from '../../services/reportService';
import userService from '../../services/userService';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import CompanyCertificateModal from '../Common/CompanyCertificateModal';
import NeoSelect from '../Common/NeoSelect';
import { TableSkeleton } from '../Common/Skeleton';
import { downloadCertificateDirectly } from '../../utils/certificateDownloader';
import { 
  Award, 
  Download, 
  Plus, 
  Search, 
  Filter, 
  CheckCircle, 
  Clock, 
  AlertCircle,
  FileText,
  Users,
  X,
  Sparkles,
  Eye,
  Lock,
  RefreshCw,
  AlertTriangle,
  Layers,
  Check,
  ShieldCheck,
  FileEdit
} from 'lucide-react';

const Certificates = () => {
  const { toast } = useToast();
  const [certificates, setCertificates] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [progressMap, setProgressMap] = useState({});
  const [gradeCutoffs, setGradeCutoffs] = useState({ grade_a: 85, grade_b: 75, grade_c: 65 });
  const [bulkReport, setBulkReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showReissueModal, setShowReissueModal] = useState(false);
  const [selectedCertificate, setSelectedCertificate] = useState(null);
  const [reissueTargetCert, setReissueTargetCert] = useState(null);
  const [reissueReason, setReissueReason] = useState('');
  const [downloadingCertId, setDownloadingCertId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittingReissue, setSubmittingReissue] = useState(false);

  // Form states - Type determines the design automatically!
  const [formData, setFormData] = useState({
    participant_id: '',
    type: 'Kelulusan',
    password: ''
  });

  // Bulk form states
  const [bulkType, setBulkType] = useState('Kelulusan');
  const [bulkPassword, setBulkPassword] = useState('');
  const [bulkSelectedIds, setBulkSelectedIds] = useState([]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [certRes, userRes, progRes, cfgRes] = await Promise.all([
        api.get('/certificates/list'),
        userService.getMyParticipants(),
        userService.getProgressSummary().catch(() => null),
        api.get('/grading/configuration').catch(() => null)
      ]);

      if (certRes.data?.success) {
        setCertificates(certRes.data.data || []);
      } else {
        const fallback = await reportService.certificateHistory();
        setCertificates(fallback.data?.data || []);
      }

      if (userRes.data) {
        const userList = Array.isArray(userRes.data.data) ? userRes.data.data : (Array.isArray(userRes.data) ? userRes.data : []);
        setParticipants(userList);
      }

      if (progRes?.data?.data) {
        setProgressMap(progRes.data.data);
      }
      if (cfgRes?.data?.data?.cutoffs) {
        const c = cfgRes.data.data.cutoffs;
        setGradeCutoffs({
          grade_a: Number(c.grade_a) || 85,
          grade_b: Number(c.grade_b) || 75,
          grade_c: Number(c.grade_c) || 65
        });
      }
    } catch (err) {
      console.error('Error loading certificates:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setShowGenerateModal(false);
        setShowBulkModal(false);
        setShowReissueModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Set of participant user_ids who ALREADY have a certificate issued
  const issuedUserIds = new Set(
    certificates
      .map(c => c.user_id || c.participant_id)
      .filter(Boolean)
  );

  // Filter unissued mentees for bulk issuance
  const unissuedParticipants = participants.filter(p => !issuedUserIds.has(p.user_id));

  // Eligibility helper based on live synced progress & grading cutoffs (#44)
  const getParticipantEligibility = (userId, certType) => {
    const prog = progressMap[userId] || {};
    const hasScore = prog.nilai !== null && prog.nilai !== undefined && prog.nilai !== '';
    const score = hasScore ? Number(prog.nilai) : 0;
    const grade = prog.grade || '-';
    if (certType === 'Prestasi') {
      const eligible = hasScore && score >= gradeCutoffs.grade_a;
      return {
        score,
        grade,
        hasScore,
        eligible,
        reason: eligible ? 'Memenuhi syarat Prestasi' : `Nilai ${score} < batas Prestasi (${gradeCutoffs.grade_a})`
      };
    }
    if (certType === 'Kelulusan') {
      const eligible = hasScore && score >= gradeCutoffs.grade_c;
      return {
        score,
        grade,
        hasScore,
        eligible,
        reason: eligible ? 'Memenuhi syarat Kelulusan' : `Nilai ${score} < batas Kelulusan (${gradeCutoffs.grade_c})`
      };
    }
    return {
      score,
      grade,
      hasScore,
      eligible: true,
      reason: 'Layak Sertifikat Partisipasi'
    };
  };

  // Handle single certificate generation
  const handleGenerateCertificate = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!formData.participant_id) {
      toast.warning('Silakan pilih peserta terlebih dahulu.');
      return;
    }

    if (issuedUserIds.has(Number(formData.participant_id)) || issuedUserIds.has(formData.participant_id)) {
      toast.error('Peserta ini sudah pernah diterbitkan sertifikat! Aturan anti-fraud membatasi 1 sertifikat per peserta. Gunakan fitur "Ajukan Koreksi" jika ingin merevisi data.');
      return;
    }

    if (!formData.password) {
      toast.warning('Masukkan kata sandi otorisasi akun Koordinator Anda.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await api.post('/certificates/generate', {
        user_id: formData.participant_id,
        certificate_type: formData.type,
        password: formData.password
      });

      if (res.data.success) {
        toast.success(res.data.message || 'E-Sertifikat terverifikasi berhasil diterbitkan!');
        setShowGenerateModal(false);
        setFormData({ participant_id: '', type: 'Kelulusan', password: '' });
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menerbitkan sertifikat: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle bulk certificate generation
  const handleBulkGenerate = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (bulkSelectedIds.length === 0) {
      toast.warning('Pilih minimal satu peserta yang belum memiliki sertifikat.');
      return;
    }
    if (!bulkPassword) {
      toast.warning('Kata sandi otorisasi akun Koordinator wajib dimasukkan.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await api.post('/certificates/bulk-generate', {
        user_ids: bulkSelectedIds,
        certificate_type: bulkType,
        password: bulkPassword
      });

      if (res.data.success) {
        const issuedItems = res.data?.data?.issued || res.data?.issued || [];
        const skippedItems = res.data?.data?.skipped || res.data?.skipped || [];
        if (skippedItems.length > 0) {
          setBulkReport({
            type: bulkType,
            issuedCount: issuedItems.length,
            skipped: skippedItems
          });
          toast.warning(`Selesai: ${issuedItems.length} sertifikat diterbitkan, ${skippedItems.length} peserta dilewati (lihat rincian di bawah).`);
        } else {
          setBulkReport(null);
          toast.success(res.data.message || 'Penerbitan massal sertifikat berhasil diproses!');
        }
        setShowBulkModal(false);
        setBulkSelectedIds([]);
        setBulkPassword('');
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menerbitkan sertifikat massal: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Re-issue request submission to Admin
  const handleRequestReissue = async (e) => {
    e.preventDefault();
    if (submittingReissue) return;
    if (!reissueTargetCert || !reissueReason.trim()) {
      toast.warning('Silakan berikan alasan koreksi / pembatalan sertifikat.');
      return;
    }

    try {
      setSubmittingReissue(true);
      const res = await api.post('/certificates/request-reissue', {
        certificate_id: reissueTargetCert.certificate_id || reissueTargetCert.id,
        reason: reissueReason.trim()
      });

      if (res.data.success) {
        toast.success(res.data.message || 'Permohonan koreksi sertifikat berhasil diajukan ke Admin!');
        setShowReissueModal(false);
        setReissueTargetCert(null);
        setReissueReason('');
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengajukan koreksi: ' + err.message);
    } finally {
      setSubmittingReissue(false);
    }
  };

  // Direct table download handler
  const handleDirectDownload = async (cert) => {
    if (downloadingCertId) return;
    try {
      const cId = cert.certificate_id || cert.id;
      setDownloadingCertId(cId);
      const rawType = (cert.certificate_type || cert.type || '').toLowerCase();
      const certType = rawType.includes('prestasi') ? 'Prestasi' : rawType.includes('partisipasi') ? 'Partisipasi' : 'Kelulusan';

      await downloadCertificateDirectly(cert, {
        recipientName: cert.participant_name || cert.participant || cert.report_name,
        recipientNim: cert.participant_nim || cert.nim || cert.unique_id,
        penempatan: cert.penempatan,
        branchName: cert.branch_name,
        branchAddress: cert.branch_address,
        branchHeadName: cert.branch_head_name,
        branchHeadNpp: cert.branch_head_npp,
        branchHeadSignature: cert.branch_head_signature,
        mentorName: cert.mentor_name || cert.coordinator_name,
        mentorNpp: cert.mentor_npp || cert.coordinator_npp,
        mentorSignature: cert.mentor_signature,
        certificateType: certType
      });
      toast.success(`Sertifikat ${cert.certificate_number || ''} berhasil didownload langsung!`);
    } catch (err) {
      console.error('Download error:', err);
      toast.error('Gagal mengunduh sertifikat: ' + err.message);
    } finally {
      setDownloadingCertId(null);
    }
  };

  const filteredCertificates = (Array.isArray(certificates) ? certificates : []).filter((cert) => {
    const pName = cert?.participant_name || cert?.participant || cert?.report_name || '';
    const certNum = cert?.certificate_number || '';
    const matchesSearch = pName.toLowerCase().includes(searchQuery.toLowerCase()) || certNum.toLowerCase().includes(searchQuery.toLowerCase());
    const statusNorm = (cert?.status || 'Terbit').toLowerCase();
    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'issued' && !cert?.reissue_requested && (statusNorm.includes('terbit') || statusNorm.includes('issued'))) ||
      (filterStatus === 'pending' && !!cert?.reissue_requested) ||
      statusNorm === filterStatus.toLowerCase();
    return matchesSearch && matchesStatus;
  });

  const totalIssued = certificates.length;
  const totalCompletion = certificates.filter(c => {
    const t = (c.certificate_type || c.type || '').toLowerCase();
    return !t.includes('prestasi') && !t.includes('partisipasi');
  }).length;
  const totalAchievement = certificates.filter(c => {
    const t = (c.certificate_type || c.type || '').toLowerCase();
    return t.includes('prestasi') || t.includes('achievement');
  }).length;
  const totalParticipation = certificates.filter(c => {
    const t = (c.certificate_type || c.type || '').toLowerCase();
    return t.includes('partisipasi') || t.includes('participation');
  }).length;
  const pendingReissues = certificates.filter(c => c.reissue_requested).length;

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#F59E0B]/15 text-[#F59E0B] shrink-0">
                <Award className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Sertifikasi &amp; Kelulusan Resmi BPJSTK</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Manajemen Sertifikat</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Penerbitan 3 jenis sertifikat resmi (Kelulusan, Prestasi, Partisipasi) dengan desain unik masing-masing, proteksi anti-fraud 1 peserta 1 sertifikat, dan otorisasi kata sandi.
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto shrink-0">
            {/* Bulk Issuance Button */}
            <button
              type="button"
              onClick={() => {
                setBulkSelectedIds(unissuedParticipants.map(p => p.user_id));
                setShowBulkModal(true);
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-white text-xs font-extrabold hover:bg-[#1E1E24] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Layers className="w-4 h-4 text-[#10B981] shrink-0" />
              <span>Terbitkan Massal ({unissuedParticipants.length})</span>
            </button>

            {/* Single Issuance Button */}
            <button
              type="button"
              onClick={() => setShowGenerateModal(true)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] transition shadow-sm active:scale-95 cursor-pointer whitespace-nowrap shrink-0 hover:text-[#09090B]"
            >
              <Plus className="w-4 h-4 text-current shrink-0" />
              <span>Terbitkan Sertifikat</span>
            </button>
          </div>
        </div>

        {/* Anti-Fraud Notice Banner */}
        <div className="bg-[#F59E0B]/10 border border-[#F59E0B]/25 rounded-2xl p-4 flex items-start gap-3 text-xs text-[#F59E0B]">
          <ShieldCheck className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-extrabold">Ketentuan Anti-Fraud Sertifikat:</span> Setiap peserta magang hanya dapat diterbitkan sertifikat <span className="font-extrabold underline">tepat satu kali</span>. Jika terdapat kesalahan penulisan nama atau data diri, Koordinator wajib mengajukan permohonan ke Administrator untuk diverifikasi dan <span className="font-bold">dihapus bersih dari basis data</span> sebelum dapat diterbitkan kembali.
          </div>
        </div>

        {/* Detailed Bulk Issuance Skipped Report Banner (#44) */}
        {bulkReport && bulkReport.skipped?.length > 0 && (
          <div className="bg-[#121216] border border-[#F59E0B]/40 rounded-2xl p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-[#F59E0B] font-extrabold text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Ringkasan Penerbitan Massal ({bulkReport.type}): {bulkReport.issuedCount} Diterbitkan • {bulkReport.skipped.length} Dilewati
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBulkReport(null)}
                className="text-[#A1A1AA] hover:text-white cursor-pointer"
                aria-label="Tutup ringkasan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {bulkReport.skipped.map((item, idx) => (
                <div key={idx} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#18181D] border border-white/[0.06] text-xs">
                  <span className="font-bold text-white">{item.name || item.full_name || 'Peserta'}</span>
                  <span className="text-[#FCA5A5] font-medium">{item.reason}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4 Bento Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[#10B981]/12 rounded-[20px] border border-[#10B981]/30 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Sertifikat Kelulusan</span>
              <div className="w-7 h-7 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-white shrink-0">
                <FileText className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#10B981] tabular-nums">{totalCompletion}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Desain Emerald Classic</p>
          </div>

          <div className="bg-[#F59E0B]/12 rounded-[20px] border border-[#F59E0B]/30 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Sertifikat Prestasi</span>
              <div className="w-7 h-7 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-white shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#F59E0B] tabular-nums">{totalAchievement}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Desain Royal Gold &amp; Navy</p>
          </div>

          <div className="bg-[#8B5CF6]/12 rounded-[20px] border border-[#8B5CF6]/30 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Sertifikat Partisipasi</span>
              <div className="w-7 h-7 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-white shrink-0">
                <Award className="w-3.5 h-3.5 text-[#A78BFA]" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-[#A78BFA] tabular-nums">{totalParticipation}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Desain Geometric Platinum</p>
          </div>

          <div className="bg-[#E85432]/12 rounded-[20px] border border-[#E85432]/30 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold text-[#A1A1AA] truncate">Permohonan Revisi</span>
              <div className="w-7 h-7 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-white shrink-0">
                <AlertTriangle className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{pendingReissues}</div>
            <p className="text-xs text-[#A1A1AA] mt-1 truncate">Menunggu persetujuan Admin</p>
          </div>
        </div>

        {/* Filter & Search Bento */}
        <div className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#63636E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama peserta atau nomor sertifikat BPJSTK..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-medium text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] transition"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0 w-full sm:w-48">
            <NeoSelect
              ariaLabel="Filter Status Sertifikat"
              icon={Filter}
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              placeholder=""
              searchable={false}
              options={[
                { value: 'all', label: 'Semua Status' },
                { value: 'issued', label: 'Telah Terbit' },
                { value: 'pending', label: 'Menunggu' },
                { value: 'draft', label: 'Draft' }
              ]}
            />
          </div>
        </div>

        {/* Certificates Table Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
              <h3 className="text-sm sm:text-base font-bold text-white">Daftar E-Sertifikat Terdaftar</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] tabular-nums">
                {filteredCertificates.length}
              </span>
            </div>
          </div>

          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={5} cols={6} title="Memuat basis data sertifikat..." />
            </div>
          ) : filteredCertificates.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-[#63636E]">
                <Award className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-white">Belum ada sertifikat yang diterbitkan</h4>
              <p className="text-xs text-[#63636E] mt-1">Gunakan tombol &quot;Terbitkan Sertifikat&quot; atau &quot;Terbitkan Massal&quot; di atas.</p>
            </div>
          ) : (
            <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Daftar E-Sertifikat Terdaftar">
              <table className="w-full text-left text-xs sm:text-sm min-w-[880px]">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#18181D] text-[#A1A1AA] font-bold uppercase text-[11px] tracking-wider">
                    <th className="px-4 sm:px-5 py-3.5 whitespace-nowrap">Penerima &amp; Nomor Sertifikat</th>
                    <th className="px-4 sm:px-5 py-3.5 whitespace-nowrap">Jenis Sertifikat</th>
                    <th className="px-4 sm:px-5 py-3.5 whitespace-nowrap">Predikat &amp; Nilai</th>
                    <th className="px-4 sm:px-5 py-3.5 whitespace-nowrap">Tanggal Terbit</th>
                    <th className="px-4 sm:px-5 py-3.5 whitespace-nowrap">Status Validasi</th>
                    <th className="px-4 sm:px-5 py-3.5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {filteredCertificates.map((cert) => {
                    const certNum = cert.certificate_number || `BPJSTK/MAGANG/${new Date().getFullYear()}/${String(cert.id || 1).padStart(3, '0')}`;
                    const certName = cert.participant_name || cert.participant || cert.report_name;
                    const rawType = (cert.certificate_type || cert.type || '').toLowerCase();
                    const isPrestasi = rawType.includes('prestasi') || rawType.includes('achievement');
                    const isPartisipasi = rawType.includes('partisipasi') || rawType.includes('participation');

                    const isDownloading = downloadingCertId === (cert.certificate_id || cert.id);
                    const isReissuePending = !!cert.reissue_requested;

                    return (
                      <tr key={cert.certificate_id || cert.id} className="hover:bg-[#1E1E24] transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 font-extrabold text-sm ${
                              isPrestasi 
                                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/30 text-[#F59E0B]' 
                                : isPartisipasi 
                                ? 'bg-[#1E1E24] border-white/[0.1] text-white' 
                                : 'bg-[#10B981]/15 border-[#10B981]/30 text-[#10B981]'
                            }`}>
                              {isPrestasi ? '👑' : isPartisipasi ? '💎' : '🌿'}
                            </div>
                            <div>
                              <p className="font-bold text-white text-xs sm:text-sm">
                                {certName}
                              </p>
                              <span className="text-[11px] font-mono text-[#A1A1AA] font-bold">
                                {certNum}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Distinct Certificate Type Badge */}
                        <td className="px-5 py-4">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border ${
                            isPrestasi 
                              ? 'bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/30'
                              : isPartisipasi 
                              ? 'bg-[#18181D] text-white border-white/[0.1]'
                              : 'bg-[#10B981]/10 text-[#10B981] border-[#10B981]/30'
                          }`}>
                            <span>{isPrestasi ? '👑' : isPartisipasi ? '💎' : '🌿'}</span>
                            <span>{isPrestasi ? 'Sertifikat Prestasi' : isPartisipasi ? 'Sertifikat Partisipasi' : 'Sertifikat Kelulusan'}</span>
                          </span>
                        </td>

                        <td className="px-5 py-4 font-medium text-[#E4E4E7]">
                          <span className="font-bold text-[#10B981]">{cert.predicate || 'Sangat Memuaskan'}</span>
                          {cert.score_average && <span className="text-xs text-[#A1A1AA] ml-1">({cert.score_average})</span>}
                        </td>

                        <td className="px-5 py-4 font-medium text-[#A1A1AA]">
                          {cert.issue_date || cert.issueDate ? new Date(cert.issue_date || cert.issueDate).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                        </td>

                        <td className="px-5 py-4">
                          {isReissuePending ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
                              <Clock className="w-3 h-3 text-[#F59E0B] animate-pulse" />
                              Menunggu Koreksi Admin
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-[#10B981]/15 text-white border border-white/[0.08]">
                              <CheckCircle className="w-3 h-3 text-white" />
                              Terverifikasi SHA-256
                            </span>
                          )}
                        </td>

                        <td className="px-4 sm:px-5 py-4 text-right whitespace-nowrap">
                          <div className="flex flex-nowrap items-center justify-end gap-1.5">
                            {/* Preview Modal Button */}
                            <button
                              type="button"
                              onClick={() => setSelectedCertificate(cert)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#121216] hover:bg-[#1E1E24] text-white border border-white/[0.1] text-xs font-bold transition shadow-xs cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                              title="Lihat Pratinjau Sertifikat Resmi"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#A1A1AA]" />
                              <span className="hidden sm:inline">Lihat</span>
                            </button>

                            {/* Direct Download Button */}
                            <button
                              type="button"
                              onClick={() => handleDirectDownload(cert)}
                              disabled={isDownloading}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#008F4C] hover:bg-[#00753e] text-white text-xs font-bold transition shadow-xs cursor-pointer active:scale-95 disabled:opacity-50 whitespace-nowrap shrink-0"
                              title={`Download langsung file ${isPrestasi ? 'Sertifikat Prestasi' : isPartisipasi ? 'Sertifikat Partisipasi' : 'Sertifikat Kelulusan'} milik ${certName}`}
                            >
                              {isDownloading ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              <span>{isDownloading ? 'Menyimpan...' : 'Download'}</span>
                            </button>

                            {/* Request Re-issue / Correction Button */}
                            {!isReissuePending ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setReissueTargetCert(cert);
                                  setReissueReason('');
                                  setShowReissueModal(true);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#F59E0B] border border-[#F59E0B]/30 text-xs font-bold transition cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                                title="Ajukan revisi/koreksi kesalahan nama ke Admin untuk dihapus bersih dan diterbitkan ulang"
                              >
                                <FileEdit className="w-3 h-3 text-[#F59E0B]" />
                                <span className="hidden md:inline">Koreksi</span>
                              </button>
                            ) : null}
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

        {/* =========================================================================
            MODAL 1: SINGLE GENERATE CERTIFICATE (With Password & Dedicated Type Design)
        ========================================================================== */}
        {showGenerateModal && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain animate-in fade-in duration-150"
            role="dialog"
            aria-modal="true"
            aria-label="Terbitkan Sertifikat Resmi"
            onClick={(e) => { if (e.target === e.currentTarget) setShowGenerateModal(false); }}
          >
            <div className="bg-[#121216] rounded-[20px] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-white/[0.1] animate-in zoom-in-95 duration-200">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#F59E0B]/12 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B] shrink-0">
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-white truncate">Terbitkan Sertifikat Resmi</h3>
                    <p className="text-xs text-[#A1A1AA] mt-0.5 truncate">Pilih jenis sertifikat dan lakukan otorisasi kata sandi</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setShowGenerateModal(false)}
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition cursor-pointer shrink-0 touch-target"
                  aria-label="Tutup dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleGenerateCertificate} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                  {/* Mentee Select */}
                  <NeoSelect
                    label="Pilih Peserta Magang (Anti-Fraud: 1 Peserta = 1 Sertifikat)"
                    required
                    value={String(formData.participant_id || '')}
                    onChange={(e) => setFormData({ ...formData, participant_id: e.target.value })}
                    placeholder="-- Pilih Peserta Bimbingan --"
                    searchPlaceholder="Cari nama peserta..."
                    emptyText="Tidak ada peserta bimbingan tersedia"
                    options={participants.map((p) => {
                      const alreadyIssued = issuedUserIds.has(p.user_id);
                      const elig = getParticipantEligibility(p.user_id, formData.type);
                      return {
                        value: String(p.user_id),
                        label: p.full_name,
                        badge: alreadyIssued
                          ? 'SUDAH TERBIT'
                          : elig.eligible
                          ? `LAYAK • ${elig.grade}`
                          : `BELUM LAYAK • ${elig.grade}`,
                        description: `Nilai ${elig.score} (Grade ${elig.grade})${p.penempatan ? ` • ${p.penempatan}` : ''}`,
                        disabled: alreadyIssued
                      };
                    })}
                  />

                  {formData.participant_id && (() => {
                    const elig = getParticipantEligibility(Number(formData.participant_id), formData.type);
                    if (elig.eligible) return null;
                    return (
                      <div className="p-3 rounded-xl bg-[#E85432]/12 border border-[#E85432]/35 text-[#FCA5A5] text-xs flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#E85432] shrink-0 mt-0.5" />
                        <span>
                          <strong>Peringatan Eligibilitas:</strong> {elig.reason}. Pertimbangkan memperbarui penilaian atau memilih jenis <strong>Sertifikat Partisipasi</strong>.
                        </span>
                      </div>
                    );
                  })()}

                  {/* Certificate Type Selection (Auto Determines Visual Design & Wording) */}
                  <div>
                    <NeoSelect
                      label="Pilih Jenis Sertifikat"
                      value={formData.type}
                      onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                      placeholder=""
                      searchable={false}
                      options={[
                        { value: 'Kelulusan', label: 'Sertifikat Kelulusan (Completion)', description: 'Desain Emerald Classic BPJSTK' },
                        { value: 'Prestasi', label: 'Sertifikat Prestasi (Achievement)', description: 'Desain Royal Gold & Navy Elite' },
                        { value: 'Partisipasi', label: 'Sertifikat Partisipasi (Participation)', description: 'Desain Modern Geometric Platinum' }
                      ]}
                    />

                    {/* Informative Preview Card for the Type (Neo-Dark Contrast Fixed) */}
                    <div className={`mt-3 p-3.5 rounded-xl border text-xs leading-relaxed transition ${
                      formData.type === 'Prestasi'
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/30 text-[#FDE68A]'
                        : formData.type === 'Partisipasi'
                        ? 'bg-[#18181D] border-white/[0.1] text-white'
                        : 'bg-[#10B981]/12 border-[#10B981]/30 text-[#6EE7B7]'
                    }`}>
                      <div className="font-bold flex items-center gap-1.5 mb-1 text-xs">
                        <span>{formData.type === 'Prestasi' ? '👑 Desain Khusus Prestasi Unggul:' : formData.type === 'Partisipasi' ? '💎 Desain Partisipasi Aktif:' : '🌿 Desain Resmi Kelulusan Magang:'}</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-[#E4E4E7]">
                        {formData.type === 'Prestasi'
                          ? 'Judul: SERTIFIKAT PRESTASI. Menggunakan ornamen Royal Gold & Navy Elite dengan stempel dinas emas prestisius untuk peserta dengan capaian kinerja terbaik.'
                          : formData.type === 'Partisipasi'
                          ? 'Judul: SERTIFIKAT PARTISIPASI. Menggunakan desain Modern Geometric Platinum (Slate & Sian Teal) untuk tanda dedikasi dan kepesertaan aktif di lapangan.'
                          : 'Judul: SERTIFIKAT KELULUSAN. Menggunakan desain Emerald Classic BPJSTK (Hijau Zamrud & Emas Klasik) sebagai surat tanda tamat resmi magang industri.'}
                      </p>
                    </div>
                  </div>

                  {/* Coordinator Password Authorization */}
                  <div className="pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <label className="text-[11px] font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#E85432] shrink-0" />
                        <span>Kata Sandi Otorisasi Koordinator</span>
                      </label>
                      <span className="text-[10px] font-bold text-[#E85432] bg-[#E85432]/10 px-2.5 py-0.5 rounded-full border border-[#E85432]/25 shrink-0">
                        Wajib
                      </span>
                    </div>
                    <input
                      type="password"
                      required
                      placeholder="Masukkan kata sandi login akun Anda untuk otorisasi..."
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
                    />
                    <p className="text-[11px] text-[#63636E] mt-1.5 leading-normal">
                      Verifikasi sandi mencegah penerbitan tanpa izin dan menjamin akuntabilitas audit forensik.
                    </p>
                  </div>
                </div>

                {/* Actions */}
                <div className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08]">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setShowGenerateModal(false)}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] text-xs font-bold text-white transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Batal
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-60 active:scale-95 whitespace-nowrap shrink-0 hover:text-[#09090B]"
                  >
                    {submitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-current shrink-0" />
                        <span>Sedang Menerbitkan...</span>
                      </>
                    ) : (
                      <>
                        <Award className="w-4 h-4 text-current shrink-0" />
                        <span>Terbitkan Sekarang</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

        {/* =========================================================================
            MODAL 2: BULK ISSUE CERTIFICATES (Batch Penerbitan Massal)
        ========================================================================== */}
        {showBulkModal && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain animate-in fade-in duration-150"
            role="dialog"
            aria-modal="true"
            aria-label="Penerbitan Sertifikat Massal"
            onClick={(e) => { if (e.target === e.currentTarget) setShowBulkModal(false); }}
          >
            <div className="bg-[#121216] rounded-[20px] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-white/[0.1] animate-in zoom-in-95 duration-200">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-white truncate">Penerbitan Sertifikat Massal</h3>
                    <p className="text-xs text-[#A1A1AA] mt-0.5 truncate">Terbitkan sertifikat bagi seluruh anak didik sekaligus</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition cursor-pointer shrink-0 touch-target"
                  aria-label="Tutup dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleBulkGenerate} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                  {/* List Mentees with Checkboxes */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <label className="text-[11px] font-extrabold uppercase tracking-wider text-white">
                        Pilih Peserta yang Belum Bersertifikat ({bulkSelectedIds.length}/{unissuedParticipants.length})
                      </label>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const eligibleIds = unissuedParticipants
                              .filter((p) => getParticipantEligibility(p.user_id, bulkType).eligible)
                              .map((p) => p.user_id);
                            setBulkSelectedIds(eligibleIds);
                          }}
                          className="text-xs font-bold text-[#F59E0B] hover:underline cursor-pointer shrink-0"
                        >
                          Pilih Layak Saja
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (bulkSelectedIds.length === unissuedParticipants.length) {
                              setBulkSelectedIds([]);
                            } else {
                              setBulkSelectedIds(unissuedParticipants.map(p => p.user_id));
                            }
                          }}
                          className="text-xs font-bold text-[#10B981] hover:underline cursor-pointer shrink-0"
                        >
                          {bulkSelectedIds.length === unissuedParticipants.length ? 'Batal Pilih Semua' : 'Pilih Semua'}
                        </button>
                      </div>
                    </div>

                    {unissuedParticipants.length === 0 ? (
                      <div className="p-4 bg-[#18181D] border border-white/[0.08] rounded-xl text-center text-xs text-[#A1A1AA] font-medium">
                        Semua peserta bimbingan Anda sudah memiliki sertifikat.
                      </div>
                    ) : (
                      <div className="max-h-48 overflow-y-auto overscroll-contain space-y-1.5 p-2 bg-[#18181D] border border-white/[0.08] rounded-xl">
                        {unissuedParticipants.map(p => {
                          const isChecked = bulkSelectedIds.includes(p.user_id);
                          const elig = getParticipantEligibility(p.user_id, bulkType);
                          return (
                            <label
                              key={p.user_id}
                              className={`flex items-center justify-between gap-2 p-2 rounded-lg border text-xs font-bold cursor-pointer transition ${
                                isChecked ? 'bg-[#121216] border-emerald-600 text-white shadow-xs' : 'bg-transparent border-transparent text-[#A1A1AA]'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setBulkSelectedIds(prev => [...prev, p.user_id]);
                                    } else {
                                      setBulkSelectedIds(prev => prev.filter(id => id !== p.user_id));
                                    }
                                  }}
                                  className="w-4 h-4 rounded accent-[#10B981] cursor-pointer shrink-0"
                                />
                                <div className="min-w-0">
                                  <span className="truncate block">{p.full_name}</span>
                                  <span className="text-[10px] font-mono text-[#63636E] font-normal tabular-nums">
                                    {p.unique_id} • Nilai {elig.score} (Grade {elig.grade})
                                  </span>
                                </div>
                              </div>
                              <span
                                title={elig.reason}
                                className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full border shrink-0 ${
                                  elig.eligible
                                    ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                                    : 'bg-[#E85432]/15 text-[#FCA5A5] border-[#E85432]/30'
                                }`}
                              >
                                {elig.eligible ? 'Layak' : 'Belum Layak'}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Bulk Certificate Type Selection */}
                  <NeoSelect
                    label="Jenis Sertifikat untuk Penerbitan Massal"
                    value={bulkType}
                    onChange={(e) => setBulkType(e.target.value)}
                    placeholder=""
                    searchable={false}
                    options={[
                      { value: 'Kelulusan', label: 'Sertifikat Kelulusan', description: 'Desain Emerald Classic BPJSTK' },
                      { value: 'Prestasi', label: 'Sertifikat Prestasi', description: 'Desain Royal Gold & Navy Elite' },
                      { value: 'Partisipasi', label: 'Sertifikat Partisipasi', description: 'Desain Modern Geometric Platinum' }
                    ]}
                  />

                  {/* Password Authorization */}
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Kata Sandi Otorisasi Koordinator
                    </label>
                    <input
                      type="password"
                      required
                      placeholder="Masukkan kata sandi login Anda..."
                      value={bulkPassword}
                      onChange={(e) => setBulkPassword(e.target.value)}
                      className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
                    />
                  </div>
                </div>

                {/* Actions */}
                <div className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08]">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setShowBulkModal(false)}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] text-xs font-bold text-white transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Batal
                  </button>

                  <button
                    type="submit"
                    disabled={submitting || bulkSelectedIds.length === 0}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50 active:scale-95 whitespace-nowrap shrink-0 hover:text-[#09090B]"
                  >
                    {submitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-current shrink-0" />
                        <span>Sedang Memproses Massal...</span>
                      </>
                    ) : (
                      <>
                        <Layers className="w-4 h-4 text-current shrink-0" />
                        <span>Terbitkan {bulkSelectedIds.length} Sertifikat</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

        {/* =========================================================================
            MODAL 3: REQUEST RE-ISSUE / CORRECTION TO ADMIN (HAPUS BERSIH PROTOCOL)
        ========================================================================== */}
        {showReissueModal && reissueTargetCert && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain animate-in fade-in duration-150"
            role="dialog"
            aria-modal="true"
            aria-label="Ajukan Koreksi Sertifikat"
            onClick={(e) => { if (e.target === e.currentTarget) setShowReissueModal(false); }}
          >
            <div className="bg-[#121216] rounded-[20px] max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-white/[0.1] animate-in zoom-in-95 duration-200">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B] shrink-0">
                    <FileEdit className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-extrabold text-white truncate">Ajukan Koreksi Sertifikat</h3>
                    <p className="text-xs text-[#A1A1AA] mt-0.5 truncate">Permohonan penghapusan bersih &amp; terbit ulang</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setShowReissueModal(false)}
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition cursor-pointer shrink-0 touch-target"
                  aria-label="Tutup dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleRequestReissue} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                  <div className="p-3 bg-[#18181D] border border-white/[0.08] rounded-xl space-y-1 text-xs">
                    <div className="font-bold text-white">
                      Peserta: {reissueTargetCert.participant_name || reissueTargetCert.participant}
                    </div>
                    <div className="font-mono text-[#A1A1AA] break-all">
                      No: {reissueTargetCert.certificate_number}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">
                      Alasan Koreksi / Revisi Data
                    </label>
                    <textarea
                      required
                      rows={3}
                      placeholder="Contoh: Kesalahan penulisan nama lengkap (salah ketik huruf) atau penyesuaian gelar..."
                      value={reissueReason}
                      onChange={(e) => setReissueReason(e.target.value)}
                      className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
                    />
                  </div>

                  <div className="p-3 bg-[#F59E0B]/10 border border-[#F59E0B]/25 rounded-xl text-[11px] text-[#F59E0B] leading-relaxed">
                    <span className="font-bold">Protokol Keamanan:</span> Administrator akan memeriksa alasan ini. Jika disetujui, sertifikat lama akan <span className="font-bold underline">dihapus bersih dari sistem &amp; basis data</span> sehingga slot peserta terbuka kembali untuk Anda terbitkan dengan data yang benar.
                  </div>
                </div>

                {/* Actions */}
                <div className="shrink-0 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08]">
                  <button
                    type="button"
                    disabled={submittingReissue}
                    onClick={() => setShowReissueModal(false)}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] text-xs font-bold text-white transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Batal
                  </button>

                  <button
                    type="submit"
                    disabled={submittingReissue || !reissueReason.trim()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-50 active:scale-95 whitespace-nowrap shrink-0"
                  >
                    {submittingReissue ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                        <span>Mengirim Permohonan...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Kirim ke Administrator</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

        {/* Modal Format Resmi E-Sertifikat BPJS Ketenagakerjaan */}
        {selectedCertificate && (
          <CompanyCertificateModal
            isOpen={!!selectedCertificate}
            onClose={() => setSelectedCertificate(null)}
            certificate={selectedCertificate}
          />
        )}

      </div>
    </Layout>
  );
};

export default Certificates;
