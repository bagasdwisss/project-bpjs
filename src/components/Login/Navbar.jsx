import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { PhoneCall, X, MessageCircle } from 'lucide-react';
import BpjsLogo from './BpjsLogo';

export const Navbar = () => {
  const [showHelpModal, setShowHelpModal] = useState(false);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-20 w-full transition-all duration-300 pointer-events-none animate-hero-nav">
        <div className="max-w-7xl mx-auto flex items-center justify-between px-4 sm:px-6 md:px-8 lg:px-12 py-3 sm:py-4 pointer-events-auto">
          <div className="flex items-center">
            <BpjsLogo inverted={true} />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHelpModal(true)}
              className="group flex items-center gap-1.5 sm:gap-2 px-3.5 py-2 rounded-full bg-[#121216]/85 hover:bg-[#18181D] text-white backdrop-blur-md border border-white/[0.14] shadow-lg transition-all duration-200 cursor-pointer active:scale-95"
              aria-label="Pusat Bantuan Resmi 175"
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10B981] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#10B981]"></span>
              </span>
              <PhoneCall className="w-3.5 h-3.5 text-[#10B981] transition-transform group-hover:scale-110" />
              <span className="text-xs sm:text-sm font-medium tracking-tight">
                <span className="hidden sm:inline text-[#A1A1AA]">Layanan Resmi </span>
                <span className="font-semibold text-[#10B981] tabular-nums">175</span>
              </span>
            </button>
          </div>
        </div>
      </header>

      {showHelpModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#09090B]/78 backdrop-blur-[8px] animate-in fade-in duration-200"
          role="dialog"
          aria-modal="true"
          aria-label="Layanan Resmi BPJS Ketenagakerjaan"
          onClick={(e) => { if (e.target === e.currentTarget) setShowHelpModal(false); }}
        >
          <div className="relative bg-[#121216] text-white rounded-[20px] p-5 sm:p-7 max-w-md w-full max-h-[85dvh] overflow-y-auto overscroll-contain shadow-2xl border border-white/[0.1] z-10 animate-in zoom-in-95 duration-200 text-left">
            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              aria-label="Tutup dialog bantuan"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors cursor-pointer touch-target"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-11 h-11 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/35 flex items-center justify-center mb-4 text-[#10B981]">
              <PhoneCall className="w-5 h-5" />
            </div>

            <h3 className="text-base sm:text-lg font-semibold text-white font-heading mb-1.5">
              Layanan Resmi BPJS Ketenagakerjaan
            </h3>
            <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed mb-4">
              Layanan Tanya BPJSTK tersedia 24 jam melalui Call Center 175, aplikasi JMO, atau Kantor Cabang terdekat di seluruh Indonesia.
            </p>

            <div className="space-y-2.5">
              <div className="flex items-center gap-3 p-3.5 rounded-xl bg-[#18181D] border border-white/[0.08]">
                <PhoneCall className="w-4 h-4 text-[#10B981] shrink-0" />
                <div className="text-xs">
                  <p className="font-semibold text-white">Call Center 175</p>
                  <p className="text-[#A1A1AA]">Bebas pulsa dari seluruh operator PSTN / ponsel</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3.5 rounded-xl bg-[#18181D] border border-white/[0.08]">
                <MessageCircle className="w-4 h-4 text-[#A78BFA] shrink-0" />
                <div className="text-xs">
                  <p className="font-semibold text-white">WhatsApp Resmi</p>
                  <p className="text-[#A1A1AA] tabular-nums">+62 813-8007-0175 (Chat Assistant 24 Jam)</p>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full mt-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white rounded-full text-xs font-semibold transition-all cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default Navbar;
