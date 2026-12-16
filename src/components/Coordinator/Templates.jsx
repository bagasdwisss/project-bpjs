import React, { useState, useEffect, useContext } from 'react';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import NeoSelect from '../Common/NeoSelect';
import { TemplateCardsSkeleton } from '../Common/PageSkeletons';
import {
  FileText,
  Download,
  Plus,
  Search,
  Trash2,
  Award,
  FileSpreadsheet,
  Mail,
  X,
  Clock,
  Layers,
  Upload,
  RefreshCw,
  Folder,
  Loader2
} from 'lucide-react';

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024; // 3 MB limit for reliable serverless base64 transport

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat.'));
    reader.readAsDataURL(file);
  });

const Templates = () => {
  const { user } = useContext(AuthContext);
  const { toast, confirm } = useToast();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTemplate, setNewTemplate] = useState({
    name: '',
    category: 'forms',
    description: ''
  });
  const [selectedFile, setSelectedFile] = useState(null);

  const fetchTemplates = async () => {
    try {
      setLoading(true);
      const res = await api.get('/documents?scope=templates', { skipCache: true });
      const rows = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : []);
      setTemplates(rows);
    } catch (err) {
      console.error('Error fetching templates:', err);
      toast.error('Gagal memuat daftar template dari server.');
      setTemplates([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  useEffect(() => {
    if (!showCreateModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) setShowCreateModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreateModal, submitting]);

  const categories = [
    { id: 'all', label: 'Semua Template' },
    { id: 'forms', label: 'Formulir Evaluasi' },
    { id: 'certificates', label: 'Template Sertifikat' },
    { id: 'reports', label: 'Format Laporan' },
    { id: 'letters', label: 'Surat Tugas' },
    { id: 'templates', label: 'Template Umum' }
  ];

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error('Ukuran berkas maksimal 3 MB. Kompres berkas terlebih dahulu.');
      e.target.value = '';
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!newTemplate.name.trim()) {
      setNewTemplate((prev) => ({
        ...prev,
        name: file.name.replace(/\.[^.]+$/, '')
      }));
    }
  };

  const resetModalForm = () => {
    setNewTemplate({ name: '', category: 'forms', description: '' });
    setSelectedFile(null);
    setShowCreateModal(false);
  };

  const handleCreateTemplate = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!newTemplate.name.trim()) {
      toast.warning('Nama template wajib diisi.');
      return;
    }
    if (!selectedFile) {
      toast.warning('Unggah berkas template (PDF, DOCX, XLSX, PPTX, TXT, atau Gambar) terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const fileDataUri = await readFileAsDataUrl(selectedFile);
      const ext = selectedFile.name.includes('.') ? selectedFile.name.split('.').pop().toUpperCase() : 'PDF';
      const hasExt = /\.[a-z0-9]{2,5}$/i.test(newTemplate.name.trim());
      const finalFileName = hasExt ? newTemplate.name.trim() : `${newTemplate.name.trim()}.${ext.toLowerCase()}`;

      const res = await api.post('/documents/upload', {
        file_name: finalFileName,
        category: newTemplate.category,
        description: newTemplate.description.trim() || `Template resmi (${newTemplate.category})`,
        file_data: fileDataUri,
        file_type: ext,
        file_size_kb: Math.max(1, Math.round(selectedFile.size / 1024))
      });

      if (res.data?.success) {
        toast.success(`Template "${finalFileName}" berhasil disimpan ke database!`);
        resetModalForm();
        await fetchTemplates();
      } else {
        toast.error(res.data?.message || 'Gagal menyimpan template.');
      }
    } catch (err) {
      toast.error('Gagal mengunggah template: ' + (err.response?.data?.message || err.message));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadTemplate = async (template) => {
    if (downloadingId) return;
    setDownloadingId(template.id);
    try {
      const response = await api.get(`/documents/${template.id}/download`, {
        responseType: 'blob',
        skipCache: true
      });
      const blob = new Blob([response.data], {
        type: response.headers?.['content-type'] || 'application/octet-stream'
      });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const disposition = response.headers?.['content-disposition'] || '';
      const matchedName = disposition.match(/filename="?([^"]+)"?/i)?.[1];
      link.download = matchedName || template.fileName || template.name || 'template_bpjstk';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

      // Reflect live incremented download counter in UI immediately
      setTemplates((prev) =>
        prev.map((item) =>
          item.id === template.id
            ? { ...item, downloadCount: (item.downloadCount || 0) + 1 }
            : item
        )
      );
      toast.success(`Berhasil mengunduh "${template.name}".`);
    } catch (err) {
      toast.error('Gagal mengunduh template: ' + (err.response?.data?.message || err.message));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteTemplate = async (template) => {
    if (deletingId) return;
    const ok = await confirm({
      title: 'Hapus Template Dokumen',
      message: `Apakah Anda yakin ingin menghapus template "${template.name}" secara permanen dari database?`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;

    try {
      setDeletingId(template.id);
      const res = await api.delete(`/documents/${template.id}`);
      if (res.data?.success) {
        setTemplates((prev) => prev.filter((t) => t.id !== template.id));
        toast.success(`Template "${template.name}" berhasil dihapus.`);
      } else {
        toast.error(res.data?.message || 'Gagal menghapus template.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Tidak dapat menghapus template ini.');
    } finally {
      setDeletingId(null);
    }
  };

  const getCategoryConfig = (category) => {
    switch (category) {
      case 'forms':
        return {
          icon: <FileSpreadsheet className="w-5 h-5 text-[#F59E0B]" />,
          bg: 'bg-[#F59E0B]/12 border-[#F59E0B]/30',
          badge: 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30',
          label: 'Formulir'
        };
      case 'certificates':
        return {
          icon: <Award className="w-5 h-5 text-[#E85432]" />,
          bg: 'bg-[#E85432]/12 border-[#E85432]/30',
          badge: 'bg-[#E85432]/15 text-[#E85432] border-[#E85432]/30',
          label: 'Sertifikat'
        };
      case 'reports':
        return {
          icon: <FileText className="w-5 h-5 text-[#10B981]" />,
          bg: 'bg-[#10B981]/12 border-[#10B981]/30',
          badge: 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30',
          label: 'Laporan'
        };
      case 'templates':
        return {
          icon: <Folder className="w-5 h-5 text-[#38BDF8]" />,
          bg: 'bg-[#38BDF8]/12 border-[#38BDF8]/30',
          badge: 'bg-[#38BDF8]/15 text-[#38BDF8] border-[#38BDF8]/30',
          label: 'Template Umum'
        };
      default:
        return {
          icon: <Mail className="w-5 h-5 text-[#A78BFA]" />,
          bg: 'bg-[#8B5CF6]/12 border-[#8B5CF6]/30',
          badge: 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30',
          label: 'Surat'
        };
    }
  };

  const isAdmin = user?.role === 'Administrator' || user?.role_id === 3;

  const filteredTemplates = templates.filter((template) => {
    const matchesCategory = selectedCategory === 'all' || template.category === selectedCategory;
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      String(template.name || '').toLowerCase().includes(q) ||
      String(template.description || '').toLowerCase().includes(q) ||
      String(template.uploadedBy || '').toLowerCase().includes(q);
    return matchesCategory && matchesSearch;
  });

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">

        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#10B981]/15 text-[#10B981] shrink-0">
                <Layers className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Pusat Aset &amp; Berkas</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Pusat Template Dokumen</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Unggah, kelola, dan distribusikan berkas template resmi (format laporan, formulir evaluasi, dan surat dinas) secara tersinkronisasi di database BPJSTK.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start lg:self-auto">
            <button
              type="button"
              onClick={fetchTemplates}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-white text-xs font-bold hover:bg-[#1E1E24] transition whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] transition shadow-sm whitespace-nowrap shrink-0 cursor-pointer hover:text-[#09090B]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Unggah Template Baru</span>
            </button>
          </div>
        </div>

        {/* Filter Pills and Search */}
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0 no-scrollbar">
            {categories.map((c) => (
              <button
                type="button"
                key={c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer border ${
                  selectedCategory === c.id
                    ? 'bg-[#008F4C] border-[#10B981]/50 text-white shadow-sm'
                    : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-[#63636E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama berkas atau deskripsi..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[42px] pl-10 pr-4 py-2.5 bg-[#121216] border border-white/[0.08] rounded-full text-xs sm:text-sm font-medium text-white placeholder-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 transition shadow-sm"
            />
          </div>
        </div>

        {/* Templates Grid */}
        {loading ? (
          <TemplateCardsSkeleton count={6} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 items-stretch">
            {filteredTemplates.length === 0 ? (
              <div className="col-span-full bg-[#121216] rounded-[20px] border border-white/[0.08] p-12 text-center shadow-sm">
                <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-[#63636E]">
                  <FileText className="w-5 h-5" />
                </div>
                <h4 className="text-sm font-bold text-white">Belum ada template pada kategori ini</h4>
                <p className="text-xs text-[#63636E] mt-1">
                  Klik &ldquo;Unggah Template Baru&rdquo; untuk menambahkan berkas resmi yang langsung dapat diunduh oleh peserta.
                </p>
              </div>
            ) : (
              filteredTemplates.map((template) => {
                const cfg = getCategoryConfig(template.category);
                const canDelete = isAdmin || Number(template.user_id) === Number(user?.user_id);
                const dateText = template.uploadedAt
                  ? new Date(template.uploadedAt).toLocaleDateString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric'
                    })
                  : '-';

                return (
                  <div
                    key={template.id}
                    className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] shadow-sm hover:border-white/[0.15] transition-all flex flex-col justify-between gap-4 min-w-0"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className={`p-3 rounded-2xl border ${cfg.bg} shrink-0 flex items-center justify-center`}>
                        {cfg.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${cfg.badge}`}>
                            {cfg.label}
                          </span>
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#18181D] text-[#A1A1AA] border border-white/[0.08] uppercase">
                            {template.fileType || 'FILE'} • {template.fileSize || '0 KB'}
                          </span>
                        </div>
                        <h3 className="font-bold text-white text-sm leading-snug line-clamp-2 break-words" title={template.name}>
                          {template.name}
                        </h3>
                        {template.description && (
                          <p className="text-xs text-[#A1A1AA] mt-1 line-clamp-2 break-words">
                            {template.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/[0.08] space-y-3">
                      <div className="text-xs text-[#63636E] flex items-center justify-between gap-2 font-medium tabular-nums">
                        <span className="flex items-center gap-1.5 min-w-0 truncate" title={`Diunggah oleh ${template.uploadedBy || '-'}`}>
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{dateText} • {template.uploadedBy || 'Staf'}</span>
                        </span>
                        <span className="font-bold text-[#A1A1AA] shrink-0">
                          {template.downloadCount || 0}x diunduh
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadTemplate(template)}
                          disabled={downloadingId === template.id}
                          className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#008F4C] hover:bg-[#10B981] text-white rounded-full text-xs font-bold transition-all shadow-sm hover:text-[#09090B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {downloadingId === template.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <Download className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{downloadingId === template.id ? 'Mengunduh...' : 'Unduh Dokumen'}</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === template.id}
                            onClick={() => handleDeleteTemplate(template)}
                            aria-label={`Hapus template ${template.name}`}
                            className="w-10 h-10 inline-flex items-center justify-center text-[#E85432] bg-[#E85432]/10 hover:bg-[#E85432]/20 rounded-full border border-[#E85432]/25 transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Hapus template"
                          >
                            {deletingId === template.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Upload / Create Template Modal */}
        {showCreateModal && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-[120] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Unggah Template Dokumen"
            onClick={(e) => { if (e.target === e.currentTarget && !submitting) resetModalForm(); }}
          >
            <div className="bg-[#121216] rounded-[22px] sm:rounded-[26px] max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-white/[0.08] animate-in fade-in zoom-in-95 duration-200">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white truncate">Unggah Template Dokumen</h3>
                    <p className="text-xs text-[#A1A1AA] truncate">Tersimpan di database &amp; langsung dapat diunduh peserta</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !submitting && resetModalForm()}
                  aria-label="Tutup dialog"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form id="create-template-form" onSubmit={handleCreateTemplate} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">Nama Template</label>
                  <input
                    type="text"
                    required
                    value={newTemplate.name}
                    onChange={(e) => setNewTemplate({ ...newTemplate, name: e.target.value })}
                    placeholder="Contoh: Format Lembar Pengesahan Lapangan"
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981]/40 transition"
                  />
                </div>

                <NeoSelect
                  label="Kategori Dokumen"
                  value={newTemplate.category}
                  onChange={(e) => setNewTemplate({ ...newTemplate, category: e.target.value })}
                  placeholder=""
                  searchable={false}
                  options={[
                    { value: 'forms', label: 'Formulir Evaluasi' },
                    { value: 'certificates', label: 'Template Sertifikat' },
                    { value: 'reports', label: 'Format Laporan' },
                    { value: 'letters', label: 'Surat Tugas & Keterangan' },
                    { value: 'templates', label: 'Template Umum' }
                  ]}
                />

                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">Deskripsi Singkat (Opsional)</label>
                  <textarea
                    rows={2}
                    value={newTemplate.description}
                    onChange={(e) => setNewTemplate({ ...newTemplate, description: e.target.value })}
                    placeholder="Jelaskan kegunaan template atau petunjuk pengisian..."
                    className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-medium text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981]/40 transition resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">Berkas Template (Maks. 3 MB)</label>
                  <input
                    type="file"
                    required
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.png,.jpg,.jpeg"
                    onChange={handleFileChange}
                    className="w-full text-xs text-white file:mr-3 file:py-2 file:px-4 file:rounded-full file:border file:border-[#10B981]/40 file:text-xs file:font-bold file:bg-[#008F4C] file:text-white hover:file:bg-[#10B981] hover:file:text-[#09090B] cursor-pointer"
                  />
                  {selectedFile && (
                    <p className="text-[11px] text-[#10B981] mt-1.5 font-semibold truncate">
                      Berkas dipilih: {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
                    </p>
                  )}
                </div>
              </form>

              <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={resetModalForm}
                  disabled={submitting}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  form="create-template-form"
                  disabled={submitting}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold transition shadow-sm hover:text-[#09090B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{submitting ? 'Mengunggah...' : 'Simpan & Publikasikan'}</span>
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

export default Templates;
