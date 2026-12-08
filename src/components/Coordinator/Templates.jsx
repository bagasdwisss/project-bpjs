import React, { useState, useEffect } from 'react';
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
      <div className="space-y-6 w-full">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#10B981]/15 text-[#10B981] shrink-0">
                <Layers className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Pusat Aset & Berkas</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Pusat Template Dokumen</h1>
            <p className="text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">Kelola dan unduh template resmi format laporan, formulir evaluasi, dan surat dinas BPJSTK</p>
          </div>
          
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] transition shadow-sm self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer hover:text-[#09090B]"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Tambah Template Baru</span>
          </button>
        </div>

        {/* Filter Pills and Search */}
        <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
          {/* Horizontal scrollable pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all shadow-sm ${
                  selectedCategory === c.id
                    ? 'bg-[#18181D] text-white shadow-sm'
                    : 'bg-[#121216] border border-white/[0.08] text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-white'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* Search box */}
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[#63636E] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari nama berkas template..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-[#121216] border border-white/[0.08] rounded-full text-xs sm:text-sm font-medium text-white placeholder-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 transition shadow-sm"
            />
          </div>
        </div>

        {/* Templates Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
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
                  className="bg-[#121216] p-5 sm:p-6 rounded-[20px] border border-white/[0.08] shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-4"
                >
                  <div className="flex items-start gap-3.5">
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
                      <h3 className="font-bold text-white text-sm leading-snug line-clamp-2">
                        {template.name}
                      </h3>
                    </div>
                  </div>

                  <div className="text-xs text-[#63636E] pt-3 border-t border-white/[0.08] flex items-center justify-between font-medium">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {template.lastModified}
                    </span>
                    <span className="font-bold text-[#A1A1AA]">
                      {template.usageCount}x diunduh
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      onClick={() => toast.info(`Mengunduh berkas template: ${template.name}`)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 bg-[#008F4C] hover:bg-[#10B981] text-white rounded-full text-xs font-bold transition-all shadow-sm hover:text-[#09090B]"
                    >
                      <Download className="w-3.5 h-3.5" /> Unduh Dokumen
                    </button>
                    <button
                      onClick={() => handleDeleteTemplate(template.id, template.name)}
                      className="p-2.5 text-[#E85432] hover:bg-red-50 rounded-full border border-[#E85432]/25 transition-colors"
                      title="Hapus template"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Create Modal */}
        {showCreateModal && (
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] backdrop-blur-sm z-50 flex items-center justify-center p-4 overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Tambah Template Dokumen"
            onClick={(e) => { if (e.target === e.currentTarget) setShowCreateModal(false); }}
            onKeyDown={(e) => { if (e.key === 'Escape') setShowCreateModal(false); }}
          >
            <div className="bg-[#121216] rounded-[20px] sm:rounded-[26px] max-w-md w-full max-h-[88dvh] overflow-y-auto overscroll-contain p-4 sm:p-7 shadow-2xl border border-white/[0.08] space-y-5 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white truncate">Tambah Template Dokumen</h3>
                    <p className="text-xs text-[#63636E] truncate">Tambahkan berkas format baru untuk peserta</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  aria-label="Tutup dialog"
                  className="w-9 h-9 rounded-full border border-white/[0.08] flex items-center justify-center text-[#63636E] hover:text-white hover:bg-[#1E1E24] transition shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateTemplate} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-white mb-1.5">Nama Template</label>
                  <input
                    type="text"
                    required
                    value={newTemplate.name}
                    onChange={(e) => setNewTemplate({ ...newTemplate, name: e.target.value })}
                    placeholder="Contoh: Format Lembar Pengesahan Lapangan"
                    className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-2xl text-xs font-bold text-white focus:outline-none focus:bg-[#1E1E24] transition"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">Kategori Dokumen</label>
                  <select
                    value={newTemplate.category}
                    onChange={(e) => setNewTemplate({ ...newTemplate, category: e.target.value })}
                    className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-2xl text-xs font-bold text-white focus:outline-none focus:bg-[#1E1E24] transition cursor-pointer"
                  >
                    <option value="forms">Formulir Evaluasi</option>
                    <option value="certificates">Template Sertifikat</option>
                    <option value="reports">Format Laporan</option>
                    <option value="letters">Surat Tugas &amp; Keterangan</option>
                  </select>
                </div>

                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-3 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold transition shadow-sm hover:text-[#09090B]"
                  >
                    Simpan Template
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </Layout>
  );
};

export default Templates;