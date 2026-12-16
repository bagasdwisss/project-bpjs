// src/components/Admin/BpuCalculatorSettings.jsx
import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { FormPageSkeleton } from '../Common/Skeleton';
import { 
  Calculator, 
  Shield, 
  Save, 
  RefreshCw, 
  Sparkles, 
  CheckCircle2, 
  HelpCircle,
  Coins,
  ArrowRight,
  TrendingUp,
  HeartHandshake
} from 'lucide-react';

const BpuCalculatorSettings = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Database Rates State
  const [bpuRates, setBpuRates] = useState({
    jkk_percentage: 1,
    jkk_min_amount: 10000,
    jkm_flat_amount: 6800,
    jht_percentage: 2,
    jht_min_amount: 20000,
    death_benefit_amount: 42000000,
    max_scholarship_amount: 174000000
  });

  // Simulator Calculator State
  const [simIncome, setSimIncome] = useState(1000000);
  const [simProgram, setSimProgram] = useState('3-program'); // '2-program' | '3-program'

  const fetchBpuRates = async () => {
    try {
      setLoading(true);
      const res = await api.get('/bpu/rates');
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        const rawJkk = Number(d.jkk_percentage);
        const rawJht = Number(d.jht_percentage);
        setBpuRates({
          jkk_percentage: !isNaN(rawJkk) && rawJkk > 0 ? (rawJkk <= 0.25 ? Number((rawJkk * 100).toFixed(2)) : rawJkk) : 1,
          jkk_min_amount: Number(d.jkk_min_amount) || 10000,
          jkm_flat_amount: Number(d.jkm_flat_amount) || 6800,
          jht_percentage: !isNaN(rawJht) && rawJht > 0 ? (rawJht <= 0.25 ? Number((rawJht * 100).toFixed(2)) : rawJht) : 2,
          jht_min_amount: Number(d.jht_min_amount) || 20000,
          death_benefit_amount: Number(d.death_benefit_amount) || 42000000,
          max_scholarship_amount: Number(d.max_scholarship_amount) || 174000000
        });
      }
    } catch (err) {
      console.warn('Gagal memuat tarif BPU:', err);
      toast.error('Gagal memuat tarif BPU: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBpuRates();
  }, []);

  const handleSaveRates = async (e) => {
    e.preventDefault();
    if (saving) return;
    try {
      setSaving(true);
      const payload = {
        ...bpuRates,
        jkk_percentage: Number(bpuRates.jkk_percentage) / 100,
        jht_percentage: Number(bpuRates.jht_percentage) / 100
      };
      const res = await api.put('/bpu/rates', payload);
      if (res.data?.success) {
        toast.success('Konfigurasi tarif iuran & manfaat BPU berhasil diperbarui!');
        fetchBpuRates();
      }
    } catch (err) {
      console.error('Error saving rates:', err);
      toast.error('Gagal menyimpan konfigurasi tarif BPU: ' + (err.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaultRates = () => {
    setBpuRates({
      jkk_percentage: 1,
      jkk_min_amount: 10000,
      jkm_flat_amount: 6800,
      jht_percentage: 2,
      jht_min_amount: 20000,
      death_benefit_amount: 42000000,
      max_scholarship_amount: 174000000
    });
    toast.info('Formulir tarif direset ke ketentuan PP No. 82/2019.');
  };

  // Calculation simulation based on current rates
  const calcJkk = Math.max((simIncome * (bpuRates.jkk_percentage / 100)), bpuRates.jkk_min_amount);
  const calcJkm = Number(bpuRates.jkm_flat_amount);
  const calcJht = simProgram === '3-program' 
    ? Math.max((simIncome * (bpuRates.jht_percentage / 100)), bpuRates.jht_min_amount)
    : 0;
  const totalIuran = calcJkk + calcJkm + calcJht;

  const formatRupiah = (val) => {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(val);
  };

  if (loading) {
    return (
      <Layout>
        <FormPageSkeleton sections={2} fieldsPerSection={4} />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header Banner */}
        <div className="bg-[#F59E0B]/12 border border-[#F59E0B]/30 rounded-[20px] p-4 sm:p-6 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-[11px] font-black uppercase tracking-wider mb-2">
                <Calculator className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span>Regulasi Iuran BPU Dinamis BPJSTK</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Kalkulator & Konfigurasi Tarif Iuran BPU
              </h1>
              <p className="text-xs sm:text-sm text-[#D4D4D8] font-medium mt-1 max-w-2xl leading-relaxed">
                Kelola persentase dan nominal batas minimum iuran program Bukan Penerima Upah (JKK, JKM, JHT), santunan kematian, serta uji coba simulasi perhitungan langsung secara interaktif.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={fetchBpuRates}
                disabled={loading}
                className="px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] active:scale-95 text-xs font-bold text-white transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
                <span>Segarkan</span>
              </button>
            </div>
          </div>
        </div>

        {/* 2 Main Columns: Left = Rate Configuration Form | Right = Live Interactive Simulator */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
          
          {/* ======================================================== */}
          {/* KOLOM KIRI: FORM PENGATURAN TARIF (50%) */}
          {/* ======================================================== */}
          <div className="min-w-0">
            <form onSubmit={handleSaveRates} className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B] shrink-0">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black text-white uppercase tracking-wide">
                      Ketentuan Tarif Iuran &amp; Santunan
                    </h2>
                    <p className="text-xs text-[#A1A1AA] font-medium">
                      Mengatur nilai parameter dasar kalkulasi BPU di database.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleResetDefaultRates}
                  className="text-[11px] font-bold text-white bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] px-3 py-1.5 rounded-lg transition-all cursor-pointer active:scale-95 inline-flex items-center justify-center gap-1.5 self-start sm:self-auto shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
                  <span>Reset Regulasi</span>
                </button>
              </div>

              <div className="space-y-4">
                {/* Jaminan Kecelakaan Kerja (JKK) */}
                <div className="p-4 bg-[#18181D] border border-white/[0.08] rounded-xl space-y-3">
                  <span className="text-xs font-black text-white uppercase flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                    <span>Jaminan Kecelakaan Kerja (JKK)</span>
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-[#A1A1AA]">Persentase (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={bpuRates.jkk_percentage}
                        onChange={(e) => setBpuRates({ ...bpuRates, jkk_percentage: parseFloat(e.target.value) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-[#A1A1AA]">Tarif Minimum (Rp)</label>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        required
                        value={bpuRates.jkk_min_amount}
                        onChange={(e) => setBpuRates({ ...bpuRates, jkk_min_amount: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                      />
                    </div>
                  </div>
                </div>

                {/* Jaminan Kematian (JKM) */}
                <div className="p-4 bg-[#18181D] border border-white/[0.08] rounded-xl space-y-3">
                  <span className="text-xs font-black text-white uppercase flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0"></span>
                    <span>Jaminan Kematian (JKM)</span>
                  </span>
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold text-[#A1A1AA]">Tarif Flat per Bulan (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      required
                      value={bpuRates.jkm_flat_amount}
                      onChange={(e) => setBpuRates({ ...bpuRates, jkm_flat_amount: parseInt(e.target.value, 10) || 0 })}
                      className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                    />
                  </div>
                </div>

                {/* Jaminan Hari Tua (JHT) */}
                <div className="p-4 bg-[#18181D] border border-white/[0.08] rounded-xl space-y-3">
                  <span className="text-xs font-black text-white uppercase flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
                    <span>Jaminan Hari Tua (JHT)</span>
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-[#A1A1AA]">Persentase (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        value={bpuRates.jht_percentage}
                        onChange={(e) => setBpuRates({ ...bpuRates, jht_percentage: parseFloat(e.target.value) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-[#A1A1AA]">Tarif Minimum (Rp)</label>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        required
                        value={bpuRates.jht_min_amount}
                        onChange={(e) => setBpuRates({ ...bpuRates, jht_min_amount: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                      />
                    </div>
                  </div>
                </div>

                {/* Santunan Kematian & Beasiswa */}
                <div className="p-4 bg-[#18181D] border border-white/[0.08] rounded-xl space-y-3">
                  <span className="text-xs font-black text-white uppercase flex items-center gap-1.5">
                    <HeartHandshake className="w-3.5 h-3.5 text-[#E85432] shrink-0" />
                    <span>Santunan Kematian & Beasiswa Anak</span>
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-[#A1A1AA]">Santunan Kematian (Rp)</label>
                      <input
                        type="number"
                        min="0"
                        step="1000000"
                        required
                        value={bpuRates.death_benefit_amount}
                        onChange={(e) => setBpuRates({ ...bpuRates, death_benefit_amount: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-bold text-[#A1A1AA]">Maks. Beasiswa (Rp)</label>
                      <input
                        type="number"
                        min="0"
                        step="1000000"
                        required
                        value={bpuRates.max_scholarship_amount}
                        onChange={(e) => setBpuRates({ ...bpuRates, max_scholarship_amount: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-3 px-4 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] active:scale-[0.99] text-xs font-black text-white transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 multiline whitespace-normal text-center"
                >
                  {saving ? <RefreshCw className="w-4 h-4 animate-spin shrink-0" /> : <Save className="w-4 h-4 shrink-0" />}
                  <span>Simpan Konfigurasi Tarif Iuran & Manfaat BPU</span>
                </button>
              </div>
            </form>
          </div>

          {/* ======================================================== */}
          {/* KOLOM KANAN: LIVE SIMULATOR / KALKULATOR BPU (50%) */}
          {/* ======================================================== */}
          <div className="min-w-0 lg:sticky lg:top-6">
            <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
                    <Coins className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black text-white uppercase tracking-wide">
                      Live Simulator Perhitungan Iuran
                    </h2>
                    <p className="text-xs text-[#A1A1AA] font-medium">
                      Simulasi instan menghitung iuran sesuai tarif aktif.
                    </p>
                  </div>
                </div>

                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 shrink-0">
                  Live Sync
                </span>
              </div>

              {/* Input Penghasilan Simulator */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-white flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <span>Penghasilan Dasar yang Dilaporkan</span>
                    <span className="text-[#10B981] font-black">{formatRupiah(simIncome)}</span>
                  </label>
                  <input
                    type="number"
                    min="1000000"
                    step="500000"
                    value={simIncome}
                    onChange={(e) => setSimIncome(Math.max(0, parseInt(e.target.value, 10) || 0))}
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-sm font-black text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                  />
                </div>

                {/* Quick Presets */}
                <div className="flex flex-wrap gap-2">
                  {[1000000, 2000000, 3000000, 5000000, 10000000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setSimIncome(amt)}
                      className={`px-3 py-1.5 text-xs rounded-lg border font-bold transition-all cursor-pointer tabular-nums ${
                        simIncome === amt 
                          ? 'bg-[#008F4C] border-[#10B981] text-white' 
                          : 'bg-[#18181D] border-white/[0.08] text-[#D4D4D8] hover:bg-[#1E1E24]'
                      }`}
                    >
                      {amt >= 1000000 ? `${amt / 1000000} Juta` : formatRupiah(amt)}
                    </button>
                  ))}
                </div>

                {/* Pilih Skema Program */}
                <div className="space-y-2 pt-1">
                  <label className="block text-xs font-black text-white">Pilihan Paket Program</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={() => setSimProgram('2-program')}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        simProgram === '2-program'
                          ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-white'
                          : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:bg-[#1E1E24]'
                      }`}
                    >
                      <p className="text-xs font-black text-white">2 Program</p>
                      <p className="text-[11px] font-medium text-[#A1A1AA]">JKK + JKM</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSimProgram('3-program')}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                        simProgram === '3-program'
                          ? 'bg-[#10B981]/15 border-[#10B981]/50 text-white'
                          : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:bg-[#1E1E24]'
                      }`}
                    >
                      <p className="text-xs font-black text-white">3 Program</p>
                      <p className="text-[11px] font-medium text-[#A1A1AA]">JKK + JKM + JHT</p>
                    </button>
                  </div>
                </div>

                {/* Hasil Kalkulasi Iuran */}
                <div className="p-4 bg-[#18181D] border border-white/[0.08] rounded-xl space-y-2.5 tabular-nums">
                  <div className="flex flex-wrap justify-between items-center gap-2 text-xs pb-2 border-b border-white/[0.08]">
                    <span className="font-semibold text-[#A1A1AA]">Iuran JKK ({bpuRates.jkk_percentage}%):</span>
                    <span className="font-black text-white">{formatRupiah(calcJkk)}</span>
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-2 text-xs pb-2 border-b border-white/[0.08]">
                    <span className="font-semibold text-[#A1A1AA]">Iuran JKM (Flat):</span>
                    <span className="font-black text-white">{formatRupiah(calcJkm)}</span>
                  </div>
                  {simProgram === '3-program' && (
                    <div className="flex flex-wrap justify-between items-center gap-2 text-xs pb-2 border-b border-white/[0.08]">
                      <span className="font-semibold text-[#A1A1AA]">Iuran JHT Tabungan ({bpuRates.jht_percentage}%):</span>
                      <span className="font-black text-white">{formatRupiah(calcJht)}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap justify-between items-center gap-2 pt-1 text-sm">
                    <span className="font-black text-white">Total Iuran per Bulan:</span>
                    <span className="text-base font-black text-[#10B981] bg-[#10B981]/15 px-3 py-1 rounded-lg border border-[#10B981]/35">
                      {formatRupiah(totalIuran)}
                    </span>
                  </div>
                </div>

                {/* Manfaat Proteksi Ringkas */}
                <div className="p-4 bg-[#10B981]/10 border border-[#10B981]/30 rounded-xl space-y-2 text-xs">
                  <span className="font-black text-[#10B981] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>Manfaat Proteksi yang Diperoleh Peserta:</span>
                  </span>
                  <ul className="space-y-1.5 text-[#D4D4D8] font-medium list-disc list-inside text-[11px] leading-relaxed">
                    <li>Perawatan dan pengobatan kecelakaan kerja tanpa batas plafon biaya (sesuai indikasi medis).</li>
                    <li>Santunan kematian akibat kecelakaan kerja atau meninggal dunia biasa sebesar <strong className="font-black text-[#10B981] tabular-nums">{formatRupiah(bpuRates.death_benefit_amount)}</strong>.</li>
                    <li>Beasiswa pendidikan untuk 2 orang anak hingga perguruan tinggi dengan total mencapai <strong className="font-black text-[#10B981] tabular-nums">{formatRupiah(bpuRates.max_scholarship_amount)}</strong>.</li>
                    {simProgram === '3-program' && (
                      <li>Akumulasi saldo tabungan Jaminan Hari Tua (JHT) ditambah hasil pengembangan return tahunan.</li>
                    )}
                  </ul>
                </div>

              </div>
            </div>
          </div>

        </div>
      </div>
    </Layout>
  );
};

export default BpuCalculatorSettings;
