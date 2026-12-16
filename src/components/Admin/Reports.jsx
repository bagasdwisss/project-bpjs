// src/components/Admin/Reports.jsx
import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import reportService from '../../services/reportService';
import dashboardService from '../../services/DashboardService';
import { useToast } from '../../context/ToastContext';
import { 
  FileText, 
  Download, 
  RefreshCw, 
  BarChart2, 
  CheckCircle, 
  Calendar, 
  Users, 
  Award, 
  Clock,
  Sparkles,
  Loader2
} from 'lucide-react';
import NeoDatePicker from '../Common/NeoDatePicker';
import NeoSelect from '../Common/NeoSelect';
import { TablePageSkeleton } from '../Common/Skeleton';

const Reports = () => {
  const { toast } = useToast();
  const [selectedReport, setSelectedReport] = useState('monthly');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [history, setHistory] = useState([]);
  const [summaryStats, setSummaryStats] = useState({
    totalParticipants: 0,
    averageScore: 0,
    completionRate: 0,
    totalHours: 0
  });
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [successMsg, setSuccessMsg] = useState('');

  const loadReportHistory = async () => {
    try {
      setLoading(true);
      const [histRes, dashRes] = await Promise.all([
        reportService.history(),
        dashboardService.getAdminDashboard().catch(() => null)
      ]);
      if (histRes.data?.success) {
        setHistory(histRes.data.data || []);
      }
      if (dashRes?.success && dashRes?.data?.stats) {
        const s = dashRes.data.stats;
        setSummaryStats(prev => ({
          totalParticipants: Number(s.activeParticipants ?? s.totalUsers ?? prev.totalParticipants) || 0,
          averageScore: Math.round(Number(s.averageScore ?? prev.averageScore) || 0),
          completionRate: Math.round(Number(s.passRate ?? prev.completionRate) || 0),
          totalHours: Math.round(Number(s.totalHours ?? prev.totalHours) || 0)
        }));
      }
    } catch (err) {
      console.error('Error fetching report history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReportHistory();
  }, []);

  const handleGenerateReport = async (e) => {
    e.preventDefault();
    if (generating) return;
    setGenerating(true);
    setSuccessMsg('');
    try {
      const res = await reportService.generate({
        report_type: selectedReport,
        start_date: dateRange.start,
        end_date: dateRange.end
      });

      if (res.data.success) {
        setSuccessMsg(res.data.message || 'Laporan berhasil digenerate');
        if (res.data.data?.summary) {
          const s = res.data.data.summary;
          setSummaryStats({
            totalParticipants: Number.parseInt(s.total_participants, 10) || 0,
            averageScore: Math.round(Number.parseFloat(s.avg_score) || 0),
            completionRate: Math.round(Number.parseFloat(s.completion_rate) || 0),
            totalHours: Number.parseInt(s.total_hours, 10) || 0
          });
        }
        loadReportHistory();
        setTimeout(() => setSuccessMsg(''), 4000);
      }
    } catch (err) {
      toast.error('Gagal menghasilkan laporan: ' + (err.response?.data?.message || err.message));
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadReport = async (rep) => {
    if (downloadingId) return;
    try {
      setDownloadingId(rep.log_id);
      const res = await reportService.downloadCsv(rep.log_id);
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      const safeName = (rep.report_name || `Laporan_${rep.log_id}`).replace(/[^\w\-.]+/g, '_');
      link.href = url;
      link.download = `${safeName}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Laporan ${safeName}.csv berhasil diunduh.`);
    } catch (err) {
      toast.error('Gagal mengunduh laporan: ' + (err.response?.data?.message || err.message));
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading && history.length === 0) {
    return (
      <Layout>
        <TablePageSkeleton stats={4} rows={5} cols={5} />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Administrasi Laporan</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Pusat Laporan & Rekapitulasi</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">Hasilkan laporan kinerja peserta, rekapitulasi presensi magang, dan evaluasi hasil akuisisi BPJSTK</p>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={loadReportHistory}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#18181D] text-xs font-bold text-white hover:bg-[#1E1E24] transition shadow-sm self-start lg:self-auto whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Menyegarkan...' : 'Segarkan Arsip'}</span>
          </button>
        </div>

        {/* Success Alert */}
        {successMsg && (
          <div className="p-4 bg-[#10B981]/10 border border-[#10B981]/30 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-bold text-[#10B981]">
            <CheckCircle className="w-5 h-5 text-[#9AE636] shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* 4 Bento Stat Cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[#8B5CF6]/12 rounded-[20px] border border-[#8B5CF6]/30 p-4 sm:p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-black uppercase text-[#A1A1AA] truncate">Total Peserta</span>
              <div className="w-8 h-8 rounded-xl bg-[#121216] border border-white/[0.08] flex items-center justify-center text-[#A78BFA] shrink-0">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{summaryStats.totalParticipants}</div>
              <p className="text-xs text-[#A1A1AA] mt-1 font-medium truncate">Peserta terdaftar</p>
            </div>
          </div>

          <div className="bg-[#10B981]/12 rounded-[20px] border border-[#10B981]/30 p-4 sm:p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-black uppercase text-[#A1A1AA] truncate">Rata-rata Nilai</span>
              <div className="w-8 h-8 rounded-xl bg-[#121216] border border-white/[0.08] flex items-center justify-center text-[#10B981] shrink-0">
                <Award className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{summaryStats.averageScore} <span className="text-sm font-bold text-[#A1A1AA]">/ 100</span></div>
              <p className="text-xs text-[#A1A1AA] mt-1 font-medium truncate">Skor agregat</p>
            </div>
          </div>

          <div className="bg-[#F59E0B]/12 rounded-[20px] border border-[#F59E0B]/30 p-4 sm:p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-black uppercase text-[#A1A1AA] truncate">Tingkat Kelulusan</span>
              <div className="w-8 h-8 rounded-xl bg-[#121216] border border-white/[0.08] flex items-center justify-center text-[#F59E0B] shrink-0">
                <BarChart2 className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{summaryStats.completionRate}%</div>
              <p className="text-xs text-[#A1A1AA] mt-1 font-medium truncate">Penyelesaian program</p>
            </div>
          </div>

          <div className="bg-[#E85432]/12 rounded-[20px] border border-[#E85432]/30 p-4 sm:p-5 flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-black uppercase text-[#A1A1AA] truncate">Jam Kerja Akumulasi</span>
              <div className="w-8 h-8 rounded-xl bg-[#121216] border border-white/[0.08] flex items-center justify-center text-[#E85432] shrink-0">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{summaryStats.totalHours} <span className="text-sm font-bold text-[#A1A1AA]">Jam</span></div>
              <p className="text-xs text-[#A1A1AA] mt-1 font-medium truncate">Presensi aktif</p>
            </div>
          </div>
        </div>

        {/* Generate Controls Bento Card */}
        <div className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-white/[0.08]">
            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0"></span>
            <h2 className="text-sm sm:text-base font-bold text-white">Parameter Pembuatan Laporan Baru</h2>
          </div>

          <form onSubmit={handleGenerateReport} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-end">
            <NeoSelect
              label="Jenis Laporan"
              value={selectedReport}
              onChange={(e) => setSelectedReport(e.target.value)}
              placeholder=""
              options={[
                { value: 'monthly', label: 'Laporan Bulanan' },
                { value: 'performance', label: 'Laporan Kinerja & Akuisisi' },
                { value: 'attendance', label: 'Laporan Rekapitulasi Presensi' },
                { value: 'scores', label: 'Analisis Penilaian Koordinator' }
              ]}
            />

            <NeoDatePicker
              label="Tanggal Mulai"
              value={dateRange.start}
              onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
              quickChips={false}
            />

            <NeoDatePicker
              label="Tanggal Akhir"
              value={dateRange.end}
              onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
              quickChips={false}
            />

            <button
              type="submit"
              disabled={generating}
              className="w-full min-h-[42px] px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] disabled:opacity-50 text-white hover:text-[#09090B] rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {generating ? <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" /> : <FileText className="w-3.5 h-3.5 shrink-0" />}
              <span>{generating ? 'Memproses...' : 'Generate Laporan'}</span>
            </button>
          </form>
        </div>

        {/* History Table Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6] shrink-0"></span>
              <h3 className="text-sm sm:text-base font-black text-white truncate">Arsip Laporan yang Telah Dibuat</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[#18181D] border border-white/[0.08] text-white shrink-0 tabular-nums">
                {history.length}
              </span>
            </div>
          </div>

          {history.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-[#63636E]">
                <FileText className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-black text-white">Belum ada riwayat laporan</h4>
              <p className="text-xs text-[#A1A1AA] mt-1">Gunakan formulir parameter di atas untuk mencetak rekapitulasi baru.</p>
            </div>
          ) : (
            <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Arsip Laporan yang Telah Dibuat">
              <table className="w-full text-left text-xs sm:text-sm min-w-[680px]">
                <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[11px] font-bold tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5 whitespace-nowrap">Nama Laporan</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Format</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Tanggal Dibuat</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Dibuat Oleh</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {history.map((rep) => (
                    <tr key={rep.log_id} className="hover:bg-[#1E1E24] transition-colors">
                      <td className="px-5 py-4 font-bold text-white">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-[#A78BFA] shrink-0" />
                          <span className="truncate max-w-[260px]" title={rep.report_name}>{rep.report_name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="px-2.5 py-1 bg-[#18181D] border border-white/[0.08] text-white rounded-full text-[11px] font-mono font-bold">
                          {rep.file_format || 'CSV'}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-medium text-[#A1A1AA] whitespace-nowrap tabular-nums">
                        {new Date(rep.generated_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="px-5 py-4 font-medium text-[#E4E4E7] whitespace-nowrap">
                        {rep.generated_by_name || 'Administrator'}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDownloadReport(rep)}
                          disabled={downloadingId === rep.log_id}
                          className="h-8 inline-flex items-center gap-1.5 px-3.5 bg-[#008F4C] hover:bg-[#10B981] disabled:opacity-50 disabled:cursor-not-allowed text-white hover:text-[#09090B] rounded-full text-xs font-bold transition shadow-sm cursor-pointer"
                        >
                          {downloadingId === rep.log_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <Download className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{downloadingId === rep.log_id ? 'Mengunduh...' : 'Unduh'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </Layout>
  );
};

export default Reports;