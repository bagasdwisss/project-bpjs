import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, QrCode, Download, Copy, Check, Sparkles, Loader2 } from 'lucide-react';
import { drawQrToCanvas, generateQrDataUrl } from '../../utils/qrMatrix';

const QRCodeModal = ({ isOpen, onClose, user }) => {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const qrCanvasRef = useRef(null);

  const participantName = user?.full_name ||'Peserta Magang';
  const participantNim = user?.unique_id || user?.nim ||'PESERTA';
  const referralCode = `BPJSTK-BPU-${participantNim}`;
  const referralUrl = `https://bpjsketenagakerjaan.go.id/bpu/daftar?ref=${referralCode}`;

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleEsc);

    if (qrCanvasRef.current) {
      const ctx = qrCanvasRef.current.getContext('2d');
      if (ctx) {
        drawQrToCanvas(ctx, referralUrl, 0, 0, 220, { fgColor: '#09090B', bgColor: '#FFFFFF' });
      }
    }
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, referralUrl, onClose]);

  if (!isOpen) return null;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(referralUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadQR = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const dataUrl = qrCanvasRef.current
        ? qrCanvasRef.current.toDataURL('image/png')
        : await generateQrDataUrl(referralUrl, { width: 320 });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `QR_Referral_${referralCode}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('QR download failed: ', err);
    } finally {
      setDownloading(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR Code Referral BPU"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-[#09090B]/78 backdrop-blur-[8px] overflow-hidden overscroll-contain animate-in fade-in duration-150"
    >
      <div className="bg-[#121216] border border-white/[0.1] rounded-[20px] shadow-[0_24px_64px_rgba(0,0,0,0.65)] w-full max-w-md max-h-[88dvh] overflow-hidden flex flex-col">
        
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 p-4 sm:p-5 border-b border-white/[0.08] bg-[#18181D]">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#008F4C]/15 border border-[#10B981]/30 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5 text-[#10B981]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-base sm:text-lg text-white leading-tight truncate">QR Code Referral BPU</h3>
              <p className="text-[11px] sm:text-xs font-medium text-[#A1A1AA] truncate">Pendaftaran Mandiri Pekerja Informal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup QR Code"
            className="w-9 h-9 rounded-xl border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors shrink-0 touch-target cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 flex flex-col items-center text-center space-y-4">
          
          {/* Badge */}
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-xs font-bold text-[#10B981]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Referral Resmi Peserta Lapangan</span>
          </div>

          {/* QR Card Container (White Quiet Zone for Reliable Camera Scanning) */}
          <div className="p-5 bg-[#18181D] border border-white/[0.08] rounded-2xl flex flex-col items-center">
            <div className="p-2.5 rounded-xl bg-white shadow-md">
              <canvas
                ref={qrCanvasRef}
                width={220}
                height={220}
                aria-label={`QR Code ${referralCode}`}
                className="w-48 h-48 rounded-lg block"
              />
            </div>
            <div className="mt-3">
              <span className="text-[10px] uppercase font-bold text-[#63636E] tracking-wider">Kode Unik Anda</span>
              <p className="font-mono font-bold text-sm text-[#9AE636] bg-[#9AE636]/10 px-3 py-1 rounded-lg border border-[#9AE636]/30 mt-1 tabular-nums">
                {referralCode}
              </p>
            </div>
          </div>

          {/* Mentee info */}
          <div className="w-full bg-[#18181D] p-3.5 rounded-xl border border-white/[0.08] text-left text-xs space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-[#A1A1AA]">Nama Peserta:</span>
              <strong className="text-white truncate">{participantName}</strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#A1A1AA]">NIM / ID Magang:</span>
              <span className="font-mono font-bold text-white tabular-nums">{participantNim}</span>
            </div>
            <div className="flex justify-between gap-2 pt-1.5 border-t border-white/[0.06]">
              <span className="text-[#A1A1AA]">Pencatatan KPI:</span>
              <span className="text-[#F59E0B] font-bold">Input di Menu Akuisisi BPU</span>
            </div>
          </div>

          <p className="text-[11px] text-[#A1A1AA] leading-relaxed px-2">
            Perlihatkan QR ini kepada calon pekerja informal untuk membuka portal pendaftaran BPU resmi dengan kode referensi Anda (<strong className="text-white">{referralCode}</strong>). Setelah calon peserta mendaftar, catat datanya &amp; unggah bukti pembayaran di menu <strong className="text-[#10B981]">Hasil Akuisisi BPU</strong> agar masuk penilaian KPI.
          </p>

        </div>

        {/* Actions */}
        <div className="shrink-0 p-4 border-t border-white/[0.08] bg-[#18181D] grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-white/[0.1] bg-[#121216] hover:bg-[#1E1E24] font-bold text-xs text-white transition-all cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#10B981] shrink-0" />
                <span className="text-[#10B981]">Link Tersalin!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" />
                <span>Salin Tautan</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadQR}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] font-bold text-xs text-white transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Download className="w-4 h-4 shrink-0" />
            )}
            <span>{downloading ? 'Mengunduh...' : 'Unduh QR (PNG)'}</span>
          </button>
        </div>

      </div>
    </div>,
    document.body
  );
};

export default QRCodeModal;
