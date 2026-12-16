import React, { useState, useEffect, useContext } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { 
  Award, TrendingUp, FileText, Calendar, 
  Filter, Download, BarChart3, Target, AlertCircle,
  CheckCircle2, Sparkles, ExternalLink, ShieldCheck, QrCode, Eye, X, Loader2
} from 'lucide-react';
import api from '../../services/api';
import { StatRowSkeleton, TableSkeleton } from '../Common/Skeleton';
import CompanyCertificateModal from '../Common/CompanyCertificateModal';
import NeoSelect from '../Common/NeoSelect';
import { downloadCertificateDirectly } from '../../utils/certificateDownloader';

const Scores = () => {
  const location = useLocation();
  const { user, coordinator } = useContext(AuthContext);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedType, setSelectedType] = useState('all');
  const [selectedModule, setSelectedModule] = useState('all');
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null) setSearchQuery(q);
  }, [location.search]);
  const [scores, setScores] = useState([]);
  const [modules, setModules] = useState([]);
  const [certificate, setCertificate] = useState(null);
  const [showCertModal, setShowCertModal] = useState(false);
  const [downloadingCert, setDownloadingCert] = useState(false);
  const [cutoffs, setCutoffs] = useState({ grade_a: 85, grade_b: 75, grade_c: 65 });

  const handleDownloadCertificate = async () => {
    if (!certificate || downloadingCert) return;
    try {
      setDownloadingCert(true);
      await downloadCertificateDirectly(certificate, {
        recipientName: user?.full_name,
        recipientNim: user?.unique_id,
        penempatan: user?.penempatan
      });
    } catch (e) {
      console.error('Download error:', e);
      setError('Gagal mengunduh gambar sertifikat: ' + e.message);
    } finally {
      setDownloadingCert(false);
    }
  };

  const scoreTypes = [
    { value: 'all', label: 'Semua Komponen' },
    { value: 'kpi', label: 'Komponen KPI Magang' },
    { value: 'module', label: 'Evaluasi Modul' }
  ];
  const [kpiSummary, setKpiSummary] = useState(null);

  // Fungsi untuk mengambil data nilai dari API
  const fetchScoreData = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const [response, cfgRes] = await Promise.all([
        api.get('/participant/scores'),
        api.get('/grading/configuration').catch(() => null)
      ]);
      if (cfgRes?.data?.data?.cutoffs) {
        const c = cfgRes.data.data.cutoffs;
        setCutoffs({
          grade_a: Number(c.grade_a) || 85,
          grade_b: Number(c.grade_b) || 75,
          grade_c: Number(c.grade_c) || 65,
          grade_d: Number(c.grade_d) || 50
        });
      }
      if (response.data?.kpiSummary) {
        setKpiSummary(response.data.kpiSummary);
      }
      
      if (!response.data?.success) {
        throw new Error(response.data?.message || 'Gagal mengambil data skor');
      }
      
      const scoresData = Array.isArray(response.data.data) 
        ? response.data.data 
        : (Array.isArray(response.data) ? response.data : []);
      
      // Transformasi data dari struktur database ke format yang diharapkan oleh UI
      const transformedScores = scoresData.map(score => ({
        id: score.score_id || score.id,
        title: score.module_name || score.module?.module_name || `Nilai Modul #${score.module_id}`,
        score: Number(score.score_value) || 0,
        maxScore: Number(score.max_score) || 100,
        type: score.score_type || 'assessment',
        module: score.module_name || score.module?.module_name || `Modul #${score.module_id}`,
        date: score.graded_at || score.created_at,
        gradedBy: score.coordinator_name || score.grader_name || user?.coordinator_name || coordinator?.full_name || 'Koordinator Pembimbing',
        feedback: score.comments || 'Belum ada catatan pembimbing',
        weight: Number(score.weight || score.bobot || Math.round(100 / Math.max(1, scoresData.length)))
      }));
      
      setScores(transformedScores);
      
      // Ekstrak modul unik dari data
      const uniqueModules = [...new Set(transformedScores.map(score => score.module))];
      setModules(['all', ...uniqueModules]);

      // Ambil data sertifikat jika sudah diterbitkan
      try {
        const certRes = await api.get('/certificates/my');
        if (certRes.data?.success && certRes.data?.data) {
          setCertificate(certRes.data.data);
        }
      } catch (cErr) {
        // Belum diterbitkan
      }
    } catch (err) {
      console.error('Error fetching score data:', err);
      setError(err.response?.data?.message || err.message || 'Gagal memuat data nilai');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchScoreData();
  }, []); // Tidak ada dependency, hanya dipanggil sekali saat komponen dimount

  const getScoreColor = (score) => {
    if (score >= cutoffs.grade_a) return 'text-[#10B981] bg-[#10B981]/12 border-[#10B981]/30';
    if (score >= cutoffs.grade_b) return 'text-[#A78BFA] bg-[#8B5CF6]/15 border-[#8B5CF6]/30';
    if (score >= cutoffs.grade_c) return 'text-[#F59E0B] bg-[#F59E0B]/15 border-[#F59E0B]/30';
    return 'text-[#E85432] bg-[#E85432]/15 border-[#E85432]/30';
  };

  const getScoreIcon = (score) => {
    if (score >= cutoffs.grade_a) return <Award className="w-5 h-5 text-white" />;
    if (score >= cutoffs.grade_b) return <TrendingUp className="w-5 h-5 text-white" />;
    if (score >= cutoffs.grade_c) return <BarChart3 className="w-5 h-5 text-white" />;
    return <FileText className="w-5 h-5 text-white" />;
  };

  const getGradeText = (score) => {
    if (score >= cutoffs.grade_a) return 'Sangat Memuaskan (Grade A)';
    if (score >= cutoffs.grade_b) return 'Memuaskan (Grade B)';
    if (score >= cutoffs.grade_c) return 'Cukup (Grade C)';
    if (score >= (cutoffs.grade_d || 50)) return 'Kurang (Grade D)';
    return 'Perlu Pembinaan (Grade E)';
  };

  const calculateAverage = (scoresList) => {
    if (!scoresList || scoresList.length === 0) return 0;
    
    const totalWeighted = scoresList.reduce((acc, curr) => {
      const maxVal = curr.maxScore || 100;
      return acc + (curr.score / maxVal) * 100 * ((curr.weight || 0) / 100);
    }, 0);
    
    const totalWeight = scoresList.reduce((acc, curr) => acc + ((curr.weight || 0) / 100), 0);
    if (!totalWeight) {
      const simpleSum = scoresList.reduce((acc, curr) => acc + ((curr.score / (curr.maxScore || 100)) * 100), 0);
      return Math.round(simpleSum / scoresList.length);
    }
    
    return Math.round(totalWeighted / totalWeight);
  };

  const safeScores = Array.isArray(scores) ? scores : [];

  const calculateModuleAverage = (moduleName) => {
    const moduleScores = safeScores.filter(score => 
      moduleName === 'all' ? true : score.module === moduleName
    );
    return calculateAverage(moduleScores);
  };

  const filteredScores = safeScores.filter(score => {
    const typeMatch = selectedType === 'all' || score.type === selectedType;
    const moduleMatch = selectedModule === 'all' || score.module === selectedModule;
    const q = searchQuery.trim().toLowerCase();
    const queryMatch = !q ||
      String(score.title || '').toLowerCase().includes(q) ||
      String(score.module || '').toLowerCase().includes(q) ||
      String(score.feedback || '').toLowerCase().includes(q) ||
      String(score.gradedBy || '').toLowerCase().includes(q);
    return typeMatch && moduleMatch && queryMatch;
  });

  const currentAverage = calculateAverage(filteredScores);
  const overallAverage = kpiSummary && typeof kpiSummary.nilai === 'number'
    ? Math.round(kpiSummary.nilai)
    : calculateAverage(scores);

  if (loading) {
    return (
      <Layout>
        <div className="space-y-6">
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-6 shadow-sm animate-pulse space-y-2">
            <div className="h-6 w-48 bg-[#1E1E24] rounded-md"></div>
            <div className="h-4 w-72 bg-[#1E1E24] rounded-md"></div>
          </div>
          <StatRowSkeleton count={4} />
          <TableSkeleton rows={5} cols={5} />
        </div>
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout>
        <div className="bg-[#121216] rounded-[20px] border border-[#E85432]/25 p-8 text-center max-w-md mx-auto my-12 space-y-4 shadow-sm">
          <AlertCircle className="w-10 h-10 text-[#E85432] mx-auto" />
          <h3 className="text-base font-bold text-white">Error Memuat Data Nilai</h3>
          <p className="text-xs text-[#A1A1AA]">{error}</p>
          <button 
            onClick={fetchScoreData}
            className="px-5 py-2.5 bg-[#008F4C] text-white rounded-full text-xs font-bold hover:bg-[#10B981] transition-colors shadow-sm hover:text-[#09090B]"
          >
            Coba Segarkan
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Top Greeting & Action Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Nilai &amp; Hasil Evaluasi
            </h1>
            {searchQuery.trim() && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-xs font-bold">
                <span>Filter pencarian: "{searchQuery}"</span>
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="hover:text-white cursor-pointer"
                  aria-label="Hapus filter pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Pantau perkembangan capaian kompetensi magang dan umpan balik langsung dari koordinator
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-bold bg-[#121216] border border-white/[0.08] text-white px-3.5 py-1.5 rounded-full shadow-sm whitespace-nowrap shrink-0">
              Status: Evaluasi Aktif
            </span>
          </div>
        </div>

        {/* Sertifikat Magang BPJS Ketenagakerjaan Section */}
        {certificate ? (
          <div className="rounded-[20px] bg-gradient-to-r from-[#0C371E] via-[#008F4C] to-[#052E1E] text-white p-5 sm:p-7 shadow-lg shadow-emerald-950/20 relative overflow-hidden border border-emerald-400/30">
            <div className="absolute right-0 top-0 w-96 h-96 bg-white/10 rounded-full blur-3xl pointer-events-none" />
            
            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="space-y-2 min-w-0">
                <div className="inline-flex items-center gap-2 bg-[#09090B]/35 border border-[#F59E0B]/40 text-[#FDE68A] px-3 py-1 rounded-full text-xs font-black shadow-xs">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>Sertifikat Resmi Telah Diterbitkan</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black font-heading tracking-tight text-white">
                  {(() => {
                    const t = (certificate.certificate_type || certificate.type || 'Kelulusan').toLowerCase();
                    if (t.includes('prestasi')) return 'Sertifikat Prestasi Program Magang BPJSTK';
                    if (t.includes('partisipasi')) return 'Sertifikat Partisipasi Program Magang BPJSTK';
                    return 'Sertifikat Kelulusan Program Magang BPJSTK';
                  })()}
                </h2>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-emerald-100 font-medium pt-1 tabular-nums">
                  <span>No. Seri: <strong className="text-white font-mono break-all">{certificate.certificate_number}</strong></span>
                  <span>•</span>
                  <span>Tanggal Terbit: <strong className="text-white">{new Date(certificate.issue_date || certificate.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' })}</strong></span>
                  <span>•</span>
                  <span>Predikat: <strong className="text-[#FDE68A] font-extrabold">{certificate.predicate || certificate.final_grade || 'Sangat Memuaskan'}</strong></span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCertModal(true)}
                  className="px-4 py-2.5 rounded-full bg-white text-[#09090B] font-extrabold text-xs shadow-md hover:bg-emerald-50 transition-all flex items-center gap-2 cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
                >
                  <Eye className="w-4 h-4 text-[#008F4C] shrink-0" />
                  <span>Lihat Format Resmi</span>
                </button>
                <Link
                  to={`/verify-certificate/${certificate.certificate_number}`}
                  className="px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-xs backdrop-blur-md border border-white/30 transition-all flex items-center gap-2 whitespace-nowrap shrink-0"
                >
                  <QrCode className="w-4 h-4 text-[#FDE68A] shrink-0" />
                  <span>Verifikasi QR</span>
                </Link>
                <button
                  type="button"
                  onClick={handleDownloadCertificate}
                  disabled={downloadingCert}
                  className="px-5 py-2.5 rounded-full bg-[#F59E0B] hover:bg-[#FBBF24] text-[#09090B] font-extrabold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  title="Unduh langsung file sertifikat asli ke disk lokal"
                >
                  {downloadingCert ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-4 h-4 shrink-0" />
                  )}
                  <span>{downloadingCert ? 'Mengunduh...' : 'Unduh Sertifikat Langsung'}</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#10B981]/15 border border-[#008F4C]/30 flex items-center justify-center text-[#10B981] shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm sm:text-base text-white">
                  Status Penerbitan Sertifikat Magang
                </h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Sertifikat kelulusan resmi akan diterbitkan oleh Koordinator setelah seluruh modul pembelajaran dan evaluasi selesai.
                </p>
              </div>
            </div>
            <div className="shrink-0 self-start sm:self-center">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#1E1E24] text-[#D4D4D8]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#A1A1AA]" />
                Tahap Evaluasi
              </span>
            </div>
          </div>
        )}

        {/* 3 Bento Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {/* Card 1: Rata-Rata Keseluruhan */}
          <div className="rounded-[20px] bg-[#F59E0B]/15 border border-white/[0.08] text-white p-4 sm:p-6 relative overflow-hidden flex flex-col justify-between shadow-sm min-w-0">
            <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-8xl font-black">
              ●
            </div>
            <div className="relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  Rata-rata Keseluruhan
                </span>
                <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-2.5 py-0.5 rounded-full shrink-0">
                  Semua Modul
                </span>
              </div>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-4xl font-black text-white tabular-nums">{overallAverage}%</span>
                <span className="text-xs font-bold text-[#A1A1AA]">Skala 100</span>
              </div>
            </div>
            <div className="relative z-10 pt-4 mt-3 border-t border-white/[0.08] flex items-center justify-between gap-2 text-xs font-bold">
              <span>Grade: {overallAverage >= cutoffs.grade_a ? 'A (Sangat Baik)' : overallAverage >= cutoffs.grade_b ? 'B (Baik)' : overallAverage >= cutoffs.grade_c ? 'C (Cukup)' : 'D/E (Evaluasi)'}</span>
              <TrendingUp className="w-4 h-4 text-white shrink-0" />
            </div>
          </div>

          {/* Card 2: Total Penilaian */}
          <div className="rounded-[20px] bg-[#E85432]/15 border border-white/[0.08] text-white p-4 sm:p-6 relative overflow-hidden flex flex-col justify-between shadow-sm min-w-0">
            <div className="absolute right-4 -bottom-4 opacity-15 pointer-events-none text-8xl font-black">
              ♥
            </div>
            <div className="relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  Total Evaluasi Selesai
                </span>
                <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-2.5 py-0.5 rounded-full shrink-0">
                  Assessment
                </span>
              </div>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-4xl font-black text-white tabular-nums">{scores.length}</span>
                <span className="text-xs font-bold text-[#A1A1AA]">Tugas &amp; Ujian</span>
              </div>
            </div>
            <div className="relative z-10 pt-4 mt-3 border-t border-white/[0.08] flex items-center justify-between gap-2 text-xs font-bold">
              <span>Terverifikasi Koordinator</span>
              <Award className="w-4 h-4 text-white shrink-0" />
            </div>
          </div>

          {/* Card 3: Rata-Rata Filter */}
          <div className="rounded-[20px] bg-[#10B981]/15 border border-white/[0.08] text-white p-4 sm:p-6 relative overflow-hidden flex flex-col justify-between shadow-sm min-w-0">
            <div className="absolute right-4 -bottom-4 opacity-15 pointer-events-none text-8xl font-black">
              ▲
            </div>
            <div className="relative z-10">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
                  Rata-rata Filter
                </span>
                <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-2.5 py-0.5 rounded-full shrink-0">
                  Aktif
                </span>
              </div>
              <div className="flex items-baseline gap-2 mt-2">
                <span className="text-4xl font-black text-white tabular-nums">{currentAverage}%</span>
                <span className="text-xs font-bold text-[#A1A1AA] truncate">
                  {selectedType === 'all' ? 'Semua Tipe' : selectedType}
                </span>
              </div>
            </div>
            <div className="relative z-10 pt-4 mt-3 border-t border-white/[0.08] flex items-center justify-between gap-2 text-xs font-bold tabular-nums">
              <span>{filteredScores.length} data ditemukan</span>
              <Target className="w-4 h-4 text-white shrink-0" />
            </div>
          </div>
        </div>

        {/* Filter Bar Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-white shrink-0">
                <Filter className="w-3.5 h-3.5" />
              </div>
              <h2 className="text-sm font-bold text-white">Filter Penilaian</h2>
            </div>
            <span className="text-xs text-[#A1A1AA]">Pilih kategori untuk memfilter hasil</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <NeoSelect
              label="Tipe Penilaian"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              placeholder=""
              searchable={false}
              options={scoreTypes.map((type) => ({ value: type.value, label: type.label }))}
            />
            <NeoSelect
              label="Modul Pembelajaran"
              value={selectedModule}
              onChange={(e) => setSelectedModule(e.target.value)}
              placeholder=""
              options={modules.map((module) => ({
                value: module,
                label: module === 'all' ? 'Semua Modul' : module
              }))}
            />
          </div>
        </div>

        {/* Module Averages Grid */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-bold text-white">Capaian Rata-rata per Modul</h2>
            <span className="text-xs font-bold bg-[#E85432]/15 border border-[#E85432]/30 text-white px-3 py-1 rounded-full shrink-0">
              Kurikulum BPJSTK
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            {modules.filter(m => m !== 'all').map((module) => {
              const average = calculateModuleAverage(module);
              return (
                <div key={module} className="p-4 bg-[#18181D] rounded-[18px] border border-white/[0.08] flex flex-col justify-between hover:border-white/[0.14] transition-all min-w-0">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-[#A1A1AA] uppercase tracking-wider">Modul</span>
                      <span className="text-[10px] font-bold bg-[#121216] border border-white/[0.08] text-white px-2 py-0.5 rounded-full shrink-0">
                        {getGradeText(average)}
                      </span>
                    </div>
                    <div className="text-2xl font-black text-white mt-2 tabular-nums">{average}%</div>
                    <div className="text-xs font-bold text-white mt-1 line-clamp-1">{module}</div>
                  </div>
                  <div className="w-full h-2 bg-[#121216] border border-white/[0.06] rounded-full mt-3 overflow-hidden">
                    <div 
                      className="h-full bg-[#10B981] rounded-full transition-all duration-500" 
                      style={{ width: `${Math.min(100, average)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Scores Detail Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Riwayat Evaluasi &amp; Umpan Balik</h2>
              <p className="text-xs text-[#A1A1AA]">Daftar nilai tugas, ujian, dan catatan pembimbing</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-bold bg-[#008F4C] border border-[#10B981]/30 text-white px-3 py-1 rounded-full tabular-nums">
                {filteredScores.length} Penilaian
              </span>
            </div>
          </div>
          
          <div className="divide-y divide-white/[0.06]">
            {filteredScores.length > 0 ? (
              filteredScores.map((score) => (
                <div key={score.id} className="p-4 sm:p-6 hover:bg-[#1E1E24] transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#F59E0B]/15 text-white flex items-center justify-center font-bold text-base shadow-sm shrink-0">
                          {getScoreIcon(score.score)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-bold text-sm sm:text-base text-white break-words">{score.title}</h3>
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[#A1A1AA] tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 shrink-0" />
                              {(() => {
                                if (!score.date) return '-';
                                const date = new Date(score.date);
                                if (isNaN(date.getTime())) return '-';
                                return date.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' });
                              })()}
                            </span>
                            <span>•</span>
                            <span className="bg-[#18181D] border border-white/[0.08] px-2 py-0.5 rounded-full text-[10px] font-semibold text-white">
                              {score.module}
                            </span>
                            <span>•</span>
                            <span>Bobot: {score.weight}%</span>
                          </div>
                        </div>
                      </div>
                      
                      {score.feedback && (
                        <div className="mt-3 p-3 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs text-white">
                          <span className="font-bold text-white">Catatan Koordinator:</span> {score.feedback}
                          <p className="text-[10px] text-[#A1A1AA] mt-1 font-medium">Dinilai oleh: {score.gradedBy}</p>
                        </div>
                      )}
                    </div>
                    
                    <div className="sm:text-right shrink-0 flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-2">
                      <div>
                        <div className="text-3xl font-black text-white tabular-nums">
                          {score.score}
                          <span className="text-xs font-normal text-[#A1A1AA] ml-1">/ {score.maxScore}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold px-3 py-0.5 rounded-full bg-[#008F4C] border border-[#10B981]/30 text-white">
                        {getGradeText(score.score)}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-12 text-center">
                <FileText className="w-10 h-10 text-[#63636E] mx-auto mb-3" />
                <p className="text-sm font-bold text-white">Tidak ada data nilai yang sesuai filter</p>
                <p className="text-xs text-[#A1A1AA] mt-1">Coba sesuaikan pilihan tipe penilaian atau modul.</p>
              </div>
            )}
          </div>
        </div>

        {/* Performance Summary Card */}
        <div className="rounded-[20px] bg-[#8B5CF6]/15 border border-white/[0.08] text-white p-4 sm:p-6 relative overflow-hidden shadow-sm">
          <div className="absolute right-4 -bottom-4 opacity-15 pointer-events-none text-8xl font-black">
            ★
          </div>
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-base font-bold text-white">Ringkasan Performa &amp; Rekomendasi</h3>
            <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-2.5 py-0.5 rounded-full shrink-0">
              BPJSTK Internship Track
            </span>
          </div>
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-medium pt-2">
            <div className="p-3.5 bg-[#18181D]/80 border border-white/[0.08] rounded-xl space-y-1.5 backdrop-blur-sm">
              <p><strong className="text-white">Tren Capaian:</strong> {overallAverage >= cutoffs.grade_a ? 'Sangat Baik (Stabil)' : overallAverage >= cutoffs.grade_b ? 'Cukup Memenuhi Standar' : 'Perlu Pendampingan Khusus'}</p>
              <p><strong className="text-white">Standar Kelulusan:</strong> Minimal {cutoffs.grade_b}.0% di setiap modul kompetensi inti</p>
            </div>
            <div className="p-3.5 bg-[#18181D]/80 border border-white/[0.08] rounded-xl space-y-1.5 backdrop-blur-sm">
              <p><strong className="text-white">Modul Unggulan:</strong> {(() => {
                const nonAllModules = modules.filter(m => m !== 'all');
                return nonAllModules.length > 0 ? 
                  nonAllModules.reduce((best, current) => 
                    calculateModuleAverage(current) > calculateModuleAverage(best) ? current : best
                  ) : 'Modul Pembelajaran BPJSTK';
              })()}</p>
              <p><strong className="text-white">Evaluasi Memenuhi Target:</strong> {scores.filter(s => s.score >= cutoffs.grade_b).length} dari {scores.length} penilaian</p>
            </div>
          </div>
        </div>

        {/* Modal Format Resmi E-Sertifikat BPJS Ketenagakerjaan */}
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

export default Scores;