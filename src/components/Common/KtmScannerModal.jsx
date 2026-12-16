// src/components/Common/KtmScannerModal.jsx - Student ID (KTM) AI OCR Scanner & Autofill Modal (Portal)
import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Upload, CheckCircle2, Sparkles, X, RefreshCw, AlertCircle } from 'lucide-react';
import { extractKtmMetadata } from '../../utils/ktmOcrExtractor';

export default function KtmScannerModal({ isOpen, onClose, onAutofill }) {
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileUpload = async (e) => {
    if (processing) return;
    const file = e.target.files?.[0];
    if (!file) return;

    setProcessing(true);
    setError(null);

    const extraction = await extractKtmMetadata(file);
    setProcessing(false);
    e.target.value = '';

    if (extraction.success) {
      setResult(extraction.extractedData);
    } else {
      setError(extraction.error || 'Gagal mengekstrak data kartu mahasiswa.');
    }
  };

  const handleConfirmAutofill = () => {
    if (result && onAutofill) {
      onAutofill(result);
    }
    onClose();
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#09090B]/78 backdrop-blur-[8px] p-3 sm:p-4 overflow-hidden animate-in fade-in duration-200 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Pemindai KTM Cerdas"
      onClick={(e) => { if (e.target === e.currentTarget && !processing) onClose(); }}
    >
      <div className="bg-[#121216] text-white rounded-[20px] shadow-2xl border border-[#8B5CF6]/35 max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden overscroll-contain">
        {/* AI Electric Violet Header */}
        <div className="shrink-0 bg-[#18181D] border-b border-white/[0.08] px-4 sm:px-5 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/20 flex items-center justify-center border border-[#8B5CF6]/45 shrink-0">
              <Camera className="w-4 h-4 text-[#A78BFA]" />
            </div>
            <div className="min-w-0">
              <h4 className="font-semibold text-sm text-white truncate">Pemindai KTM Cerdas (AI OCR)</h4>
              <p className="text-[11px] text-[#A78BFA] font-medium truncate">Autofill Formulir Berbasis OCR Klien</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pemindai KTM"
            className="w-9 h-9 rounded-full bg-[#1E1E24] text-[#A1A1AA] hover:text-white flex items-center justify-center cursor-pointer shrink-0 touch-target"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {!result && (
            <div className="text-center">
              <button
                type="button"
                disabled={processing}
                onClick={() => { if (!processing) fileInputRef.current?.click(); }}
                className="w-full multiline whitespace-normal border-2 border-dashed border-[#8B5CF6]/40 rounded-2xl p-5 sm:p-8 bg-[#18181D] hover:bg-[#8B5CF6]/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex flex-col items-center justify-center gap-3"
              >
                <div className="w-12 h-12 rounded-full bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[#A78BFA] flex items-center justify-center">
                  {processing ? <RefreshCw className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">
                    {processing ? 'Memindai Foto KTM...' : 'Unggah Foto Kartu Tanda Mahasiswa (KTM)'}
                  </p>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5">Mendukung format JPG, PNG, atau WebP</p>
                </div>
              </button>
              <input
                type="file"
                ref={fileInputRef}
                disabled={processing}
                accept="image/*"
                className="hidden"
                onChange={handleFileUpload}
              />

              {processing && (
                <div className="flex items-center justify-center gap-2 mt-4 text-xs font-medium text-[#A78BFA]">
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Mengekstrak data KTM via AI Canvas OCR...</span>
                </div>
              )}

              {error && (
                <div className="mt-4 p-3 bg-[#E85432]/15 text-[#FCA5A5] text-xs rounded-xl flex items-center gap-2 border border-[#E85432]/35">
                  <AlertCircle className="w-4 h-4 text-[#E85432] shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </div>
          )}

          {result && (
            <div className="space-y-3.5">
              <div className="p-3 bg-[#10B981]/15 border border-[#10B981]/35 rounded-xl flex items-center gap-2 text-xs font-medium text-[#6EE7B7]">
                <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                <span>Data Kartu Mahasiswa Berhasil Diekstrak ({result.confidenceScore})</span>
              </div>

              <div className="bg-[#18181D] p-4 rounded-xl space-y-2.5 text-xs border border-white/[0.08]">
                <div>
                  <span className="text-[#63636E] block text-[10px] uppercase tracking-wider">NIM Mahasiswa</span>
                  <span className="font-mono font-semibold text-white text-sm tabular-nums">{result.nim}</span>
                </div>
                <div>
                  <span className="text-[#63636E] block text-[10px] uppercase tracking-wider">Nama Mahasiswa</span>
                  <span className="font-semibold text-white">{result.fullName}</span>
                </div>
                <div>
                  <span className="text-[#63636E] block text-[10px] uppercase tracking-wider">Institusi Kampus</span>
                  <span className="font-medium text-[#A1A1AA]">{result.university}</span>
                </div>
                <div>
                  <span className="text-[#63636E] block text-[10px] uppercase tracking-wider">Program Studi / Jurusan</span>
                  <span className="font-medium text-[#A1A1AA]">{result.major}</span>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  className="py-2.5 px-4 bg-[#1E1E24] hover:bg-white/10 text-[#A1A1AA] hover:text-white rounded-xl text-xs font-semibold transition-all cursor-pointer"
                >
                  Ulangi
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAutofill}
                  style={{ background: 'linear-gradient(135deg, #A78BFA 0%, #7C3AED 100%)' }}
                  className="flex-1 py-2.5 px-4 text-white rounded-xl text-xs font-semibold transition-all shadow-[0_0_16px_rgba(139,92,246,0.35)] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Terapkan ke Formulir</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
