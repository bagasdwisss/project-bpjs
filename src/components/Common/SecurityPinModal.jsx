// src/components/Common/SecurityPinModal.jsx - Two-Person Rule & Master Security PIN Modal (Portal + Danger Accent)
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ShieldAlert, X, Lock, AlertTriangle, Loader2 } from 'lucide-react';
import api from '../../services/api';

const SecurityPinModal = ({
  isOpen,
  onClose,
  onSuccess,
  actionType = 'ANY',
  title = 'Otorisasi Tindakan Berisiko Tinggi',
  actionDescription
}) => {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setPin('');
      setErrorMsg(null);
      return;
    }
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    if (pin.length < 6) {
      setErrorMsg('Masukkan minimal 6-digit PIN Keamanan Master.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await api.post('/admin/security/verify-pin', { pin, action: actionType });
      if (res.data?.success && res.data?.pinToken) {
        const pinToken = res.data.pinToken;
        setPin('');
        onSuccess(pinToken);
        onClose();
      } else {
        setErrorMsg(res.data?.message || 'PIN Keamanan Master salah.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'PIN Keamanan Master tidak valid.');
    } finally {
      setLoading(false);
    }
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-[#09090B]/78 backdrop-blur-[8px] overflow-hidden animate-in fade-in duration-200 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Otorisasi PIN Keamanan'}
      onClick={(e) => { if (e.target === e.currentTarget && !loading) onClose(); }}
    >
      {/* Danger Accent Border (--status-negative #E85432) per Neo-Dark Bento Security Spec */}
      <div className="bg-[#121216] text-white w-full max-w-sm sm:max-w-md max-h-[90dvh] flex flex-col overflow-hidden rounded-[20px] border border-[#E85432]/65 shadow-[0_0_32px_rgba(232,84,50,0.22),0_20px_50px_rgba(0,0,0,0.7)]">
        {/* Header */}
        <div className="shrink-0 bg-[#E85432]/15 border-b border-[#E85432]/30 p-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-[#E85432]/20 border border-[#E85432]/50 text-[#E85432] flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-sm text-white truncate">{title}</h3>
              <p className="text-[10px] text-[#E85432] font-semibold uppercase tracking-wider truncate">
                Aturan Kontrol Ganda (Two-Person Rule)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog keamanan"
            className="w-9 h-9 rounded-lg bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white flex items-center justify-center transition-all shrink-0 touch-target cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
          <div className="bg-[#18181D] p-3.5 rounded-xl border border-[#E85432]/25 text-xs text-[#A1A1AA] leading-relaxed">
            <span className="font-semibold text-[#E85432] block mb-1">Peringatan Keamanan:</span>
            {actionDescription || 'Tindakan ini memiliki dampak tinggi pada integritas data BPJSTK. Wajib memasukkan PIN Keamanan Master administratif untuk melanjutkan.'}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#A1A1AA]">
              PIN Keamanan Master (6 Digit)
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#63636E] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                maxLength={10}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••••"
                autoFocus
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.12] text-white text-center font-mono font-semibold tracking-widest text-lg tabular-nums focus:outline-none focus:border-[#E85432] focus:ring-2 focus:ring-[#E85432]/25"
              />
            </div>
            <p className="text-[11px] text-[#63636E]">
              Masukkan PIN Keamanan Master yang telah ditetapkan Administrator. Jika belum dikonfigurasi, atur PIN di halaman <strong className="text-[#A1A1AA]">Backup &amp; Restore → PIN Keamanan Master</strong>.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#E85432]/15 border border-[#E85432]/40 text-[#FCA5A5] text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#E85432] shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:flex-1 py-2.5 px-4 rounded-xl border border-white/[0.1] font-semibold text-xs text-[#A1A1AA] bg-[#1E1E24] hover:text-white transition-all cursor-pointer"
            >
              Batalkan
            </button>
            <button
              type="submit"
              disabled={loading || pin.length < 6}
              className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-semibold text-xs text-white bg-[#E85432] hover:bg-[#d64524] shadow-[0_0_16px_rgba(232,84,50,0.35)] disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
              <span>{loading ? 'Memverifikasi...' : 'Otorisasi Tindakan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

export default SecurityPinModal;
