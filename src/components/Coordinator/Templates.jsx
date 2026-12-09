import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import { useToast } from '../../context/ToastContext';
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
  Layers
} from 'lucide-react';

const defaultTemplates = [
  {
    id: 1,
    name: 'Formulir Penilaian Evaluasi Akhir Magang',
    category: 'forms',
    lastModified: '2026-01-10',
    status: 'active',
    usageCount: 156,
  },
  {
    id: 2,
    name: 'Template Sertifikat Kelulusan Resmi BPJSTK',
    category: 'certificates',
    lastModified: '2026-01-05',
    status: 'active',
    usageCount: 89,
  },
  {
    id: 3,
    name: 'Format Laporan Mingguan Kunjungan BPU',
    category: 'reports',
    lastModified: '2025-12-28',
    status: 'active',
    usageCount: 245,
  },
  {
    id: 4,
    name: 'Surat Tugas Kunjungan Sosialisasi Lapangan',
    category: 'letters',
    lastModified: '2025-12-15',
    status: 'draft',
    usageCount: 42,
  }
];

const Templates = () => {
  const { toast, confirm } = useToast();
  const [templates, setTemplates] = useState(() => {
    try {
      const saved = localStorage.getItem('bpjs_templates');
      return saved ? JSON.parse(saved) : defaultTemplates;
    } catch (e) {
      console.warn('Failed to parse saved templates:', e);
      return defaultTemplates;
    }
  });

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTemplate, setNewTemplate] = useState({ name: '', category: 'forms', status: 'active' });

  useEffect(() => {
    localStorage.setItem('bpjs_templates', JSON.stringify(templates));
  }, [templates]);

  useEffect(() => {
    if (!showCreateModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setShowCreateModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showCreateModal]);

  const categories = [
    { id: 'all', label: 'Semua Template' },
    { id: 'forms', label: 'Formulir Evaluasi' },
    { id: 'certificates', label: 'Template Sertifikat' },
    { id: 'reports', label: 'Format Laporan' },
    { id: 'letters', label: 'Surat Tugas' },
  ];

  const handleCreateTemplate = (e) => {
    e.preventDefault();
    if (!newTemplate.name.trim()) return;

    const created = {
      id: Date.now(),
      name: newTemplate.name.trim(),
      category: newTemplate.category,
      lastModified: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }),
      status: newTemplate.status,
      usageCount: 0
    };

    setTemplates([created, ...templates]);
    setNewTemplate({ name: '', category: 'forms', status: 'active' });
    setShowCreateModal(false);
    toast.success(`Template "${created.name}" berhasil ditambahkan!`);
  };

  const handleDeleteTemplate = async (id, name) => {
    const ok = await confirm({
      title: 'Hapus Template Dokumen',
      message: `Apakah Anda yakin ingin menghapus template "${name}"?`,
      confirmText: 'Ya, Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    setTemplates(templates.filter((t) => t.id !== id));
    toast.success(`Template "${name}" berhasil dihapus.`);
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
      default:
        return {
          icon: <Mail className="w-5 h-5 text-[#A78BFA]" />,
          bg: 'bg-[#8B5CF6]/12 border-[#8B5CF6]/30',
          badge: 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30',
          label: 'Surat'
        };
    }
  };

  const filteredTemplates = templates.filter((template) => {
    const matchesCategory = selectedCategory === 'all' || template.category === selectedCategory;
    const matchesSearch = template.name.toLowerCase().includes(searchQuery.toLowerCase());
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
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Pusat Aset & Berkas</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Pusat Template Dokumen</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">Kelola dan unduh template resmi format laporan, formulir evaluasi, dan surat dinas BPJSTK</p>
          </div>
          
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] transition shadow-sm self-start lg:self-auto whitespace-nowrap shrink-0 cursor-pointer hover:text-[#09090B]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tambah Template Baru</span>
          </button>
        </div>

        {/* Filter Pills and Search */}
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          {/* Horizontal scrollable pills */}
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

          {/* Search box */}
          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-[#63636E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama berkas template..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-[42px] pl-10 pr-4 py-2.5 bg-[#121216] border border-white/[0.08] rounded-full text-xs sm:text-sm font-medium text-white placeholder-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 transition shadow-sm"
            />
          </div>
        </div>

        {/* Templates Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 items-stretch">
          {filteredTemplates.length === 0 ? (
            <div className="col-span-full bg-[#121216] rounded-[20px] border border-white/[0.08] p-12 text-center shadow-sm">
              <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-[#63636E]">
                <FileText className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-white">Tidak ada template yang cocok</h4>
              <p className="text-xs text-[#63636E] mt-1">Coba gunakan kata kunci pencarian lain atau ganti kategori.</p>
            </div>
          ) : (
            filteredTemplates.map((template) => {
              const cfg = getCategoryConfig(template.category);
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
                        {template.status === 'draft' && (
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#18181D] text-[#A1A1AA] border border-white/[0.08]">
                            Draft
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-white text-sm leading-snug line-clamp-2 break-words">
                        {template.name}
                      </h3>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/[0.08] space-y-3">
                    <div className="text-xs text-[#63636E] flex items-center justify-between gap-2 font-medium tabular-nums">
                      <span className="flex items-center gap-1.5 min-w-0 truncate">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{template.lastModified}</span>
                      </span>
                      <span className="font-bold text-[#A1A1AA] shrink-0">
                        {template.usageCount}x diunduh
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toast.info(`Mengunduh berkas template: ${template.name}`)}
                        className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#008F4C] hover:bg-[#10B981] text-white rounded-full text-xs font-bold transition-all shadow-sm hover:text-[#09090B] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>Unduh Dokumen</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(template.id, template.name)}
                        aria-label={`Hapus template ${template.name}`}
                        className="w-10 h-10 inline-flex items-center justify-center text-[#E85432] bg-[#E85432]/10 hover:bg-[#E85432]/20 rounded-full border border-[#E85432]/25 transition-colors shrink-0 cursor-pointer"
                        title="Hapus template"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Create Modal */}
        {showCreateModal && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-[120] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Tambah Template Dokumen"
            onClick={(e) => { if (e.target === e.currentTarget) setShowCreateModal(false); }}
          >
            <div className="bg-[#121216] rounded-[22px] sm:rounded-[26px] max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-white/[0.08] animate-in fade-in zoom-in-95 duration-200">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white truncate">Tambah Template Dokumen</h3>
                    <p className="text-xs text-[#A1A1AA] truncate">Tambahkan berkas format baru untuk peserta</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setShowCreateModal(false)}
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

                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">Kategori Dokumen</label>
                  <select
                    value={newTemplate.category}
                    onChange={(e) => setNewTemplate({ ...newTemplate, category: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981]/40 transition cursor-pointer"
                  >
                    <option value="forms">Formulir Evaluasi</option>
                    <option value="certificates">Template Sertifikat</option>
                    <option value="reports">Format Laporan</option>
                    <option value="letters">Surat Tugas &amp; Keterangan</option>
                  </select>
                </div>
              </form>

              <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  form="create-template-form"
                  className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold transition shadow-sm hover:text-[#09090B] cursor-pointer"
                >
                  Simpan Template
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