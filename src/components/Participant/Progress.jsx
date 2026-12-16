import React, { useState, useEffect, useContext } from 'react';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { 
  TrendingUp, CheckCircle, Clock, MapPin, 
  Award, Calendar, Target, BarChart3,
  Users, Star, Rocket, Building, Briefcase,
  Video, Users as UsersIcon, RefreshCw, User,
  AlertCircle, BookOpen, Loader2
} from 'lucide-react';

import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { ParticipantProgressSkeleton } from '../Common/PageSkeletons';
import HtmlDocumentPreviewModal from '../Common/HtmlDocumentPreviewModal';

const Progress = () => {
  const { user, coordinator } = useContext(AuthContext);
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [progressData, setProgressData] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [dataFound, setDataFound] = useState(true);
  const [exportingMbkm, setExportingMbkm] = useState(false);
  const [docPreview, setDocPreview] = useState({ open: false, title: '', subtitle: '', html: '', filename: '' });

  const handleExportMbkmLogbook = async () => {
    if (exportingMbkm) return;
    try {
      setExportingMbkm(true);
      const res = await api.get('/participant/my-mbkm-logbook', { skipCache: true });
      const htmlContent = res.data?.htmlTemplate;
      if (!htmlContent) {
        toast.error('Konten Logbook MBKM kosong. Silakan coba lagi.');
        return;
      }
      const serial = res.data?.mbkmSerial || `MBKM-${user?.unique_id || 'PESERTA'}`;
      setDocPreview({
        open: true,
        title: `Logbook & Konversi SKS MBKM (${serial})`,
        subtitle: `Rekomendasi ${res.data?.metrics?.recommendedSks ?? 0} SKS • ${res.data?.metrics?.totalHours ?? 0} Jam • Nilai ${res.data?.metrics?.avgScore ?? 0} (Grade ${res.data?.metrics?.gradeLetter || '-'})`,
        html: htmlContent,
        filename: `${serial}.html`
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyiapkan Logbook MBKM. Periksa koneksi Anda.');
    } finally {
      setExportingMbkm(false);
    }
  };

  // Fungsi untuk mengambil data dari database melalui API
  const fetchDataFromAPI = async () => {
    try {
      setLoading(true);

      const response = await api.get('/participant/progress');

      if (response.data?.success && response.data.data) {
        processAPIData(response.data.data);
        setLastUpdated(new Date());
        setDataFound(true);
      } else {
        console.warn('Data tidak ditemukan dalam response');
        setDataFound(false);
      }
    } catch (error) {
      console.error('Error fetching data from API:', error);
      setDataFound(false);
    } finally {
      setLoading(false);
    }
  };

  // Process data dari API menjadi format yang dibutuhkan
  const processAPIData = (data) => {
    if (!data) {
      setDataFound(false);
      return;
    }

    // Parse data dari API
    const kunjunganBPU = parseInt(data.kunjungan_bpu || '0');
    const hasilAkuisisiBPU = parseInt(data.hasil_akuisisi_bpu || '0');
    const kunjunganPU = parseInt(data.kunjungan_pu || '0');
    const videoVirialisasi = parseInt(data.video_viralisasi || '0');
    const kehadiranSeminar = parseInt(data.kehadiran_seminar || '0');
    const kehadiranSosialisasi = parseInt(data.kehadiran_sosialisasi || '0');
    const totalPoin = parseInt(data.total_poin || '0');
    const nilai = parseInt(data.nilai || '0');
    const grade = data.grade || '-';

    const targetAkuisisi = parseInt(data.target_akuisisi_bpu || data.target_akuisisi || '20', 10);
    const targetKunjunganBPU = parseInt(data.target_kunjungan_bpu || '30', 10);
    const targetKunjunganPU = parseInt(data.target_kunjungan_pu || '7', 10);
    const targetVideo = parseInt(data.target_video || '1', 10);
    const targetSeminar = parseInt(data.target_seminar || '2', 10);
    const targetSosialisasi = parseInt(data.target_sosialisasi || '1', 10);
    const passingCutoff = parseInt(data.grade_b_cutoff || '75', 10);
    const progressAkuisisi = hasilAkuisisiBPU;
    const progressPercentage = Math.min(100, Math.round((progressAkuisisi / Math.max(1, targetAkuisisi)) * 100));

    // Set progress data
    setProgressData({
      userInfo: {
        nama: data.full_name || user.full_name,
        nim: data.unique_id || user.unique_id,
        email: data.email || user.email || '-',
        koordinator: data.coordinator_name || user?.coordinator_name || coordinator?.full_name || 'Belum Ditugaskan',
        grade: grade
      },
      metrics: {
        kunjunganBPU: kunjunganBPU,
        hasilAkuisisiBPU: hasilAkuisisiBPU,
        kunjunganPU: kunjunganPU,
        videoVirialisasi: videoVirialisasi,
        kehadiranSeminar: kehadiranSeminar,
        kehadiranSosialisasi: kehadiranSosialisasi,
        totalPoin: totalPoin,
        nilai: nilai
      },
      targets: {
        akuisisiBPU: targetAkuisisi,
        kunjunganBPU: targetKunjunganBPU,
        kunjunganPU: targetKunjunganPU,
        video: targetVideo,
        seminar: targetSeminar,
        sosialisasi: targetSosialisasi,
        passingCutoff
      },
      progress: {
        progressAkuisisi: progressAkuisisi,
        targetAkuisisi: targetAkuisisi,
        progressPercentage: progressPercentage
      }
    });
  };

  useEffect(() => {
    if (user && user.user_id) {
      fetchDataFromAPI();
    }
  }, [user]);

  const getProgressColor = (progress) => {
    return 'bg-[#18181D]';
  };

  const getGradeColor = (grade) => {
    const colors = {
      'A': 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30',
      'B': 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30',
      'C': 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
      'D': 'bg-[#E85432]/15 text-[#E85432] border-[#E85432]/30',
      'E': 'bg-white/[0.04] text-[#A1A1AA] border-white/[0.08]'
    };
    return colors[grade] || 'bg-white/[0.04] text-[#A1A1AA] border-white/[0.08]';
  };

  if (loading) {
    return (
      <Layout>
        <ParticipantProgressSkeleton />
      </Layout>
    );
  }

  if (!dataFound || !progressData) {
    return (
      <Layout>
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-8 sm:p-10 text-center max-w-md mx-auto my-12 space-y-4 shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-[#F59E0B]/15 text-white flex items-center justify-center mx-auto text-2xl font-bold shadow-sm">
            !
          </div>
          <h2 className="text-lg font-bold text-white">
            Data Progress Belum Ditemukan
          </h2>
          <p className="text-xs text-[#A1A1AA]">
            Data progress untuk <span className="font-bold text-white">{user?.full_name}</span> belum diinput oleh koordinator atau sedang dalam proses sinkronisasi.
          </p>
          <div className="pt-2">
            <button
              onClick={fetchDataFromAPI}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] text-white rounded-full text-xs font-bold transition-all shadow-sm hover:text-[#09090B]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba Segarkan Data</span>
            </button>
          </div>
        </div>
      </Layout>
    );
  }

  const akuisisiBPU = progressData.metrics?.hasilAkuisisiBPU || 0;
  const targetAkuisisi = progressData.progress?.targetAkuisisi || 20;
  const progressPercentage = Math.min(100, Math.round((akuisisiBPU / targetAkuisisi) * 100));

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 max-w-full bg-[#121216] border border-white/[0.08] px-3.5 py-1.5 rounded-2xl sm:rounded-full text-xs font-bold text-white mb-2 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
              <span className="tabular-nums">NIM/ID: {progressData.userInfo?.nim || user?.unique_id}</span>
              <span className="text-[#63636E]">•</span>
              <span className="break-words">Koordinator: {progressData.userInfo?.koordinator && progressData.userInfo?.koordinator !== '-' ? progressData.userInfo?.koordinator : (user?.coordinator_name || coordinator?.full_name || 'Belum Ditugaskan')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Progress &amp; Capaian Magang
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-0.5 max-w-2xl leading-relaxed">
              Pantau target akuisisi kepesertaan BPU, kunjungan lapangan, dan evaluasi poin kumulatif
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={exportingMbkm}
              onClick={handleExportMbkmLogbook}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/35 rounded-full text-xs font-bold text-[#A78BFA] shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              title="Cetak & Unduh Lembar Pengesahan Logbook & Konversi SKS MBKM Kemendikbudristek"
            >
              {exportingMbkm ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{exportingMbkm ? 'Menyiapkan MBKM...' : 'Ekspor Logbook MBKM'}</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={fetchDataFromAPI}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#121216] border border-white/[0.08] rounded-full text-xs font-bold text-white hover:bg-[#1E1E24] shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Menyegarkan...' : 'Segarkan'}</span>
            </button>
            <span className="text-xs font-bold bg-[#008F4C] border border-[#10B981]/30 text-white px-3.5 py-2 rounded-full shadow-sm whitespace-nowrap shrink-0">
              Grade {progressData.userInfo?.grade || '-'}
            </span>
          </div>
        </div>

        {/* 4 Bento Grid Cards — Symmetric 2x2 */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
          {/* Card 1: Akuisisi BPU */}
          <div className="rounded-[20px] bg-[#F59E0B]/15 border border-white/[0.08] text-white p-4 sm:p-6 relative overflow-hidden flex flex-col justify-between shadow-sm min-w-0">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-8xl font-black">
              ●
            </div>
            <div className="relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  Target Akuisisi Kepesertaan BPU
                </span>
                <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-2.5 py-0.5 rounded-full shrink-0 tabular-nums">
                  Target: {targetAkuisisi} Peserta
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-2 mt-2">
                <span className="text-4xl font-black text-white tabular-nums">{akuisisiBPU}</span>
                <span className="text-xs font-bold text-[#A1A1AA] tabular-nums">dari {targetAkuisisi} BPU ({progressPercentage}%)</span>
              </div>

              {/* Progress bar */}
              <div className="w-full h-3 bg-[#18181D] border border-white/[0.08] rounded-full mt-4 overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-[#F59E0B] to-[#10B981] rounded-full transition-all duration-500" 
                  style={{ width: `${progressPercentage}%` }}
                />
              </div>
            </div>

            <div className="relative z-10 pt-4 mt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
              <span>Sisa Target: {Math.max(0, targetAkuisisi - akuisisiBPU)} Pekerja BPU</span>
              <span>Status: {progressPercentage >= 100 ? 'Target Terpenuhi' : 'Berjalan'}</span>
            </div>
          </div>

          {/* Card 2: Total Poin & Nilai */}
          <div className="rounded-[20px] bg-[#10B981]/15 border border-white/[0.08] text-white p-4 sm:p-6 relative overflow-hidden flex flex-col justify-between shadow-sm min-w-0">
            <div className="absolute right-4 -bottom-4 opacity-15 pointer-events-none text-8xl font-black">
              ▲
            </div>
            <div className="relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  Total Poin &amp; Nilai Akhir
                </span>
                <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-2.5 py-0.5 rounded-full shrink-0">
                  Predikat: Grade {progressData.userInfo?.grade || '-'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider">Total Poin</p>
                  <p className="text-4xl font-black text-white mt-0.5 tabular-nums">{progressData.metrics?.totalPoin || 0}</p>
                  <p className="text-[10px] text-[#A1A1AA] font-medium">Poin aktivitas magang</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider">Nilai Rata-Rata</p>
                  <p className="text-4xl font-black text-white mt-0.5 tabular-nums">{progressData.metrics?.nilai ?? 0}</p>
                  <p className="text-[10px] text-[#A1A1AA] font-medium">Skala 100</p>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-4 mt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
              <span>Batas Kelulusan: {(progressData.targets?.passingCutoff ?? 75).toFixed(1)}</span>
              <span>{(progressData.metrics?.nilai ?? 0) >= (progressData.targets?.passingCutoff ?? 75) ? 'Status: Memenuhi Standar' : 'Status: Dalam Progress'}</span>
            </div>
          </div>

          {/* Card 3: Kunjungan BPU & PU */}
          <div className="rounded-[20px] bg-[#E85432]/15 border border-white/[0.08] text-white p-4 sm:p-6 relative overflow-hidden flex flex-col justify-between shadow-sm min-w-0">
            <div className="absolute right-4 -bottom-4 opacity-15 pointer-events-none text-8xl font-black">
              ♥
            </div>
            <div className="relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  Aktivitas Kunjungan Lapangan
                </span>
                <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-2.5 py-0.5 rounded-full shrink-0">
                  Sosialisasi
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 mt-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider">Kunjungan BPU</p>
                  <p className="text-3xl font-black text-white mt-0.5 tabular-nums">{progressData.metrics?.kunjunganBPU || 0}x</p>
                  <p className="text-[10px] text-[#A1A1AA] font-medium">Bukan Penerima Upah</p>
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider">Kunjungan PU</p>
                  <p className="text-3xl font-black text-white mt-0.5 tabular-nums">{progressData.metrics?.kunjunganPU || 0}x</p>
                  <p className="text-[10px] text-[#A1A1AA] font-medium">Penerima Upah (Badan Usaha)</p>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-4 mt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs font-bold tabular-nums">
              <span>Total Kunjungan: {(progressData.metrics?.kunjunganBPU || 0) + (progressData.metrics?.kunjunganPU || 0)} Lokasi</span>
              <span>
                {((progressData.metrics?.kunjunganBPU || 0) >= (progressData.targets?.kunjunganBPU || 30) &&
                  (progressData.metrics?.kunjunganPU || 0) >= (progressData.targets?.kunjunganPU || 7))
                  ? 'Target Kunjungan Tercapai'
                  : 'Terverifikasi Koordinator'}
              </span>
            </div>
          </div>

          {/* Card 4: Viralisasi & Seminar */}
          <div className="rounded-[20px] bg-[#8B5CF6]/15 border border-white/[0.08] text-white p-4 sm:p-6 relative overflow-hidden flex flex-col justify-between shadow-sm min-w-0">
            <div className="absolute right-4 -bottom-4 opacity-15 pointer-events-none text-8xl font-black">
              ★
            </div>
            <div className="relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  Edukasi &amp; Viralisasi Konten
                </span>
                <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-2.5 py-0.5 rounded-full shrink-0">
                  Media &amp; Seminar
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-2">
                <div className="min-w-0 flex flex-col justify-between">
                  <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider">Video Viralisasi</p>
                  <div>
                    <p className="text-3xl font-black text-white mt-1 tabular-nums">{progressData.metrics?.videoVirialisasi || 0}</p>
                    <p className="text-[10px] text-[#A1A1AA] font-medium">Konten edukasi</p>
                  </div>
                </div>
                <div className="min-w-0 flex flex-col justify-between">
                  <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider">Seminar</p>
                  <div>
                    <p className="text-3xl font-black text-white mt-1 tabular-nums">{progressData.metrics?.kehadiranSeminar || 0}</p>
                    <p className="text-[10px] text-[#A1A1AA] font-medium">Kehadiran sesi</p>
                  </div>
                </div>
                <div className="min-w-0 flex flex-col justify-between">
                  <p className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider">Sosialisasi</p>
                  <div>
                    <p className="text-3xl font-black text-white mt-1 tabular-nums">{progressData.metrics?.kehadiranSosialisasi || 0}</p>
                    <p className="text-[10px] text-[#A1A1AA] font-medium">Sesi komunitas</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 pt-4 mt-3 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
              <span>
                {((progressData.metrics?.videoVirialisasi || 0) >= (progressData.targets?.video || 1) &&
                  (progressData.metrics?.kehadiranSeminar || 0) >= (progressData.targets?.seminar || 2) &&
                  (progressData.metrics?.kehadiranSosialisasi || 0) >= (progressData.targets?.sosialisasi || 1))
                  ? 'Keikutsertaan Terpenuhi'
                  : 'Sebagian Belum Terpenuhi'}
              </span>
              <span className="tabular-nums text-[#A1A1AA]">
                Target: {progressData.targets?.video || 1}V • {progressData.targets?.seminar || 2}Sem • {progressData.targets?.sosialisasi || 1}Sos
              </span>
            </div>
          </div>
        </div>

        {/* Guidance Information Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-white">Ketentuan &amp; Penghitungan Skor Magang</h3>
            <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-3 py-1 rounded-full shrink-0">
              Pedoman Resmi BPJSTK
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-[#A1A1AA] pt-1">
            <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] space-y-1.5">
              <p><strong className="text-white">• Target Akuisisi BPU:</strong> Minimal {progressData.targets?.akuisisiBPU || 20} pekerja mandiri (Bukan Penerima Upah) terverifikasi lunas.</p>
              <p><strong className="text-white">• Kunjungan Lapangan:</strong> Setiap kunjungan divalidasi melalui foto geotag &amp; laporan koordinator.</p>
            </div>
            <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] space-y-1.5">
              <p><strong className="text-white">• Video Viralisasi:</strong> Konten kreatif diunggah ke kanal media sosial resmi peserta/kelompok.</p>
              <p><strong className="text-white">• Rekapitulasi Otomatis:</strong> Nilai akhir dihitung terpusat dari akumulasi seluruh tugas &amp; presensi.</p>
            </div>
          </div>
        </div>
        {/* MBKM Logbook Printable Preview & Download Modal */}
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

export default Progress;