// src/components/Common/Modal.jsx
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export const Modal = ({ isOpen, onClose, title, subtitle, children, maxWidth = 'max-w-lg', footer }) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const content = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
    >
      <div
        className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] animate-in fade-in duration-150"
        onClick={onClose}
      />
      <div className={`relative w-full ${maxWidth} max-h-[90dvh] bg-[#121216] text-white rounded-[20px] shadow-2xl border border-white/[0.1] overflow-hidden flex flex-col modal-surface-enter z-10`}>
        {title ? (
          <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-5 border-b border-white/[0.08] flex items-start sm:items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="text-base sm:text-lg font-medium text-white truncate">{title}</h3>
              {subtitle && <p className="text-xs text-[#A1A1AA] mt-0.5">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] flex items-center justify-center transition-all duration-200 hover:rotate-90 cursor-pointer shrink-0 touch-target"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] flex items-center justify-center transition-all duration-200 hover:rotate-90 cursor-pointer shrink-0 touch-target"
            >
              <X className="w-4 h-4" />
            </button>
          )
        )}
        <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto overscroll-contain">{children}</div>
        {footer && (
          <div className="shrink-0 px-4 py-3 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row sm:flex-wrap justify-end gap-2 sm:gap-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};

export default Modal;
