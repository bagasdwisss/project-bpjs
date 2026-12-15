// src/components/Common/HtmlDocumentPreviewModal.jsx
// Popup-blocker-safe, strict-CSP-compliant Document Preview, Print (PDF), and Direct Download Modal
import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Download, FileText } from 'lucide-react';

const HtmlDocumentPreviewModal = ({
  isOpen,
  onClose,
  title = 'Pratinjau Dokumen Resmi',
  subtitle = 'Cetak sebagai PDF atau unduh berkas HTML resmi BPJS Ketenagakerjaan',
  htmlContent = '',
  downloadFilename = 'dokumen-bpjstk.html'
}) => {
  const iframeRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !htmlContent) return null;

  // Strip inline <style> blocks and style="..." attributes ONLY for in-app iframe preview
  // so strict CSP (style-src 'self') emits zero violations while /assets/print-document.css styles the document.
  // The full raw htmlContent (with embedded styles) is preserved for offline HTML downloads.
  const cspSafePreviewHtml = String(htmlContent)
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/\sstyle\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');

  const handlePrint = () => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
      }
    } catch (err) {
      console.error('Gagal memicu pencetakan dokumen:', err);
    }
  };

  const handleDownload = () => {
    try {
      const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadFilename.endsWith('.html') ? downloadFilename : `${downloadFilename}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      console.error('Gagal mengunduh berkas dokumen:', err);
    }
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[130] bg-[#09090B]/82 backdrop-blur-[8px] flex items-center justify-center p-2 sm:p-4 overflow-hidden overscroll-contain animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-[#121216] border border-white/[0.1] rounded-[22px] max-w-5xl w-full h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 bg-[#121216]">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-white truncate">{title}</h3>
              <p className="text-[11px] text-[#A1A1AA] truncate">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.1] text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
              <span className="hidden sm:inline">Unduh HTML</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Cetak / Simpan PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau dokumen"
              className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Printable Document Preview Frame */}
        <div className="flex-1 min-h-0 bg-[#18181D] p-2 sm:p-4 overflow-hidden">
          <iframe
            ref={iframeRef}
            title={title}
            srcDoc={cspSafePreviewHtml}
            className="w-full h-full bg-white rounded-xl border border-white/[0.12] shadow-lg"
          />
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

export default HtmlDocumentPreviewModal;
