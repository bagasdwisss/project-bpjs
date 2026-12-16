// src/components/Coordinator/Analysis.jsx
import React, { useState, useEffect, useContext } from 'react';
import Layout from '../Layout/Layout';
import gradingService from '../../services/gradingService';
import { AuthContext } from '../../context/AuthContext';
import { CoordinatorAnalysisSkeleton } from '../Common/PageSkeletons';
import {
  Bar,
  Pie,
  Line,
  Radar
} from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  RadialLinearScale
} from 'chart.js';
import 'chart.js/auto';
import { 
  BarChart3, 
  Users, 
  TrendingUp, 
  Award, 
  AlertTriangle, 
  CheckCircle2, 
  Sparkles,
  PieChart as PieIcon,
  Layers,
  Activity
} from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  RadialLinearScale
);

const Analysis = () => {
  const { user } = useContext(AuthContext);
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [analysisData, setAnalysisData] = useState(null);

  const fetchParticipants = async () => {
    try {
      setLoading(true);
      setError(null);
      const filters = {
        coordinator_id: user?.user_id ||'',
      };
      const response = await gradingService.getParticipants(filters);

      if (response.success) {
        const parts = Array.isArray(response.data) 
          ? response.data 
          : (Array.isArray(response.data?.participants) ? response.data.participants : []);
        setParticipants(parts);
      } else {
        setError(response.message ||'Gagal memuat data peserta');
      }
    } catch (err) {
      setError(err.message ||'Terjadi kesalahan saat memuat data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && user.user_id) {
      fetchParticipants();
    }
  }, [user]);

  useEffect(() => {
    if (participants && participants.length > 0) {
      calculateAnalysisData();
    }
  }, [participants]);

  const calculateAnalysisData = () => {
    if (!participants || participants.length === 0) return;

    const totalParticipants = participants.length;
    
    const avgKunjunganBPU = participants.reduce((sum, p) => sum + (p.kunjungan_bpu || 0), 0) / totalParticipants;
    const avgAkuisisiBPU = participants.reduce((sum, p) => sum + (p.hasil_akuisisi_bpu || 0), 0) / totalParticipants;
    const avgKunjunganPU = participants.reduce((sum, p) => sum + (p.kunjungan_pu || 0), 0) / totalParticipants;
    const avgVideo = participants.reduce((sum, p) => sum + (p.video_viralisasi || 0), 0) / totalParticipants;
    const avgSeminar = participants.reduce((sum, p) => sum + (p.kehadiran_seminar || 0), 0) / totalParticipants;
    const avgSosialisasi = participants.reduce((sum, p) => sum + (p.kehadiran_sosialisasi || 0), 0) / totalParticipants;
    const avgNilai = participants.reduce((sum, p) => sum + (p.nilai || 0), 0) / totalParticipants;

    const gradeDistribution = {};
    participants.forEach(p => {
      const grade = p.grade ||'E';
      gradeDistribution[grade] = (gradeDistribution[grade] || 0) + 1;
    });

    const highestPerformer = [...participants].sort((a, b) => (b.nilai || 0) - (a.nilai || 0))[0];
    const lowestPerformer = [...participants].sort((a, b) => (a.nilai || 0) - (b.nilai || 0))[0];

    const highestKunjunganBPU = [...participants].sort((a, b) => (b.kunjungan_bpu || 0) - (a.kunjungan_bpu || 0))[0];
    const highestAkuisisiBPU = [...participants].sort((a, b) => (b.hasil_akuisisi_bpu || 0) - (a.hasil_akuisisi_bpu || 0))[0];
    const highestKunjunganPU = [...participants].sort((a, b) => (b.kunjungan_pu || 0) - (a.kunjungan_pu || 0))[0];
    const highestVideo = [...participants].sort((a, b) => (b.video_viralisasi || 0) - (a.video_viralisasi || 0))[0];
    const highestSeminar = [...participants].sort((a, b) => (b.kehadiran_seminar || 0) - (a.kehadiran_seminar || 0))[0];
    const highestSosialisasi = [...participants].sort((a, b) => (b.kehadiran_sosialisasi || 0) - (a.kehadiran_sosialisasi || 0))[0];

    const gradeChartData = {
      labels: Object.keys(gradeDistribution),
      datasets: [{
        label: 'Jumlah Peserta',
        data: Object.values(gradeDistribution),
        backgroundColor: [
'#10B981', // Emerald
'#8B5CF6', // AI Violet
'#9AE636', // Lime Positive
'#F59E0B', // Amber Warning
'#E85432', // Crimson Negative
'#63636E'  // Muted Slate
        ],
        borderWidth: 2,
        borderColor: '#121216'
      }]
    };

    const componentAveragesData = {
      labels: ['Kunj. BPU', 'Akuisisi BPU', 'Kunj. PU', 'Video', 'Seminar', 'Sosialisasi'],
      datasets: [{
        label: 'Rata-rata',
        data: [
          avgKunjunganBPU,
          avgAkuisisiBPU,
          avgKunjunganPU,
          avgVideo,
          avgSeminar,
          avgSosialisasi
        ],
        backgroundColor: '#10B981',
        borderRadius: 8
      }]
    };

    const participantScoresData = {
      labels: participants.map(p => p.full_name || p.participant_name ||'Peserta'),
      datasets: [{
        label: 'Nilai Akhir',
        data: participants.map(p => p.nilai || 0),
        backgroundColor: participants.map(p => (p.nilai >= 80 ? '#10B981' : p.nilai >= 60 ? '#F59E0B' : '#E85432')),
        borderRadius: 6
      }]
    };

    const highestPerformerRadarData = highestPerformer ? {
      labels: ['Kunj. BPU', 'Akuisisi BPU', 'Kunj. PU', 'Video', 'Seminar', 'Sosialisasi'],
      datasets: [{
        label: highestPerformer.full_name || highestPerformer.participant_name ||'Terbaik',
        data: [
          highestPerformer.kunjungan_bpu || 0,
          highestPerformer.hasil_akuisisi_bpu || 0,
          highestPerformer.kunjungan_pu || 0,
          highestPerformer.video_viralisasi || 0,
          highestPerformer.kehadiran_seminar || 0,
          highestPerformer.kehadiran_sosialisasi || 0
        ],
        backgroundColor: 'rgba(139, 92, 246, 0.28)',
        borderColor: '#A78BFA',
        pointBackgroundColor: '#10B981',
        pointBorderColor: '#121216',
      }]
    } : null;

    setAnalysisData({
      totalParticipants,
      averages: {
        avgKunjunganBPU,
        avgAkuisisiBPU,
        avgKunjunganPU,
        avgVideo,
        avgSeminar,
        avgSosialisasi,
        avgNilai,
      },
      gradeDistribution,
      gradeChartData,
      componentAveragesData,
      participantScoresData,
      highestPerformerRadarData,
      highestPerformer,
      lowestPerformer,
      highestInComponents: {
        kunjungan_bpu: highestKunjunganBPU,
        hasil_akuisisi_bpu: highestAkuisisiBPU,
        kunjungan_pu: highestKunjunganPU,
        video_viralisasi: highestVideo,
        kehadiran_seminar: highestSeminar,
        kehadiran_sosialisasi: highestSosialisasi,
      }
    });
  };

  const getGradeBadge = (grade) => {
    const g = grade ||'E';
    if (g === 'A') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
          Grade A
        </span>
      );
    }
    if (g === 'B+' || g === 'B') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30">
          Grade {g}
        </span>
      );
    }
    if (g === 'C+' || g === 'C') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
          Grade {g}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30">
        Grade {g}
      </span>
    );
  };

  if (loading) {
    return (
      <Layout>
        <CoordinatorAnalysisSkeleton />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#10B981]/15 text-[#10B981] shrink-0">
                <BarChart3 className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Statistik &amp; Analisis</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Analisis Performa Peserta</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">Evaluasi capaian rata-rata, distribusi grade, dan perbandingan performa peserta binaan</p>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-[#E85432]/10 border border-[#E85432]/25 text-[#E85432] rounded-2xl flex items-center gap-2 text-xs font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {analysisData ? (
          <div className="space-y-6">
            
            {/* 4 Stat Bento Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-[#8B5CF6]/12 rounded-[20px] border border-[#8B5CF6]/30 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-[#A1A1AA] truncate">Total Peserta</span>
                  <div className="w-7 h-7 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-white shrink-0">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">{analysisData.totalParticipants}</div>
                <p className="text-xs text-[#A1A1AA] mt-1 truncate">Peserta dalam bimbingan</p>
              </div>

              <div className="bg-[#10B981]/12 rounded-[20px] border border-[#10B981]/30 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-[#A1A1AA] truncate">Nilai Rata-rata</span>
                  <div className="w-7 h-7 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-white shrink-0">
                    <TrendingUp className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                  {analysisData.averages.avgNilai ? analysisData.averages.avgNilai.toFixed(1) : 0}
                </div>
                <p className="text-xs text-[#A1A1AA] mt-1 truncate">Rerata skor agregat</p>
              </div>

              <div className="bg-[#F59E0B]/12 rounded-[20px] border border-[#F59E0B]/30 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-[#A1A1AA] truncate">Skor Tertinggi</span>
                  <div className="w-7 h-7 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-white shrink-0">
                    <Award className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                  {analysisData.highestPerformer?.nilai ? `${analysisData.highestPerformer.nilai}%` : '-'}
                </div>
                <p className="text-xs text-[#A1A1AA] mt-1 truncate">
                  {analysisData.highestPerformer?.participant_name || analysisData.highestPerformer?.full_name || 'N/A'}
                </p>
              </div>

              <div className="bg-[#E85432]/12 rounded-[20px] border border-[#E85432]/30 p-4 sm:p-5 shadow-sm flex flex-col justify-between min-w-0">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-[#A1A1AA] truncate">Grade Terendah</span>
                  <div className="w-7 h-7 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-white shrink-0">
                    <Activity className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                  {analysisData.lowestPerformer?.grade || '-'}
                </div>
                <p className="text-xs text-[#A1A1AA] mt-1 truncate">
                  {analysisData.lowestPerformer?.participant_name || analysisData.lowestPerformer?.full_name || 'N/A'}
                </p>
              </div>
            </div>

            {/* Charts Row 1: Distribution & Component Averages */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm min-w-0">
                <div className="flex items-center gap-2 mb-4">
                  <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                  <h3 className="text-sm sm:text-base font-bold text-white">Distribusi Grade Peserta</h3>
                </div>
                {analysisData.gradeChartData && (
                  <div className="h-64 sm:h-72 relative w-full">
                    <Pie 
                      data={analysisData.gradeChartData} 
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                          legend: { position: 'bottom', labels: { color: '#A1A1AA' } }
                        }
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm min-w-0">
                <div className="flex items-center gap-2 mb-4">
                  <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                  <h3 className="text-sm sm:text-base font-bold text-white">Rata-rata Nilai Tiap Komponen</h3>
                </div>
                {analysisData.componentAveragesData && (
                  <div className="h-64 sm:h-72 relative w-full">
                    <Bar 
                      data={analysisData.componentAveragesData} 
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                          legend: { display: false }
                        },
                        scales: {
                          x: { ticks: { color: '#A1A1AA' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                          y: { beginAtZero: true, ticks: { color: '#A1A1AA' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                        }
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Charts Row 2: Radar Performer & Participant Scores */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
              <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm min-w-0">
                <div className="flex items-center gap-2 mb-4">
                  <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                  <h3 className="text-sm sm:text-base font-bold text-white">
                    Radar Profil Performa Terbaik ({analysisData.highestPerformer?.full_name || analysisData.highestPerformer?.participant_name || '-'})
                  </h3>
                </div>
                {analysisData.highestPerformerRadarData && (
                  <div className="h-64 sm:h-72 relative w-full">
                    <Radar 
                      data={analysisData.highestPerformerRadarData} 
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                          legend: { position: 'top', labels: { color: '#A1A1AA' } }
                        },
                        scales: {
                          r: {
                            grid: { color: 'rgba(255,255,255,0.08)' },
                            angleLines: { color: 'rgba(255,255,255,0.08)' },
                            pointLabels: { color: '#A1A1AA' },
                            ticks: { color: '#63636E', backdropColor: 'transparent' }
                          }
                        }
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm min-w-0">
                <div className="flex items-center gap-2 mb-4">
                  <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                  <h3 className="text-sm sm:text-base font-bold text-white">Nilai Per Peserta</h3>
                </div>
                {analysisData.participantScoresData && (
                  <div className="h-64 sm:h-72 relative w-full">
                    <Bar 
                      data={analysisData.participantScoresData} 
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: { legend: { display: false } },
                        scales: {
                          x: { ticks: { color: '#A1A1AA', autoSkip: true, maxRotation: 45 }, grid: { color: 'rgba(255,255,255,0.05)' } },
                          y: { beginAtZero: true, max: 100, ticks: { color: '#A1A1AA' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                        }
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Component Averages Stat Grid */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                <h3 className="text-sm sm:text-base font-bold text-white">Rata-rata Komponen (Angka)</h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
                <div className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] text-center flex flex-col justify-between min-w-0">
                  <p className="text-xs font-bold text-[#A1A1AA]">Kunjungan BPU</p>
                  <p className="text-xl font-black text-white mt-1.5 tabular-nums">
                    {analysisData.averages.avgKunjunganBPU ? analysisData.averages.avgKunjunganBPU.toFixed(1) : 0}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] text-center flex flex-col justify-between min-w-0">
                  <p className="text-xs font-bold text-[#A1A1AA]">Akuisisi BPU</p>
                  <p className="text-xl font-black text-white mt-1.5 tabular-nums">
                    {analysisData.averages.avgAkuisisiBPU ? analysisData.averages.avgAkuisisiBPU.toFixed(1) : 0}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] text-center flex flex-col justify-between min-w-0">
                  <p className="text-xs font-bold text-[#A1A1AA]">Kunjungan PU</p>
                  <p className="text-xl font-black text-white mt-1.5 tabular-nums">
                    {analysisData.averages.avgKunjunganPU ? analysisData.averages.avgKunjunganPU.toFixed(1) : 0}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] text-center flex flex-col justify-between min-w-0">
                  <p className="text-xs font-bold text-[#A1A1AA]">Video Viralisasi</p>
                  <p className="text-xl font-black text-white mt-1.5 tabular-nums">
                    {analysisData.averages.avgVideo ? analysisData.averages.avgVideo.toFixed(1) : 0}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] text-center flex flex-col justify-between min-w-0">
                  <p className="text-xs font-bold text-[#A1A1AA]">Kehadiran Seminar</p>
                  <p className="text-xl font-black text-white mt-1.5 tabular-nums">
                    {analysisData.averages.avgSeminar ? analysisData.averages.avgSeminar.toFixed(1) : 0}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] text-center flex flex-col justify-between min-w-0">
                  <p className="text-xs font-bold text-[#A1A1AA]">Sosialisasi</p>
                  <p className="text-xl font-black text-white mt-1.5 tabular-nums">
                    {analysisData.averages.avgSosialisasi ? analysisData.averages.avgSosialisasi.toFixed(1) : 0}
                  </p>
                </div>
              </div>
            </div>

            {/* Comparison Table Bento */}
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#10B981]"></span>
                  <h3 className="text-sm sm:text-base font-bold text-white">Perbandingan Nilai Seluruh Peserta</h3>
                </div>
              </div>
              <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Perbandingan Nilai Seluruh Peserta">
                <table className="w-full text-left text-xs sm:text-sm min-w-[780px]">
                  <thead>
                    <tr className="border-b border-white/[0.08] bg-[#18181D] text-[#A1A1AA] font-bold uppercase text-[11px] tracking-wider">
                      <th className="px-4 sm:px-5 py-3.5 whitespace-nowrap">Nama Peserta</th>
                      <th className="px-4 py-3.5 text-right whitespace-nowrap">Kunj. BPU</th>
                      <th className="px-4 py-3.5 text-right whitespace-nowrap">Akuisisi</th>
                      <th className="px-4 py-3.5 text-right whitespace-nowrap">Kunj. PU</th>
                      <th className="px-4 py-3.5 text-right whitespace-nowrap">Video</th>
                      <th className="px-4 py-3.5 text-right whitespace-nowrap">Seminar</th>
                      <th className="px-4 py-3.5 text-right whitespace-nowrap">Sosialisasi</th>
                      <th className="px-4 py-3.5 text-right whitespace-nowrap">Nilai Akhir</th>
                      <th className="px-4 sm:px-5 py-3.5 text-center whitespace-nowrap">Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06]">
                    {participants.map((p) => (
                      <tr key={p.user_id || p.progress_id || p.id} className="hover:bg-[#1E1E24] transition-colors">
                        <td className="px-4 sm:px-5 py-3.5 font-bold text-white whitespace-nowrap">
                          {p.full_name || p.participant_name}
                        </td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#E4E4E7] tabular-nums">{p.kunjungan_bpu || 0}</td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#E4E4E7] tabular-nums">{p.hasil_akuisisi_bpu || 0}</td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#E4E4E7] tabular-nums">{p.kunjungan_pu || 0}</td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#E4E4E7] tabular-nums">{p.video_viralisasi || 0}</td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#E4E4E7] tabular-nums">{p.kehadiran_seminar || 0}</td>
                        <td className="px-4 py-3.5 text-right font-medium text-[#E4E4E7] tabular-nums">{p.kehadiran_sosialisasi || 0}</td>
                        <td className="px-4 py-3.5 text-right font-black text-white tabular-nums">{p.nilai ? `${p.nilai}%` : '-'}</td>
                        <td className="px-4 sm:px-5 py-3.5 text-center whitespace-nowrap">
                          {getGradeBadge(p.grade)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        ) : (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-12 text-center shadow-sm">
            <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-[#63636E]">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-white">Belum ada data analisis</h4>
            <p className="text-xs text-[#63636E] mt-1">Data perkembangan dan nilai peserta belum tersedia untuk dianalisis.</p>
          </div>
        )}

      </div>
    </Layout>
  );
};

export default Analysis;