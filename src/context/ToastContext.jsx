import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, XCircle, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const [confirmDialog, setConfirmDialog] = useState(null);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((message, type = 'info', duration = 4000) => {
    if (!message) return;
    const id = Date.now() + Math.random().toString(36).substring(2, 7);
    const newToast = { id, message, type, duration };

    setToasts((prev) => [...prev, newToast]);

    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
    return id;
  }, [removeToast]);

  const toastHelpers = useMemo(() => ({
    show: showToast,
    success: (msg, dur) => showToast(msg, 'success', dur),
    error: (msg, dur) => showToast(msg, 'error', dur),
    warning: (msg, dur) => showToast(msg, 'warning', dur),
    info: (msg, dur) => showToast(msg, 'info', dur),
  }), [showToast]);

  const confirm = useCallback((options) => {
    const opts = typeof options === 'string' ? { message: options } : (options || {});
    return new Promise((resolve) => {
      setConfirmDialog({
        title: opts.title || 'Konfirmasi Tindakan',
        message: opts.message || 'Apakah Anda yakin ingin melanjutkan tindakan ini?',
        confirmText: opts.confirmText || 'Ya, Lanjutkan',
        cancelText: opts.cancelText || 'Batal',
        type: opts.type || 'warning',
        resolve,
      });
    });
  }, []);

  // Intercept window.alert so all system alerts use this branded toast automatically
  useEffect(() => {
    const originalAlert = window.alert;

    window.alert = (message) => {
      const msgStr = typeof message === 'object' ? JSON.stringify(message) : String(message || '');
      const lower = msgStr.toLowerCase();

      let detectedType = 'info';
      if (
        lower.includes('berhasil') ||
        lower.includes('sukses') ||
        lower.includes('success') ||
        lower.includes('selesai')
      ) {
        detectedType = 'success';
      } else if (
        lower.includes('gagal') ||
        lower.includes('error') ||
        lower.includes('salah') ||
        lower.includes('tidak dapat') ||
        lower.includes('failed') ||
        lower.includes('hanya admin')
      ) {
        detectedType = 'error';
      } else if (
        lower.includes('peringatan') ||
        lower.includes('perhatian') ||
        lower.includes('harap') ||
        lower.includes('wajib') ||
        lower.includes('silakan') ||
        lower.includes('pilih') ||
        lower.includes('warning')
      ) {
        detectedType = 'warning';
      }

      showToast(msgStr, detectedType);
    };

    return () => {
      window.alert = originalAlert;
    };
  }, [showToast]);

  // Close confirmation modal on Escape key
  useEffect(() => {
    if (!confirmDialog) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        const res = confirmDialog.resolve;
        setConfirmDialog(null);
        res(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDialog]);

  const toastPortalNode = (
    <div
      className="fixed top-[72px] sm:top-[76px] left-3 right-3 sm:left-auto sm:right-5 z-[999999] flex flex-col gap-2.5 sm:w-[390px] sm:max-w-[calc(100vw-2.5rem)] pointer-events-none"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((item) => {
        let borderClass = 'border-[#8B5CF6]/55';
        let accentBar = 'bg-[#8B5CF6]';
        let IconComp = Info;
        let iconWrap = 'bg-[#1B1828] text-[#A78BFA] border-[#8B5CF6]/45';
        let badgeText = 'Informasi Sistem';
        let badgeClass = 'bg-[#1E1A2E] text-[#C4B5FD] border border-[#8B5CF6]/40';

        if (item.type === 'success') {
          borderClass = 'border-[#10B981]/55';
          accentBar = 'bg-[#10B981]';
          IconComp = CheckCircle2;
          iconWrap = 'bg-[#0F241D] text-[#10B981] border-[#10B981]/45';
          badgeText = 'Berhasil';
          badgeClass = 'bg-[#0F241D] text-[#34D399] border border-[#10B981]/40';
        } else if (item.type === 'error' || item.type === 'danger') {
          borderClass = 'border-[#E85432]/60';
          accentBar = 'bg-[#E85432]';
          IconComp = XCircle;
          iconWrap = 'bg-[#291513] text-[#F87171] border-[#E85432]/50';
          badgeText = 'Peringatan / Gagal';
          badgeClass = 'bg-[#291513] text-[#FCA5A5] border border-[#E85432]/45';
        } else if (item.type === 'warning') {
          borderClass = 'border-[#F59E0B]/55';
          accentBar = 'bg-[#F59E0B]';
          IconComp = AlertTriangle;
          iconWrap = 'bg-[#261E10] text-[#FBBF24] border-[#F59E0B]/45';
          badgeText = 'Perhatian Khusus';
          badgeClass = 'bg-[#261E10] text-[#FDE68A] border border-[#F59E0B]/40';
        }

        return (
          <div
            key={item.id}
            className={`pointer-events-auto relative overflow-hidden rounded-2xl bg-[#121216] border pl-4 pr-3 py-3.5 shadow-[0_20px_50px_rgba(0,0,0,0.85)] ring-1 ring-black/60 flex items-start justify-between gap-3 transition-all duration-200 animate-in fade-in slide-in-from-top-3 text-white ${borderClass}`}
            role="alert"
          >
            <span className={`absolute left-0 top-0 bottom-0 w-1 ${accentBar}`} aria-hidden="true" />
            <div className="flex items-start gap-2.5 min-w-0">
              <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${iconWrap}`}>
                <IconComp className="w-3.5 h-3.5" />
              </div>
              <div className="min-w-0">
                <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full inline-block mb-1 ${badgeClass}`}>
                  {badgeText}
                </span>
                <p className="text-xs font-medium text-white leading-snug break-words">
                  {item.message}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => removeToast(item.id)}
              className="p-1.5 rounded-lg hover:bg-white/10 active:scale-95 transition-all text-[#A1A1AA] hover:text-white shrink-0 cursor-pointer"
              aria-label="Tutup notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );

  const contextValue = useMemo(
    () => ({ showToast, removeToast, toast: toastHelpers, confirm }),
    [showToast, removeToast, toastHelpers, confirm]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      {/* Toast Container - Portaled to document.body at top z-index with 100% opaque Neo-Dark surface */}
      {toasts.length > 0 && (typeof document !== 'undefined' ? createPortal(toastPortalNode, document.body) : toastPortalNode)}

      {/* Neo-Dark Branded Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[999999] flex items-center justify-center p-3 sm:p-4 bg-[#09090B]/78 backdrop-blur-[8px] overflow-hidden overscroll-contain animate-in fade-in duration-150" role="alertdialog" aria-modal="true" aria-label={confirmDialog.title}>
          <div className={`bg-[#121216] text-white border rounded-[20px] shadow-2xl max-w-sm sm:max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden modal-surface-enter pointer-events-auto ${
            confirmDialog.type === 'danger' || confirmDialog.type === 'error'
              ? 'border-[#E85432]/55'
              : 'border-white/[0.12]'
          }`}>
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    confirmDialog.type === 'danger' || confirmDialog.type === 'error'
                      ? 'bg-[#E85432]/15 border-[#E85432]/40 text-[#E85432]'
                      : confirmDialog.type === 'success'
                      ? 'bg-[#10B981]/15 border-[#10B981]/40 text-[#10B981]'
                      : confirmDialog.type === 'info'
                      ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/40 text-[#A78BFA]'
                      : 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#F59E0B]'
                  }`}
                >
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#63636E] block mb-0.5">
                    Konfirmasi
                  </span>
                  <h3 className="font-semibold text-sm sm:text-base text-white leading-snug break-words">
                    {confirmDialog.title}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-1.5 leading-relaxed break-words">
                    {confirmDialog.message}
                  </p>
                </div>
              </div>
            </div>

            <div className="shrink-0 px-5 sm:px-6 py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const res = confirmDialog.resolve;
                  setConfirmDialog(null);
                  res(false);
                }}
                className="w-full sm:w-auto px-4 py-2.5 bg-[#1E1E24] hover:bg-white/10 border border-white/[0.1] rounded-xl font-semibold text-xs text-[#A1A1AA] hover:text-white active:scale-95 transition cursor-pointer"
              >
                {confirmDialog.cancelText}
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = confirmDialog.resolve;
                  setConfirmDialog(null);
                  res(true);
                }}
                className={`w-full sm:w-auto px-4 py-2.5 rounded-xl font-semibold text-xs active:scale-95 transition text-white cursor-pointer ${
                  confirmDialog.type === 'danger' || confirmDialog.type === 'error'
                    ? 'bg-[#E85432] hover:bg-[#d64524]'
                    : confirmDialog.type === 'success'
                    ? 'bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B]'
                    : 'bg-[#8B5CF6] hover:bg-[#7C3AED]'
                }`}
              >
                {confirmDialog.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    // Fallback if component is rendered outside ToastProvider
    return {
      showToast: (msg) => console.log(msg),
      removeToast: () => {},
      confirm: async () => true,
      toast: {
        show: (msg) => console.log(msg),
        success: (msg) => console.log(msg),
        error: (msg) => console.log(msg),
        warning: (msg) => console.log(msg),
        info: (msg) => console.log(msg),
      }
    };
  }
  return context;
};

export default ToastContext;
