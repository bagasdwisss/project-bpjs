import React, { useState, useEffect, useContext, useRef } from 'react';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import gradingService from '../../services/gradingService';
import { AuthContext } from '../../context/AuthContext';
import axios from 'axios';
import { FileText, Users, X } from 'lucide-react';
import { TablePageSkeleton, ListSkeleton } from '../Common/Skeleton';

const Grading = () => {
  const { user } = useContext(AuthContext);
  const [participants, setParticipants] = useState([]);
  const [search, setSearch] = useState('');
  const [searchDebounced, setSearchDebounced] = useState('');  // Debounced search value
  const [coordinatorFilter, setCoordinatorFilter] = useState('');
  const cancelTokenRef = useRef(null); // Ref to store the axios cancel token
  const [coordinators, setCoordinators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editData, setEditData] = useState({});
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedParticipant, setSelectedParticipant] = useState(null);
  const [showGradeModal, setShowGradeModal] = useState(false);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [showAddParticipantModal, setShowAddParticipantModal] = useState(false);
  const [availableParticipants, setAvailableParticipants] = useState([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);
  const [selectedParticipants, setSelectedParticipants] = useState([]); // For tracking selected participants
  const [selectAll, setSelectAll] = useState(false); // For select all functionality

  // Fetch data
  const fetchData = async () => {
    // Cancel any previous request
    if (cancelTokenRef.current) {
      cancelTokenRef.current.cancel('Operation canceled due to new request.');
    }

    // Create a new cancel token
    cancelTokenRef.current = axios.CancelToken.source();

    try {
      setLoading(true);
      setError(null);

      const filters = {
        search: search,
        coordinator_id: coordinatorFilter || '',
      };

      const response = await gradingService.getParticipants(filters, cancelTokenRef.current.token);

      if (response.success) {
        const list = Array.isArray(response.data) ? response.data : (response.data?.participants || []);
        setParticipants(list);
      }

      const coordinatorsResponse = await gradingService.getCoordinators();
      if (coordinatorsResponse.success) {
        const cList = Array.isArray(coordinatorsResponse.data) ? coordinatorsResponse.data : (coordinatorsResponse.data?.coordinators || []);
        setCoordinators(cList);
      }
    } catch (err) {
      // Ignore cancellation errors
      if (axios.isCancel(err)) {
        console.log('Request canceled:', err.message);
      } else {
        setError(err.message || 'An error occurred while fetching data');
      }
    } finally {
      setLoading(false);
    }
  };

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchDebounced(search);
    }, 500); // 500ms delay

    return () => {
      clearTimeout(handler);
    };
  }, [search]);

  useEffect(() => {
    fetchData();
  }, [searchDebounced, coordinatorFilter]);
  
  // Cleanup function to cancel any pending requests when component unmounts
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setShowAddParticipantModal(false);
        setShowGradeModal(false);
        setShowDetailModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (cancelTokenRef.current) {
        cancelTokenRef.current.cancel('Component unmounted');
      }
    };
  }, []);

  // Fetch participants without progress entries
  const fetchAvailableParticipants = async () => {
    try {
      setLoadingParticipants(true);
      setError(null);
      setSelectAll(false); // Reset select all state when fetching new participants
      setSelectedParticipants([]); // Reset selected participants when fetching new participants

      console.log('Current user:', user);

      if (!user?.user_id) {
        setError('User information not found. Please login again.');
        return;
      }

      const response = await gradingService.getParticipantsWithoutProgress();

      if (response.success) {
        const aList = Array.isArray(response.data) ? response.data : (response.data?.participants || []);
        console.log('Available participants:', aList);
        setAvailableParticipants(aList);
      } else {
        setError(response.message || 'Gagal memuat peserta yang tersedia');
      }
    } catch (err) {
      console.error('Error fetching available participants:', err);
      setError(err.message || 'Gagal memuat peserta yang tersedia. Pastikan Anda adalah koordinator.');
    } finally {
      setLoadingParticipants(false);
    }
  };

  // Check if participant belongs to current coordinator (or admin)
  const canEditParticipant = (participant) => {
    return user?.role_id === 3 || participant.coordinator_id === user?.user_id;
  };

  // Open add participant modal - hanya untuk coordinator
  const openAddParticipantModal = () => {
    // Pastikan user adalah coordinator
    if (user?.role_id !== 2) {
      setError('Hanya koordinator yang dapat menambah peserta ke grading');
      return;
    }

    setShowAddParticipantModal(true);
    fetchAvailableParticipants();
  };

  // Toggle individual participant selection
  const toggleParticipantSelection = (participantId) => {
    setSelectedParticipants(prev => {
      if (prev.includes(participantId)) {
        return prev.filter(id => id !== participantId);
      } else {
        return [...prev, participantId];
      }
    });
  };

  // Select or deselect all participants
  const toggleSelectAll = () => {
    if (selectAll) {
      setSelectedParticipants([]);
    } else {
      setSelectedParticipants((availableParticipants || []).map(p => p.user_id));
    }
    setSelectAll(!selectAll);
  };

  // Add participant to grading
  const addParticipantToGrading = async (participantId) => {
    try {
      setError(null);
      const response = await gradingService.createProgressEntry(participantId);

      if (response.success) {
        return true;
      }
    } catch (err) {
      setError(err.message || 'Gagal menambahkan peserta');
      return false;
    }
    return false;
  };

  // Add multiple participants to grading
  const addMultipleParticipantsToGrading = async () => {
    if (selectedParticipants.length === 0) {
      setError('Silakan pilih setidaknya satu peserta untuk ditambahkan ke grading');
      return;
    }

    try {
      setError(null);
      let successCount = 0;
      let failCount = 0;

      // Add each selected participant
      for (const participantId of selectedParticipants) {
        const success = await addParticipantToGrading(participantId);
        if (success) {
          successCount++;
        } else {
          failCount++;
        }
      }

      if (successCount > 0) {
        setSuccessMessage(`${successCount} peserta berhasil ditambahkan ke grading!`);
        setShowAddParticipantModal(false);
        await fetchData();

        setTimeout(() => setSuccessMessage(''), 3000);
      }

      if (failCount > 0) {
        setError(`${failCount} peserta gagal ditambahkan.`);
      }
    } catch (err) {
      setError(err.message || 'Gagal menambahkan peserta');
    }
  };

  // Open grade modal
  const openGradeModal = (participant) => {
    if (!canEditParticipant(participant)) {
      setError('Anda hanya bisa mengedit peserta dari koordinator Anda sendiri');
      return;
    }

    setSelectedAssignment(participant);
    setEditData({
      nilai: participant.nilai ?? '',
      grade: participant.grade || '',
      kunjungan_bpu: participant.kunjungan_bpu || 0,
      hasil_akuisisi_bpu: participant.hasil_akuisisi_bpu || 0,
      kunjungan_pu: participant.kunjungan_pu || 0,
      video_viralisasi: participant.video_viralisasi || 0,
      kehadiran_seminar: participant.kehadiran_seminar || 0,
      kehadiran_sosialisasi: participant.kehadiran_sosialisasi || 0,
    });
    setShowGradeModal(true);
  };

  // Save all data (progress components + optional manual score/grade override)
  const saveAllData = async () => {
    try {
      setError(null);
      const targetId = selectedAssignment.progress_id || selectedAssignment.user_id || selectedAssignment.id;

      // Update progress components - scores are calculated dynamically from settings
      const response = await gradingService.updateProgress(targetId, {
        kunjungan_bpu: editData.kunjungan_bpu || 0,
        hasil_akuisisi_bpu: editData.hasil_akuisisi_bpu || 0,
        kunjungan_pu: editData.kunjungan_pu || 0,
        video_viralisasi: editData.video_viralisasi || 0,
        kehadiran_seminar: editData.kehadiran_seminar || 0,
        kehadiran_sosialisasi: editData.kehadiran_sosialisasi || 0,
      });

      const manualScoreChanged =
        editData.nilai !== '' &&
        Number(editData.nilai) !== Number(selectedAssignment.nilai ?? '');
      const manualGradeChanged =
        editData.grade && editData.grade !== (selectedAssignment.grade || '');

      let finalProg = response.data?.progress || response.data;
      if (manualScoreChanged || manualGradeChanged) {
        const scorePayload = {};
        if (editData.nilai !== '') scorePayload.nilai = Number(editData.nilai);
        if (editData.grade) scorePayload.grade = editData.grade;
        const scoreRes = await gradingService.updateScores(targetId, scorePayload);
        if (scoreRes.success && scoreRes.data) {
          finalProg = scoreRes.data;
        }
      }

      if (response.success && finalProg) {
        setSelectedAssignment(prev => ({
          ...prev,
          total_poin: finalProg.total_poin ?? prev.total_poin,
          nilai: finalProg.nilai ?? prev.nilai,
          grade: finalProg.grade ?? prev.grade,
          kunjungan_bpu: finalProg.kunjungan_bpu ?? prev.kunjungan_bpu,
          hasil_akuisisi_bpu: finalProg.hasil_akuisisi_bpu ?? prev.hasil_akuisisi_bpu,
          kunjungan_pu: finalProg.kunjungan_pu ?? prev.kunjungan_pu,
          video_viralisasi: finalProg.video_viralisasi ?? prev.video_viralisasi,
          kehadiran_seminar: finalProg.kehadiran_seminar ?? prev.kehadiran_seminar,
          kehadiran_sosialisasi: finalProg.kehadiran_sosialisasi ?? prev.kehadiran_sosialisasi,
        }));
      }

      setSuccessMessage('Semua data berhasil diperbarui!');
      setShowGradeModal(false);
      await fetchData();

      setTimeout(() => setSuccessMessage(''), 3000);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Gagal memperbarui data');
    }
  };

  // View details
  const viewDetails = async (participantId) => {
    try {
      const response = await gradingService.getParticipantDetail(participantId);
      if (response.success && response.data) {
        const raw = response.data;
        const normalized = raw.participant ? raw : {
          participant: {
            full_name: raw.full_name || raw.participant_name || '-',
            unique_id: raw.unique_id || '-',
            penempatan: raw.penempatan || 'Kantor Cabang',
            status: raw.status || 'Aktif',
          },
          scores: {
            total_poin: raw.total_poin ?? 0,
            nilai: raw.nilai ?? 0,
            grade: raw.grade || '-',
          },
          components: {
            kunjungan_bpu: raw.kunjungan_bpu ?? 0,
            hasil_akuisisi_bpu: raw.hasil_akuisisi_bpu ?? 0,
            kunjungan_pu: raw.kunjungan_pu ?? 0,
            video_viralisasi: raw.video_viralisasi ?? 0,
            kehadiran_seminar: raw.kehadiran_seminar ?? 0,
            kehadiran_sosialisasi: raw.kehadiran_sosialisasi ?? 0,
          },
        };
        setSelectedParticipant(normalized);
        setShowDetailModal(true);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Gagal memuat detail peserta');
    }
  };

  const getGradeColor = (grade) => {
    const colors = {
      A: 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30',
      'B+': 'bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30',
      B: 'bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30',
      'C+': 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30',
      C: 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30',
      D: 'bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30',
      E: 'bg-white/[0.04] text-[#A1A1AA] border border-white/[0.08]',
    };
    return colors[grade] || 'bg-white/[0.04] text-[#A1A1AA] border border-white/[0.08]';
  };

  const getStatusColor = (status) => {
    const colors = {
      pending: 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30',
      graded: 'bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30',
      submitted: 'bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30',
    };
    return colors[status] || 'bg-white/[0.04] text-[#A1A1AA] border border-white/[0.08]';
  };

  // Format date in WIB
  const formatDate = (dateString) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  };

  if (loading) {
    return (
      <Layout>
        <TablePageSkeleton stats={0} rows={6} cols={6} />
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Penilaian &amp; Evaluasi Peserta
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Evaluasi hasil capaian tugas, performa lapangan, dan penetapan nilai grade resmi.
            </p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <button 
              type="button"
              onClick={() => {
                if (cancelTokenRef.current) cancelTokenRef.current.cancel('Refresh');
                setSearchDebounced(search);
                fetchData();
              }} 
              className="px-4 py-2 bg-[#121216] border border-white/[0.08] text-white rounded-full text-xs font-bold hover:bg-[#1E1E24] shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Segarkan
            </button>
            <button 
              type="button"
              onClick={openAddParticipantModal} 
              className="px-5 py-2 bg-[#008F4C] text-white rounded-full text-xs font-bold hover:bg-[#10B981] shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer hover:text-[#09090B]"
            >
              + Tambah Peserta Penilaian
            </button>
          </div>
        </div>

        {/* Messages */}
        {error && (
          <div className="p-3.5 px-5 bg-[#E85432]/10 border border-[#E85432]/25 text-[#E85432] rounded-2xl text-xs font-bold">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="p-3.5 px-5 bg-[#10B981]/12 border border-[#10B981]/30 text-white rounded-2xl text-xs font-bold">
            {successMessage}
          </div>
        )}

        {/* Filters */}
        <div className="bg-[#121216] p-4 rounded-[20px] border border-white/[0.08] flex flex-col md:flex-row gap-3">
          <div className="flex-1 min-w-0">
            <input
              type="text"
              placeholder="Cari peserta, assignment..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981] focus:bg-[#1E1E24] transition"
            />
          </div>

          {(user?.role === 'Administrator' || user?.role_id === 3) && (
            <div className="md:w-64 shrink-0">
              <select 
                value={coordinatorFilter} 
                onChange={(e) => setCoordinatorFilter(e.target.value)} 
                className="w-full px-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-bold text-white focus:outline-none focus:border-[#10B981] focus:bg-[#1E1E24] transition cursor-pointer"
              >
                <option value="">Semua Koordinator</option>
                {(coordinators || []).map((coordinator) => (
                  <option key={coordinator.user_id} value={coordinator.user_id}>
                    {coordinator.full_name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Assignment Table */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-sm overflow-hidden">
            {(!participants || participants.length === 0) ? (
              <div className="text-center py-12 px-4">
                <FileText className="w-12 h-12 text-[#63636E] mx-auto mb-3" />
                <h3 className="text-sm font-medium text-white">Tidak ada assignment</h3>
                <p className="mt-1 text-sm text-[#A1A1AA]">{search || coordinatorFilter ? 'Tidak ada assignment yang sesuai dengan filter.' : 'Tidak ada assignment tersedia untuk grading.'}</p>
              </div>
            ) : (
              <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Daftar Penilaian Peserta">
                <table className="w-full min-w-[780px] divide-y divide-white/[0.06] text-xs">
                  <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                    <tr>
                      <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">PESERTA</th>
                      <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">PENUGASAN</th>
                      <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">UPDATE TERAKHIR</th>
                      <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">STATUS</th>
                      <th className="px-4 sm:px-5 py-3.5 text-left whitespace-nowrap">NILAI &amp; GRADE</th>
                      <th className="px-4 sm:px-5 py-3.5 text-right whitespace-nowrap">AKSI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                    {(participants || []).map((participant) => {
                      const canEdit = canEditParticipant(participant);
                      const targetRowId = participant.progress_id || participant.user_id || participant.id;
                      const displayName = participant.full_name || participant.participant_name || 'Peserta';
                      const status = participant.nilai !== null && participant.nilai !== undefined && Number(participant.nilai) > 0 ? 'graded' : 'pending';
                      const assignmentName = `${displayName} - Penilaian Magang`;

                      return (
                        <tr key={participant.user_id || targetRowId} className="hover:bg-[#1E1E24] transition-colors">
                          {/* PARTICIPANT */}
                          <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap">
                            <div className="text-xs font-bold text-white">{displayName}</div>
                            <div className="text-[11px] font-mono text-[#A1A1AA] tabular-nums">ID: {participant.unique_id || participant.nim || participant.participant_nim || `PES-${participant.user_id || targetRowId}`}</div>
                          </td>

                          {/* ASSIGNMENT */}
                          <td className="px-4 sm:px-5 py-3.5 text-xs font-medium text-white max-w-[220px] truncate" title={assignmentName}>
                            {assignmentName}
                          </td>

                          {/* SUBMITTED */}
                          <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs text-[#A1A1AA] tabular-nums">
                            {formatDate(participant.updated_at || participant.last_updated)}
                          </td>

                          {/* STATUS */}
                          <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold capitalize border ${
                              status === 'graded' ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30' : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                            }`}>
                              {status === 'graded' ? 'Sudah Dinilai' : 'Menunggu'}
                            </span>
                          </td>

                          {/* SCORE */}
                          <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-xs font-black text-white tabular-nums">
                            {participant.nilai ? `${participant.nilai}` : '-'}
                            {participant.grade && (
                              <span className={`ml-2 px-2.5 py-0.5 text-[10px] font-extrabold rounded-full ${getGradeColor(participant.grade)}`}>
                                Grade {participant.grade}
                              </span>
                            )}
                          </td>

                          {/* ACTIONS */}
                          <td className="px-4 sm:px-5 py-3.5 whitespace-nowrap text-right text-xs">
                            <div className="flex justify-end items-center gap-1.5">
                              {canEdit ? (
                                <button 
                                  type="button"
                                  onClick={() => openGradeModal(participant)} 
                                  className="px-3 py-1.5 bg-[#008F4C] text-white font-bold rounded-full hover:bg-[#10B981] transition-colors hover:text-[#09090B] cursor-pointer"
                                >
                                  Beri Nilai
                                </button>
                              ) : (
                                <span className="text-[#A1A1AA] px-3 py-1.5 bg-[#18181D] border border-white/[0.08] rounded-full text-[11px] font-bold">
                                  Lihat Saja
                                </span>
                              )}
                              <button 
                                type="button"
                                onClick={() => viewDetails(targetRowId)} 
                                className="px-3 py-1.5 bg-[#18181D] border border-white/[0.08] text-white font-bold rounded-full hover:bg-[#1E1E24] transition-colors cursor-pointer"
                              >
                                Detail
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

        {/* Add Participant Modal (Portaled) */}
        {showAddParticipantModal && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 z-50 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Tambah Peserta ke Penilaian"
            onClick={(e) => { if (e.target === e.currentTarget) { setShowAddParticipantModal(false); setError(null); } }}
          >
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-white truncate">Tambah Peserta ke Penilaian</h3>
                  <p className="text-xs text-[#A1A1AA] truncate">Pilih peserta yang akan dimasukkan ke tabel evaluasi</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddParticipantModal(false);
                    setError(null);
                  }}
                  aria-label="Tutup dialog"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                {/* Info Coordinator */}
                <div className="mb-4 p-3.5 bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 rounded-2xl text-xs font-medium text-[#A78BFA]">
                  Menampilkan peserta binaan <strong>{user?.full_name}</strong> yang belum memiliki entri grading.
                </div>

                {/* Error Display */}
                {error && (
                  <div className="mb-4 p-3 bg-[#E85432]/10 border border-[#E85432]/25 rounded-2xl text-xs font-bold text-[#E85432]">
                    {error}
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-bold text-white">Daftar Peserta Tersedia:</p>
                    {availableParticipants.length > 0 && (
                      <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          id="select-all"
                          checked={selectAll}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 accent-[#10B981] rounded cursor-pointer"
                        />
                        <span className="tabular-nums">Pilih Semua ({selectedParticipants.length}/{availableParticipants.length})</span>
                      </label>
                    )}
                  </div>

                  {loadingParticipants ? (
                    <ListSkeleton items={4} />
                  ) : availableParticipants.length === 0 ? (
                    <div className="text-center py-8 bg-[#18181D] rounded-2xl border border-white/[0.08]">
                      <Users className="w-8 h-8 text-[#63636E] mx-auto mb-2" />
                      <p className="text-xs font-bold text-white">Tidak ada peserta yang tersedia</p>
                      <p className="text-[11px] text-[#63636E] mt-1">Semua peserta binaan Anda sudah terdaftar di penilaian.</p>
                    </div>
                  ) : (
                    <div className="max-h-64 overflow-auto overscroll-contain border border-white/[0.08] rounded-2xl">
                      <table className="min-w-full divide-y divide-white/[0.06] text-xs">
                        <thead className="bg-[#18181D] sticky top-0 z-10">
                          <tr>
                            <th className="px-4 py-2.5 text-left w-12">
                              <input
                                type="checkbox"
                                id="select-all-header"
                                checked={selectAll}
                                onChange={toggleSelectAll}
                                className="h-4 w-4 accent-[#10B981] rounded cursor-pointer"
                              />
                            </th>
                            <th className="px-4 py-2.5 text-left font-bold text-[#A1A1AA] whitespace-nowrap">Nama Peserta</th>
                            <th className="px-4 py-2.5 text-left font-bold text-[#A1A1AA] whitespace-nowrap">ID Unik</th>
                          </tr>
                        </thead>
                        <tbody className="bg-[#121216] divide-y divide-white/[0.06]">
                          {(availableParticipants || []).map((participant) => (
                            <tr key={participant.user_id} className="hover:bg-[#1E1E24] transition">
                              <td className="px-4 py-2.5">
                                <input
                                  type="checkbox"
                                  id={`participant-${participant.user_id}`}
                                  checked={selectedParticipants.includes(participant.user_id)}
                                  onChange={() => toggleParticipantSelection(participant.user_id)}
                                  className="h-4 w-4 accent-[#10B981] rounded cursor-pointer"
                                />
                              </td>
                              <td className="px-4 py-2.5 font-bold text-white">{participant.full_name}</td>
                              <td className="px-4 py-2.5 text-[#A1A1AA] font-mono font-medium tabular-nums whitespace-nowrap">{participant.unique_id}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row sm:justify-end items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddParticipantModal(false);
                    setError(null);
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer"
                >
                  Tutup
                </button>
                <button 
                  type="button"
                  onClick={fetchAvailableParticipants} 
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer"
                >
                  Segarkan
                </button>
                <button
                  type="button"
                  onClick={addMultipleParticipantsToGrading}
                  disabled={selectedParticipants.length === 0}
                  className={`w-full sm:w-auto px-6 py-2.5 rounded-full text-xs font-bold transition shadow-sm ${
                    selectedParticipants.length === 0
                      ? 'bg-white/[0.08] text-[#63636E] cursor-not-allowed'
                      : 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] cursor-pointer'
                  }`}
                >
                  Tambahkan {selectedParticipants.length > 0 ? `(${selectedParticipants.length})` : ''} Peserta
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Grade Modal (Portaled) */}
        {showGradeModal && selectedAssignment && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 z-50 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Edit Nilai dan Progress"
            onClick={(e) => { if (e.target === e.currentTarget) setShowGradeModal(false); }}
          >
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] shadow-2xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-white truncate">
                    Edit Nilai &amp; Progress — {selectedAssignment.full_name || selectedAssignment.participant_name}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] truncate">Perbarui komponen evaluasi tugas dan penetapan nilai resmi</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGradeModal(false)}
                  aria-label="Tutup dialog"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  {/* Scores Section */}
                  <div className="space-y-4 bg-[#18181D] p-4 sm:p-5 rounded-2xl border border-white/[0.08]">
                    <h4 className="font-bold text-xs uppercase tracking-wider text-white pb-2 border-b border-white/[0.08]">
                      Nilai Akhir &amp; Grade
                    </h4>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1.5">Skor Akhir (0 - 100%)</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={editData.nilai || ''}
                        onChange={(e) =>
                          setEditData({
                            ...editData,
                            nilai: e.target.value,
                          })
                        }
                        className="w-full px-4 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981] transition"
                        placeholder="Contoh: 88"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5">Penetapan Grade</label>
                      <select
                        value={editData.grade || ''}
                        onChange={(e) =>
                          setEditData({
                            ...editData,
                            grade: e.target.value,
                          })
                        }
                        className="w-full px-4 py-2.5 bg-[#121216] border border-white/[0.08] rounded-xl text-xs font-bold text-white focus:outline-none focus:border-[#10B981] transition cursor-pointer"
                      >
                        <option value="">Pilih Grade</option>
                        <option value="A">Grade A (Sangat Memuaskan)</option>
                        <option value="B+">Grade B+ (Memuaskan)</option>
                        <option value="B">Grade B (Baik)</option>
                        <option value="C+">Grade C+ (Cukup Baik)</option>
                        <option value="C">Grade C (Cukup)</option>
                        <option value="D">Grade D (Kurang)</option>
                        <option value="E">Grade E (Gagal)</option>
                      </select>
                    </div>
                  </div>

                  {/* Progress Components Section */}
                  <div className="space-y-4 bg-[#18181D] p-4 sm:p-5 rounded-2xl border border-white/[0.08]">
                    <h4 className="font-bold text-xs uppercase tracking-wider text-white pb-2 border-b border-white/[0.08]">
                      Komponen Target Lapangan
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div>
                        <label className="block text-xs font-bold text-white mb-1">Kunjungan BPU</label>
                        <input
                          type="number"
                          min="0"
                          value={editData.kunjungan_bpu || 0}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              kunjungan_bpu: parseInt(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#121216] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-medium text-white tabular-nums focus:outline-none focus:border-[#10B981]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-white mb-1">Hasil Akuisisi</label>
                        <input
                          type="number"
                          min="0"
                          value={editData.hasil_akuisisi_bpu || 0}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              hasil_akuisisi_bpu: parseInt(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#121216] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-medium text-white tabular-nums focus:outline-none focus:border-[#10B981]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-white mb-1">Kunjungan PU</label>
                        <input
                          type="number"
                          min="0"
                          value={editData.kunjungan_pu || 0}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              kunjungan_pu: parseInt(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#121216] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-medium text-white tabular-nums focus:outline-none focus:border-[#10B981]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-white mb-1">Video Viralisasi</label>
                        <input
                          type="number"
                          min="0"
                          value={editData.video_viralisasi || 0}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              video_viralisasi: parseInt(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#121216] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-medium text-white tabular-nums focus:outline-none focus:border-[#10B981]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-white mb-1">Kehadiran Seminar</label>
                        <input
                          type="number"
                          min="0"
                          value={editData.kehadiran_seminar || 0}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              kehadiran_seminar: parseInt(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#121216] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-medium text-white tabular-nums focus:outline-none focus:border-[#10B981]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-white mb-1">Sosialisasi</label>
                        <input
                          type="number"
                          min="0"
                          value={editData.kehadiran_sosialisasi || 0}
                          onChange={(e) =>
                            setEditData({
                              ...editData,
                              kehadiran_sosialisasi: parseInt(e.target.value) || 0,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#121216] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-medium text-white tabular-nums focus:outline-none focus:border-[#10B981]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex flex-col-reverse sm:flex-row sm:justify-end items-stretch sm:items-center gap-2.5">
                <button 
                  type="button"
                  onClick={() => setShowGradeModal(false)} 
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer"
                >
                  Batal
                </button>
                <button 
                  type="button"
                  onClick={saveAllData} 
                  className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold transition shadow-sm hover:text-[#09090B] cursor-pointer"
                >
                  Simpan Perubahan Nilai
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Detail Modal (Portaled) */}
        {showDetailModal && selectedParticipant && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 z-50 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Detail Evaluasi Peserta"
            onClick={(e) => { if (e.target === e.currentTarget) setShowDetailModal(false); }}
          >
            <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] shadow-2xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-bold text-white truncate">
                    Detail Evaluasi — {selectedParticipant.participant.full_name}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] truncate">Ringkasan profil dan pencapaian tugas peserta</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDetailModal(false)}
                  aria-label="Tutup dialog"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition shrink-0 touch-target cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  <div className="bg-[#18181D] p-4 sm:p-5 rounded-2xl border border-white/[0.08]">
                    <h4 className="font-bold text-xs uppercase tracking-wider text-[#A1A1AA] mb-3">
                      Identitas Peserta
                    </h4>
                    <div className="space-y-2 text-xs">
                      <div>
                        <span className="text-[#63636E]">ID Unik:</span>{' '}
                        <strong className="text-white font-mono tabular-nums">{selectedParticipant.participant.unique_id}</strong>
                      </div>
                      <div>
                        <span className="text-[#63636E]">Status Bimbingan:</span>{' '}
                        <strong className="text-[#10B981] font-bold">Peserta Binaan Aktif</strong>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#F59E0B]/15 p-4 sm:p-5 rounded-2xl border border-[#F59E0B]/30">
                    <h4 className="font-bold text-xs uppercase tracking-wider text-[#F59E0B] mb-3">
                      Pencapaian Nilai
                    </h4>
                    <div className="space-y-2 text-xs tabular-nums">
                      <div>
                        <span className="text-[#F59E0B]">Total Poin:</span>{' '}
                        <strong className="text-white">{selectedParticipant.scores.total_poin}</strong>
                      </div>
                      <div>
                        <span className="text-[#F59E0B]">Nilai Agregat:</span>{' '}
                        <strong className="text-white">{selectedParticipant.scores.nilai ? `${selectedParticipant.scores.nilai}%` : 'Belum dinilai'}</strong>
                      </div>
                      <div>
                        <span className="text-[#F59E0B]">Grade Resmi:</span>
                        <span className="ml-2 font-bold text-white bg-[#121216] px-2 py-0.5 rounded-full border border-[#F59E0B]/30">
                          {selectedParticipant.scores.grade || '-'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-xs uppercase tracking-wider text-[#A1A1AA] mb-3">
                    Komponen Capaian Target
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {Object.entries(selectedParticipant.components).map(([key, value]) => (
                      <div key={key} className="bg-[#18181D] border border-white/[0.08] p-4 rounded-2xl shadow-sm">
                        <div className="text-[11px] font-bold text-[#A1A1AA] capitalize">{key.replace(/_/g, ' ')}</div>
                        <div className="text-lg font-black text-white mt-1 tabular-nums">{value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[#18181D] border-t border-white/[0.08] flex justify-end">
                <button 
                  type="button"
                  onClick={() => setShowDetailModal(false)} 
                  className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold transition shadow-sm hover:text-[#09090B] cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    </Layout>
  );
};

export default Grading;
