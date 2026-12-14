// src/components/Common/ProofPreviewModal.jsx
// Authenticated in-app preview & download modal for BPU payment & socialization proof files.
import React, { useState, useEffect } from 'react';
import Modal from './Modal';
import api from '../../services/api';
import { Download, FileText, AlertCircle, ExternalLink } from 'lucide-react';

const ProofPreviewModal = ({ isOpen, onClose, url, title = 'Pratinjau Dokumen Bukti', subtitle = '' }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [blobUrl, setBlobUrl] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [fileName, setFileName] = useState('dokumen-bukti');

  useEffect(() => {
    if (!isOpen || !url) {
      setBlobUrl('');
      setError('');
      setMimeType('');
      return undefined;
    }

    let cancelled = false;
    let createdUrl = '';

    const loadProof = async () => {
      setLoading(true);
      setError('');
      try {
        const trimmed = String(url).trim();

        // Case 1: Legacy Data URI stored directly in DB
        if (trimmed.startsWith('data:')) {
          const commaIdx = trimmed.indexOf(',');
          const mime = trimmed.slice(5, commaIdx).split(';')[0] || 'application/octet-stream';
          const res = await fetch(trimmed);
          const blob = await res.blob();
          createdUrl = URL.createObjectURL(blob);
          if (!cancelled) {
            setMimeType(mime);
            setBlobUrl(createdUrl);
            setFileName(`bukti.${mime === 'application/pdf' ? 'pdf' : 'jpg'}`);
          }
          return;
        }

        // Case 2: Authenticated API path (/api/participant/proof-file/:id or similar)
        if (trimmed.startsWith('/api/') || trimmed.startsWith('/participant/') || trimmed.startsWith('/coordinator/')) {
          const apiPath = trimmed.startsWith('/api/') ? trimmed.slice(4) : trimmed;
          const response = await api.get(apiPath, { responseType: 'blob', skipCache: true });
          const contentType = response.headers?.['content-type'] || response.data?.type || 'application/octet-stream';
          const disp = response.headers?.['content-disposition'] || '';
          const nameMatch = disp.match(/filename="?([^"]+)"?/i);
          createdUrl = URL.createObjectURL(response.data);
          if (!cancelled) {
            setMimeType(contentType);
            setBlobUrl(createdUrl);
            setFileName(nameMatch ? decodeURIComponent(nameMatch[1]) : `bukti.${contentType.includes('pdf') ? 'pdf' : 'jpg'}`);
          }
          return;
        }

        // Case 3: External https:// link
        if (/^https?:\/\//i.test(trimmed)) {
          if (!cancelled) {
            setMimeType('external');
            setBlobUrl(trimmed);
          }
          return;
        }

        throw new Error('Format tautan dokumen tidak dikenali.');
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || err.message || 'Gagal memuat berkas bukti.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadProof();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [isOpen, url]);

  const handleDownload = () => {
    if (!blobUrl) return;
    if (mimeType === 'external') {
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const isImage = mimeType.startsWith('image/');
  const isPdf = mimeType.includes('pdf');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      maxWidth="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#121216] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] cursor-pointer"
          >
            Tutup
          </button>
          {blobUrl && !error && (
            <button
              type="button"
              onClick={handleDownload}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black cursor-pointer"
            >
              {mimeType === 'external' ? <ExternalLink className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              <span>{mimeType === 'external' ? 'Buka Tautan' : 'Unduh Dokumen'}</span>
            </button>
          )}
        </>
      }
    >
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-[#A1A1AA]">
          <div className="w-7 h-7 border-2 border-[#10B981] border-t-transparent rounded-full animate-spin" />
          <span>Memuat dokumen bukti dari server...</span>
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl bg-[#E85432]/10 border border-[#E85432]/30 text-center space-y-2">
          <AlertCircle className="w-8 h-8 text-[#E85432] mx-auto" />
          <p className="text-sm font-bold text-white">Gagal Memuat Dokumen</p>
          <p className="text-xs text-[#FCA5A5]">{error}</p>
        </div>
      ) : !blobUrl ? (
        <div className="py-12 text-center text-xs text-[#A1A1AA]">Dokumen tidak tersedia.</div>
      ) : isImage ? (
        <div className="rounded-2xl bg-[#09090B] border border-white/[0.08] p-3 flex items-center justify-center overflow-hidden">
          <img
            src={blobUrl}
            alt={title}
            className="max-h-[62dvh] max-w-full rounded-xl object-contain"
          />
        </div>
      ) : isPdf ? (
        <div className="space-y-3">
          <iframe
            src={blobUrl}
            title={title}
            className="w-full h-[60dvh] rounded-2xl border border-white/[0.08] bg-white"
          />
          <p className="text-[11px] text-[#A1A1AA] text-center">
            Jika pratinjau PDF tidak tampil pada browser perangkat Anda, klik tombol <strong>Unduh Dokumen</strong> di bawah.
          </p>
        </div>
      ) : (
        <div className="p-8 rounded-2xl bg-[#18181D] border border-white/[0.08] text-center space-y-3">
          <FileText className="w-10 h-10 text-[#10B981] mx-auto" />
          <p className="text-sm font-bold text-white">{fileName}</p>
          <p className="text-xs text-[#A1A1AA]">Klik tombol di bawah untuk mengunduh atau membuka dokumen ini.</p>
        </div>
      )}
    </Modal>
  );
};

export default ProofPreviewModal;
