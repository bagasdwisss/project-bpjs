// src/components/Common/CalculatorModal.jsx
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Calculator, ShieldCheck, Copy, Check } from 'lucide-react';
import api from '../../services/api';

const CalculatorModal = ({ isOpen, onClose }) => {
  const [wageTier, setWageTier] = useState(1500000); // Base wage for calculation
  const [wageInput, setWageInput] = useState('1500000');
  const [includeJHT, setIncludeJHT] = useState(false);
  const [copied, setCopied] = useState(false);

  // Dynamic BPU Rates loaded from Database (normalized decimal fractions: 0.01 = 1%)
  const [bpuRates, setBpuRates] = useState({
    jkk_percentage: 0.01,
    jkk_min_amount: 10000,
    jkm_flat_amount: 6800,
    jht_percentage: 0.02,
    jht_min_amount: 20000,
    death_benefit_amount: 42000000,
    max_scholarship_amount: 174000000
  });

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleEsc);

    const fetchRates = async () => {
      try {
        const res = await api.get('/bpu/rates');
        if (res.data?.success && res.data.data) {
          setBpuRates(res.data.data);
        }
      } catch (err) {
        console.warn('Using default BPU rates:', err);
      }
    };
    fetchRates();
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Normalize percentage stored either as fraction (0.01) or percent (1)
  const rawJkkPct = Number(bpuRates.jkk_percentage) || 0.01;
  const normalizedJkkFraction = rawJkkPct > 0.25 ? rawJkkPct / 100 : rawJkkPct;
  const rawJhtPct = Number(bpuRates.jht_percentage) || 0.02;
  const normalizedJhtFraction = rawJhtPct > 0.25 ? rawJhtPct / 100 : rawJhtPct;

  // Dynamic calculations based on wage tier for BPJSTK BPU (minimum dasar upah resmi Rp 1.000.000)
  const effectiveWage = Math.max(1000000, Number(wageTier) || 1000000);
  const jkkRate = Math.max(Number(bpuRates.jkk_min_amount) || 10000, Math.round(effectiveWage * normalizedJkkFraction));
  const jkmRate = Number(bpuRates.jkm_flat_amount) || 6800;
  const jhtRate = Math.max(Number(bpuRates.jht_min_amount) || 20000, Math.round(effectiveWage * normalizedJhtFraction));

  const totalMonthlyFee = jkkRate + jkmRate + (includeJHT ? jhtRate : 0);

  // Santunan Calculations from Database
  const santunanKematianJKM = Number(bpuRates.death_benefit_amount) || 42000000;
  const beasiswaMaksimal = Number(bpuRates.max_scholarship_amount) || 174000000;
  const stmbBulan1sd6 = effectiveWage; // 100% upah (12 bulan pertama), 50% bulan ke-13 dst.
  const cacatTotalTetap = 56 * effectiveWage + 12000000; // 56x upah + santunan berkala 24 bln x Rp 500rb

  const formatIDR = (num) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(num);
  };

  const handleCustomWageChange = (e) => {
    const rawVal = e.target.value.replace(/\D/g, '');
    setWageInput(rawVal);
    const parsed = parseInt(rawVal, 10);
    if (!isNaN(parsed) && parsed >= 1000000) {
      setWageTier(parsed);
    } else {
      setWageTier(1000000);
    }
  };

  const handleSelectPreset = (tier) => {
    setWageTier(tier);
    setWageInput(String(tier));
  };

  const handleCopyPitch = () => {
    const pitchText = `Halo Bapak/Ibu! Lindungi diri dan keluarga dengan BPJSTK BPU (Bukan Penerima Upah):
- Iuran Hemat: Hanya ${formatIDR(totalMonthlyFee)}/bulan (${includeJHT ? 'JKK + JKM + JHT' : 'JKK + JKM'})!
- Manfaat Perlindungan Nyata:
1. Santunan Kematian (JKM): ${formatIDR(santunanKematianJKM)} Tunai ke Ahli Waris
2. Beasiswa 2 Anak: s.d. ${formatIDR(beasiswaMaksimal)} (Jenjang TK s.d. Sarjana S1)
3. Biaya Perawatan Kecelakaan Kerja (JKK): TANPA BATAS (Unlimited sesuai medis)
4. Pengganti Upah Sakit/STMB: 100% upah (${formatIDR(stmbBulan1sd6)}/bulan) untuk 12 bulan pertama, dan 50% upah (${formatIDR(Math.round(stmbBulan1sd6 * 0.5))}/bulan) untuk bulan ke-13 dst. hingga sembuh
${includeJHT ? `5. Tabungan Hari Tua (JHT): Terakumulasi dan dapat dicairkan saat pensiun` : ''}

Daftar mudah sekarang melalui petugas binaan BPJSTK!`;

    navigator.clipboard.writeText(pitchText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kalkulator Simulasi Iuran BPJSTK"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-[#09090B]/78 backdrop-blur-[8px] overscroll-contain animate-in fade-in duration-150"
    >
      <div className="bg-[#18181D] border border-white/[0.08] rounded-2xl sm:rounded-3xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden overscroll-contain">
        
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 p-3.5 sm:p-5 border-b border-white/[0.08] bg-[#F59E0B]/15">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-[#121216] border border-white/[0.08] flex items-center justify-center shrink-0">
              <Calculator className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-sm sm:text-lg text-white leading-tight truncate">Kalkulator Simulasi Iuran &amp; Manfaat BPJSTK</h3>
              <p className="text-[11px] sm:text-xs font-bold text-[#E4E4E7] truncate">Perlindungan Sektor BPU (Bukan Penerima Upah)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kalkulator"
            className="w-9 h-9 rounded-full border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] text-white flex items-center justify-center transition-colors shrink-0 touch-target cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-5">
          
          {/* Custom Income / Wage Input Box */}
          <div className="bg-[#121216] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-black uppercase tracking-wider text-white">
                Penghasilan / Upah Acuan Mandiri (per Bulan)
              </label>
              <span className="text-[10px] font-black uppercase bg-[#8B5CF6]/15 text-[#A78BFA] px-2.5 py-0.5 rounded-full border border-[#8B5CF6]/30 shrink-0">
                Bisa Input Sendiri
              </span>
            </div>

            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-sm text-white">
                Rp
              </span>
              <input
                type="text"
                value={wageInput ? parseInt(wageInput, 10).toLocaleString('id-ID') : ''}
                onChange={handleCustomWageChange}
                placeholder="Masukkan nominal gaji/upah acuan..."
                className="w-full bg-[#18181D] border border-white/[0.08] rounded-2xl pl-12 pr-4 py-3 text-base font-black text-white focus:outline-none focus:bg-[#1E1E24] transition-all"
              />
            </div>

            {/* Quick Presets */}
            <div>
              <span className="text-[11px] font-bold text-[#A1A1AA] block mb-1.5">
                Pilihan Cepat Upah Acuan:
              </span>
              <div className="flex flex-wrap gap-1.5 sm:gap-2">
                {[1000000, 1500000, 2500000, 3500000, 5000000, 8000000].map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => handleSelectPreset(tier)}
                    className={`py-1.5 px-3 rounded-full text-xs font-bold border transition-all cursor-pointer tabular-nums ${
                      wageTier === tier
                        ? 'bg-[#008F4C] border-[#10B981] text-white'
                        : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
                    }`}
                  >
                    {formatIDR(tier)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs text-white bg-[#18181D] p-3 rounded-xl border border-white/[0.08] gap-1">
              <span>Upah Terhitung: <strong className="font-black text-white">{formatIDR(wageTier)}</strong></span>
              <span className="text-[11px] text-[#A1A1AA] font-semibold">
                Menjadi dasar santunan pengganti upah sakit (STMB) & santunan cacat
              </span>
            </div>
          </div>

          {/* Program Toggle (JKK + JKM vs + JHT) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setIncludeJHT(false)}
              className={`multiline whitespace-normal text-left cursor-pointer p-4 rounded-2xl border transition-all ${
                !includeJHT 
                  ? 'bg-[#10B981]/15 border-[#10B981]/50' 
                  : 'bg-[#121216] border-white/[0.08] opacity-80 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-black uppercase text-white">Paket 2 Program</span>
                <span className="text-[10px] font-black bg-[#18181D] text-[#10B981] border border-white/[0.08] px-2 py-0.5 rounded-full shrink-0">Wajib BPU</span>
              </div>
              <p className="text-sm font-black text-white">JKK + JKM</p>
              <div className="mt-2 text-xl font-black text-white tabular-nums">
                {formatIDR(jkkRate + jkmRate)} <span className="text-xs font-bold">/bulan</span>
              </div>
              <p className="text-[11px] text-[#E4E4E7] mt-1 font-medium">Perlindungan utama kecelakaan kerja dan santunan kematian.</p>
            </button>

            <button
              type="button"
              onClick={() => setIncludeJHT(true)}
              className={`multiline whitespace-normal text-left cursor-pointer p-4 rounded-2xl border transition-all ${
                includeJHT 
                  ? 'bg-[#E85432]/15 border-[#E85432]/50' 
                  : 'bg-[#121216] border-white/[0.08] opacity-80 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-black uppercase text-white">Paket 3 Program</span>
                <span className="text-[10px] font-black bg-[#18181D] text-[#F59E0B] border border-white/[0.08] px-2 py-0.5 rounded-full shrink-0">+ Tabungan</span>
              </div>
              <p className="text-sm font-black text-white">JKK + JKM + JHT</p>
              <div className="mt-2 text-xl font-black text-white tabular-nums">
                {formatIDR(jkkRate + jkmRate + jhtRate)} <span className="text-xs font-bold">/bulan</span>
              </div>
              <p className="text-[11px] text-[#E4E4E7] mt-1 font-medium">Lengkap dengan tabungan jaminan hari tua resmi terjamin aman.</p>
            </button>
          </div>

          {/* Benefits Grid */}
          <div className="bg-[#121216] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3">
            <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center space-x-2">
              <ShieldCheck className="w-4 h-4 text-white" />
              <span>Rincian Hak & Manfaat Santunan BPJSTK BPU</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#A1A1AA] uppercase">Santunan Kematian (JKM)</span>
                  <div className="text-base font-black text-white mt-0.5">{formatIDR(santunanKematianJKM)}</div>
                </div>
                <p className="text-[10px] text-[#A1A1AA] mt-1">Diberikan tunai langsung ke ahli waris tanpa syarat masa iur lama.</p>
              </div>

              <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#A1A1AA] uppercase">Beasiswa 2 Orang Anak</span>
                  <div className="text-base font-black text-white mt-0.5">s.d. {formatIDR(beasiswaMaksimal)}</div>
                </div>
                <p className="text-[10px] text-[#A1A1AA] mt-1">Dari jenjang TK sampai lulus Sarjana S1 perguruan tinggi.</p>
              </div>

              <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#A1A1AA] uppercase">Biaya Perawatan Medis JKK</span>
                  <div className="text-base font-black text-white mt-0.5">UNLIMITED (Tanpa Batas Biaya)</div>
                </div>
                <p className="text-[10px] text-[#A1A1AA] mt-1">Sesuai kebutuhan medis di Pusat Layanan Kecelakaan Kerja (PLKK).</p>
              </div>

              <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-bold text-[#A1A1AA] uppercase">Pengganti Upah Sakit (STMB)</span>
                  <div className="text-base font-black text-white mt-0.5">{formatIDR(stmbBulan1sd6)} /bulan</div>
                </div>
                <p className="text-[10px] text-[#A1A1AA] mt-1">100% upah selama masa pemulihan istirahat dokter.</p>
              </div>
            </div>
          </div>

        </div>

        {/* Footer with 1-Click WhatsApp Pitch Copy */}
        <div className="shrink-0 p-4 sm:p-5 border-t border-white/[0.08] bg-[#121216] flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-center sm:text-left">
            <span className="text-[10px] font-black uppercase tracking-wider text-[#A1A1AA]">Total Iuran per Bulan</span>
            <div className="text-xl sm:text-2xl font-black text-white tabular-nums">
              {formatIDR(totalMonthlyFee)} <span className="text-xs font-bold text-[#A1A1AA]">/bln</span>
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#18181D] hover:bg-[#1E1E24] font-bold text-xs text-white transition-all cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleCopyPitch}
              className="multiline whitespace-normal inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#008F4C] hover:bg-[#10B981] font-black text-xs text-white transition-all hover:text-[#09090B] cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-current shrink-0" />
                  <span>Tersalin untuk WhatsApp!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" />
                  <span>Salin Ringkasan Prospek</span>
                </>
              )}
            </button>
          </div>
        </div>

      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

export default CalculatorModal;
