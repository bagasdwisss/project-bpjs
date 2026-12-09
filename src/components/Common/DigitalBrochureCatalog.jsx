// src/components/Common/DigitalBrochureCatalog.jsx - Digital Brochure & Socialization Materials Catalog
import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import { 
  FileText, Download, Share2, Eye, Search, Filter, 
  ExternalLink, Sparkles, CheckCircle, Smartphone, Info, BookOpen 
} from 'lucide-react';
import api from '../../services/api';
import { BrochureGridSkeleton } from './Skeleton';

const DigitalBrochureCatalog = () => {
  const [brochures, setBrochures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    loadBrochures();
  }, []);

  const loadBrochures = async () => {
    setLoading(true);
    try {
      const res = await api.get('/brochures');
      if (res.data?.success) {
        setBrochures(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to load brochures:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (brochure) => {
    try {
      await api.post(`/brochures/${brochure.brochure_id}/stats`, { type: 'download' });
      window.open(brochure.file_url, '_blank');
      // Update local count
      setBrochures(prev => prev.map(b => 
        b.brochure_id === brochure.brochure_id ? { ...b, download_count: (b.download_count || 0) + 1 } : b
      ));
    } catch (e) {
      window.open(brochure.file_url, '_blank');
    }
  };

  const handleShareWhatsApp = async (brochure) => {
    try {
      await api.post(`/brochures/${brochure.brochure_id}/stats`, { type: 'share' });
      const text = encodeURIComponent(
        `*Informasi Resmi Program BPJSTK (Bukan Penerima Upah)*\n\n` +
        `📋 *${brochure.title}*\n` +
        `${brochure.summary || ''}\n\n` +
        `🔗 Lihat Materi & Brosur Lengkap:\n${brochure.file_url}\n\n` +
        `_Diterbitkan oleh BPJS Ketenagakerjaan (BPJSTK)_`
      );
      window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
      setBrochures(prev => prev.map(b => 
        b.brochure_id === brochure.brochure_id ? { ...b, share_count: (b.share_count || 0) + 1 } : b
      ));
    } catch (e) {
      // fallback
    }
  };

  const categories = ['Semua', 'Brosur Resmi', 'Infografis', 'Materi Edukasi Lapangan'];

  const filtered = brochures.filter(b => {
    const matchCat = selectedCategory === 'Semua' || b.category === selectedCategory;
    const matchSearch = searchQuery === '' || 
      b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.summary && b.summary.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (b.target_audience && b.target_audience.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchCat && matchSearch;
  });

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] font-black text-[10px] uppercase border border-[#10B981]/30">
                Materi Sosialisasi Lapangan
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-1">
              Katalog Digital &amp; Materi Edukasi BPU
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] font-medium mt-1">
              Brosur resmi, infografis tarif, dan panduan komunikasi lapangan BPJSTK
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-black bg-[#121216] px-3.5 py-2 rounded-xl border border-white/[0.08] tabular-nums">
              {brochures.length} Materi Tersedia
            </span>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari materi sosialisasi..."
              className="w-full pl-9 pr-3 py-2.5 bg-[#18181D] text-white placeholder-[#63636E] rounded-xl border border-white/[0.08] text-xs font-bold focus:outline-none focus:border-[#10B981] transition-colors"
            />
          </div>

          {/* Categories */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 lg:flex-wrap w-full lg:w-auto min-w-0 no-scrollbar">
            {categories.map(cat => (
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
          <BrochureGridSkeleton count={6} />
        ) : filtered.length === 0 ? (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-12 text-center">
            <BookOpen className="w-12 h-12 text-[#63636E] mx-auto mb-3" />
            <p className="font-black text-sm text-white">Tidak ada materi yang cocok dengan pencarian.</p>
            <p className="text-xs text-[#A1A1AA] mt-1">Coba gunakan kata kunci lain atau pilih kategori &quot;Semua&quot;.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
            {filtered.map(item => (
              <div
                key={item.brochure_id}
                className="bg-[#121216] rounded-[20px] border border-white/[0.08] flex flex-col justify-between overflow-hidden min-w-0 hover:-translate-y-0.5 hover:border-white/[0.15] transition-all"
              >
                {/* Header Image / Thumbnail */}
                <div className="relative h-44 bg-[#18181D] border-b border-white/[0.08] overflow-hidden flex items-center justify-center">
                  <FileText className="w-10 h-10 text-[#63636E]/40" />
                  <img
                    src={item.thumbnail_url || item.file_url}
                    alt={item.title}
                    loading="lazy"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3 z-10">
                    <span className="px-2.5 py-1 rounded-lg bg-[#09090B]/80 backdrop-blur-sm text-white font-black text-[10px] border border-white/[0.12]">
                      {item.category}
                    </span>
                  </div>
                </div>

                {/* Body Content */}
                <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between min-w-0">
                  <div className="min-w-0">
                    <h3 className="font-black text-sm text-white leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-[11px] text-[#A1A1AA] font-medium mt-1.5 line-clamp-3">
                      {item.summary || 'Materi resmi panduan sosialisasi dan akuisisi pekerja informal BPJSTK.'}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#A1A1AA] font-bold">
                      <span className="truncate min-w-0">Target: {item.target_audience || 'Semua Sektor'}</span>
                      <span className="flex items-center gap-1 shrink-0 tabular-nums">
                        <Download className="w-3 h-3" /> {item.download_count || 0}
                      </span>
                    </div>

                    {/* Action Buttons */}
                    <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleDownload(item)}
                        className="w-full py-2 px-2.5 bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 font-black text-xs text-white rounded-xl border border-white/[0.08] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>Buka / Unduh</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleShareWhatsApp(item)}
                        className="w-full py-2 px-2.5 bg-[#008F4C] hover:bg-[#10B981] font-black text-xs text-white rounded-xl border border-white/[0.08] flex items-center justify-center gap-1.5 hover:text-[#09090B] transition-colors cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Kirim WA</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

      </div>
    </Layout>
  );
};

export default DigitalBrochureCatalog;
