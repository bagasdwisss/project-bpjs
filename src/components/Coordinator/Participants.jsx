import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import userService from '../../services/userService';
import progressService from '../../services/progressService';
import api from '../../services/api';
import ParticipantDetails from './ParticipantDetails';
import { TableSkeleton } from '../Common/Skeleton';
import { Users, Search, RefreshCw, Eye, ArrowUpRight, CheckCircle2, FileDown } from 'lucide-react';

const Participants = () => {
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [showDetails, setShowDetails] = useState(false);
  const [progressData, setProgressData] = useState({});

  const [search, setSearch] = useState('');
  const [placementFilter, setPlacementFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [targetAkuisisi, setTargetAkuisisi] = useState(20);

  const loadParticipants = async () => {
    try {
      setLoading(true);
      setError('');

      let participantsData = [];
      try {
        const [response, cfgRes] = await Promise.all([
          userService.getMyParticipants(),
          api.get('/grading/configuration').catch(() => null)
        ]);
        participantsData = response.data?.data || (Array.isArray(response.data) ? response.data : []);
        const cfgTarget = Number(cfgRes?.data?.data?.targets?.max_akuisisi_bpu) || 20;
        setTargetAkuisisi(cfgTarget);
        setParticipants(participantsData);
        await loadProgressData(participantsData, cfgTarget);
        return;
      } catch (e) {
        const allRes = await userService.getUsers();
        const raw = allRes.data?.data || allRes.data || [];
        participantsData = raw.filter(u => u.role_id === 1 || (u.role && u.role.toLowerCase().includes('peserta')));
      }

      setParticipants(participantsData);
      await loadProgressData(participantsData, targetAkuisisi);
    } catch (err) {
      console.error('Error loading participants:', err);
      setError('Gagal memuat data peserta. Periksa koneksi internet Anda.');
    } finally {
      setLoading(false);
    }
  };

  const loadProgressData = async (participantsList, targetBpu = 20) => {
    try {
      const progressMap = {};
      const res = await userService.getProgressSummary();
      const summaryData = res?.data?.data || {};

      for (const participant of participantsList) {
        const userData = summaryData[participant.user_id] || {};
        const progressPercentage = Math.round(((userData.hasil_akuisisi_bpu || 0) / targetBpu) * 100);
        
        progressMap[participant.user_id] = {
          progress: Math.min(100, progressPercentage),
          hasilAkuisisiBPU: userData.hasil_akuisisi_bpu || 0,
          kunjunganBPU: userData.kunjungan_bpu || 0,
          kunjunganPU: userData.kunjungan_pu || 0,
          videoViralisasi: userData.video_viralisasi || 0,
          kehadiranSeminar: userData.kehadiran_seminar || 0,
          kehadiranSosialisasi: userData.kehadiran_sosialisasi || 0,
          totalPoin: userData.total_poin || 0,
          nilai: userData.nilai || 0,
          grade: userData.grade || '-'
        };
      }
      setProgressData(progressMap);
    } catch (error) {
      console.error('Error loading progress data:', error);
    }
  };

  useEffect(() => {
    loadParticipants();
  }, []);

  const handleViewDetails = (participant) => {
    setSelectedParticipant(participant);
    setShowDetails(true);
  };

  // Filter and sort participants
  const sortedAndFilteredParticipants = participants
    .filter(participant => {
      const nameMatch = participant.full_name?.toLowerCase().includes(search.toLowerCase());
      const idMatch = participant.unique_id?.toLowerCase().includes(search.toLowerCase());
      const statusMatch = statusFilter === 'all' || 
        (statusFilter === 'aktif' && (participant.status === 'Aktif' || !participant.status)) ||
        (statusFilter === 'nonaktif' && participant.status === 'Nonaktif');
      const placementMatch = placementFilter === 'all' || 
        (participant.penempatan?.toLowerCase() === placementFilter.toLowerCase());
      return (nameMatch || idMatch) && statusMatch && placementMatch;
    })
    .sort((a, b) => {
      if (sortBy === 'name') return (a.full_name || '').localeCompare(b.full_name || '');
      if (sortBy === 'progress') {
        const progA = progressData[a.user_id]?.progress || 0;
        const progB = progressData[b.user_id]?.progress || 0;
        return progB - progA;
      }
      return 0;
    });

  const averageProgress = participants.length > 0
    ? Math.round(participants.reduce((sum, p) => sum + (progressData[p.user_id]?.progress || 0), 0) / participants.length)
    : 0;

  const getGradeBadgeClass = (grade) => {
    switch (grade) {
      case 'A': return 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30';
      case 'B': return 'bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30';
      case 'C': return 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30';
      case 'D':
      case 'E': return 'bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30';
      default: return 'bg-white/[0.05] text-[#A1A1AA] border border-white/[0.08]';
    }
  };

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Data Peserta Bimbingan
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1">
              Pantau progress akuisisi target, bimbingan lapangan, dan performa akademik seluruh peserta.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 tabular-nums">
            <span className="px-3.5 py-2 bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] rounded-full text-xs font-bold">
              Rata-rata: {averageProgress}% Capaian
            </span>
            <span className="px-3.5 py-2 bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] rounded-full text-xs font-bold">
              {participants.length} Peserta
            </span>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-[#E85432]/10 border border-[#E85432]/30 text-[#E85432] text-xs font-bold flex items-center justify-between gap-3">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError('')}
              className="text-[#E85432] hover:underline shrink-0 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Search & Filters */}
        <div className="bg-[#121216] p-4 rounded-[20px] border border-white/[0.08] flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
          <div className="flex-1 relative min-w-0">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#63636E] pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama peserta, ID pengguna..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[42px] pl-10 pr-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981]/40 transition-all"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2.5 shrink-0">
            {/* Penempatan Selector */}
            <select
              value={placementFilter}
              onChange={(e) => setPlacementFilter(e.target.value)}
              className="w-full lg:w-auto min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:outline-none focus:bg-[#1E1E24] cursor-pointer transition-all"
              title="Filter Penempatan Kerja"
            >
              <option value="all">Semua Penempatan</option>
              <option value="kantor">Kantor (WFO)</option>
              <option value="lapangan">Lapangan (Survey)</option>
            </select>

            {/* Status Selector */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full lg:w-auto min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:outline-none focus:bg-[#1E1E24] cursor-pointer transition-all"
            >
              <option value="all">Semua Status</option>
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </select>

            {/* Sort Selector */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full lg:w-auto min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-semibold text-white focus:outline-none focus:bg-[#1E1E24] cursor-pointer transition-all"
            >
              <option value="name">Urut Nama (A-Z)</option>
              <option value="progress">Capaian Tertinggi</option>
            </select>

            {/* Refresh */}
            <button
              type="button"
              onClick={loadParticipants}
              aria-label="Segarkan data peserta"
              className="min-h-[42px] px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#18181D] text-white hover:bg-[#1E1E24] transition-all inline-flex items-center justify-center gap-2 shrink-0 touch-target cursor-pointer"
              title="Segarkan Data"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span className="text-xs font-bold lg:hidden">Segarkan</span>
            </button>
          </div>
        </div>

        {/* Participants Bento Table */}
        {loading ? (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6">
            <TableSkeleton rows={6} cols={7} />
          </div>
        ) : (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden">
            {sortedAndFilteredParticipants.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#A1A1AA]">
              Tidak ada peserta yang cocok dengan kriteria pencarian.
            </div>
          ) : (
            <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Daftar Peserta Magang">
              <table className="w-full min-w-[860px] divide-y divide-white/[0.06] text-xs">
                <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">ID</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Nama Lengkap</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Penempatan</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Progress Akuisisi</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Nilai & Grade</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Status</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                  {sortedAndFilteredParticipants.map((p) => {
                    const prog = progressData[p.user_id]?.progress || 0;
                    const akuisisi = progressData[p.user_id]?.hasilAkuisisiBPU || 0;
                    const grade = progressData[p.user_id]?.grade || '-';

                    return (
                      <tr key={p.user_id} className="hover:bg-[#1E1E24] transition-colors">
                        <td className="px-5 py-4 whitespace-nowrap font-bold text-white">
                          <span className="bg-[#18181D] border border-white/[0.08] px-2.5 py-1 rounded-full text-[10px] font-mono">
                            {p.unique_id}
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="font-bold text-white max-w-[200px] truncate" title={p.full_name}>{p.full_name}</div>
                          <div className="text-[11px] text-[#A1A1AA] max-w-[200px] truncate" title={p.email || '-'}>{p.email || '-'}</div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize border ${
                            p.penempatan?.toLowerCase() === 'kantor' ? 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30' :
                            p.penempatan?.toLowerCase() === 'lapangan' ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30' :
                            'bg-[#18181D] text-[#A1A1AA] border-white/[0.08]'
                          }`}>
                            {p.penempatan || 'Kantor'}
                          </span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="w-36 tabular-nums">
                            <div className="flex justify-between text-[10px] font-bold text-[#D4D4D8] mb-1">
                              <span>{akuisisi} / {targetAkuisisi} BPU</span>
                              <span className="text-[#10B981]">{prog}%</span>
                            </div>
                            <div className="w-full bg-[#1E1E24] h-2 rounded-full overflow-hidden">
                              <div
                                className="bg-[#10B981] h-full rounded-full transition-all"
                                style={{ width: `${Math.min(100, Math.max(0, prog))}%` }}
                              ></div>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap font-black text-white">
                          {grade !== '-' ? (
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${getGradeBadgeClass(grade)}`}>
                              Grade {grade}
                            </span>
                          ) : (
                            <span className="text-[11px] text-[#63636E] font-medium">Belum dinilai</span>
                          )}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            p.status === 'Aktif' || !p.status
                              ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                              : 'bg-[#E85432]/15 text-[#E85432] border-[#E85432]/30'
                          }`}>
                            {p.status || 'Aktif'}
                          </span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const res = await api.get(`/coordinator/dossier/generate/${p.user_id}?format=html`, { responseType: 'text' });
                                  const htmlContent = typeof res.data === 'string' ? res.data : String(res.data || '');
                                  const blobUrl = window.URL.createObjectURL(new Blob([htmlContent], { type: 'text/html;charset=utf-8' }));
                                  window.open(blobUrl, '_blank', 'noopener,noreferrer');
                                  setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
                                } catch (err) {
                                  setError(err.response?.data?.message || 'Gagal membuka dossier peserta.');
                                }
                              }}
                              className="h-8 px-3 bg-[#18181D] border border-white/[0.08] text-white rounded-full text-[11px] font-bold hover:bg-[#1E1E24] transition-colors inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                              title="Cetak Bundel Berkas Penilaian Resmi Magang (Dossier PDF)"
                            >
                              <FileDown className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                              <span>Dossier</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleViewDetails(p)}
                              className="h-8 px-3.5 bg-[#008F4C] text-white rounded-full text-[11px] font-bold hover:bg-[#10B981] transition-colors hover:text-[#09090B] inline-flex items-center cursor-pointer shrink-0"
                            >
                              Detail Profil
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}

        {/* Modal Participant Details */}
        {showDetails && (
          <ParticipantDetails
            participant={selectedParticipant}
            onClose={() => setShowDetails(false)}
          />
        )}
      </div>
    </Layout>
  );
};

export default Participants;