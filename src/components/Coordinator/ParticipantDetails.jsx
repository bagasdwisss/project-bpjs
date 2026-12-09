import React, { useState, useEffect, useContext } from 'react';
import { createPortal } from 'react-dom';
import { AuthContext } from '../../context/AuthContext';
import { 
  X, User, Award, Building, Briefcase, 
  Video, Users, Calendar, TrendingUp,
  CheckCircle, Clock, MapPin, BarChart3,
  Mail, Phone, IdCard
} from 'lucide-react';
import userService from '../../services/userService';
import api from '../../services/api';
import { StatRowSkeleton, ListSkeleton } from '../Common/Skeleton';

const ParticipantDetails = ({ participant, onClose }) => {
  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [passingMin, setPassingMin] = useState(75);
  const { user } = useContext(AuthContext);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Fetch data dari database
  const fetchProgressData = async () => {
    try {
      setLoading(true);
      
      const [response, cfgRes] = await Promise.all([
        userService.getUserProgress(participant.user_id),
        api.get('/grading/configuration').catch(() => null)
      ]);

      const cfgTarget = Number(cfgRes?.data?.data?.targets?.max_akuisisi_bpu) || 20;
      const cfgPass = Number(cfgRes?.data?.data?.cutoffs?.grade_b) || 75;
      setPassingMin(cfgPass);
      
      if (response.data.success && response.data.data) {
        processParticipantData(response.data.data, cfgTarget);
      } else {
        setProgressData(null);
      }
    } catch (error) {
      console.error('Error fetching progress data:', error);
      setProgressData(null);
    } finally {
      setLoading(false);
    }
  };

  // Process data peserta dari database
  const processParticipantData = (userData, targetAkuisisi = 20) => {
    const kunjunganBPU = userData.kunjungan_bpu || 0;
    const hasilAkuisisiBPU = userData.hasil_akuisisi_bpu || 0;
    const kunjunganPU = userData.kunjungan_pu || 0;
    const videoViralisasi = userData.video_viralisasi || 0;
    const kehadiranSeminar = userData.kehadiran_seminar || 0;
    const kehadiranSosialisasi = userData.kehadiran_sosialisasi || 0;
    const totalPoin = userData.total_poin || 0;
    const nilai = userData.nilai || 0;
    const grade = userData.grade || '-';

    // Hitung progress
    const progressAkuisisi = hasilAkuisisiBPU;
    const progressPercentage = Math.round((progressAkuisisi / targetAkuisisi) * 100);

    setProgressData({
      userInfo: {
        nama: participant.full_name,
        unique_id: participant.unique_id,
        email: participant.email || '-',
        penempatan: participant.penempatan || 'Kantor Cabang BPJSTK',
        grade: grade
      },
      metrics: {
        kunjunganBPU: kunjunganBPU,
        hasilAkuisisiBPU: hasilAkuisisiBPU,
        kunjunganPU: kunjunganPU,
        videoViralisasi: videoViralisasi,
        kehadiranSeminar: kehadiranSeminar,
        kehadiranSosialisasi: kehadiranSosialisasi,
        totalPoin: totalPoin,
        nilai: nilai
      },
      progress: {
        progressAkuisisi: progressAkuisisi,
        targetAkuisisi: targetAkuisisi,
        progressPercentage: progressPercentage
      }
    });
  };

  useEffect(() => {
    if (participant) {
      fetchProgressData();
    }
  }, [participant]);

  const getProgressColor = (progress) => {
    return 'bg-[#18181D]';
  };

  const getGradeColor = (grade) => {
    const colors = {
      'A': 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30',
      'B': 'bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30',
      'C': 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30',
      'D': 'bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30',
      'E': 'bg-white/[0.04] text-[#A1A1AA] border border-white/[0.08]'
    };
    return colors[grade] || 'bg-white/[0.04] text-[#A1A1AA] border border-white/[0.08]';
  };

  if (!participant) return null;

  const modalNode = (
    <div
      className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 z-[120] animate-in fade-in duration-150 overflow-hidden overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={`Detail Peserta ${participant.full_name}`}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-[#121216] rounded-[20px] sm:rounded-[26px] border border-white/[0.08] max-w-4xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#E85432]/15 border border-[#E85432]/30 flex items-center justify-center text-[#E85432] font-bold text-sm shrink-0">
              {participant.full_name?.charAt(0) || 'P'}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-white truncate">
                {participant.full_name}
              </h2>
              <p className="text-xs text-[#A1A1AA] truncate">Detail Perkembangan &amp; Rekapitulasi Capaian Magang</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail peserta"
            className="w-9 h-9 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-white flex items-center justify-center transition-colors shrink-0 touch-target cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5">
          {loading ? (
            <div className="space-y-4">
              <StatRowSkeleton count={3} className="lg:grid-cols-3" />
              <ListSkeleton items={4} />
            </div>
          ) : !progressData ? (
            <div className="text-center py-12 bg-[#18181D] rounded-[20px] border border-white/[0.08] p-6 space-y-2">
              <TrendingUp className="w-10 h-10 text-[#A1A1AA] mx-auto mb-2" />
              <h3 className="text-base font-bold text-white">
                Data Progress Belum Tersedia
              </h3>
              <p className="text-xs text-[#A1A1AA]">
                Data penilaian dan aktivitas peserta ini belum tercatat dalam sistem.
              </p>
            </div>
          ) : (
            <>
              {/* Informasi Dasar & Nilai Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                <div className="bg-[#18181D] rounded-[20px] p-4 sm:p-5 border border-white/[0.08] space-y-3 min-w-0">
                  <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wider text-white">
                    <IdCard className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>Informasi Peserta</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-3 py-1.5 border-b border-white/[0.06]">
                      <span className="text-[#A1A1AA] shrink-0">ID / NIM:</span>
                      <span className="font-bold text-white font-mono truncate text-right">{progressData.userInfo.unique_id}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-1.5 border-b border-white/[0.06]">
                      <span className="text-[#A1A1AA] shrink-0">Email:</span>
                      <span className="font-bold text-white truncate text-right" title={progressData.userInfo.email}>{progressData.userInfo.email}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 py-1.5">
                      <span className="text-[#A1A1AA] shrink-0">Penempatan:</span>
                      <span className="font-bold text-white capitalize truncate text-right">{progressData.userInfo.penempatan || 'Kantor Cabang'}</span>
                    </div>
                  </div>
                </div>

                <div className="bg-[#F59E0B]/12 border border-[#F59E0B]/25 text-white rounded-[20px] p-4 sm:p-5 relative overflow-hidden flex flex-col justify-between min-w-0">
                  <div className="absolute right-3 -bottom-4 opacity-15 pointer-events-none text-8xl font-black text-[#F59E0B]">●</div>
                  <div className="flex items-center justify-between gap-2 relative z-10">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#F59E0B]">Nilai & Predikat</span>
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full shrink-0 ${getGradeColor(progressData.userInfo.grade)}`}>
                      Grade {progressData.userInfo.grade}
                    </span>
                  </div>
                  <div className="my-3 flex items-baseline gap-6 relative z-10 tabular-nums">
                    <div>
                      <p className="text-[10px] font-bold text-[#A1A1AA] uppercase">Nilai Akhir</p>
                      <p className="text-3xl font-black text-white">{progressData.metrics.nilai}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-[#A1A1AA] uppercase">Total Poin</p>
                      <p className="text-3xl font-black text-white">{progressData.metrics.totalPoin}</p>
                    </div>
                  </div>
                  <div className="text-[11px] font-bold text-[#D4D4D8] pt-2.5 border-t border-white/[0.08] relative z-10">
                    Status: {progressData.metrics.nilai >= passingMin ? 'Memenuhi Standar Kelulusan' : 'Perlu Bimbingan'}
                  </div>
                </div>
              </div>

              {/* Progress Akuisisi Meter */}
              <div className="bg-[#18181D] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-white tabular-nums">
                  <span>Progress Akuisisi BPU ({progressData.progress.progressAkuisisi} / {progressData.progress.targetAkuisisi} Peserta)</span>
                  <span className="bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] px-2.5 py-0.5 rounded-full text-[11px] shrink-0">
                    {progressData.progress.progressPercentage}%
                  </span>
                </div>
                <div className="w-full bg-[#121216] border border-white/[0.08] rounded-full h-3 overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-[#008F4C] to-[#10B981] rounded-full transition-all duration-500" 
                    style={{ width: `${Math.min(100, Math.max(0, progressData.progress.progressPercentage))}%` }}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[#A1A1AA] tabular-nums">
                  <span>Sisa target: {Math.max(0, progressData.progress.targetAkuisisi - progressData.progress.progressAkuisisi)} peserta BPU</span>
                  <span>Target: {progressData.progress.targetAkuisisi} BPU</span>
                </div>
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[#18181D] border border-white/[0.08] rounded-[18px] p-4 text-center min-w-0">
                  <p className="text-2xl font-black text-white tabular-nums">{progressData.metrics.kunjunganBPU}</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA] mt-1">Kunjungan BPU</p>
                </div>

                <div className="bg-[#10B981]/12 border border-[#10B981]/25 text-white rounded-[18px] p-4 text-center min-w-0">
                  <p className="text-2xl font-black text-[#10B981] tabular-nums">{progressData.metrics.hasilAkuisisiBPU}</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA] mt-1">Akuisisi BPU</p>
                </div>

                <div className="bg-[#18181D] border border-white/[0.08] rounded-[18px] p-4 text-center min-w-0">
                  <p className="text-2xl font-black text-white tabular-nums">{progressData.metrics.kunjunganPU}</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA] mt-1">Kunjungan PU</p>
                </div>

                <div className="bg-[#8B5CF6]/12 border border-[#8B5CF6]/25 text-white rounded-[18px] p-4 text-center min-w-0">
                  <p className="text-2xl font-black text-[#A78BFA] tabular-nums">{progressData.metrics.videoViralisasi}</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A1A1AA] mt-1">Video Viralisasi</p>
                </div>
              </div>

              {/* Seminar & Sosialisasi Activities */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#18181D] border border-white/[0.08] rounded-[18px] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#E85432]/15 border border-[#E85432]/25 flex items-center justify-center text-[#E85432] shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">Kehadiran Seminar</p>
                      <p className="text-[11px] text-[#A1A1AA] truncate">Sesi pembekalan materi</p>
                    </div>
                  </div>
                  <span className="text-xl font-black text-white shrink-0 tabular-nums">{progressData.metrics.kehadiranSeminar}x</span>
                </div>

                <div className="bg-[#18181D] border border-white/[0.08] rounded-[18px] p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/25 flex items-center justify-center text-[#F59E0B] shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white truncate">Sosialisasi Lapangan</p>
                      <p className="text-[11px] text-[#A1A1AA] truncate">Sesi edukasi langsung</p>
                    </div>
                  </div>
                  <span className="text-xl font-black text-white shrink-0 tabular-nums">{progressData.metrics.kehadiranSosialisasi}x</span>
                </div>
              </div>

              {/* Summary Banner */}
              <div className="bg-[#18181D] border border-white/[0.08] text-white rounded-[20px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white">Ringkasan Performa Magang</h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5 tabular-nums">
                    Total {progressData.metrics.hasilAkuisisiBPU} BPU dari {progressData.metrics.kunjunganBPU} kunjungan terlaksana
                  </p>
                </div>
                <span className="self-start sm:self-auto text-xs font-bold bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] px-4 py-1.5 rounded-full shrink-0 tabular-nums">
                  {progressData.metrics.totalPoin} Poin Akumulasi
                </span>
              </div>
            </>
          )}
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-white text-xs font-bold rounded-full transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

export default ParticipantDetails;

