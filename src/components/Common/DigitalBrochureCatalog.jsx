// src/components/Common/DigitalBrochureCatalog.jsx
// Dynamic Katalog Brosur & Materi Edukasi BPU — Readable in-app + Downloadable + Managed by Admin & Koordinator
import React, { useState, useEffect, useContext, useMemo, useCallback } from 'react';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import Modal from './Modal';
import NeoSelect from './NeoSelect';
import { BrochureCardsSkeleton } from './PageSkeletons';
import {
  FileText, Download, Share2, Search, ExternalLink, BookOpen,
  Plus, Edit2, Trash2, Upload, ShieldCheck, CheckCircle2,
  Sparkles, RefreshCw, Layers, Award, Users, Paperclip, Loader2
} from 'lucide-react';

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

const CATEGORIES = [
  'Semua',
  'Brosur Resmi',
  'Infografis',
  'Materi Edukasi Lapangan',
  'Panduan Klaim & Teknis'
];

const THEME_MAP = {
  emerald: {
    banner: 'from-[#008F4C]/35 via-[#10B981]/15 to-[#121216]',
    iconBg: 'bg-[#10B981]/20 border-[#10B981]/35 text-[#10B981]',
    pill: 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
  },
  violet: {
    banner: 'from-[#8B5CF6]/35 via-[#6D28D9]/15 to-[#121216]',
    iconBg: 'bg-[#8B5CF6]/20 border-[#8B5CF6]/35 text-[#A78BFA]',
    pill: 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30'
  },
  amber: {
    banner: 'from-[#F59E0B]/35 via-[#D97706]/15 to-[#121216]',
    iconBg: 'bg-[#F59E0B]/20 border-[#F59E0B]/35 text-[#FBBF24]',
    pill: 'bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/30'
  },
  cyan: {
    banner: 'from-cyan-500/30 via-sky-500/15 to-[#121216]',
    iconBg: 'bg-cyan-500/20 border-cyan-500/35 text-cyan-300',
    pill: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
  },
  rose: {
    banner: 'from-[#E85432]/35 via-rose-500/15 to-[#121216]',
    iconBg: 'bg-[#E85432]/20 border-[#E85432]/35 text-[#FCA5A5]',
    pill: 'bg-[#E85432]/15 text-[#FCA5A5] border-[#E85432]/30'
  }
};

const readFileAsDataUri = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Gagal membaca file lampiran.'));
    reader.readAsDataURL(file);
  });

const DigitalBrochureCatalog = () => {
  const { user } = useContext(AuthContext);
  const { toast, confirm } = useToast();

  const roleLower = String(user?.role || '').toLowerCase();
  const isAdmin = roleLower.includes('admin') || user?.role_id === 3;
  const isCoordinator = roleLower.includes('koordinator') || roleLower.includes('coordinator') || user?.role_id === 2;
  const canCreate = isAdmin || isCoordinator;

  const canManageItem = (item) => {
    if (isAdmin) return true;
    if (isCoordinator && Number(item?.created_by) === Number(user?.user_id)) return true;
    return false;
  };

  const [brochures, setBrochures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [downloadingId, setDownloadingId] = useState(null);
  const [sharingId, setSharingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  // Reader modal
  const [readerItem, setReaderItem] = useState(null);

  // Create / Edit modal (Admin & Koordinator)
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formState, setFormState] = useState({
    title: '',
    category: 'Brosur Resmi',
    target_audience: 'Pekerja Mandiri / BPU',
    summary: '',
    key_points: '',
    content_body: '',
    file_url: '',
    accent_theme: 'emerald',
    attachment: null
  });

  const loadBrochures = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/brochures');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setBrochures(res.data.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal memuat katalog materi BPU.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadBrochures();
  }, [loadBrochures]);

  const handleDownload = async (brochure) => {
    if (downloadingId) return;
    setDownloadingId(brochure.brochure_id);
    try {
      await api.post(`/brochures/${brochure.brochure_id}/stats`, { type: 'download' }).catch(() => {});
      setBrochures((prev) =>
        prev.map((b) =>
          b.brochure_id === brochure.brochure_id ? { ...b, download_count: (b.download_count || 0) + 1 } : b
        )
      );
      setReaderItem((prev) =>
        prev && prev.brochure_id === brochure.brochure_id
          ? { ...prev, download_count: (prev.download_count || 0) + 1 }
          : prev
      );

      const url = String(brochure.file_url || '');
      const isExternal = /^https?:\/\//i.test(url);

      if (isExternal && !brochure.document_id) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        const endpoint = brochure.document_id
          ? `/brochures/attachment/${brochure.document_id}`
          : `/brochures/${brochure.brochure_id}/file`;
        const response = await api.get(endpoint, { responseType: 'blob' });
        const blobUrl = URL.createObjectURL(response.data);
        const a = document.createElement('a');
        a.href = blobUrl;
        const safeName =
          brochure.file_name ||
          `${String(brochure.title || 'materi-bpu').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}.html`;
        a.download = safeName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        toast.success(`Materi "${brochure.title}" berhasil diunduh.`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengunduh file materi.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleShareWhatsApp = async (brochure) => {
    if (sharingId) return;
    setSharingId(brochure.brochure_id);
    try {
      await api.post(`/brochures/${brochure.brochure_id}/stats`, { type: 'share' }).catch(() => {});
      setBrochures((prev) =>
        prev.map((b) =>
          b.brochure_id === brochure.brochure_id ? { ...b, share_count: (b.share_count || 0) + 1 } : b
        )
      );
      setReaderItem((prev) =>
        prev && prev.brochure_id === brochure.brochure_id
          ? { ...prev, share_count: (prev.share_count || 0) + 1 }
          : prev
      );

      const keyPointsText = (brochure.key_points || []).slice(0, 4).map((p) => `• ${p}`).join('\n');
      const isExternal = /^https?:\/\//i.test(String(brochure.file_url || ''));
      const publicUrl = isExternal
        ? brochure.file_url
        : 'https://www.bpjsketenagakerjaan.go.id/bukan-penerima-upah.html';

      const text = encodeURIComponent(
        `*Materi Resmi Program BPJS Ketenagakerjaan (BPU)*\n\n` +
        `📋 *${brochure.title}*\n` +
        `${brochure.summary || ''}\n` +
        (keyPointsText ? `\n*Poin Penting:*\n${keyPointsText}\n` : '') +
        `\n🔗 Informasi Resmi BPJSTK BPU:\n${publicUrl}\n\n` +
        `_Dibagikan oleh Peserta Binaan BPJS Ketenagakerjaan_`
      );
      window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank', 'noopener,noreferrer');
    } catch {
      toast.error('Gagal membuka WhatsApp share.');
    } finally {
      setSharingId(null);
    }
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setFormState({
      title: '',
      category: 'Brosur Resmi',
      target_audience: 'Pekerja Mandiri / BPU',
      summary: '',
      key_points: '',
      content_body: '',
      file_url: '',
      accent_theme: 'emerald',
      attachment: null
    });
    setFormOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    const existingBody =
      item.content_body ||
      (item.content_sections || []).map((s) => `${s.heading}\n${s.body}`).join('\n\n');
    setFormState({
      title: item.title || '',
      category: item.category || 'Brosur Resmi',
      target_audience: item.target_audience || 'Pekerja Mandiri / BPU',
      summary: item.summary || '',
      key_points: (item.key_points || []).join('\n'),
      content_body: existingBody,
      file_url: /^https?:\/\//i.test(String(item.file_url || '')) ? item.file_url : '',
      accent_theme: item.accent_theme || 'emerald',
      attachment: null
    });
    setFormOpen(true);
  };

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      toast.warning('Ukuran berkas materi maksimal 5 MB.');
      e.target.value = '';
      return;
    }
    try {
      const dataUri = await readFileAsDataUri(file);
      setFormState((prev) => ({
        ...prev,
        attachment: { file_name: file.name, file_data: dataUri }
      }));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSaveMaterial = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!formState.title.trim()) {
      toast.warning('Judul materi wajib diisi.');
      return;
    }
    if (!formState.summary.trim() && !formState.content_body.trim() && !formState.file_url.trim() && !formState.attachment) {
      toast.warning('Isi ringkasan/materi lengkap, unggah file, atau masukkan tautan eksternal.');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await api.put(`/brochures/${editingItem.brochure_id}`, formState);
        toast.success('Materi katalog BPU berhasil diperbarui.');
      } else {
        await api.post('/brochures', formState);
        toast.success('Materi baru berhasil diterbitkan ke Katalog Brosur BPU.');
      }
      setFormOpen(false);
      await loadBrochures();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyimpan materi brosur.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMaterial = async (item) => {
    if (deletingId) return;
    const ok = await confirm({
      title: 'Hapus Materi BPU',
      message: `Hapus materi "${item.title}" dari Katalog Brosur BPU?`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;

    try {
      setDeletingId(item.brochure_id);
      await api.delete(`/brochures/${item.brochure_id}`);
      toast.success('Materi dihapus dari katalog.');
      if (readerItem?.brochure_id === item.brochure_id) setReaderItem(null);
      await loadBrochures();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menghapus materi.');
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return brochures.filter((b) => {
      const matchCat = selectedCategory === 'Semua' || b.category === selectedCategory;
      const matchSearch =
        !q ||
        (b.title || '').toLowerCase().includes(q) ||
        (b.summary || '').toLowerCase().includes(q) ||
        (b.target_audience || '').toLowerCase().includes(q) ||
        (b.key_points || []).some((pt) => pt.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [brochures, selectedCategory, searchQuery]);

  const totalDownloads = brochures.reduce((acc, b) => acc + (Number(b.download_count) || 0), 0);
  const totalShares = brochures.reduce((acc, b) => acc + (Number(b.share_count) || 0), 0);

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0 pb-8">
        {/* Page Header */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] font-black text-[10px] uppercase border border-[#10B981]/30">
                <BookOpen className="w-3 h-3" />
                Materi Sosialisasi &amp; Edukasi BPU
              </span>
              {canCreate && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] font-bold text-[10px] border border-[#8B5CF6]/30">
                  <ShieldCheck className="w-3 h-3" />
                  {isAdmin ? 'Mode Master Admin (Kelola Semua)' : 'Mode Kontributor Koordinator'}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-2">
              Katalog Brosur &amp; Materi Edukasi BPU
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] font-medium mt-1 max-w-2xl">
              Panduan resmi kepesertaan BPU, tabel tarif PP 82/2019, script edukasi lapangan, prosedur klaim JKK/JKM, dan materi tambahan dari Admin &amp; Koordinator.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={loadBrochures}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black shadow-sm transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Tambah Materi BPU</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-4 sm:p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Total Materi Aktif</p>
              <p className="text-2xl font-black text-white mt-1 tabular-nums">{brochures.length}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
          </div>
          <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-4 sm:p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Total Unduhan Materi</p>
              <p className="text-2xl font-black text-white mt-1 tabular-nums">{totalDownloads}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300 flex items-center justify-center shrink-0">
              <Download className="w-5 h-5" />
            </div>
          </div>
          <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-4 sm:p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">Dibagikan via WhatsApp</p>
              <p className="text-2xl font-black text-white mt-1 tabular-nums">{totalShares}</p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul, tarif, klaim, atau target sektor..."
              className="w-full pl-9 pr-3 py-2.5 bg-[#18181D] text-white placeholder-[#63636E] rounded-xl border border-white/[0.08] text-xs font-bold focus:outline-none focus:border-[#10B981] transition-colors"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 lg:flex-wrap w-full lg:w-auto min-w-0 no-scrollbar">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`whitespace-nowrap px-3 py-1.5 rounded-xl border text-xs font-black transition-all shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                    : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Catalog Grid */}
        {loading ? (
          <BrochureCardsSkeleton count={6} />
        ) : filtered.length === 0 ? (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-12 text-center">
            <BookOpen className="w-12 h-12 text-[#63636E] mx-auto mb-3" />
            <p className="font-black text-sm text-white">Tidak ada materi yang cocok dengan pencarian.</p>
            <p className="text-xs text-[#A1A1AA] mt-1">Coba gunakan kata kunci lain atau pilih kategori &quot;Semua&quot;.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {filtered.map((item) => {
              const theme = THEME_MAP[item.accent_theme] || THEME_MAP.emerald;
              const manageable = canManageItem(item);
              const hasImageThumb = item.thumbnail_url && /^https?:\/\//i.test(item.thumbnail_url);

              return (
                <div
                  key={item.brochure_id}
                  className="bg-[#121216] rounded-[20px] border border-white/[0.08] flex flex-col justify-between overflow-hidden min-w-0 hover:-translate-y-0.5 hover:border-white/[0.16] transition-all"
                >
                  {/* Visual Header */}
                  <div className={`relative h-36 bg-gradient-to-br ${theme.banner} border-b border-white/[0.08] p-4 flex flex-col justify-between overflow-hidden`}>
                    {hasImageThumb && (
                      <img
                        src={item.thumbnail_url}
                        alt={item.title}
                        loading="lazy"
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        className="absolute inset-0 w-full h-full object-cover opacity-35"
                      />
                    )}
                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <span className={`px-2.5 py-1 rounded-lg border font-black text-[10px] backdrop-blur-sm ${theme.pill}`}>
                        {item.category}
                      </span>
                      {manageable && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit Materi"
                            className="w-7 h-7 rounded-lg bg-[#09090B]/70 border border-white/[0.12] text-[#D4D4D8] hover:text-white flex items-center justify-center cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === item.brochure_id}
                            onClick={() => handleDeleteMaterial(item)}
                            title="Hapus Materi"
                            className="w-7 h-7 rounded-lg bg-[#09090B]/70 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {deletingId === item.brochure_id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="relative z-10 flex items-center justify-between gap-2">
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${theme.iconBg}`}>
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="text-right min-w-0">
                        <span className="inline-block px-2 py-0.5 rounded-md bg-[#09090B]/70 border border-white/[0.08] text-[10px] font-semibold text-[#D4D4D8] truncate max-w-[175px]">
                          {item.created_by_role === 'Koordinator' ? `Koordinator: ${item.created_by_name}` : item.created_by_name || 'Materi Resmi BPJSTK'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Body Content */}
                  <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between min-w-0">
                    <div className="space-y-2 min-w-0">
                      <h3 className="font-black text-sm sm:text-base text-white leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs text-[#A1A1AA] font-medium line-clamp-3 leading-relaxed">
                        {item.summary || 'Materi resmi panduan sosialisasi dan akuisisi pekerja informal BPJSTK.'}
                      </p>

                      {(item.key_points || []).length > 0 && (
                        <ul className="space-y-1 pt-1">
                          {item.key_points.slice(0, 2).map((pt, idx) => (
                            <li key={idx} className="flex items-start gap-1.5 text-[11px] text-[#D4D4D8]">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span className="line-clamp-2">{pt}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#A1A1AA] font-bold">
                        <span className="truncate min-w-0">Target: {item.target_audience || 'Semua Sektor'}</span>
                        <span className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="inline-flex items-center gap-1"><Download className="w-3 h-3" /> {item.download_count || 0}</span>
                          <span className="inline-flex items-center gap-1"><Share2 className="w-3 h-3" /> {item.share_count || 0}</span>
                        </span>
                      </div>

                      {/* Action Buttons */}
                      <div className="grid grid-cols-3 gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setReaderItem(item)}
                          className="w-full py-2 px-2 bg-[#18181D] hover:bg-[#22222B] font-bold text-[11px] text-white rounded-xl border border-white/[0.08] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                          <span>Baca</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownload(item)}
                          disabled={downloadingId === item.brochure_id}
                          className="w-full py-2 px-2 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 font-bold text-[11px] text-white rounded-xl border border-[#8B5CF6]/30 flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {downloadingId === item.brochure_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <Download className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{downloadingId === item.brochure_id ? '...' : 'Unduh'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={sharingId === item.brochure_id}
                          onClick={() => handleShareWhatsApp(item)}
                          className="w-full py-2 px-2 bg-[#008F4C] hover:bg-[#10B981] font-bold text-[11px] text-white rounded-xl border border-white/[0.08] flex items-center justify-center gap-1 hover:text-[#09090B] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {sharingId === item.brochure_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>WA</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal 1: Built-in Reader Modal (Full Structured Material Content) */}
      <Modal
        isOpen={Boolean(readerItem)}
        onClose={() => setReaderItem(null)}
        title={readerItem?.title || 'Detail Materi BPU'}
        subtitle={readerItem ? `${readerItem.category} • Target: ${readerItem.target_audience || 'Semua Sektor'}` : ''}
        maxWidth="max-w-2xl"
        footer={
          readerItem && (
            <>
              <button
                type="button"
                onClick={() => setReaderItem(null)}
                className="px-4 py-2.5 rounded-full bg-[#121216] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={sharingId === readerItem.brochure_id}
                onClick={() => handleShareWhatsApp(readerItem)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#18181D] border border-emerald-500/35 text-xs font-bold text-emerald-300 hover:bg-emerald-500/15 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sharingId === readerItem.brochure_id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{sharingId === readerItem.brochure_id ? 'Membuka...' : 'Bagikan ke WhatsApp'}</span>
              </button>
              <button
                type="button"
                disabled={downloadingId === readerItem.brochure_id}
                onClick={() => handleDownload(readerItem)}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {downloadingId === readerItem.brochure_id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Download className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {downloadingId === readerItem.brochure_id
                    ? 'Mengunduh...'
                    : readerItem.file_name ? `Unduh ${readerItem.file_name}` : 'Unduh Panduan'}
                </span>
              </button>
            </>
          )
        }
      >
        {readerItem && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs sm:text-sm text-[#E4E4E7] leading-relaxed">
              {readerItem.summary}
            </div>

            {readerItem.file_name && (
              <div className="p-3.5 rounded-xl bg-[#18181D] border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Paperclip className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{readerItem.file_name}</p>
                    <p className="text-[11px] text-[#A1A1AA]">
                      {readerItem.file_type || 'FILE'} {readerItem.file_size_kb ? `• ${readerItem.file_size_kb} KB` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={downloadingId === readerItem.brochure_id}
                  onClick={() => handleDownload(readerItem)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#008F4C] text-white text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {downloadingId === readerItem.brochure_id && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                  <span>{downloadingId === readerItem.brochure_id ? 'Mengunduh...' : 'Unduh File'}</span>
                </button>
              </div>
            )}

            {(readerItem.key_points || []).length > 0 && (
              <div className="rounded-2xl bg-[#18181D] border border-white/[0.08] p-4 space-y-2.5">
                <p className="text-[11px] font-black uppercase tracking-wider text-emerald-400">
                  Poin Kunci Sosialisasi
                </p>
                <ul className="space-y-2">
                  {readerItem.key_points.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs sm:text-sm text-[#E4E4E7] leading-relaxed">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(readerItem.content_sections || []).length > 0 ? (
              <div className="space-y-3">
                {readerItem.content_sections.map((sec, i) => (
                  <div key={i} className="rounded-2xl bg-[#18181D] border border-white/[0.08] p-4 space-y-1.5">
                    <h4 className="text-xs sm:text-sm font-black text-white">{sec.heading}</h4>
                    <p className="text-xs sm:text-sm text-[#D4D4D8] whitespace-pre-line leading-relaxed">{sec.body}</p>
                  </div>
                ))}
              </div>
            ) : readerItem.content_body ? (
              <div className="rounded-2xl bg-[#18181D] border border-white/[0.08] p-4 text-xs sm:text-sm text-[#D4D4D8] whitespace-pre-line leading-relaxed">
                {readerItem.content_body}
              </div>
            ) : null}

            <div className="text-[11px] text-[#71717A] flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
              <span>Kontributor: <strong className="text-[#D4D4D8]">{readerItem.created_by_name}</strong> ({readerItem.created_by_role})</span>
              <span>Diunduh {readerItem.download_count || 0}× • Dibagikan {readerItem.share_count || 0}×</span>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal 2: Create / Edit Brochure Material (Administrator & Koordinator) */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingItem ? 'Edit Materi Katalog BPU' : 'Tambah Materi Baru ke Katalog BPU'}
        subtitle="Materi langsung tampil dinamis untuk seluruh peserta magang dan dapat dibaca maupun diunduh."
        maxWidth="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2.5 rounded-full bg-[#121216] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="brochure-material-form"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
              <span>{saving ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Terbitkan Materi'}</span>
            </button>
          </>
        }
      >
        <form id="brochure-material-form" onSubmit={handleSaveMaterial} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-white mb-1.5">Judul Materi / Brosur *</label>
            <input
              type="text"
              required
              value={formState.title}
              onChange={(e) => setFormState((p) => ({ ...p, title: e.target.value }))}
              placeholder="Contoh: Panduan Tarif & Manfaat BPU Pekerja UMKM 2026"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <NeoSelect
              label="Kategori Materi"
              value={formState.category}
              onChange={(e) => setFormState((p) => ({ ...p, category: e.target.value }))}
              options={[
                { value: 'Brosur Resmi', label: 'Brosur Resmi' },
                { value: 'Infografis', label: 'Infografis' },
                { value: 'Materi Edukasi Lapangan', label: 'Materi Edukasi Lapangan' },
                { value: 'Panduan Klaim & Teknis', label: 'Panduan Klaim & Teknis' }
              ]}
            />

            <NeoSelect
              label="Tema Warna Kartu"
              value={formState.accent_theme}
              onChange={(e) => setFormState((p) => ({ ...p, accent_theme: e.target.value }))}
              options={[
                { value: 'emerald', label: 'Hijau BPJSTK (Emerald)' },
                { value: 'violet', label: 'Ungu AI (Violet)' },
                { value: 'amber', label: 'Emas / Amber' },
                { value: 'cyan', label: 'Biru Cyan' },
                { value: 'rose', label: 'Merah / Rose' }
              ]}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-white mb-1.5">Target Audiens</label>
            <input
              type="text"
              value={formState.target_audience}
              onChange={(e) => setFormState((p) => ({ ...p, target_audience: e.target.value }))}
              placeholder="Contoh: Driver Ojol, Pedagang Pasar, Petani, UMKM"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-white mb-1.5">Ringkasan Singkat *</label>
            <textarea
              rows={2}
              value={formState.summary}
              onChange={(e) => setFormState((p) => ({ ...p, summary: e.target.value }))}
              placeholder="Ringkasan singkat isi brosur/materi untuk ditampilkan pada kartu katalog..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-white mb-1.5">Poin-Poin Kunci (1 baris = 1 poin)</label>
            <textarea
              rows={3}
              value={formState.key_points}
              onChange={(e) => setFormState((p) => ({ ...p, key_points: e.target.value }))}
              placeholder={'Iuran mulai Rp 16.800/bulan untuk JKK + JKM\nSantunan kematian Rp 42 juta\nDaftar mudah cukup dengan e-KTP'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-white mb-1.5">Isi Materi Lengkap (Dapat Dibaca Langsung di Sistem)</label>
            <textarea
              rows={4}
              value={formState.content_body}
              onChange={(e) => setFormState((p) => ({ ...p, content_body: e.target.value }))}
              placeholder="Tulis penjelasan lengkap, skrip sosialisasi, atau tabel informasi. Pisahkan bagian dengan 1 baris kosong..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-white mb-1.5">Upload File Brosur (PDF / Gambar / DOCX, Maks 5 MB)</label>
              <label className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-dashed border-white/[0.18] hover:border-emerald-500/50 cursor-pointer">
                <div className="flex items-center gap-2 min-w-0">
                  <Upload className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-xs text-[#D4D4D8] truncate">
                    {formState.attachment?.file_name || editingItem?.file_name || 'Pilih file PDF/JPG/PNG...'}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-emerald-300 shrink-0">Pilih</span>
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                  onChange={handleFilePick}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-bold text-white mb-1.5">Atau Tautan Eksternal Resmi (Opsional)</label>
              <input
                type="url"
                value={formState.file_url}
                onChange={(e) => setFormState((p) => ({ ...p, file_url: e.target.value }))}
                placeholder="https://www.bpjsketenagakerjaan.go.id/..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/60"
              />
            </div>
          </div>
        </form>
      </Modal>
    </Layout>
  );
};

export default DigitalBrochureCatalog;
