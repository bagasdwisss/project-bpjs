import React from 'react';

const PageLoader = ({ text = 'Memuat Halaman...' }) => (
  <div className="min-h-screen bg-[#09090B] flex flex-col items-center justify-center p-4">
    <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-6 shadow-2xl flex flex-col items-center space-y-3.5 max-w-xs w-full text-center animate-in fade-in duration-200">
      <div className="w-11 h-11 rounded-2xl bg-[#10B981]/15 border border-[#10B981]/40 flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.25)]">
        <div className="w-5 h-5 rounded-full border-2 border-[#10B981] border-t-transparent animate-spin"></div>
      </div>
      <div>
        <h4 className="text-xs font-semibold text-white uppercase tracking-wider">{text}</h4>
        <p className="text-[11px] font-normal text-[#A1A1AA] mt-0.5">Intelly BPJSTK • Enterprise Portal</p>
      </div>
    </div>
  </div>
);

export default PageLoader;
