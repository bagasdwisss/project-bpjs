// src/components/Coordinator/BpuAcquisitions.jsx
import React, { useState, useEffect, useContext } from 'react';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { DataTableRowsSkeleton } from '../Common/PageSkeletons';
import NeoSelect from '../Common/NeoSelect';
import ProofPreviewModal from '../Common/ProofPreviewModal';
import { 
  Users, Search, RefreshCw, Eye, CheckCircle2, 
  Clock, ShieldAlert, FileText, ExternalLink, X, 
  Check, Phone, IdCard, Briefcase, DollarSign, Shield, RotateCcw, Loader2
} from 'lucide-react';
import { maskNIK, maskPhone } from '../../utils/pdpMasking';

const BpuAcquisitions = () => {
  const { user } = useContext(AuthContext);
  const { toast, confirm } = useToast();

  const [loading, setLoading] = useState(true);
  const [acquisitions, setAcquisitions] = useState([]);
  const [stats, setStats] = useState({ total: 0, paid: 0, pending: 0, revenue: 0 });
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedIntern, setSelectedIntern] = useState('all');
  const [internList, setInternList] = useState([]);

  // Detail Modal State
  const [selectedItem, setSelectedItem] = useState(null);
  const [verifyingId, setVerifyingId] = useState(null);
  const [previewProof, setPreviewProof] = useState({ open: false, url: '', title: '', subtitle: '' });

  useEffect(() => {
    if (!selectedItem) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setSelectedItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedItem]);

  const fetchAcquisitions = async () => {
    try {
      setLoading(true);
      const res = await api.get('/coordinator/acquisitions', { skipCache: true });
      if (res.data?.success) {
        const data = res.data.data || [];
        setAcquisitions(data);
        if (res.data.statistics) {
          setStats(res.data.statistics);
        }

        // Extract unique interns
        const interns = [];
        const seen = new Set();
        data.forEach((item) => {
          if (item.user_id && !seen.has(item.user_id)) {
            seen.add(item.user_id);
            interns.push({
              id: item.user_id,
              name: item.intern_name || `Peserta #${item.user_id}`,
              nim: item.intern_nim || '-'
            });
          }
        });
        setInternList(interns);
      }
    } catch (err) {
      console.error('Error fetching coordinator acquisitions:', err);
      toast.error('Gagal memuat data akuisisi BPJSTK BPU.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAcquisitions();
  }, []);

  const handleVerifyPayment = async (item) => {
    if (verifyingId) return;
    const ok = await confirm({
      title: 'Verifikasi Akuisisi BPU',
      message: `Konfirmasi bahwa calon peserta BPU "${item.nama_peserta}" telah melunasi iuran pertama (otomatis dihitung sebagai Akuisisi BPU)?`,
      confirmText: 'Ya, Setujui Lunas',
      cancelText: 'Batal',
      type: 'warning'
    });
    if (!ok) return;

    setVerifyingId(item.peserta_id);
    try {
      const res = await api.put(`/coordinator/acquisitions/${item.peserta_id}/verify`, {
        action: 'approve',
        status_pendaftaran: 'PEMBAYARAN BERHASIL'
      });
      if (res.data?.success) {
        toast.success(`Akuisisi BPU untuk ${item.nama_peserta} disetujui.`);
        if (selectedItem?.peserta_id === item.peserta_id) {
          setSelectedItem(prev => ({ ...prev, status_pendaftaran: 'PEMBAYARAN BERHASIL' }));
        }
        fetchAcquisitions();
      } else {
        toast.error(res.data?.message || 'Gagal memverifikasi pembayaran.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Terjadi kesalahan sistem.');
    } finally {
      setVerifyingId(null);
    }
  };

  const handleRejectPayment = async (item) => {
    if (verifyingId) return;
    const ok = await confirm({
      title: 'Kembalikan ke Percobaan Daftar',
      message: `Tolak bukti untuk "${item.nama_peserta}" dan minta peserta mengunggah ulang bukti pembayaran? Data tetap dihitung sebagai Kunjungan BPU.`,
      confirmText: 'Ya, Minta Upload Ulang',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;

    setVerifyingId(item.peserta_id);
    try {
      const res = await api.put(`/coordinator/acquisitions/${item.peserta_id}/verify`, {
        action: 'reject',
        status_pendaftaran: 'BARU DAFTAR',
        reason: 'Bukti pembayaran belum valid atau perlu diunggah ulang oleh peserta.'
      });
      if (res.data?.success) {
        toast.success(`Status ${item.nama_peserta} dikembalikan ke Percobaan Daftar (Minta Upload Ulang).`);
        if (selectedItem?.peserta_id === item.peserta_id) {
          setSelectedItem(prev => ({ ...prev, status_pendaftaran: 'BARU DAFTAR' }));
        }
        fetchAcquisitions();
      } else {
        toast.error(res.data?.message || 'Gagal memproses penolakan.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Terjadi kesalahan sistem.');
    } finally {
      setVerifyingId(null);
    }
  };

  const formatIDR = (num) => {
    const val = parseFloat(num) || 0;
    return `Rp ${val.toLocaleString('id-ID')}`;
  };

  // Filter Data
  const filteredData = acquisitions.filter((item) => {
    const matchesSearch = 
      (item.nama_peserta || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.nik || '').includes(searchTerm) ||
      (item.no_telepon || '').includes(searchTerm) ||
      (item.intern_name || '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus =
      statusFilter === 'all' ||
      (statusFilter === 'PEMBAYARAN BERHASIL' && (item.status_pendaftaran === 'PEMBAYARAN BERHASIL' || item.status_pendaftaran === 'SUDAH DAFTAR' || item.status_pendaftaran === 'LENGKAP')) ||
      (statusFilter === 'MENUNGGU VERIFIKASI' && (item.status_pendaftaran === 'MENUNGGU VERIFIKASI' || item.status_pendaftaran === 'MENUNGGU_VERIFIKASI_KOORDINATOR')) ||
      (statusFilter === 'BARU DAFTAR' && (item.status_pendaftaran === 'BARU DAFTAR' || item.status_pendaftaran === 'MENUNGGU PEMBAYARAN' || !item.status_pendaftaran));
    const matchesIntern = selectedIntern === 'all' || String(item.user_id) === String(selectedIntern);

    return matchesSearch && matchesStatus && matchesIntern;
  });

  const getStatusBadge = (status) => {
    switch (status) {
      case 'PEMBAYARAN BERHASIL':
      case 'SUDAH DAFTAR':
      case 'LENGKAP':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#10B981]/15 text-emerald-300 border border-emerald-500/30 rounded-full text-[10px] font-black">
            <CheckCircle2 className="w-3 h-3" />
            SUDAH DAFTAR (AKUISISI BPU)
          </span>
        );
      case 'MENUNGGU VERIFIKASI':
      case 'MENUNGGU_VERIFIKASI_KOORDINATOR':
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#8B5CF6]/15 text-violet-300 border border-violet-500/30 rounded-full text-[10px] font-black">
            <Clock className="w-3 h-3" />
            MENUNGGU VERIFIKASI
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#F59E0B]/15 text-amber-300 border border-amber-500/30 rounded-full text-[10px] font-black">
            <ShieldAlert className="w-3 h-3" />
            PERCOBAAN DAFTAR (KUNJUNGAN BPU)
          </span>
        );
    }
  };

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Akuisisi Peserta BPJSTK BPU
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 font-medium max-w-2xl leading-relaxed">
              Pemantauan dan verifikasi data calon peserta Bukan Penerima Upah yang diakuisisi peserta magang bimbingan Anda
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={fetchAcquisitions}
              disabled={loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#121216] border border-white/[0.08] rounded-full text-xs font-black text-white hover:bg-[#1E1E24] transition-all disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan Data</span>
            </button>
          </div>
        </div>

        {/* 4 Bento Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-[20px] bg-[#F59E0B]/15 border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between min-w-0">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#A1A1AA]">Total Akuisisi BPU</span>
            <div className="text-2xl xl:text-3xl font-black text-white my-1 tabular-nums">{stats.total}</div>
            <span className="text-[11px] font-bold text-[#A1A1AA]">Calon Peserta Terdaftar</span>
          </div>

          <div className="rounded-[20px] bg-[#10B981]/15 border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between min-w-0">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#A1A1AA]">Iuran Lunas</span>
            <div className="text-2xl xl:text-3xl font-black text-white my-1 tabular-nums">{stats.paid}</div>
            <span className="text-[11px] font-bold text-[#A1A1AA]">Pembayaran Terverifikasi</span>
          </div>

          <div className="rounded-[20px] bg-[#E85432]/15 border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between min-w-0">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#A1A1AA]">Menunggu Pembayaran</span>
            <div className="text-2xl xl:text-3xl font-black text-white my-1 tabular-nums">{stats.pending}</div>
            <span className="text-[11px] font-bold text-[#A1A1AA]">Perlu Tindak Lanjut</span>
          </div>

          <div className="rounded-[20px] bg-[#8B5CF6]/15 border border-white/[0.08] p-4 sm:p-5 flex flex-col justify-between min-w-0">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#A1A1AA]">Estimasi Iuran Masuk</span>
            <div className="text-2xl xl:text-3xl font-black text-white my-1 truncate tabular-nums">{formatIDR(stats.revenue)}</div>
            <span className="text-[11px] font-bold text-[#A1A1AA]">Penerimaan BPJSTK</span>
          </div>
        </div>

        {/* Filters Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-2 lg:col-span-5 min-w-0">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA] mb-1.5">
                Cari Peserta BPU / Anak Didik
              </label>
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A1A1AA] pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Ketik nama, NIK, no telepon, atau nama anak didik..."
                  className="w-full min-h-[42px] bg-[#18181D] border border-white/[0.08] hover:border-white/[0.16] focus:border-[#10B981] rounded-xl pl-10 pr-4 py-2.5 text-xs font-bold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] transition-all"
                />
              </div>
            </div>

            <div className="lg:col-span-4 min-w-0">
              <NeoSelect
                label="Filter Anak Didik"
                placeholder=""
                value={selectedIntern}
                onChange={(e) => setSelectedIntern(e.target.value)}
                options={[
                  { value: 'all', label: 'Semua Anak Didik' },
                  ...internList.map(i => ({ value: String(i.id), label: `${i.name} (${i.nim})` }))
                ]}
              />
            </div>

            <div className="lg:col-span-3 min-w-0">
              <NeoSelect
                label="Status Pembayaran"
                placeholder=""
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'Semua Status' },
                  { value: 'PEMBAYARAN BERHASIL', label: 'Sudah Daftar / Lunas (Akuisisi BPU)' },
                  { value: 'MENUNGGU VERIFIKASI', label: 'Menunggu Verifikasi Koordinator' },
                  { value: 'BARU DAFTAR', label: 'Percobaan Daftar / Belum Upload Bukti' }
                ]}
              />
            </div>
          </div>
        </div>

        {/* Table List */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
          {loading ? (
            <DataTableRowsSkeleton rows={6} cols={6} minWidthClass="min-w-[820px]" title="Memuat verifikasi akuisisi BPU..." />
          ) : filteredData.length === 0 ? (
            <div className="text-center py-16 px-4">
              <Users className="w-12 h-12 text-[#A1A1AA] mx-auto mb-3" />
              <h3 className="text-base font-black text-white">Tidak Ada Data Akuisisi BPU</h3>
              <p className="text-xs text-[#A1A1AA] mt-1 max-w-sm mx-auto">
                {searchTerm || statusFilter !== 'all' || selectedIntern !== 'all'
                  ? 'Tidak ada data akuisisi yang cocok dengan kriteria pencarian.'
                  : 'Peserta magang bimbingan Anda belum mendaftarkan calon peserta BPU.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Daftar Akuisisi BPU">
              <table className="w-full min-w-[820px] divide-y divide-white/[0.08] text-xs">
                <thead className="bg-[#18181D]">
                  <tr>
                    <th className="px-4 sm:px-5 py-3.5 text-left font-black uppercase tracking-wider text-white whitespace-nowrap">Calon Peserta BPU</th>
                    <th className="px-4 sm:px-5 py-3.5 text-left font-black uppercase tracking-wider text-white whitespace-nowrap">Program BPJSTK</th>
                    <th className="px-4 sm:px-5 py-3.5 text-left font-black uppercase tracking-wider text-white whitespace-nowrap">Iuran</th>
                    <th className="px-4 sm:px-5 py-3.5 text-left font-black uppercase tracking-wider text-white whitespace-nowrap">Diakuisisi Oleh</th>
                    <th className="px-4 sm:px-5 py-3.5 text-left font-black uppercase tracking-wider text-white whitespace-nowrap">Status</th>
                    <th className="px-4 sm:px-5 py-3.5 text-center font-black uppercase tracking-wider text-white whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] bg-[#121216] font-medium">
                  {filteredData.map((item) => (
                    <tr key={item.peserta_id} className="hover:bg-[#1E1E24] transition-colors">
                      <td className="px-4 sm:px-5 py-3.5">
                        <div className="font-black text-sm text-white">{item.nama_peserta || 'Tanpa Nama'}</div>
                        <div className="text-[11px] text-[#A1A1AA] mt-0.5 flex flex-wrap items-center gap-x-2">
                          <span>NIK: <strong className="text-white font-mono tabular-nums">{maskNIK(item.nik)}</strong></span>
                          <span>•</span>
                          <span>HP: <span className="font-mono tabular-nums">{maskPhone(item.no_telepon)}</span></span>
                        </div>
                        {item.pekerjaan && (
                          <div className="text-[10px] text-[#A1A1AA] font-semibold mt-0.5">
                            Profesi: {item.pekerjaan}
                          </div>
                        )}
                      </td>

                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap">
                        <span className="font-bold text-white block">
                          {item.program_terdaftar || 'JKK + JKM (BPU)'}
                        </span>
                        <span className="text-[11px] text-[#A1A1AA]">
                          Periode: {item.periode_pelatihan || '1 Bulan'}
                        </span>
                      </td>

                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap">
                        <span className="font-black text-white tabular-nums">
                          {formatIDR(item.biaya)}
                        </span>
                      </td>

                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap">
                        <div className="font-bold text-white">{item.intern_name || 'Peserta Magang'}</div>
                        <div className="text-[10px] text-[#A1A1AA] tabular-nums">NIM: {item.intern_nim || '-'}</div>
                      </td>

                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap">
                        {getStatusBadge(item.status_pendaftaran)}
                      </td>

                      <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedItem(item)}
                            className="w-8 h-8 rounded-xl bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] text-white inline-flex items-center justify-center transition-all cursor-pointer"
                            title="Lihat Detail Lengkap"
                            aria-label="Lihat Detail Lengkap"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {item.status_pendaftaran !== 'PEMBAYARAN BERHASIL' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleVerifyPayment(item)}
                                disabled={verifyingId === item.peserta_id}
                                className="h-8 inline-flex items-center gap-1 px-3 bg-[#008F4C] hover:bg-[#10B981] border border-white/[0.08] rounded-xl text-[11px] font-black text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:text-[#09090B] cursor-pointer"
                                title="Setujui sebagai Sudah Daftar (Akuisisi BPU)"
                              >
                                {verifyingId === item.peserta_id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                ) : (
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>{verifyingId === item.peserta_id ? 'Memproses...' : 'Setujui'}</span>
                              </button>
                              {item.status_pendaftaran === 'MENUNGGU VERIFIKASI' && (
                                <button
                                  type="button"
                                  onClick={() => handleRejectPayment(item)}
                                  disabled={verifyingId === item.peserta_id}
                                  className="h-8 inline-flex items-center gap-1 px-2.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 rounded-xl text-[11px] font-bold text-rose-300 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                  title="Tolak Bukti & Minta Upload Ulang"
                                >
                                  {verifyingId === item.peserta_id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                                  ) : (
                                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span>{verifyingId === item.peserta_id ? 'Memproses...' : 'Tolak'}</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Detail Modal (Portaled) */}
        {selectedItem && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 z-50 overflow-hidden animate-in fade-in duration-150 overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label={`Detail Akuisisi ${selectedItem.nama_peserta}`}
            onClick={(e) => { if (e.target === e.currentTarget) setSelectedItem(null); }}
          >
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
              <div className="shrink-0 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08] flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    {getStatusBadge(selectedItem.status_pendaftaran)}
                    <span className="text-[11px] font-bold text-[#A1A1AA] tabular-nums">
                      ID #{selectedItem.peserta_id}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-white tracking-tight truncate">
                    {selectedItem.nama_peserta}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    Calon Peserta BPJSTK Bukan Penerima Upah (BPU)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  aria-label="Tutup dialog"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] flex items-center justify-center text-white transition-colors shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                {/* Detail Info Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 bg-[#18181D] rounded-2xl border border-white/[0.08] min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] mb-1">Nomor Induk Kependudukan (NIK)</p>
                    <p className="font-bold text-sm text-white font-mono tabular-nums break-all">{selectedItem.nik || '-'}</p>
                  </div>

                  <div className="p-3.5 bg-[#18181D] rounded-2xl border border-white/[0.08] min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] mb-1">Nomor Telepon / WhatsApp</p>
                    <p className="font-bold text-sm text-white tabular-nums">{selectedItem.no_telepon || '-'}</p>
                  </div>

                  <div className="p-3.5 bg-[#18181D] rounded-2xl border border-white/[0.08] min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] mb-1">Profesi / Sektor Pekerjaan</p>
                    <p className="font-bold text-sm text-white">{selectedItem.pekerjaan || 'Pekerja Mandiri / Sektor Informal'}</p>
                  </div>

                  <div className="p-3.5 bg-[#18181D] rounded-2xl border border-white/[0.08] min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] mb-1">Besaran Iuran BPJSTK</p>
                    <p className="font-black text-sm text-white tabular-nums">{formatIDR(selectedItem.biaya)}</p>
                  </div>

                  <div className="p-3.5 bg-[#18181D] rounded-2xl border border-white/[0.08] min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] mb-1">Program Perlindungan</p>
                    <p className="font-bold text-xs text-white">{selectedItem.program_terdaftar || 'JKK + JKM (Wajib BPU)'}</p>
                  </div>

                  <div className="p-3.5 bg-[#18181D] rounded-2xl border border-white/[0.08] min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] mb-1">Tanggal Pendaftaran</p>
                    <p className="font-bold text-xs text-white">
                      {selectedItem.tanggal_pendaftaran 
                        ? new Date(selectedItem.tanggal_pendaftaran).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
                        : '-'}
                    </p>
                  </div>
                </div>

                {/* Intern Information Box */}
                <div className="mt-4 p-4 bg-[#8B5CF6]/12 rounded-2xl border border-[#8B5CF6]/30">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA] mb-1">
                    Data Anak Didik yang Melakukan Akuisisi
                  </p>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-black text-sm text-white">{selectedItem.intern_name || 'Peserta Magang'}</p>
                      <p className="text-xs text-[#A1A1AA] tabular-nums">NIM: {selectedItem.intern_nim || '-'} • Penempatan: {selectedItem.penempatan || 'Kantor Cabang'}</p>
                    </div>
                  </div>
                </div>

                {/* Bukti Dokumen Preview */}
                <div className="mt-4 space-y-3">
                  <p className="text-xs font-black uppercase tracking-wider text-white">
                    Bukti Pembayaran &amp; Sosialisasi Lapangan
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 bg-[#18181D] rounded-2xl border border-white/[0.08] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">Bukti Pembayaran Iuran</p>
                        <p className="text-[11px] text-[#A1A1AA]">
                          {selectedItem.bukti_pembayaran_link ? 'File terlampir' : 'Belum diunggah'}
                        </p>
                      </div>
                      {selectedItem.bukti_pembayaran_link && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewProof({
                              open: true,
                              url: selectedItem.bukti_pembayaran_link,
                              title: 'Bukti Pembayaran Iuran BPU',
                              subtitle: `${selectedItem.nama_peserta} • Diakuisisi oleh ${selectedItem.intern_name || 'Peserta'}`
                            })
                          }
                          className="px-3 py-1.5 bg-[#008F4C]/20 border border-[#10B981]/35 rounded-xl text-xs font-bold text-[#10B981] hover:bg-[#008F4C]/35 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Periksa
                        </button>
                      )}
                    </div>

                    <div className="p-3.5 bg-[#18181D] rounded-2xl border border-white/[0.08] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">Foto Bukti Sosialisasi</p>
                        <p className="text-[11px] text-[#A1A1AA]">
                          {selectedItem.bukti_sosialisasi_link ? 'Foto terlampir' : 'Belum diunggah'}
                        </p>
                      </div>
                      {selectedItem.bukti_sosialisasi_link && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewProof({
                              open: true,
                              url: selectedItem.bukti_sosialisasi_link,
                              title: 'Foto Bukti Sosialisasi Lapangan',
                              subtitle: `${selectedItem.nama_peserta} • Diakuisisi oleh ${selectedItem.intern_name || 'Peserta'}`
                            })
                          }
                          className="px-3 py-1.5 bg-[#8B5CF6]/20 border border-[#8B5CF6]/35 rounded-xl text-xs font-bold text-[#A78BFA] hover:bg-[#8B5CF6]/35 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Periksa
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedItem(null)}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#121216] text-white border border-white/[0.08] rounded-full text-xs font-bold hover:bg-[#1E1E24] transition-all cursor-pointer"
                >
                  Tutup
                </button>
                {!['PEMBAYARAN BERHASIL', 'SUDAH DAFTAR', 'LENGKAP'].includes(String(selectedItem.status_pendaftaran || '').toUpperCase()) && (
                  <>
                    {(['MENUNGGU VERIFIKASI', 'MENUNGGU_VERIFIKASI_KOORDINATOR'].includes(String(selectedItem.status_pendaftaran || '').toUpperCase()) || Boolean(selectedItem.bukti_pembayaran_link)) && (
                      <button
                        type="button"
                        onClick={() => handleRejectPayment(selectedItem)}
                        disabled={verifyingId === selectedItem.peserta_id}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 rounded-full text-xs font-bold text-rose-300 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {verifyingId === selectedItem.peserta_id ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        ) : (
                          <RotateCcw className="w-4 h-4 shrink-0" />
                        )}
                        <span>{verifyingId === selectedItem.peserta_id ? 'Memproses...' : 'Tolak / Minta Upload Ulang'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleVerifyPayment(selectedItem)}
                      disabled={verifyingId === selectedItem.peserta_id}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] border border-white/[0.08] rounded-full text-xs font-black text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:text-[#09090B] cursor-pointer"
                    >
                      {verifyingId === selectedItem.peserta_id ? (
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      ) : (
                        <Check className="w-4 h-4 shrink-0" />
                      )}
                      <span>{verifyingId === selectedItem.peserta_id ? 'Menyetujui...' : 'Setujui Lunas (Akuisisi BPU)'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
        <ProofPreviewModal
          isOpen={previewProof.open}
          onClose={() => setPreviewProof((prev) => ({ ...prev, open: false }))}
          url={previewProof.url}
          title={previewProof.title}
          subtitle={previewProof.subtitle}
        />
      </div>
    </Layout>
  );
};

export default BpuAcquisitions;
