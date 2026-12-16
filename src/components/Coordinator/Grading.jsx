import React, { useState, useEffect, useContext, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import gradingService from '../../services/gradingService';
import api from '../../services/api';
import { AuthContext } from '../../context/AuthContext';
import axios from 'axios';
import { FileText, Users, X, Lock, Unlock, Database, ShieldCheck, KeyRound, Eye, EyeOff, AlertTriangle, History, Loader2, RefreshCw } from 'lucide-react';
import { ListSkeleton } from '../Common/Skeleton';
import { CoordinatorGradingSkeleton } from '../Common/PageSkeletons';
import Modal from '../Common/Modal';
import NeoSelect from '../Common/NeoSelect';

const Grading = () => {
  const location = useLocation();
  const { user } = useContext(AuthContext);
  const [participants, setParticipants] = useState([]);
  const [search, setSearch] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });
  const [searchDebounced, setSearchDebounced] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });  // Debounced search value

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null) {
      setSearch(q);
      setSearchDebounced(q);
    }
  }, [location.search]);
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
  const [detailModuleScores, setDetailModuleScores] = useState([]);
  const [cdcHistoryByScore, setCdcHistoryByScore] = useState({});
  const [loadingCdcScoreId, setLoadingCdcScoreId] = useState(null);

  useEffect(() => {
    if (!showDetailModal || !selectedParticipant?.participant?.user_id) {
      setDetailModuleScores([]);
      setCdcHistoryByScore({});
      return;
    }
    let cancelled = false;
    api.get(`/coordinator/scores/participant/${selectedParticipant.participant.user_id}`, { skipCache: true })
      .then((res) => {
        if (!cancelled && res.data?.success) {
          setDetailModuleScores(res.data.data || []);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [showDetailModal, selectedParticipant]);

  const handleLoadCdcHistory = async (scoreId) => {
    if (loadingCdcScoreId) return;
    if (cdcHistoryByScore[scoreId]) {
      setCdcHistoryByScore((prev) => {
        const next = { ...prev };
        delete next[scoreId];
        return next;
      });
      return;
    }
    try {
      setLoadingCdcScoreId(scoreId);
      const res = await api.get(`/coordinator/scores/${scoreId}/cdc-history`, { skipCache: true });
      if (res.data?.success) {
        setCdcHistoryByScore((prev) => ({ ...prev, [scoreId]: res.data.data || [] }));
      }
    } catch {
      setCdcHistoryByScore((prev) => ({ ...prev, [scoreId]: [] }));
    } finally {
      setLoadingCdcScoreId(null);
    }
  };
  const [showGradeModal, setShowGradeModal] = useState(false);
  const [savingGrade, setSavingGrade] = useState(false);
  const [addingParticipants, setAddingParticipants] = useState(false);
  const [loadingDetailId, setLoadingDetailId] = useState(null);
  const [selectedAssignment, setSelectedAssignment] = useState(null);
  const [showAddParticipantModal, setShowAddParticipantModal] = useState(false);
  const [availableParticipants, setAvailableParticipants] = useState([]);
  const [loadingParticipants, setLoadingParticipants] = useState(false);
  const [selectedParticipants, setSelectedParticipants] = useState([]); // For tracking selected participants
  const [selectAll, setSelectAll] = useState(false); // For select all functionality
  const [gradingConfig, setGradingConfig] = useState(null);
  const [togglingLockId, setTogglingLockId] = useState(null);
  const [lockAuthModal, setLockAuthModal] = useState({
    open: false,
    mode: 'bulk', // 'bulk' | 'single'
    participant: null,
    nextLocked: true,
  });
  const [lockAuthPassword, setLockAuthPassword] = useState('');
  const [showLockPassword, setShowLockPassword] = useState(false);
  const [lockAuthError, setLockAuthError] = useState('');

  const computeAutoGrade = (data, cfg) => {
    const s = cfg?.raw || cfg || {};
    const t_kbpu = parseInt(s.target_kunjungan_bpu ?? cfg?.targets?.target_kunjungan_bpu, 10) || 30;
    const t_abpu = parseInt(s.target_akuisisi_bpu ?? cfg?.targets?.target_akuisisi_bpu, 10) || 20;
    const t_kpu = parseInt(s.target_kunjungan_pu ?? cfg?.targets?.target_kunjungan_pu, 10) || 7;
    const t_vid = parseInt(s.target_video ?? cfg?.targets?.target_video, 10) || 1;
    const t_sem = parseInt(s.target_seminar ?? cfg?.targets?.target_seminar, 10) || 2;
    const t_sos = parseInt(s.target_sosialisasi ?? cfg?.targets?.target_sosialisasi, 10) || 1;

    const k_bpu = Math.min(100, ((Number(data.kunjungan_bpu) || 0) / t_kbpu) * 100);
    const a_bpu = Math.min(100, ((Number(data.hasil_akuisisi_bpu) || 0) / t_abpu) * 100);
    const k_pu = Math.min(100, ((Number(data.kunjungan_pu) || 0) / t_kpu) * 100);
    const video = Math.min(100, ((Number(data.video_viralisasi) || 0) / t_vid) * 100);
    const seminar = Math.min(100, ((Number(data.kehadiran_seminar) || 0) / t_sem) * 100);
    const sosialisasi = Math.min(100, ((Number(data.kehadiran_sosialisasi) || 0) / t_sos) * 100);

    const w_abpu = parseFloat(s.weight_akuisisi_bpu ?? cfg?.weights?.akuisisi_bpu) || 0.30;
    const w_kbpu = parseFloat(s.weight_kunjungan_bpu ?? cfg?.weights?.kunjungan_bpu) || 0.20;
    const w_kpu = parseFloat(s.weight_kunjungan_pu ?? cfg?.weights?.kunjungan_pu) || 0.15;
    const w_vid = parseFloat(s.weight_video ?? cfg?.weights?.video) || 0.15;
    const w_sem = parseFloat(s.weight_seminar ?? cfg?.weights?.seminar) || 0.10;
    const w_sos = parseFloat(s.weight_sosialisasi ?? cfg?.weights?.sosialisasi) || 0.10;

    const finalScore = Math.round(
      a_bpu * w_abpu +
      k_bpu * w_kbpu +
      k_pu * w_kpu +
      video * w_vid +
      seminar * w_sem +
      sosialisasi * w_sos
    );

    const c_a = parseInt(s.grade_a_cutoff ?? cfg?.cutoffs?.grade_a, 10) || 85;
    const c_b = parseInt(s.grade_b_cutoff ?? cfg?.cutoffs?.grade_b, 10) || 75;
    const c_c = parseInt(s.grade_c_cutoff ?? cfg?.cutoffs?.grade_c, 10) || 65;
    const c_d = parseInt(s.grade_d_cutoff ?? cfg?.cutoffs?.grade_d, 10) || 50;

    let grade = 'E';
    if (finalScore >= c_a) grade = 'A';
    else if (finalScore >= c_b) grade = 'B';
    else if (finalScore >= c_c) grade = 'C';
    else if (finalScore >= c_d) grade = 'D';

    return { finalScore, grade };
  };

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

      const configResponse = await gradingService.getConfiguration().catch(() => null);
      if (configResponse?.success && configResponse?.data) {
        setGradingConfig(configResponse.data);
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
    if (addingParticipants) return;
    if (selectedParticipants.length === 0) {
      setError('Silakan pilih setidaknya satu peserta untuk ditambahkan ke grading');
      return;
    }

    setAddingParticipants(true);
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
    } finally {
      setAddingParticipants(false);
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

  // Save all data (Option 1: BPU metrics from DB, Nilai & Grade auto-calculated on server)
  const saveAllData = async () => {
    if (savingGrade) return;
    setSavingGrade(true);
    try {
      setError(null);
      // Always pass unambiguous user_id to prevent progress.id vs user_id collisions
      const targetId = selectedAssignment.user_id || selectedAssignment.id;

      const response = await gradingService.updateProgress(targetId, {
        kunjungan_pu: editData.kunjungan_pu || 0,
        video_viralisasi: editData.video_viralisasi || 0,
        kehadiran_seminar: editData.kehadiran_seminar || 0,
        kehadiran_sosialisasi: editData.kehadiran_sosialisasi || 0,
      });

      const finalProg = response.data?.progress || response.data;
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

      setSuccessMessage('Komponen penilaian disimpan! Nilai & Grade dihitung otomatis oleh sistem.');
      setShowGradeModal(false);
      await fetchData();

      setTimeout(() => setSuccessMessage(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Gagal memperbarui data');
    } finally {
      setSavingGrade(false);
    }
  };

  const openLockAuthModal = ({ mode, participant = null, nextLocked }) => {
    setLockAuthPassword('');
    setShowLockPassword(false);
    setLockAuthError('');
    setLockAuthModal({
      open: true,
      mode,
      participant,
      nextLocked,
    });
  };

  const closeLockAuthModal = () => {
    if (togglingLockId) return;
    setLockAuthModal((prev) => ({ ...prev, open: false }));
    setLockAuthPassword('');
    setLockAuthError('');
  };

  const handleToggleUserBpuLock = (participant) => {
    const uid = participant?.user_id || participant?.id;
    if (!uid) return;
    openLockAuthModal({
      mode: 'single',
      participant,
      nextLocked: !participant.bpu_locked,
    });
  };

  const handleToggleBulkBpuLock = () => {
    const allLocked = participants.length > 0 && participants.every((p) => p.bpu_locked);
    openLockAuthModal({
      mode: 'bulk',
      participant: null,
      nextLocked: !allLocked,
    });
  };

  const submitLockAuth = async (e) => {
    e.preventDefault();
    if (togglingLockId) return;
    if (!lockAuthPassword.trim()) {
      setLockAuthError('Masukkan kata sandi akun Koordinator terlebih dahulu.');
      return;
    }

    const { mode, participant, nextLocked } = lockAuthModal;
    const uid = participant?.user_id || participant?.id;
    setTogglingLockId(mode === 'bulk' ? 'bulk' : uid);
    setLockAuthError('');
    setError(null);

    try {
      const res =
        mode === 'bulk'
          ? await gradingService.setBulkBpuLock(nextLocked, lockAuthPassword)
          : await gradingService.setBpuLock(uid, nextLocked, lockAuthPassword);

      if (res.success) {
        setSuccessMessage(res.message);
        if (mode === 'single' && selectedAssignment && Number(selectedAssignment.user_id) === Number(uid)) {
          setSelectedAssignment((prev) => ({ ...prev, bpu_locked: nextLocked }));
        } else if (mode === 'bulk' && selectedAssignment) {
          setSelectedAssignment((prev) => ({ ...prev, bpu_locked: nextLocked }));
        }
        setLockAuthModal((prev) => ({ ...prev, open: false }));
        setLockAuthPassword('');
        await fetchData();
        setTimeout(() => setSuccessMessage(''), 4000);
      }
    } catch (err) {
      setLockAuthError(err.message || 'Gagal memverifikasi kata sandi Koordinator.');
    } finally {
      setTogglingLockId(null);
    }
  };

  // View details
  const viewDetails = async (participantId) => {
    if (loadingDetailId) return;
    setLoadingDetailId(participantId);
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
    } finally {
      setLoadingDetailId(null);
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
        <CoordinatorGradingSkeleton />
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
              disabled={loading}
              onClick={() => {
                if (loading) return;
                if (cancelTokenRef.current) cancelTokenRef.current.cancel('Refresh');
                setSearchDebounced(search);
                fetchData();
              }} 
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#121216] border border-white/[0.08] text-white rounded-full text-xs font-bold hover:bg-[#1E1E24] shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin text-[#10B981]' : ''}`} />
              <span>{loading ? 'Menyegarkan...' : 'Segarkan'}</span>
            </button>
            <button 
              type="button"
              onClick={handleToggleBulkBpuLock}
              disabled={togglingLockId === 'bulk' || participants.length === 0}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                participants.length > 0 && participants.every(p => p.bpu_locked)
                  ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30'
                  : 'bg-rose-500/20 border border-rose-500/40 text-rose-200 hover:bg-rose-500/30'
              }`}
              title="Bekukan / freeze input Akuisisi BPU di laman peserta saat penilaian berlangsung"
            >
              {participants.length > 0 && participants.every(p => p.bpu_locked) ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span>BUKA KUNCI AKUISISI BPU</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>KUNCI AKUISISI BPU</span>
                </>
              )}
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
              <NeoSelect
                ariaLabel="Filter Koordinator"
                value={coordinatorFilter}
                onChange={(e) => setCoordinatorFilter(e.target.value)}
                placeholder="Semua Koordinator"
                searchPlaceholder="Cari koordinator..."
                options={(coordinators || []).map((coordinator) => ({
                  value: String(coordinator.user_id),
                  label: coordinator.full_name
                }))}
              />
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
                      const targetRowId = participant.user_id || participant.id;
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
                              {canEdit && (
                                <button
                                  type="button"
                                  disabled={togglingLockId === (participant.user_id || participant.id)}
                                  onClick={() => handleToggleUserBpuLock(participant)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                                    participant.bpu_locked
                                      ? 'bg-rose-500/15 border-rose-500/35 text-rose-300 hover:bg-rose-500/25'
                                      : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white'
                                  }`}
                                  title={participant.bpu_locked ? 'Input Akuisisi BPU Terkunci — klik untuk membuka' : 'Kunci input Akuisisi BPU peserta ini'}
                                >
                                  {participant.bpu_locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                                  <span>{participant.bpu_locked ? 'Terkunci' : 'Kunci BPU'}</span>
                                </button>
                              )}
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
                                disabled={loadingDetailId === targetRowId}
                                onClick={() => viewDetails(targetRowId)} 
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#18181D] border border-white/[0.08] text-white font-bold rounded-full hover:bg-[#1E1E24] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {loadingDetailId === targetRowId && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                                <span>{loadingDetailId === targetRowId ? 'Memuat...' : 'Detail'}</span>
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
                  disabled={loadingParticipants || addingParticipants}
                  onClick={fetchAvailableParticipants} 
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loadingParticipants ? 'animate-spin' : ''}`} />
                  <span>{loadingParticipants ? 'Memuat...' : 'Segarkan'}</span>
                </button>
                <button
                  type="button"
                  onClick={addMultipleParticipantsToGrading}
                  disabled={selectedParticipants.length === 0 || addingParticipants}
                  className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full text-xs font-bold transition shadow-sm ${
                    selectedParticipants.length === 0 || addingParticipants
                      ? 'bg-white/[0.08] text-[#63636E] cursor-not-allowed'
                      : 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] cursor-pointer'
                  }`}
                >
                  {addingParticipants && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>
                    {addingParticipants
                      ? 'Menambahkan...'
                      : `Tambahkan ${selectedParticipants.length > 0 ? `(${selectedParticipants.length})` : ''} Peserta`}
                  </span>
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
                  {/* Scores Section (Otomatis Anti-Fraud) */}
                  {(() => {
                    const livePreview = computeAutoGrade(editData, gradingConfig);
                    return (
                      <div className="space-y-4 bg-[#18181D] p-4 sm:p-5 rounded-2xl border border-white/[0.08]">
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
                          <h4 className="font-bold text-xs uppercase tracking-wider text-white">
                            Nilai Akhir &amp; Grade Otomatis
                          </h4>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                            <ShieldCheck className="w-3 h-3" />
                            Anti-Fraud Lock
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="p-3.5 rounded-xl bg-[#121216] border border-white/[0.08]">
                            <p className="text-[11px] font-bold text-[#A1A1AA]">Skor Akhir Sistem</p>
                            <p className="text-2xl font-black text-white mt-1 tabular-nums">{livePreview.finalScore}%</p>
                          </div>
                          <div className="p-3.5 rounded-xl bg-[#121216] border border-white/[0.08]">
                            <p className="text-[11px] font-bold text-[#A1A1AA]">Grade Otomatis</p>
                            <p className="text-2xl font-black text-emerald-400 mt-1">{livePreview.grade}</p>
                          </div>
                        </div>

                        <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                          Nilai dan Grade dihitung 100% otomatis oleh sistem berdasarkan bobot resmi dari database agar tidak terjadi manipulasi atau kecurangan penilaian.
                        </p>

                        <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white">Status Kunci Akuisisi BPU</p>
                            <p className="text-[11px] text-[#A1A1AA]">
                              {selectedAssignment.bpu_locked
                                ? 'Tombol input Akuisisi BPU peserta sedang dibekukan.'
                                : 'Peserta masih dapat menambah Akuisisi BPU.'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleUserBpuLock(selectedAssignment)}
                            disabled={togglingLockId === selectedAssignment.user_id}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-all ${
                              selectedAssignment.bpu_locked
                                ? 'bg-amber-500/20 border border-amber-500/35 text-amber-300'
                                : 'bg-rose-500/20 border border-rose-500/35 text-rose-200'
                            }`}
                          >
                            {selectedAssignment.bpu_locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            <span>{selectedAssignment.bpu_locked ? 'Buka Kunci' : 'Kunci BPU'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Progress Components Section */}
                  <div className="space-y-4 bg-[#18181D] p-4 sm:p-5 rounded-2xl border border-white/[0.08]">
                    <h4 className="font-bold text-xs uppercase tracking-wider text-white pb-2 border-b border-white/[0.08]">
                      Komponen Target Lapangan
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                      <div>
                        <label className="flex items-center justify-between text-xs font-bold text-white mb-1">
                          <span>Kunjungan BPU</span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                            <Database className="w-3 h-3" />
                            Auto DB
                          </span>
                        </label>
                        <input
                          type="number"
                          readOnly
                          disabled
                          value={editData.kunjungan_bpu || 0}
                          className="w-full px-3 py-2 bg-[#09090B]/60 border border-emerald-500/25 rounded-xl text-xs sm:text-sm font-bold text-emerald-300 tabular-nums cursor-not-allowed"
                        />
                      </div>

                      <div>
                        <label className="flex items-center justify-between text-xs font-bold text-white mb-1">
                          <span>Hasil Akuisisi BPU</span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
                            <Database className="w-3 h-3" />
                            Auto DB (Lunas)
                          </span>
                        </label>
                        <input
                          type="number"
                          readOnly
                          disabled
                          value={editData.hasil_akuisisi_bpu || 0}
                          className="w-full px-3 py-2 bg-[#09090B]/60 border border-emerald-500/25 rounded-xl text-xs sm:text-sm font-bold text-emerald-300 tabular-nums cursor-not-allowed"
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
                  disabled={savingGrade}
                  onClick={() => setShowGradeModal(false)} 
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Batal
                </button>
                <button 
                  type="button"
                  disabled={savingGrade}
                  onClick={saveAllData} 
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white text-xs font-bold transition shadow-sm hover:text-[#09090B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {savingGrade && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{savingGrade ? 'Menyimpan...' : 'Simpan Perubahan Nilai'}</span>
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

                {/* Score CDC Diff Audit History (#54) */}
                <div className="mt-6 pt-5 border-t border-white/[0.08] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-bold text-xs uppercase tracking-wider text-[#A1A1AA] flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                      <span>Riwayat Nilai Modul &amp; Jejak Revisi (CDC Diff)</span>
                    </h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] tabular-nums">
                      {detailModuleScores.length} Modul
                    </span>
                  </div>

                  {detailModuleScores.length === 0 ? (
                    <p className="text-xs text-[#63636E] bg-[#18181D] border border-white/[0.06] rounded-xl p-3.5">
                      Belum ada catatan nilai modul individual untuk peserta ini.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {detailModuleScores.map((sc) => {
                        const history = cdcHistoryByScore[sc.score_id];
                        const isOpen = history !== undefined;
                        return (
                          <div key={sc.score_id} className="p-3.5 rounded-xl bg-[#18181D] border border-white/[0.08] space-y-2.5 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-white truncate">{sc.module_name || `Modul #${sc.module_id}`}</p>
                                <p className="text-[11px] text-[#A1A1AA]">
                                  Nilai: <strong className="text-[#10B981] tabular-nums">{sc.score_value}</strong> • {sc.comments || 'Tanpa catatan'}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={loadingCdcScoreId === sc.score_id}
                                onClick={() => handleLoadCdcHistory(sc.score_id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#8B5CF6]/15 hover:bg-[#8B5CF6]/25 border border-[#8B5CF6]/30 text-[#A78BFA] text-[11px] font-bold transition cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {loadingCdcScoreId === sc.score_id ? (
                                  <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                                ) : (
                                  <History className="w-3 h-3 shrink-0" />
                                )}
                                <span>{loadingCdcScoreId === sc.score_id ? 'Memuat...' : isOpen ? 'Tutup Diff' : 'Lihat Riwayat CDC'}</span>
                              </button>
                            </div>
                            {isOpen && (
                              <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                                {history.length === 0 ? (
                                  <p className="text-[11px] text-[#63636E]">Belum ada riwayat perubahan (nilai belum pernah direvisi sejak input awal).</p>
                                ) : (
                                  history.map((diff) => (
                                    <div key={diff.diff_id || diff.id || diff.created_at} className="p-2.5 rounded-lg bg-[#121216] border border-white/[0.06] text-[11px] space-y-0.5">
                                      <p className="font-bold text-white">{diff.diff_summary || 'Perubahan nilai tercatat'}</p>
                                      <p className="text-[#A1A1AA]">
                                        Oleh {diff.coordinator_name || 'Koordinator'} • {diff.created_at ? new Date(diff.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'} WIB
                                      </p>
                                    </div>
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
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
        {/* BPU Lock Password Authorization Modal */}
        <Modal
          isOpen={lockAuthModal.open}
          onClose={closeLockAuthModal}
          title={
            lockAuthModal.nextLocked
              ? lockAuthModal.mode === 'bulk'
                ? 'Otorisasi Kunci Akuisisi BPU (Semua Peserta)'
                : `Otorisasi Kunci Akuisisi BPU — ${lockAuthModal.participant?.full_name || 'Peserta'}`
              : lockAuthModal.mode === 'bulk'
                ? 'Otorisasi Buka Kunci Akuisisi BPU (Semua Peserta)'
                : `Otorisasi Buka Kunci BPU — ${lockAuthModal.participant?.full_name || 'Peserta'}`
          }
          subtitle="Masukkan kata sandi akun Koordinator Anda untuk mencegah perubahan tidak disengaja."
          maxWidth="max-w-md"
          footer={
            <>
              <button
                type="button"
                onClick={closeLockAuthModal}
                disabled={Boolean(togglingLockId)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-full border border-white/[0.08] bg-[#121216] text-xs font-bold text-white hover:bg-[#1E1E24] transition cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="submit"
                form="bpu-lock-auth-form"
                disabled={Boolean(togglingLockId) || !lockAuthPassword.trim()}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold transition shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  lockAuthModal.nextLocked
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B]'
                }`}
              >
                {togglingLockId ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : lockAuthModal.nextLocked ? (
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {togglingLockId
                    ? 'Memverifikasi...'
                    : lockAuthModal.nextLocked
                      ? 'Konfirmasi & Kunci BPU'
                      : 'Konfirmasi & Buka Kunci'}
                </span>
              </button>
            </>
          }
        >
          <form id="bpu-lock-auth-form" onSubmit={submitLockAuth} className="space-y-4">
            <div
              className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
                lockAuthModal.nextLocked
                  ? 'bg-rose-500/12 border-rose-500/30 text-rose-200'
                  : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                {lockAuthModal.nextLocked ? (
                  lockAuthModal.mode === 'bulk' ? (
                    <>
                      Tombol <strong>Tambah Hasil Akuisisi</strong> dan unggah bukti untuk{' '}
                      <strong>seluruh peserta binaan ({participants.length} peserta)</strong> akan dibekukan sementara
                      selama penilaian berlangsung.
                    </>
                  ) : (
                    <>
                      Tombol <strong>Tambah Hasil Akuisisi</strong> dan unggah bukti untuk{' '}
                      <strong>{lockAuthModal.participant?.full_name}</strong> akan dibekukan sementara agar tidak
                      mengubah data setelah penilaian.
                    </>
                  )
                ) : lockAuthModal.mode === 'bulk' ? (
                  <>
                    Akses tambah &amp; unggah bukti Akuisisi BPU untuk{' '}
                    <strong>seluruh peserta binaan ({participants.length} peserta)</strong> akan dibuka kembali.
                  </>
                ) : (
                  <>
                    Akses tambah &amp; unggah bukti Akuisisi BPU untuk{' '}
                    <strong>{lockAuthModal.participant?.full_name}</strong> akan dibuka kembali.
                  </>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="bpu-lock-coord-password"
                className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-white mb-1.5"
              >
                <span className="inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                  Kata Sandi Otorisasi Koordinator
                </span>
                <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-[10px] font-bold text-rose-300 normal-case">
                  Wajib
                </span>
              </label>
              <div className="relative">
                <input
                  id="bpu-lock-coord-password"
                  type={showLockPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  autoFocus
                  value={lockAuthPassword}
                  onChange={(e) => {
                    setLockAuthPassword(e.target.value);
                    if (lockAuthError) setLockAuthError('');
                  }}
                  placeholder="Masukkan kata sandi login akun Anda..."
                  className="w-full pl-4 pr-11 py-2.5 bg-[#18181D] border border-white/[0.1] rounded-xl text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-emerald-500/60"
                />
                <button
                  type="button"
                  onClick={() => setShowLockPassword((prev) => !prev)}
                  aria-label={showLockPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg text-[#A1A1AA] hover:text-white hover:bg-white/[0.06] flex items-center justify-center cursor-pointer"
                >
                  {showLockPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-[#71717A] mt-1.5">
                Verifikasi sandi mencegah kunci Akuisisi BPU aktif tanpa sengaja dan mencatat otorisasi di log audit.
              </p>
            </div>

            {lockAuthError && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs font-semibold text-rose-200">
                {lockAuthError}
              </div>
            )}
          </form>
        </Modal>
      </div>
    </Layout>
  );
};

export default Grading;
