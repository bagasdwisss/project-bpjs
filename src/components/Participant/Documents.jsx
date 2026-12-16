import React, { useState, useEffect, useContext } from 'react';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { 
  FileText, Download, Upload, Search, Filter,
  Folder, CheckCircle, Clock, XCircle, Eye,
  FolderOpen, Archive, BookOpen, Award, Users, Loader2
} from 'lucide-react';

import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { TablePageSkeleton } from '../Common/Skeleton';

const Documents = () => {
  const { user } = useContext(AuthContext);
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [documents, setDocuments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    const fetchDocuments = async () => {
      try {
        const response = await api.get('/documents', { skipCache: true });
        const raw = response.data;
        const docList = Array.isArray(raw) ? raw : (Array.isArray(raw?.data) ? raw.data : []);
        setDocuments(docList);
      } catch (error) {
        console.error('Error fetching documents:', error);
        setDocuments([]);
      } finally {
        setLoading(false);
      }
    };
    
    fetchDocuments();
  }, []);

  const safeDocs = Array.isArray(documents) ? documents : [];

  const categories = [
    { id: 'all', label: 'Semua Dokumen', icon: FolderOpen, count: safeDocs.length },
    { id: 'guidelines', label: 'Panduan', icon: BookOpen, count: safeDocs.filter(d => d.category === 'guidelines').length },
    { id: 'submissions', label: 'Submission', icon: Upload, count: safeDocs.filter(d => d.category === 'submissions').length },
    { id: 'certificates', label: 'Sertifikat', icon: Award, count: safeDocs.filter(d => d.category === 'certificates').length },
    { id: 'materials', label: 'Materi', icon: FileText, count: safeDocs.filter(d => d.category === 'materials').length },
    { id: 'reports', label: 'Laporan', icon: Archive, count: safeDocs.filter(d => d.category === 'reports').length },
    { id: 'templates', label: 'Template', icon: Folder, count: safeDocs.filter(d => d.category === 'templates').length },
    { id: 'documentation', label: 'Dokumentasi', icon: Users, count: safeDocs.filter(d => d.category === 'documentation').length }
  ];

  const getFileIcon = (type) => {
    const normalized = String(type || '').toLowerCase().replace(/^\./, '');
    const icons = {
      pdf: <FileText className="w-6 h-6 text-[#E85432]" />,
      docx: <FileText className="w-6 h-6 text-blue-500" />,
      doc: <FileText className="w-6 h-6 text-blue-500" />,
      xlsx: <FileText className="w-6 h-6 text-green-500" />,
      xls: <FileText className="w-6 h-6 text-green-500" />,
      pptx: <FileText className="w-6 h-6 text-orange-500" />,
      png: <FileText className="w-6 h-6 text-purple-500" />,
      jpg: <FileText className="w-6 h-6 text-pink-500" />,
      jpeg: <FileText className="w-6 h-6 text-pink-500" />
    };
    return icons[normalized] || <FileText className="w-6 h-6 text-[#A1A1AA]" />;
  };

  const getStatusConfig = (status) => {
    const s = String(status || '').toLowerCase();
    const configs = {
      approved: {
        color: 'text-[#10B981] bg-[#10B981]/10 border-[#10B981]/25',
        icon: <CheckCircle className="w-3.5 h-3.5" />,
        text: 'Disetujui'
      },
      pending: {
        color: 'text-white bg-[#F59E0B]/15 border-[#F59E0B]/30',
        icon: <Clock className="w-3.5 h-3.5" />,
        text: 'Menunggu'
      },
      rejected: {
        color: 'text-[#E85432] bg-[#E85432]/10 border-[#E85432]/25',
        icon: <XCircle className="w-3.5 h-3.5" />,
        text: 'Ditolak'
      }
    };
    if (s === 'approved' || s === 'disetujui' || s === 'terverifikasi') return configs.approved;
    if (s === 'rejected' || s === 'ditolak') return configs.rejected;
    return configs.pending;
  };

  const getCategoryColor = (category) => {
    const colors = {
      guidelines: 'bg-[#8B5CF6]/15 text-white',
      submissions: 'bg-[#10B981]/15 text-white',
      certificates: 'bg-[#E85432]/15 text-white',
      materials: 'bg-[#F59E0B]/15 text-white',
      reports: 'bg-[#18181D] text-white border border-white/[0.08]',
      templates: 'bg-[#8B5CF6]/15 text-white',
      documentation: 'bg-[#E85432]/15 text-white'
    };
    return colors[category] || 'bg-[#18181D] text-white';
  };

  const handleDownload = async (docItem) => {
    if (downloadingId) return;
    const docId = docItem.id || docItem.document_id;
    const docName = docItem.name || docItem.file_name || `dokumen-${docId}.pdf`;
    setDownloadingId(docId);
    try {
      const response = await api.get(`/documents/${docId}/download`, {
        responseType: 'blob'
      });
      
      const blob = new Blob([response.data]);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = docName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      
      // Update download count in state
      setDocuments(prevDocs => 
        prevDocs.map(doc => 
          (doc.id || doc.document_id) === docId 
            ? {...doc, downloadCount: (doc.downloadCount || doc.download_count || 0) + 1} 
            : doc
        )
      );
    } catch (error) {
      console.error('Error downloading document:', error);
      toast.error(error.response?.data?.message || 'Terjadi kesalahan saat mengunduh dokumen.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleFileUpload = async (event) => {
    if (uploading) return;
    if (user?.role && (user.role.toLowerCase().includes('admin') || user.role.toLowerCase().includes('koordinator'))) {
      const file = event.target.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        toast.warning('Ukuran file maksimal 5 MB.');
        event.target.value = '';
        return;
      }

      setUploading(true);
      try {
        const fileData = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('Gagal membaca file'));
          reader.readAsDataURL(file);
        });
        const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : 'pdf';
        const res = await api.post('/documents/upload', {
          file_name: file.name,
          file_data: fileData,
          file_type: ext,
          category: selectedCategory !== 'all' ? selectedCategory : 'submissions',
          description: `Diunggah oleh ${user?.full_name || 'Pembina'}`
        });

        if (res.data.success) {
          const created = res.data.data || {};
          const normalized = {
            id: created.id || created.document_id,
            user_id: created.user_id,
            name: created.name || created.file_name || file.name,
            fileName: created.fileName || created.file_name || file.name,
            filePath: created.filePath || created.file_path,
            fileType: created.fileType || created.file_type || ext.toUpperCase(),
            fileSize: created.fileSize || `${created.file_size_kb || Math.max(1, Math.round(file.size / 1024))} KB`,
            category: created.category || (selectedCategory !== 'all' ? selectedCategory : 'submissions'),
            description: created.description || `Diunggah oleh ${user?.full_name || 'Pembina'}`,
            status: created.status || 'Disetujui',
            uploadedBy: created.uploadedBy || user?.full_name || 'Pembina',
            uploadedAt: created.uploadedAt || created.uploaded_at || new Date().toISOString(),
            downloadCount: Number(created.downloadCount ?? created.download_count ?? 0)
          };
          setDocuments(prev => [normalized, ...prev]);
          toast.success('File berhasil diupload!');
        }
      } catch (error) {
        console.error('Error uploading file:', error);
        toast.error('Gagal mengupload file: ' + (error.response?.data?.message || error.message));
      } finally {
        setUploading(false);
        event.target.value = '';
      }
    } else {
      toast.warning('Hanya admin dan koordinator yang dapat mengupload dokumen.');
      event.target.value = '';
    }
  };

  const filteredDocuments = safeDocs.filter((doc) => {
    const docName = doc?.name || '';
    const docDesc = doc?.description || '';
    const matchesCategory = selectedCategory === 'all' || doc.category === selectedCategory;
    const matchesSearch = docName.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         docDesc.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const stats = {
    total: safeDocs.length,
    approved: safeDocs.filter(d => ['approved', 'disetujui', 'terverifikasi'].includes(String(d.status || '').toLowerCase())).length,
    pending: safeDocs.filter(d => ['pending', 'menunggu'].includes(String(d.status || '').toLowerCase())).length,
    myUploads: (user?.role && (user.role.toLowerCase().includes('admin') || user.role.toLowerCase().includes('koordinator'))) 
      ? safeDocs.filter(d => d.uploadedBy === (user?.full_name || 'Peserta')).length 
      : 0
  };

  if (loading) {
    return (
      <Layout>
        <TablePageSkeleton stats={3} rows={6} cols={5} />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Basis Dokumen &amp; Modul
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Pusat unduhan materi pelatihan, panduan magang, formulir, dan penyerahan tugas resmi
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-3.5 py-1.5 rounded-full shadow-sm whitespace-nowrap shrink-0 tabular-nums">
              {safeDocs.length} Dokumen Tersedia
            </span>
          </div>
        </div>

        {/* 4 Bento Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-[20px] bg-[#F59E0B]/15 border border-white/[0.08] text-white p-4 sm:p-5 relative overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">Total Dokumen</span>
            <div className="text-3xl font-black text-white my-1 tabular-nums">{stats.total}</div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Semua Kategori</span>
          </div>

          <div className="rounded-[20px] bg-[#10B981]/15 border border-white/[0.08] text-white p-4 sm:p-5 relative overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">Disetujui</span>
            <div className="text-3xl font-black text-white my-1 tabular-nums">{stats.approved}</div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Terverifikasi</span>
          </div>

          <div className="rounded-[20px] bg-[#E85432]/15 border border-white/[0.08] text-white p-4 sm:p-5 relative overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">Menunggu</span>
            <div className="text-3xl font-black text-white my-1 tabular-nums">{stats.pending}</div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Dalam Review</span>
          </div>

          <div className="rounded-[20px] bg-[#8B5CF6]/15 border border-white/[0.08] text-white p-4 sm:p-5 relative overflow-hidden shadow-sm flex flex-col justify-between min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA]">Sertifikat</span>
            <div className="text-3xl font-black text-white my-1 tabular-nums">
              {safeDocs.filter(d => d.category === 'certificates').length}
            </div>
            <span className="text-[10px] font-bold text-[#A1A1AA]">Kelulusan &amp; Prestasi</span>
          </div>
        </div>

        {/* Search & Category Pills Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            {/* Search Input */}
            <div className="flex-1 min-w-0 w-full flex items-center bg-[#18181D] rounded-full px-3.5 py-2 border border-white/[0.08] focus-within:ring-2 focus-within:ring-[#10B981]/40">
              <div className="w-6 h-6 rounded-full bg-[#E85432]/15 flex items-center justify-center shrink-0 text-white">
                <Search className="w-3.5 h-3.5" />
              </div>
              <input
                type="text"
                placeholder="Cari berdasarkan nama dokumen, panduan, atau deskripsi..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-transparent border-none outline-none text-xs sm:text-sm text-white placeholder-[#63636E] px-3 w-full min-w-0 font-medium"
              />
            </div>

            {/* Upload Button (if admin/coordinator) */}
            {(user?.role && (user.role.toLowerCase().includes('admin') || user.role.toLowerCase().includes('koordinator'))) && (
              <label className={`shrink-0 w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] text-white rounded-full text-xs font-bold transition-all shadow-sm hover:text-[#09090B] ${uploading ? 'opacity-50 pointer-events-none cursor-wait' : 'cursor-pointer'}`}>
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{uploading ? 'Mengunggah...' : 'Unggah File'}</span>
                <input
                  type="file"
                  onChange={handleFileUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Category Filter Pills (Horizontal Scrollable) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            {categories.map((category) => {
              const Icon = category.icon;
              const isActive = selectedCategory === category.id;
              return (
                <button
                  type="button"
                  key={category.id}
                  onClick={() => setSelectedCategory(category.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 border transition-all cursor-pointer ${
                    isActive 
                      ? 'bg-[#008F4C] border-[#10B981]/50 text-white shadow-sm' 
                      : 'bg-[#18181D] text-[#A1A1AA] border-white/[0.08] hover:text-white hover:bg-[#1E1E24]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{category.label}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                    isActive ? 'bg-black/25 text-white' : 'bg-[#1E1E24] text-[#D4D4D8]'
                  }`}>
                    {category.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Documents List Bento Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm sm:text-base font-bold text-white">
              {selectedCategory === 'all' ? 'Semua Dokumen' : categories.find(c => c.id === selectedCategory)?.label}
              <span className="text-xs font-normal text-[#A1A1AA] ml-2 tabular-nums">
                ({filteredDocuments.length} berkas)
              </span>
            </h2>
            <span className="text-xs font-bold bg-[#18181D] border border-white/[0.08] text-white px-3 py-1 rounded-full shrink-0">
              PDF / Docs
            </span>
          </div>
          
          <div className="divide-y divide-white/[0.06]">
            {filteredDocuments.length > 0 ? (
              filteredDocuments.map((doc) => {
                const statusConfig = getStatusConfig(doc.status);
                
                return (
                  <div key={doc.id} className="p-4 sm:p-6 hover:bg-[#1E1E24] transition-colors">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 flex-1 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#18181D] border border-white/[0.08] flex items-center justify-center shrink-0">
                          {getFileIcon(doc.fileType || doc.file_type || doc.type)}
                        </div>
                        
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1 min-w-0">
                            <h3 className="font-bold text-sm text-white truncate min-w-0 max-w-full">{doc.name || doc.file_name}</h3>
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full shrink-0 ${getCategoryColor(doc.category)}`}>
                              {categories.find(c => c.id === doc.category)?.label || doc.category || 'Dokumen'}
                            </span>
                          </div>
                          
                          <p className="text-xs text-[#A1A1AA] mb-2 line-clamp-1">{doc.description || '-'}</p>
                          
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-3 text-[11px] text-[#63636E] tabular-nums">
                            <span>{doc.fileSize || doc.size || (doc.file_size_kb ? `${doc.file_size_kb} KB` : '-')}</span>
                            <span>•</span>
                            <span>{(doc.uploadedAt || doc.uploadDate || doc.uploaded_at || doc.created_at) ? new Date(doc.uploadedAt || doc.uploadDate || doc.uploaded_at || doc.created_at).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'}</span>
                            <span>•</span>
                            <span>{doc.uploadedBy || doc.uploaded_by_name || 'Admin BPJSTK'}</span>
                            <span>•</span>
                            <span>{doc.downloadCount ?? doc.download_count ?? 0}x diunduh</span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                        <span className={`px-2.5 py-1 text-[11px] font-bold rounded-full border flex items-center gap-1 shrink-0 ${statusConfig.color}`}>
                          {statusConfig.icon}
                          <span>{statusConfig.text}</span>
                        </span>
                        
                        <button
                          type="button"
                          disabled={downloadingId === (doc.id || doc.document_id)}
                          onClick={() => handleDownload(doc)}
                          aria-label="Unduh berkas"
                          className="w-9 h-9 bg-[#18181D] hover:bg-[#10B981] hover:text-[#09090B] border border-white/[0.08] text-white rounded-full flex items-center justify-center transition-colors touch-target cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                          title="Unduh Berkas"
                        >
                          {downloadingId === (doc.id || doc.document_id) ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Download className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-12 text-center">
                <Folder className="w-10 h-10 text-[#63636E] mx-auto mb-3" />
                <p className="text-sm font-bold text-white">Tidak ada dokumen yang ditemukan</p>
                <p className="text-xs text-[#A1A1AA] mt-1">
                  {searchQuery ? 'Coba ubah kata kunci pencarian Anda.' : 'Belum ada dokumen yang diunggah dalam kategori ini.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default Documents;