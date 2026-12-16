// src/components/Admin/GradingSettings.jsx
import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import SignatureCaptureInput from './SignatureCaptureInput';
import { FormPageSkeleton } from '../Common/Skeleton';
import { 
  Target, 
  Award, 
  Save, 
  RefreshCw, 
  Info, 
  CheckCircle, 
  AlertTriangle,
  Sliders,
  Percent,
  Sparkles,
  Building2,
  UserCheck,
  Phone,
  MapPin,
  ShieldCheck,
  FileCheck,
  PenTool
} from 'lucide-react';

const GradingSettings = () => {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('grading'); // 'grading' | 'institution'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // 1. Grading Configuration State
  const [gradingConfig, setGradingConfig] = useState({
    target_kunjungan_bpu: 30,
    target_akuisisi_bpu: 20,
    target_kunjungan_pu: 7,
    target_video: 1,
    target_seminar: 2,
    target_sosialisasi: 1,
    weight_akuisisi_bpu: 30,
    weight_kunjungan_bpu: 20,
    weight_kunjungan_pu: 15,
    weight_video: 15,
    weight_seminar: 10,
    weight_sosialisasi: 10,
    grade_a_cutoff: 85,
    grade_b_cutoff: 75,
    grade_c_cutoff: 65,
    grade_d_cutoff: 50
  });

  // 2. Dynamic Institutional & Signatory Configuration State (Kepala Cabang & Mentor)
  const [instConfig, setInstConfig] = useState({
    branch_head_name: 'Dr. Hendra Wijaya, S.E., M.M.',
    branch_head_npp: '9876543210',
    branch_head_signature: '',
    branch_name: 'BPJS Ketenagakerjaan Kantor Cabang Jakarta Gambir',
    branch_address: 'Jl. Kebon Sirih No. 40, Jakarta Pusat 10110',
    branch_phone: '(021) 3456789',
    mentor_name: 'Budi Santoso, S.Kom., M.T.',
    mentor_npp: '8765432109',
    mentor_signature: '',
    default_coordinator_name: 'Budi Santoso, S.Kom., M.T.',
    default_coordinator_npp: '8765432109'
  });
  const [loadingInst, setLoadingInst] = useState(false);
  const [savingInst, setSavingInst] = useState(false);

  const fetchGradingConfig = async () => {
    try {
      setLoading(true);
      const res = await api.get('/grading/configuration');
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        setGradingConfig({
          target_kunjungan_bpu: d.targets.max_kunjungan_bpu || 30,
          target_akuisisi_bpu: d.targets.max_akuisisi_bpu || 20,
          target_kunjungan_pu: d.targets.max_kunjungan_pu || 7,
          target_video: d.targets.target_video || 1,
          target_seminar: d.targets.target_seminar || 2,
          target_sosialisasi: d.targets.target_sosialisasi || 1,
          weight_akuisisi_bpu: Math.round((d.weights.akuisisi_bpu || 0.3) * 100),
          weight_kunjungan_bpu: Math.round((d.weights.kunjungan_bpu || 0.2) * 100),
          weight_kunjungan_pu: Math.round((d.weights.kunjungan_pu || 0.15) * 100),
          weight_video: Math.round((d.weights.video || 0.15) * 100),
          weight_seminar: Math.round((d.weights.seminar || 0.1) * 100),
          weight_sosialisasi: Math.round((d.weights.sosialisasi || 0.1) * 100),
          grade_a_cutoff: d.cutoffs?.grade_a || 85,
          grade_b_cutoff: d.cutoffs?.grade_b || 75,
          grade_c_cutoff: d.cutoffs?.grade_c || 65,
          grade_d_cutoff: d.cutoffs?.grade_d || 50
        });
      }
    } catch (err) {
      console.warn('Gagal memuat konfigurasi penilaian:', err);
      toast.error('Gagal memuat konfigurasi penilaian: ' + (err.response?.data?.message || err.message));
    } finally {
      setLoading(false);
    }
  };

  const fetchInstitutionalConfig = async () => {
    try {
      setLoadingInst(true);
      const res = await api.get('/admin/system/institution');
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        setInstConfig({
          ...d,
          mentor_name: d.mentor_name || d.default_coordinator_name || 'Budi Santoso, S.Kom., M.T.',
          mentor_npp: d.mentor_npp || d.default_coordinator_npp || '8765432109',
          branch_head_signature: d.branch_head_signature || '',
          mentor_signature: d.mentor_signature || ''
        });
      }
    } catch (err) {
      console.warn('Gagal memuat profil instansi:', err);
    } finally {
      setLoadingInst(false);
    }
  };

  useEffect(() => {
    fetchGradingConfig();
    fetchInstitutionalConfig();
  }, []);

  const totalBobot = (
    Number(gradingConfig.weight_akuisisi_bpu) +
    Number(gradingConfig.weight_kunjungan_bpu) +
    Number(gradingConfig.weight_kunjungan_pu) +
    Number(gradingConfig.weight_video) +
    Number(gradingConfig.weight_seminar) +
    Number(gradingConfig.weight_sosialisasi)
  );

  const handleSaveGrading = async (e) => {
    e.preventDefault();
    if (saving) return;

    if (totalBobot !== 100) {
      toast.error(`Total akumulasi bobot harus tepat 100%! Saat ini bernilai: ${totalBobot}%`);
      return;
    }

    try {
      setSaving(true);
      const payload = {
        target_kunjungan_bpu: Number(gradingConfig.target_kunjungan_bpu),
        target_akuisisi_bpu: Number(gradingConfig.target_akuisisi_bpu),
        target_kunjungan_pu: Number(gradingConfig.target_kunjungan_pu),
        target_video: Number(gradingConfig.target_video),
        target_seminar: Number(gradingConfig.target_seminar),
        target_sosialisasi: Number(gradingConfig.target_sosialisasi),
        weight_akuisisi_bpu: Number(gradingConfig.weight_akuisisi_bpu),
        weight_kunjungan_bpu: Number(gradingConfig.weight_kunjungan_bpu),
        weight_kunjungan_pu: Number(gradingConfig.weight_kunjungan_pu),
        weight_video: Number(gradingConfig.weight_video),
        weight_seminar: Number(gradingConfig.weight_seminar),
        weight_sosialisasi: Number(gradingConfig.weight_sosialisasi),
        grade_a_cutoff: Number(gradingConfig.grade_a_cutoff),
        grade_b_cutoff: Number(gradingConfig.grade_b_cutoff),
        grade_c_cutoff: Number(gradingConfig.grade_c_cutoff),
        grade_d_cutoff: Number(gradingConfig.grade_d_cutoff)
      };

      const res = await api.put('/grading/configuration', payload);
      if (res.data?.success) {
        toast.success('Konfigurasi bobot nilai & target capaian berhasil disimpan!');
        fetchGradingConfig();
      }
    } catch (err) {
      console.error('Error saving grading config:', err);
      toast.error('Gagal menyimpan konfigurasi bobot nilai: ' + (err.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInstitution = async (e) => {
    e.preventDefault();
    if (savingInst) return;
    try {
      setSavingInst(true);
      const payload = {
        ...instConfig,
        default_coordinator_name: instConfig.mentor_name,
        default_coordinator_npp: instConfig.mentor_npp
      };
      const res = await api.put('/admin/system/institution', payload);
      if (res.data?.success) {
        toast.success('Profil instansi, mentor & tanda tangan sertifikat berhasil disimpan!');
        if (res.data.data) {
          setInstConfig(res.data.data);
        }
      }
    } catch (err) {
      console.error('Error saving institutional config:', err);
      toast.error('Gagal menyimpan profil instansi: ' + (err.response?.data?.message || err.message));
    } finally {
      setSavingInst(false);
    }
  };

  const handleResetDefault = () => {
    setGradingConfig({
      target_kunjungan_bpu: 30,
      target_akuisisi_bpu: 20,
      target_kunjungan_pu: 7,
      target_video: 1,
      target_seminar: 2,
      target_sosialisasi: 1,
      weight_akuisisi_bpu: 30,
      weight_kunjungan_bpu: 20,
      weight_kunjungan_pu: 15,
      weight_video: 15,
      weight_seminar: 10,
      weight_sosialisasi: 10,
      grade_a_cutoff: 85,
      grade_b_cutoff: 75,
      grade_c_cutoff: 65,
      grade_d_cutoff: 50
    });
    toast.info('Formulir direset ke bobot standar operasional.');
  };

  if (loading || loadingInst) {
    return (
      <Layout>
        <FormPageSkeleton sections={2} fieldsPerSection={6} />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header Banner */}
        <div className="bg-[#8B5CF6]/12 border border-[#8B5CF6]/30 rounded-[20px] p-4 sm:p-6 relative overflow-hidden">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 text-[#A78BFA] text-[11px] font-black uppercase tracking-wider mb-2">
                <Target className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                <span>Standar Penilaian & Sertifikat Dinamis</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                Bobot Nilai, Target & Penandatangan Sertifikat
              </h1>
              <p className="text-xs sm:text-sm text-[#D4D4D8] font-medium mt-1 max-w-2xl leading-relaxed">
                Atur bobot kelulusan, batas cutoff grade, serta profil penandatangan resmi (Kepala Kantor Cabang & Mentor Pembimbing Magang) lengkap dengan goresan tanda tangan digital asli.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  fetchGradingConfig();
                  fetchInstitutionalConfig();
                }}
                disabled={loading || loadingInst}
                className="px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] active:scale-95 text-xs font-bold text-white transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading || loadingInst ? 'animate-spin' : ''}`} />
                <span>Segarkan Data</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tab Switching Pill Buttons */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('grading')}
            className={`px-4 py-2.5 rounded-xl border font-bold text-xs transition-all flex items-center gap-2 cursor-pointer active:scale-[0.99] multiline whitespace-normal text-left ${
              activeTab === 'grading'
                ? 'bg-[#8B5CF6]/15 border-[#8B5CF6]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-white'
            }`}
          >
            <Target className="w-4 h-4 shrink-0 text-[#A78BFA]" />
            <span>1. Bobot Nilai, Target & Cutoff Grade</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('institution')}
            className={`px-4 py-2.5 rounded-xl border font-bold text-xs transition-all flex items-center gap-2 cursor-pointer active:scale-[0.99] multiline whitespace-normal text-left ${
              activeTab === 'institution'
                ? 'bg-[#10B981]/15 border-[#10B981]/50 text-white'
                : 'bg-[#121216] border-white/[0.08] text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-white'
            }`}
          >
            <Building2 className="w-4 h-4 shrink-0 text-[#10B981]" />
            <span>2. Profil Kantor & Penandatangan Sertifikat</span>
          </button>
        </div>

        {/* TAB 1: BOBOT NILAI & TARGET CAPAIAN */}
        {activeTab === 'grading' && (
          <form onSubmit={handleSaveGrading} className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
              
              {/* Target Capaian (50%) */}
              <div className="space-y-6 min-w-0">
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center text-[#A78BFA] shrink-0">
                        <Target className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-black text-white uppercase tracking-wide">
                          Target Capaian Kegiatan (100% Poin)
                        </h2>
                        <p className="text-xs text-[#A1A1AA] font-medium">
                          Jumlah angka target untuk mencapai skor maksimal pada tiap indikator.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleResetDefault}
                      className="text-[11px] font-bold text-white bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] px-3 py-1.5 rounded-lg transition-all cursor-pointer active:scale-95 inline-flex items-center gap-1 self-start sm:self-auto shrink-0"
                    >
                      <Sparkles className="w-3 h-3 text-[#F59E0B] shrink-0" />
                      <span>Default</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">Target Kunjungan BPU</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={gradingConfig.target_kunjungan_bpu}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, target_kunjungan_bpu: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">Target Akuisisi BPU</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={gradingConfig.target_akuisisi_bpu}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, target_akuisisi_bpu: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">Target Kunjungan PU</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={gradingConfig.target_kunjungan_pu}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, target_kunjungan_pu: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">Target Video Edukasi</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={gradingConfig.target_video}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, target_video: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">Target Seminar</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={gradingConfig.target_seminar}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, target_seminar: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-white">Target Sosialisasi</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={gradingConfig.target_sosialisasi}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, target_sosialisasi: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Cutoff Grade Huruf */}
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B] shrink-0">
                      <Award className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black text-white uppercase tracking-wide">
                        Batas Minimal Grade Huruf (Cutoff)
                      </h2>
                      <p className="text-xs text-[#A1A1AA] font-medium">
                        Batas minimal skor kumulatif (0–100) untuk konversi ke grade sertifikat.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 items-end tabular-nums">
                    <div className="space-y-1.5">
                      <span className="block text-xs font-black text-[#10B981]">Grade A (Istimewa)</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        required
                        value={gradingConfig.grade_a_cutoff}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, grade_a_cutoff: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-black text-center text-white focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                      <span className="text-[10px] text-[#63636E] block text-center">&ge; {gradingConfig.grade_a_cutoff} poin</span>
                    </div>
                    <div className="space-y-1.5">
                      <span className="block text-xs font-black text-[#A78BFA]">Grade B (Baik)</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        required
                        value={gradingConfig.grade_b_cutoff}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, grade_b_cutoff: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-black text-center text-white focus:bg-[#1E1E24] focus:border-[#8B5CF6]/50 focus:outline-none"
                      />
                      <span className="text-[10px] text-[#63636E] block text-center">&ge; {gradingConfig.grade_b_cutoff} poin</span>
                    </div>
                    <div className="space-y-1.5">
                      <span className="block text-xs font-black text-[#F59E0B]">Grade C (Cukup)</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        required
                        value={gradingConfig.grade_c_cutoff}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, grade_c_cutoff: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-black text-center text-white focus:bg-[#1E1E24] focus:border-[#F59E0B]/50 focus:outline-none"
                      />
                      <span className="text-[10px] text-[#63636E] block text-center">&ge; {gradingConfig.grade_c_cutoff} poin</span>
                    </div>
                    <div className="space-y-1.5">
                      <span className="block text-xs font-black text-[#E85432]">Grade D (Kurang)</span>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        required
                        value={gradingConfig.grade_d_cutoff}
                        onChange={(e) => setGradingConfig({ ...gradingConfig, grade_d_cutoff: parseInt(e.target.value, 10) || 0 })}
                        className="w-full min-h-[42px] px-3 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-black text-center text-white focus:bg-[#1E1E24] focus:border-[#E85432]/50 focus:outline-none"
                      />
                      <span className="text-[10px] text-[#63636E] block text-center">&ge; {gradingConfig.grade_d_cutoff} poin</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Kolom Kanan: Bobot Persentase Penilaian (%) (50%) */}
              <div className="space-y-6 min-w-0">
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#E85432]/15 border border-[#E85432]/30 flex items-center justify-center text-[#E85432] shrink-0">
                        <Percent className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-black text-white uppercase tracking-wide">
                          Bobot Persentase Penilaian (%)
                        </h2>
                        <p className="text-xs text-[#A1A1AA] font-medium">
                          Total akumulasi seluruh indikator wajib tepat 100%.
                        </p>
                      </div>
                    </div>

                    <span className={`px-3 py-1 rounded-full text-xs font-black border shrink-0 tabular-nums ${
                      totalBobot === 100
                        ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/35'
                        : 'bg-[#E85432]/20 text-[#E85432] border-[#E85432]/40'
                    }`}>
                      Total: {totalBobot}%
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-3 p-3 bg-[#18181D] rounded-xl border border-white/[0.08]">
                      <span className="text-xs font-bold text-white min-w-0">Akuisisi Peserta BPU</span>
                      <div className="flex items-center gap-1.5 w-24 shrink-0">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          required
                          value={gradingConfig.weight_akuisisi_bpu}
                          onChange={(e) => setGradingConfig({ ...gradingConfig, weight_akuisisi_bpu: parseInt(e.target.value, 10) || 0 })}
                          className="w-full px-2.5 py-1.5 bg-[#121216] border border-white/[0.08] rounded-lg text-xs font-black text-right text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                        />
                        <span className="text-xs font-black text-white">%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 bg-[#18181D] rounded-xl border border-white/[0.08]">
                      <span className="text-xs font-bold text-white min-w-0">Kunjungan Calon Peserta BPU</span>
                      <div className="flex items-center gap-1.5 w-24 shrink-0">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          required
                          value={gradingConfig.weight_kunjungan_bpu}
                          onChange={(e) => setGradingConfig({ ...gradingConfig, weight_kunjungan_bpu: parseInt(e.target.value, 10) || 0 })}
                          className="w-full px-2.5 py-1.5 bg-[#121216] border border-white/[0.08] rounded-lg text-xs font-black text-right text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                        />
                        <span className="text-xs font-black text-white">%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 bg-[#18181D] rounded-xl border border-white/[0.08]">
                      <span className="text-xs font-bold text-white min-w-0">Kunjungan Perusahaan (PU)</span>
                      <div className="flex items-center gap-1.5 w-24 shrink-0">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          required
                          value={gradingConfig.weight_kunjungan_pu}
                          onChange={(e) => setGradingConfig({ ...gradingConfig, weight_kunjungan_pu: parseInt(e.target.value, 10) || 0 })}
                          className="w-full px-2.5 py-1.5 bg-[#121216] border border-white/[0.08] rounded-lg text-xs font-black text-right text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                        />
                        <span className="text-xs font-black text-white">%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 bg-[#18181D] rounded-xl border border-white/[0.08]">
                      <span className="text-xs font-bold text-white min-w-0">Produksi Video Edukasi BPJSTK</span>
                      <div className="flex items-center gap-1.5 w-24 shrink-0">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          required
                          value={gradingConfig.weight_video}
                          onChange={(e) => setGradingConfig({ ...gradingConfig, weight_video: parseInt(e.target.value, 10) || 0 })}
                          className="w-full px-2.5 py-1.5 bg-[#121216] border border-white/[0.08] rounded-lg text-xs font-black text-right text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                        />
                        <span className="text-xs font-black text-white">%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 bg-[#18181D] rounded-xl border border-white/[0.08]">
                      <span className="text-xs font-bold text-white min-w-0">Partisipasi Seminar / Pelatihan</span>
                      <div className="flex items-center gap-1.5 w-24 shrink-0">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          required
                          value={gradingConfig.weight_seminar}
                          onChange={(e) => setGradingConfig({ ...gradingConfig, weight_seminar: parseInt(e.target.value, 10) || 0 })}
                          className="w-full px-2.5 py-1.5 bg-[#121216] border border-white/[0.08] rounded-lg text-xs font-black text-right text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                        />
                        <span className="text-xs font-black text-white">%</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 p-3 bg-[#18181D] rounded-xl border border-white/[0.08]">
                      <span className="text-xs font-bold text-white min-w-0">Sosialisasi Program Jaminan Sosial</span>
                      <div className="flex items-center gap-1.5 w-24 shrink-0">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          required
                          value={gradingConfig.weight_sosialisasi}
                          onChange={(e) => setGradingConfig({ ...gradingConfig, weight_sosialisasi: parseInt(e.target.value, 10) || 0 })}
                          className="w-full px-2.5 py-1.5 bg-[#121216] border border-white/[0.08] rounded-lg text-xs font-black text-right text-white tabular-nums focus:outline-none focus:border-[#10B981]/50"
                        />
                        <span className="text-xs font-black text-white">%</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={saving || totalBobot !== 100}
                      className="w-full py-3 px-4 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] active:scale-[0.99] text-xs font-black text-white transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 multiline whitespace-normal text-center"
                    >
                      {saving ? <RefreshCw className="w-4 h-4 animate-spin shrink-0" /> : <Save className="w-4 h-4 shrink-0" />}
                      <span>Simpan Konfigurasi Bobot & Target Penilaian</span>
                    </button>
                  </div>
                </div>

                {/* Info Guide */}
                <div className="bg-[#18181D] border border-white/[0.08] rounded-[20px] p-4 sm:p-5 space-y-2">
                  <div className="flex items-center gap-2">
                    <Info className="w-4 h-4 text-[#A78BFA] shrink-0" />
                    <h3 className="text-xs font-black text-white uppercase tracking-wide">
                      Otomatisasi Penilaian & Sertifikat
                    </h3>
                  </div>
                  <p className="text-xs text-[#D4D4D8] font-medium leading-relaxed">
                    Perubahan bobot dan cutoff grade ini langsung disimpan ke tabel basis data <code className="bg-[#121216] border border-white/[0.08] px-1.5 py-0.5 rounded font-mono text-[11px]">grading_settings</code>. Setiap koordinator melakukan penilaian atau menerbitkan sertifikat, sistem secara otomatis menghitung nilai riil peserta berdasarkan rasio bobot terbaru ini.
                  </p>
                </div>

              </div>

            </div>
          </form>
        )}

        {/* TAB 2: PROFIL INSTANSI & PENANDATANGAN SERTIFIKAT (KEPALA CABANG & MENTOR) */}
        {activeTab === 'institution' && (
          <form onSubmit={handleSaveInstitution} className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
              
              {/* Kolom Kiri: Formulir Data Instansi & Pejabat */}
              <div className="space-y-6 min-w-0">
                
                {/* 1. Kantor Cabang Profil */}
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/30 flex items-center justify-center text-[#A78BFA] shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black text-white uppercase tracking-wide">
                        Kantor Cabang Penyelenggara
                      </h2>
                      <p className="text-xs text-[#A1A1AA] font-medium">
                        Kop surat dan header resmi yang tertera pada sertifikat magang.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                        <span>Nama Kantor Cabang</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={instConfig.branch_name}
                        onChange={(e) => setInstConfig({ ...instConfig, branch_name: e.target.value })}
                        placeholder="Contoh: BPJS Ketenagakerjaan Kantor Cabang Jakarta Gambir"
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-white flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                        <span>Alamat Lengkap Kantor</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={instConfig.branch_address}
                        onChange={(e) => setInstConfig({ ...instConfig, branch_address: e.target.value })}
                        placeholder="Contoh: Jl. Kebon Sirih No. 40, Jakarta Pusat 10110"
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-white flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                        <span>Nomor Telepon Kantor</span>
                      </label>
                      <input
                        type="text"
                        value={instConfig.branch_phone}
                        onChange={(e) => setInstConfig({ ...instConfig, branch_phone: e.target.value })}
                        placeholder="Contoh: (021) 3456789 / 175"
                        className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:bg-[#1E1E24] focus:border-[#10B981]/50 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Pimpinan & Mentor Resmi */}
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5">
                  <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3.5">
                    <div className="w-9 h-9 rounded-xl bg-[#10B981]/15 border border-[#10B981]/30 flex items-center justify-center text-[#10B981] shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-black text-white uppercase tracking-wide">
                        Penandatangan Resmi Sertifikat (Kepala Cabang & Mentor)
                      </h2>
                      <p className="text-xs text-[#A1A1AA] font-medium">
                        Koordinator bertugas merilis sertifikat, sedangkan penandatanganan dilakukan oleh Kepala Cabang & Mentor.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-5">
                    {/* Kepala Cabang */}
                    <div className="p-4 bg-[#18181D] border border-white/[0.1] rounded-2xl space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-black uppercase text-[#10B981] bg-[#10B981]/15 px-2.5 py-0.5 rounded-full border border-[#10B981]/35">
                          Pihak 1: Kepala Kantor Cabang
                        </span>
                        <span className="text-[11px] font-bold text-[#A1A1AA]">Mengesahkan Sertifikat</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-white">Nama Lengkap & Gelar</label>
                          <input
                            type="text"
                            required
                            value={instConfig.branch_head_name}
                            onChange={(e) => setInstConfig({ ...instConfig, branch_head_name: e.target.value })}
                            placeholder="Dr. Hendra Wijaya, S.E., M.M."
                            className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:border-[#10B981]/50 focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-white">NPP Kepala Cabang</label>
                          <input
                            type="text"
                            required
                            value={instConfig.branch_head_npp}
                            onChange={(e) => setInstConfig({ ...instConfig, branch_head_npp: e.target.value })}
                            placeholder="9876543210"
                            className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-mono font-semibold text-white focus:border-[#10B981]/50 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Signature Capture Input for Kepala Cabang */}
                      <SignatureCaptureInput
                        label="Tanda Tangan Kepala Cabang"
                        roleTitle="Kepala Kantor Cabang"
                        signerName={instConfig.branch_head_name}
                        value={instConfig.branch_head_signature}
                        onChange={(sig) => setInstConfig({ ...instConfig, branch_head_signature: sig })}
                      />
                    </div>

                    {/* Mentor Pembimbing Magang */}
                    <div className="p-4 bg-[#18181D] border border-white/[0.1] rounded-2xl space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-black uppercase text-[#A78BFA] bg-[#8B5CF6]/15 px-2.5 py-0.5 rounded-full border border-[#8B5CF6]/35">
                          Pihak 2: Mentor Pembimbing Magang
                        </span>
                        <span className="text-[11px] font-bold text-[#A1A1AA]">Pembimbing Lapangan</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-white">Nama Lengkap & Gelar Mentor</label>
                          <input
                            type="text"
                            required
                            value={instConfig.mentor_name}
                            onChange={(e) => setInstConfig({ ...instConfig, mentor_name: e.target.value })}
                            placeholder="Budi Santoso, S.Kom., M.T."
                            className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:border-[#10B981]/50 focus:outline-none"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-white">NPP Mentor</label>
                          <input
                            type="text"
                            required
                            value={instConfig.mentor_npp}
                            onChange={(e) => setInstConfig({ ...instConfig, mentor_npp: e.target.value })}
                            placeholder="8765432109"
                            className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-mono font-semibold text-white focus:border-[#10B981]/50 focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Signature Capture Input for Mentor */}
                      <SignatureCaptureInput
                        label="Tanda Tangan Mentor"
                        roleTitle="Mentor Pembimbing Magang"
                        signerName={instConfig.mentor_name}
                        value={instConfig.mentor_signature}
                        onChange={(sig) => setInstConfig({ ...instConfig, mentor_signature: sig })}
                      />
                    </div>

                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingInst}
                      className="w-full py-3 px-4 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] active:scale-[0.99] text-xs font-black text-white transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 multiline whitespace-normal text-center"
                    >
                      {savingInst ? <RefreshCw className="w-4 h-4 animate-spin shrink-0" /> : <Save className="w-4 h-4 shrink-0" />}
                      <span>Simpan Profil Instansi, Mentor & Tanda Tangan</span>
                    </button>
                  </div>
                </div>

              </div>

              {/* Kolom Kanan: Live Preview Tanda Tangan Sertifikat */}
              <div className="space-y-6 min-w-0 lg:sticky lg:top-6">
                <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B] shrink-0">
                        <FileCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-sm font-black text-white uppercase tracking-wide">
                          Live Preview Blok Sertifikat
                        </h2>
                        <p className="text-xs text-[#A1A1AA] font-medium">
                          Tampilan kop, stempel dinas, dan tanda tangan digital riil.
                        </p>
                      </div>
                    </div>

                    <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35 shrink-0">
                      Live Synced
                    </span>
                  </div>

                  {/* Simulated Certificate Preview Box */}
                  <div className="bg-[#18181D] border border-white/[0.08] rounded-xl p-4 sm:p-5 space-y-5 shadow-inner">
                    {/* Header */}
                    <div className="text-center pb-3 border-b border-white/[0.1]">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#A1A1AA]">
                        BADAN PENYELENGGARA JAMINAN SOSIAL KETENAGAKERJAAN
                      </p>
                      <h3 className="font-black text-sm text-white mt-0.5 break-words">
                        {instConfig.branch_name || 'BPJS Ketenagakerjaan Kantor Cabang'}
                      </h3>
                      <p className="text-[11px] text-[#A1A1AA] font-medium mt-0.5 break-words">
                        {instConfig.branch_address} {instConfig.branch_phone ? `• Telp: ${instConfig.branch_phone}` : ''}
                      </p>
                    </div>

                    <div className="text-center py-1">
                      <span className="inline-block text-[10px] font-black uppercase bg-[#8B5CF6]/15 px-3 py-1 rounded-full border border-[#8B5CF6]/30 text-[#A78BFA]">
                        SERTIFIKAT KELULUSAN PROGRAM MAGANG
                      </span>
                      <p className="text-xs font-black text-white mt-2">Diberikan Kepada: [NAMA LENGKAP PESERTA MAGANG]</p>
                      <p className="text-[10px] text-[#A1A1AA] font-mono">NIM / ID Magang: 2026-BPJS-001</p>
                    </div>

                    {/* Signature Columns Preview (Mentor & Kepala Cabang) */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/[0.1]">
                      {/* Mentor Stamp */}
                      <div className="text-center space-y-1 min-w-0">
                        <span className="text-[10px] font-bold text-[#A1A1AA] block">Mengetahui,</span>
                        <span className="text-[10px] font-black text-white block">Mentor Pembimbing Magang</span>
                        
                        <div className="my-1.5 p-1.5 bg-[#121216] border border-dashed border-white/[0.12] rounded-lg w-full max-w-[160px] mx-auto min-h-[55px] flex items-center justify-center">
                          {instConfig.mentor_signature ? (
                            <img 
                              src={instConfig.mentor_signature} 
                              alt="Tanda Tangan Mentor" 
                              className="max-h-12 max-w-full object-contain mx-auto"
                            />
                          ) : (
                            <div className="flex flex-col items-center">
                              <PenTool className="w-4 h-4 text-[#63636E]" />
                              <span className="text-[9px] font-bold text-[#63636E]">Spesimen Belum Diinput</span>
                            </div>
                          )}
                        </div>

                        <p className="text-[11px] font-black text-white underline break-words">
                          {instConfig.mentor_name || 'Budi Santoso, S.Kom., M.T.'}
                        </p>
                        <p className="text-[10px] font-mono text-[#A1A1AA]">
                          NPP: {instConfig.mentor_npp || '8765432109'}
                        </p>
                      </div>

                      {/* Branch Head Stamp */}
                      <div className="text-center space-y-1 min-w-0">
                        <span className="text-[10px] font-bold text-[#A1A1AA] block">Menyetujui,</span>
                        <span className="text-[10px] font-black text-white block">Kepala Kantor Cabang</span>

                        <div className="my-1.5 p-1.5 bg-[#121216] border border-dashed border-white/[0.12] rounded-lg w-full max-w-[160px] mx-auto min-h-[55px] flex items-center justify-center relative">
                          {instConfig.branch_head_signature ? (
                            <img 
                              src={instConfig.branch_head_signature} 
                              alt="Tanda Tangan Kepala Cabang" 
                              className="max-h-12 max-w-full object-contain mx-auto"
                            />
                          ) : (
                            <div className="flex flex-col items-center">
                              <PenTool className="w-4 h-4 text-[#63636E]" />
                              <span className="text-[9px] font-bold text-[#63636E]">Spesimen Belum Diinput</span>
                            </div>
                          )}
                        </div>

                        <p className="text-[11px] font-black text-white underline break-words">
                          {instConfig.branch_head_name || 'Dr. Hendra Wijaya, S.E., M.M.'}
                        </p>
                        <p className="text-[10px] font-mono text-[#A1A1AA]">
                          NPP: {instConfig.branch_head_npp || '9876543210'}
                        </p>
                      </div>
                    </div>

                    <div className="p-3 bg-[#121216] border border-white/[0.08] rounded-xl text-[11px] text-[#A1A1AA] space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-white">
                        <CheckCircle className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                        <span>Tanda Tangan & Kriptografi Terintegrasi</span>
                      </div>
                      <p className="leading-relaxed">
                        Goresan tanda tangan di atas akan langsung tercetak pada sertifikat resmi yang diunduh (PNG/PDF) peserta magang dan koordinator.
                      </p>
                    </div>

                  </div>
                </div>

                {/* System Settings Table Info */}
                <div className="bg-[#18181D] border border-white/[0.08] rounded-[20px] p-4 sm:p-5 space-y-2">
                  <div className="flex items-center gap-2">
                    <Info className="w-4 h-4 text-[#10B981] shrink-0" />
                    <h3 className="text-xs font-black text-white uppercase tracking-wide">
                      Pemisahan Peran Koordinator vs Mentor
                    </h3>
                  </div>
                  <p className="text-xs text-[#D4D4D8] font-medium leading-relaxed">
                    Koordinator bertugas mengelola nilai dan merilis sertifikat di portal koordinator. Tanda tangan yang dicantumkan pada sertifikat adalah milik <strong>Kepala Kantor Cabang</strong> dan <strong>Mentor Pembimbing Magang</strong> yang tersimpan di tabel <code className="bg-[#121216] border border-white/[0.08] px-1.5 py-0.5 rounded font-mono text-[11px]">system_settings</code>.
                  </p>
                </div>

              </div>

            </div>
          </form>
        )}

      </div>
    </Layout>
  );
};

export default GradingSettings;
