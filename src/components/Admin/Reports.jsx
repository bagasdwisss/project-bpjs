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
  Sparkles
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
        <TablePageSkeleton stats={4} rows={5} cols={4} />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Administrasi Laporan</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Pusat Laporan & Rekapitulasi</h1>
            <p className="text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">Hasilkan laporan kinerja peserta, rekapitulasi presensi magang, dan evaluasi hasil akuisisi BPJSTK</p>
          </div>

          <button
            onClick={loadReportHistory}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] text-xs font-bold text-white hover:bg-[#1E1E24] transition shadow-sm self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>Segarkan Arsip</span>
          </button>
        </div>

        {/* Success Alert */}
        {successMsg && (
          <div className="p-4 bg-[#10B981]/10 border border-[#10B981]/30 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-bold text-[#10B981]">
            <CheckCircle className="w-5 h-5 text-[#9AE636] flex-shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* 4 Pastel Bento Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#8B5CF6]/15 rounded-2xl border border-white/[0.08] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase text-[#A1A1AA]">Total Peserta</span>
              <div className="w-8 h-8 rounded-xl bg-[#121216] border border-white/[0.08] flex items-center justify-center text-white">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white">{summaryStats.totalParticipants}</div>
              <p className="text-xs text-[#A1A1AA] mt-1 font-bold">Peserta terdaftar</p>
            </div>
          </div>

          <div className="bg-[#10B981]/15 rounded-2xl border border-white/[0.08] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase text-[#A1A1AA]">Rata-rata Nilai</span>
              <div className="w-8 h-8 rounded-xl bg-[#121216] border border-white/[0.08] flex items-center justify-center text-white">
                <Award className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white">{summaryStats.averageScore} <span className="text-sm font-bold text-[#A1A1AA]">/ 100</span></div>
              <p className="text-xs text-[#A1A1AA] mt-1 font-bold">Skor agregat</p>
            </div>
          </div>

          <div className="bg-[#F59E0B]/15 rounded-2xl border border-white/[0.08] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase text-[#A1A1AA]">Tingkat Kelulusan</span>
              <div className="w-8 h-8 rounded-xl bg-[#121216] border border-white/[0.08] flex items-center justify-center text-white">
                <BarChart2 className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white">{summaryStats.completionRate}%</div>
              <p className="text-xs text-[#A1A1AA] mt-1 font-bold">Penyelesaian program</p>
            </div>
          </div>

          <div className="bg-[#E85432]/15 rounded-2xl border border-white/[0.08] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase text-[#A1A1AA]">Jam Kerja Akumulasi</span>
              <div className="w-8 h-8 rounded-xl bg-[#121216] border border-white/[0.08] flex items-center justify-center text-white">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-white">{summaryStats.totalHours} <span className="text-sm font-bold text-[#A1A1AA]">Jam</span></div>
              <p className="text-xs text-[#A1A1AA] mt-1 font-bold">Presensi aktif</p>
            </div>
          </div>
        </div>

        {/* Generate Controls Bento Card */}
        <div className="bg-[#121216] p-5 sm:p-6 rounded-2xl border border-white/[0.08] space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-white/[0.08]">
            <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
            <h2 className="text-sm sm:text-base font-bold text-white">Parameter Pembuatan Laporan Baru</h2>
          </div>

          <form onSubmit={handleGenerateReport} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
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
              quickChips={true}
            />

            <NeoDatePicker
              label="Tanggal Akhir"
              value={dateRange.end}
              onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
              quickChips={true}
            />

            <button
              type="submit"
              disabled={generating}
              className="w-full px-5 py-3 bg-[#008F4C] hover:bg-[#10B981] disabled:opacity-50 text-white rounded-2xl text-xs font-bold border border-white/[0.08] transition inline-flex items-center justify-center gap-2 hover:text-[#09090B]"
            >
              {generating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
              {generating ? 'Memproses...' : 'Generate Laporan'}
            </button>
          </form>
        </div>

        {/* History Table Bento Card */}
        <div className="bg-[#121216] rounded-2xl border border-white/[0.08] overflow-hidden">
          <div className="p-5 border-b border-white/[0.08] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#18181D]"></span>
              <h3 className="text-sm sm:text-base font-black text-white">Arsip Laporan yang Telah Dibuat</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[#18181D] border border-white/[0.08] text-white">
                {history.length}
              </span>
            </div>
          </div>

          {history.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-white">
                <FileText className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-black text-white">Belum ada riwayat laporan</h4>
              <p className="text-xs text-[#A1A1AA] mt-1">Gunakan formulir parameter di atas untuk mencetak rekapitulasi baru.</p>
            </div>
          ) : (
            <div className="overflow-x-auto focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Arsip Laporan yang Telah Dibuat">
              <table className="w-full text-left text-xs sm:text-sm min-w-[640px]">
                <thead className="bg-[#18181D] text-white uppercase text-[11px] font-black tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5">Nama Laporan</th>
                    <th className="px-5 py-3.5">Format</th>
                    <th className="px-5 py-3.5">Tanggal Dibuat</th>
                    <th className="px-5 py-3.5">Dibuat Oleh</th>
                    <th className="px-5 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {history.map((rep) => (
                    <tr key={rep.log_id} className="hover:bg-[#1E1E24] transition-colors">
                      <td className="px-5 py-4 font-bold text-white">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                          <span>{rep.report_name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="px-2.5 py-1 bg-[#18181D] border border-white/[0.08] text-white rounded-full text-[11px] font-mono font-bold">
                          {rep.file_format || 'PDF'}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-medium text-[#A1A1AA]">
                        {new Date(rep.generated_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="px-5 py-4 font-medium text-[#E4E4E7]">
                        {rep.generated_by_name || 'Administrator'}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDownloadReport(rep)}
                          disabled={downloadingId === rep.log_id}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#008F4C] hover:bg-[#10B981] disabled:opacity-50 text-white rounded-full text-xs font-bold transition shadow-sm hover:text-[#09090B]"
                        >
                          <Download className="w-3.5 h-3.5" /> {downloadingId === rep.log_id ? 'Mengunduh...' : 'Unduh'}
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