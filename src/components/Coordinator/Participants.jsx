import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import userService from '../../services/userService';
import progressService from '../../services/progressService';
import api from '../../services/api';
import ParticipantDetails from './ParticipantDetails';
import { TableSkeleton } from '../Common/Skeleton';
import NeoSelect from '../Common/NeoSelect';
import HtmlDocumentPreviewModal from '../Common/HtmlDocumentPreviewModal';
import { useToast } from '../../context/ToastContext';
import { Users, Search, RefreshCw, Eye, ArrowUpRight, CheckCircle2, FileDown, QrCode, ShieldCheck, XCircle, Camera, X, BookOpen, Loader2 } from 'lucide-react';

const Participants = () => {
  const location = useLocation();
  const { toast } = useToast();
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [progressData, setProgressData] = useState({});
  const [docPreview, setDocPreview] = useState({ open: false, title: '', subtitle: '', html: '', filename: '' });
  const [exportingDocKey, setExportingDocKey] = useState(null);

  const [search, setSearch] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });
  const [placementFilter, setPlacementFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [targetAkuisisi, setTargetAkuisisi] = useState(20);

  // Digital ID QR Verifier Modal State (#42)
  const [showQrVerifier, setShowQrVerifier] = useState(false);
  const [qrInput, setQrInput] = useState('');
  const [qrVerifying, setQrVerifying] = useState(false);
  const [qrResult, setQrResult] = useState(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null) setSearch(q);
  }, [location.search]);

  const stopQrCamera = () => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!showQrVerifier) {
      stopQrCamera();
    }
    return () => stopQrCamera();
  }, [showQrVerifier]);

  const handleVerifyQrPayload = async (payloadOverride) => {
    if (qrVerifying) return;
    const raw = String(payloadOverride !== undefined ? payloadOverride : qrInput).trim();
    if (!raw) {
      setQrResult({ valid: false, message: 'Masukkan atau pindai payload QR Kartu ID Digital peserta terlebih dahulu.' });
      return;
    }
    try {
      setQrVerifying(true);
      setQrResult(null);
      const res = await api.post('/coordinator/digital-id-card/verify', { qrPayload: raw });
      const data = res.data || {};
      const matched = participants.find(
        (p) => Number(p.user_id) === Number(data.userId) || String(p.unique_id).toLowerCase() === String(data.uniqueId || '').toLowerCase()
      );
      setQrResult({
        valid: Boolean(data.valid),
        message: data.message || (data.valid ? 'ID Card Digital Magang Terverifikasi Otentik.' : 'QR tidak valid.'),
        userId: data.userId,
        uniqueId: data.uniqueId,
        participantName: matched?.full_name || null,
        penempatan: matched?.penempatan || null,
        verifiedAt: data.verifiedAt
      });
    } catch (err) {
      setQrResult({
        valid: false,
        message: err.response?.data?.message || 'Gagal memverifikasi QR Kartu ID Digital.'
      });
    } finally {
      setQrVerifying(false);
    }
  };

  const startQrCamera = async () => {
    setCameraError('');
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera tidak tersedia pada browser ini. Tempel payload JSON QR secara manual di bawah.');
      return;
    }
    if (!('BarcodeDetector' in window)) {
      setCameraError('Browser ini belum mendukung deteksi QR otomatis (BarcodeDetector). Silakan tempel payload JSON QR di kolom bawah.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      scanTimerRef.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            const detected = codes[0].rawValue;
            setQrInput(detected);
            stopQrCamera();
            handleVerifyQrPayload(detected);
          }
        } catch {
          // ignore transient frame error
        }
      }, 400);
    } catch (err) {
      setCameraError('Izin kamera ditolak atau kamera sedang digunakan aplikasi lain.');
      stopQrCamera();
    }
  };

  const loadParticipants = async () => {
    try {
      setLoading(true);
      setError('');

      let participantsData = [];
      try {
        const [response, cfgRes] = await Promise.all([
          userService.getMyParticipants(),
          api.get('/grading/configuration').catch(() => null)
        ]);
        participantsData = response.data?.data || (Array.isArray(response.data) ? response.data : []);
        const cfgTarget = Number(cfgRes?.data?.data?.targets?.max_akuisisi_bpu) || 20;
        setTargetAkuisisi(cfgTarget);
        setParticipants(participantsData);
        await loadProgressData(participantsData, cfgTarget);
        return;
      } catch (e) {
        const allRes = await userService.getUsers();
        const raw = allRes.data?.data || allRes.data || [];
        participantsData = raw.filter(u => u.role_id === 1 || (u.role && u.role.toLowerCase().includes('peserta')));
      }

      setParticipants(participantsData);
      await loadProgressData(participantsData, targetAkuisisi);
    } catch (err) {
      console.error('Error loading participants:', err);
      setError('Gagal memuat data peserta. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
    }
  };

  const loadProgressData = async (participantsList, targetBpu = 20) => {
    try {
      const progressMap = {};
      const res = await userService.getProgressSummary();
      const summaryData = res?.data?.data || {};

      for (const participant of participantsList) {
        const userData = summaryData[participant.user_id] || {};
        const progressPercentage = Math.round(((userData.hasil_akuisisi_bpu || 0) / targetBpu) * 100);
        
        progressMap[participant.user_id] = {
          progress: Math.min(100, progressPercentage),
          hasilAkuisisiBPU: userData.hasil_akuisisi_bpu || 0,
          kunjunganBPU: userData.kunjungan_bpu || 0,
          kunjunganPU: userData.kunjungan_pu || 0,
          videoViralisasi: userData.video_viralisasi || 0,
          kehadiranSeminar: userData.kehadiran_seminar || 0,
          kehadiranSosialisasi: userData.kehadiran_sosialisasi || 0,
          totalPoin: userData.total_poin || 0,
          nilai: userData.nilai || 0,
          grade: userData.grade || '-'
        };
      }
      setProgressData(progressMap);
    } catch (error) {
      console.error('Error loading progress data:', error);
    }
  };

  useEffect(() => {
    loadParticipants();
  }, []);

  const handleViewDetails = (participant) => {
    setSelectedParticipant(participant);
    setShowDetails(true);
  };

  // Filter and sort participants
  const sortedAndFilteredParticipants = participants
    .filter(participant => {
      const nameMatch = participant.full_name?.toLowerCase().includes(search.toLowerCase());
      const idMatch = participant.unique_id?.toLowerCase().includes(search.toLowerCase());
      const statusMatch = statusFilter === 'all' || 
        (statusFilter === 'aktif' && (participant.status === 'Aktif' || !participant.status)) ||
        (statusFilter === 'nonaktif' && participant.status === 'Nonaktif');
      const placementMatch = placementFilter === 'all' || 
        (participant.penempatan?.toLowerCase() === placementFilter.toLowerCase());
      return (nameMatch || idMatch) && statusMatch && placementMatch;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return (a.full_name || '').localeCompare(b.full_name || '');
      if (sortBy === 'progress') {
        const progA = progressData[a.user_id]?.progress || 0;
        const progB = progressData[b.user_id]?.progress || 0;
        return progB - progA;
      }
      return 0;
    });

  const averageProgress = participants.length > 0
    ? Math.round(participants.reduce((sum, p) => sum + (progressData[p.user_id]?.progress || 0), 0) / participants.length)
    : 0;

  const getGradeBadgeClass = (grade) => {
    switch (grade) {
      case 'A': return 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30';
      case 'B': return 'bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30';
      case 'C': return 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30';
      case 'D':
      case 'E': return 'bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30';
      default: return 'bg-white/[0.05] text-[#A1A1AA] border border-white/[0.08]';
    }
  };

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Data Peserta Bimbingan
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
              Pantau progress akuisisi target, bimbingan lapangan, dan performa akademik seluruh peserta.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 tabular-nums">
            <button
              type="button"
              onClick={() => {
                setQrInput('');
                setQrResult(null);
                setCameraError('');
                setShowQrVerifier(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] rounded-full text-xs font-extrabold transition cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" />
              <span>Verifikasi Kartu ID</span>
            </button>
            <span className="px-3.5 py-2 bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] rounded-full text-xs font-bold">
              Rata-rata: {averageProgress}% Capaian
            </span>
            <span className="px-3.5 py-2 bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] rounded-full text-xs font-bold">
              {participants.length} Peserta
            </span>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-[#E85432]/10 border border-[#E85432]/30 text-[#E85432] text-xs font-bold flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              className="text-[#E85432] hover:underline shrink-0 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Search & Filters */}
        <div className="bg-[#121216] p-4 rounded-[20px] border border-white/[0.08] flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
          <div className="flex-1 relative min-w-0">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#63636E] pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama peserta, ID pengguna..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[42px] pl-10 pr-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981]/40 transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2.5 shrink-0">
            {/* Penempatan Selector */}
            <div className="w-full lg:w-44">
              <NeoSelect
                ariaLabel="Filter Penempatan Kerja"
                value={placementFilter}
                onChange={(e) => setPlacementFilter(e.target.value)}
                placeholder=""
                searchable={false}
                options={[
                  { value: 'all', label: 'Semua Penempatan' },
                  { value: 'kantor', label: 'Kantor (WFO)' },
                  { value: 'lapangan', label: 'Lapangan (Survey)' }
                ]}
              />
            </div>

            {/* Status Selector */}
            <div className="w-full lg:w-36">
              <NeoSelect
                ariaLabel="Filter Status Peserta"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                placeholder=""
                searchable={false}
                options={[
                  { value: 'all', label: 'Semua Status' },
                  { value: 'aktif', label: 'Aktif' },
                  { value: 'nonaktif', label: 'Nonaktif' }
                ]}
              />
            </div>

            {/* Sort Selector */}
            <div className="w-full lg:w-44">
              <NeoSelect
                ariaLabel="Urutkan Peserta"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                placeholder=""
                searchable={false}
                options={[
                  { value: 'name', label: 'Urut Nama (A-Z)' },
                  { value: 'progress', label: 'Capaian Tertinggi' }
                ]}
              />
            </div>

            {/* Refresh */}
            <button
              type="button"
              disabled={loading}
              onClick={loadParticipants}
              aria-label="Segarkan data peserta"
              className="min-h-[42px] px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#18181D] text-white hover:bg-[#1E1E24] transition-all inline-flex items-center justify-center gap-2 shrink-0 touch-target cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Segarkan Data"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span className="text-xs font-bold lg:hidden">{loading ? 'Menyegarkan...' : 'Segarkan'}</span>
            </button>
          </div>
        </div>

        {/* Participants Bento Table */}
        {loading ? (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6">
            <TableSkeleton rows={6} cols={7} />
          </div>
        ) : (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden">
            {sortedAndFilteredParticipants.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#A1A1AA]">
              Tidak ada peserta yang cocok dengan kriteria pencarian.
            </div>
          ) : (
            <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Daftar Peserta Magang">
              <table className="w-full min-w-[860px] divide-y divide-white/[0.06] text-xs">
                <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">ID</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Nama Lengkap</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Penempatan</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Progress Akuisisi</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Nilai & Grade</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Status</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                  {sortedAndFilteredParticipants.map((p) => {
                    const prog = progressData[p.user_id]?.progress || 0;
                    const akuisisi = progressData[p.user_id]?.hasilAkuisisiBPU || 0;
                    const grade = progressData[p.user_id]?.grade || '-';

                    return (
                      <tr key={p.user_id} className="hover:bg-[#1E1E24] transition-colors">
                        <td className="px-5 py-4 whitespace-nowrap font-bold text-white">
                          <span className="bg-[#18181D] border border-white/[0.08] px-2.5 py-1 rounded-full text-[10px] font-mono">
                            {p.unique_id}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-bold text-white max-w-[200px] truncate" title={p.full_name}>{p.full_name}</div>
                          <div className="text-[11px] text-[#A1A1AA] max-w-[200px] truncate" title={p.email || '-'}>{p.email || '-'}</div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize border ${
                            p.penempatan?.toLowerCase() === 'kantor' ? 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30' :
                            p.penempatan?.toLowerCase() === 'lapangan' ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30' :
                            'bg-[#18181D] text-[#A1A1AA] border-white/[0.08]'
                          }`}>
                            {p.penempatan || 'Kantor'}
                          </span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="w-36 tabular-nums">
                            <div className="flex justify-between text-[10px] font-bold text-[#D4D4D8] mb-1">
                              <span>{akuisisi} / {targetAkuisisi} BPU</span>
                              <span className="text-[#10B981]">{prog}%</span>
                            </div>
                            <div className="w-full bg-[#1E1E24] h-2 rounded-full overflow-hidden">
                              <div
                                className="bg-[#10B981] h-full rounded-full transition-all"
                                style={{ width: `${Math.min(100, Math.max(0, prog))}%` }}
                              ></div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap font-black text-white">
                          {grade !== '-' ? (
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${getGradeBadgeClass(grade)}`}>
                              Grade {grade}
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#63636E] font-medium">Belum dinilai</span>
                          )}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            p.status === 'Aktif' || !p.status
                              ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                              : 'bg-[#E85432]/15 text-[#E85432] border-[#E85432]/30'
                          }`}>
                            {p.status || 'Aktif'}
                          </span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={Boolean(exportingDocKey)}
                              onClick={async () => {
                                if (exportingDocKey) return;
                                try {
                                  setExportingDocKey(`dossier-${p.user_id}`);
                                  const res = await api.get(`/coordinator/dossier/generate/${p.user_id}`, { skipCache: true });
                                  const htmlContent = res.data?.htmlContent;
                                  if (!htmlContent) {
                                    toast.error('Konten dossier peserta kosong.');
                                    return;
                                  }
                                  setDocPreview({
                                    open: true,
                                    title: `Dossier Penilaian Magang — ${p.full_name}`,
                                    subtitle: `Serial ${res.data?.dossierSerial || p.unique_id} • Siap Cetak PDF atau Unduh HTML`,
                                    html: htmlContent,
                                    filename: `Dossier_${p.unique_id || p.user_id}.html`
                                  });
                                } catch (err) {
                                  toast.error(err.response?.data?.message || 'Gagal membuka dossier peserta.');
                                } finally {
                                  setExportingDocKey(null);
                                }
                              }}
                              className="h-8 px-3 bg-[#18181D] border border-white/[0.08] text-white rounded-full text-[11px] font-bold hover:bg-[#1E1E24] transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Cetak Bundel Berkas Penilaian Resmi Magang (Dossier PDF)"
                            >
                              {exportingDocKey === `dossier-${p.user_id}` ? (
                                <Loader2 className="w-3.5 h-3.5 text-[#10B981] animate-spin shrink-0" />
                              ) : (
                                <FileDown className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                              )}
                              <span>{exportingDocKey === `dossier-${p.user_id}` ? 'Memuat...' : 'Dossier'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(exportingDocKey)}
                              onClick={async () => {
                                if (exportingDocKey) return;
                                try {
                                  setExportingDocKey(`mbkm-${p.user_id}`);
                                  const res = await api.get(`/coordinator/mbkm-export/${p.user_id}`, { skipCache: true });
                                  const htmlContent = res.data?.htmlTemplate;
                                  if (!htmlContent) {
                                    toast.error('Konten Logbook MBKM peserta kosong.');
                                    return;
                                  }
                                  setDocPreview({
                                    open: true,
                                    title: `Logbook & Konversi SKS MBKM — ${p.full_name}`,
                                    subtitle: `Rekomendasi ${res.data?.metrics?.recommendedSks ?? 0} SKS • ${res.data?.metrics?.totalHours ?? 0} Jam • Nilai ${res.data?.metrics?.avgScore ?? 0} (Grade ${res.data?.metrics?.gradeLetter || '-'})`,
                                    html: htmlContent,
                                    filename: `${res.data?.mbkmSerial || `MBKM_${p.unique_id}`}.html`
                                  });
                                } catch (err) {
                                  toast.error(err.response?.data?.message || 'Gagal membuka Logbook MBKM peserta.');
                                } finally {
                                  setExportingDocKey(null);
                                }
                              }}
                              className="h-8 px-3 bg-[#18181D] border border-[#8B5CF6]/30 text-[#A78BFA] rounded-full text-[11px] font-bold hover:bg-[#8B5CF6]/15 transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                              title="Ekspor Logbook & Konversi SKS Resmi MBKM (Kemendikbudristek)"
                            >
                              {exportingDocKey === `mbkm-${p.user_id}` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                              ) : (
                                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{exportingDocKey === `mbkm-${p.user_id}` ? 'Memuat...' : 'MBKM'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleViewDetails(p)}
                              className="h-8 px-3.5 bg-[#008F4C] text-white rounded-full text-[11px] font-bold hover:bg-[#10B981] transition-colors hover:text-[#09090B] inline-flex items-center cursor-pointer shrink-0"
                            >
                              Detail Profil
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
        )}

        {/* Modal Participant Details */}
        {showDetails && (
          <ParticipantDetails
            participant={selectedParticipant}
            onClose={() => setShowDetails(false)}
          />
        )}

        {/* Modal Verifikasi QR Kartu ID Digital (#42) */}
        {showQrVerifier && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 z-[120] bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Verifikasi Kartu ID Digital Peserta"
            onClick={(e) => { if (e.target === e.currentTarget && !qrVerifying) setShowQrVerifier(false); }}
          >
            <div className="bg-[#121216] border border-white/[0.1] rounded-[22px] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] flex items-center justify-center shrink-0">
                    <QrCode className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-extrabold text-white truncate">Verifikasi Kartu ID Digital</h3>
                    <p className="text-[11px] text-[#A1A1AA] truncate">Validasi QR HMAC-SHA256 berotasi 60 detik di lapangan</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQrVerifier(false)}
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Pindai Kamera / Input Payload</span>
                  {cameraActive ? (
                    <button
                      type="button"
                      onClick={stopQrCamera}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E85432]/15 border border-[#E85432]/30 text-[#FCA5A5] text-[11px] font-bold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Hentikan Kamera</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startQrCamera}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.1] text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#10B981]" />
                      <span>Pindai QR Kamera</span>
                    </button>
                  )}
                </div>

                {cameraActive && (
                  <div className="relative rounded-2xl overflow-hidden border border-[#10B981]/40 bg-black aspect-video">
                    <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-44 h-44 border-2 border-[#10B981] rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]" />
                    </div>
                  </div>
                )}

                {cameraError && (
                  <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[#FDE68A] text-xs font-medium">
                    {cameraError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-white block">
                    Payload QR Kartu ID (JSON)
                  </label>
                  <textarea
                    rows={3}
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    placeholder='Tempel hasil pindai QR, contoh: {"uid":1,"nim":"PES001","step":...,"sig":"..."}'
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs font-mono text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                {qrResult && (
                  <div className={`p-4 rounded-2xl border space-y-2 ${
                    qrResult.valid
                      ? 'bg-[#10B981]/12 border-[#10B981]/35 text-[#6EE7B7]'
                      : 'bg-[#E85432]/12 border-[#E85432]/35 text-[#FCA5A5]'
                  }`}>
                    <div className="flex items-center gap-2 font-black text-xs">
                      {qrResult.valid ? (
                        <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#E85432] shrink-0" />
                      )}
                      <span>{qrResult.valid ? 'TERVERIFIKASI OTENTIK (HMAC-SHA256)' : 'VERIFIKASI GAGAL'}</span>
                    </div>
                    <p className="text-xs text-white font-semibold">{qrResult.message}</p>
                    {qrResult.valid && (
                      <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                        <div className="p-2.5 rounded-xl bg-[#09090B]/50 border border-white/[0.08]">
                          <span className="text-[#A1A1AA] block">ID / NIM</span>
                          <span className="font-mono font-bold text-white">{qrResult.uniqueId}</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#09090B]/50 border border-white/[0.08]">
                          <span className="text-[#A1A1AA] block">Peserta</span>
                          <span className="font-bold text-white truncate block">{qrResult.participantName || `User #${qrResult.userId}`}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="shrink-0 px-5 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowQrVerifier(false)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  disabled={qrVerifying || !qrInput.trim()}
                  onClick={() => handleVerifyQrPayload()}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {qrVerifying && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{qrVerifying ? 'Memverifikasi...' : 'Verifikasi Sekarang'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
        {/* Printable Document Preview Modal (Dossier & MBKM) */}
        <HtmlDocumentPreviewModal
          isOpen={docPreview.open}
          onClose={() => setDocPreview((prev) => ({ ...prev, open: false }))}
          title={docPreview.title}
          subtitle={docPreview.subtitle}
          htmlContent={docPreview.html}
          downloadFilename={docPreview.filename}
        />
      </div>
    </Layout>
  );
};

export default Participants;