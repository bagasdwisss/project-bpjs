import React, { useState, useEffect, useContext, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { 
  Users, Calendar, Clock, MapPin, CheckCircle2, AlertTriangle, 
  XCircle, Filter, Search, Download, Printer, RefreshCw, Eye, 
  Check, X, FileText, ChevronDown, Award, TrendingUp, Sparkles, 
  ShieldCheck, Info, Radio, UserCheck, ArrowUpRight, MessageSquare, Loader2
} from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import attendanceService from '../../services/attendanceService';
import userService from '../../services/userService';
import api from '../../services/api';
import { getAccessToken } from '../../services/tokenStore';
import { buildAttendancePrintHtml, triggerIframeDocumentPrint } from '../../utils/attendancePrintBuilder';
import { DataTableRowsSkeleton } from '../Common/PageSkeletons';
import NeoSelect from '../Common/NeoSelect';
import ProofPreviewModal from '../Common/ProofPreviewModal';

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export default function MenteeAttendance() {
  const location = useLocation();
  const { user } = useContext(AuthContext);

  // Dynamic current date reference
  const now = new Date();
  const currentMonthNum = now.getMonth() + 1;
  const currentYearNum = now.getFullYear();

  const [selectedMonth, setSelectedMonth] = useState(currentMonthNum);
  const [selectedYear, setSelectedYear] = useState(currentYearNum);

  // Dynamic quick-select periods based on real-time date
  const dynamicPeriods = useMemo(() => {
    const list = [];
    for (let i = 0; i < 3; i++) {
      let m = currentMonthNum - i;
      let y = currentYearNum;
      while (m < 1) {
        m += 12;
        y -= 1;
      }
      list.push({
        month: m,
        year: y,
        label: i === 0 ? `${MONTH_NAMES[m - 1]} ${y} (Bulan Ini)` : `${MONTH_NAMES[m - 1]} ${y}`
      });
    }
    return list;
  }, [currentMonthNum, currentYearNum]);

  // Dynamic year options
  const availableYears = useMemo(() => {
    return [currentYearNum, currentYearNum - 1, currentYearNum - 2];
  }, [currentYearNum]);
  
  // Navigation Tabs: 'riwayat', 'izin', 'matriks', 'timebank'
  const [activeTab, setActiveTab] = useState('riwayat');

  // SSE Live Presence Radar State (#51)
  const [sseStatus, setSseStatus] = useState('standby'); // 'connecting' | 'live' | 'standby'
  const [livePresenceEvents, setLivePresenceEvents] = useState([]);

  // Time-Bank Overtime State (#48)
  const [tbSelectedMentee, setTbSelectedMentee] = useState('');
  const [tbLedger, setTbLedger] = useState(null);
  const [tbLoading, setTbLoading] = useState(false);
  const [tbHours, setTbHours] = useState('2');
  const [tbDesc, setTbDesc] = useState('');
  const [tbSaving, setTbSaving] = useState(false);

  // Data states
  const [loading, setLoading] = useState(true);
  const [loadingLeaves, setLoadingLeaves] = useState(false);
  const [runningAutoAlfa, setRunningAutoAlfa] = useState(false);
  const [printingRecap, setPrintingRecap] = useState(false);
  const [verifyingAttendance, setVerifyingAttendance] = useState(false);
  const [reviewingLeaveKey, setReviewingLeaveKey] = useState(null);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [menteesList, setMenteesList] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);

  // Filter states
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null) setSearchQuery(q);
  }, [location.search]);
  const [selectedMentee, setSelectedMentee] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  // Modals & Action states
  const [detailModalRecord, setDetailModalRecord] = useState(null);
  const [verifyModalRecord, setVerifyModalRecord] = useState(null);
  const [previewLeaveProof, setPreviewLeaveProof] = useState(null);
  const [verifyStatus, setVerifyStatus] = useState('Hadir');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [processingAction, setProcessingAction] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Trigger Toast Notification
  const showToast = (message, type = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Load initial data, mentees, and pending leaves badge immediately
  useEffect(() => {
    loadMentees();
    loadLeavesData();
  }, []);

  // SSE Live Presence Stream (#51) with graceful serverless disconnect fallback
  useEffect(() => {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
    const token = getAccessToken();
    if (!token) return;

    let es = null;
    let closed = false;
    try {
      setSseStatus('connecting');
      const base = api.defaults.baseURL || '/api';
      const url = `${base}/coordinator/presence-stream?token=${encodeURIComponent(token)}`;
      es = new EventSource(url);

      es.onopen = () => {
        if (!closed) setSseStatus('live');
      };

      es.onmessage = (evt) => {
        if (closed) return;
        try {
          const data = JSON.parse(evt.data);
          if (data.type === 'CONNECTED' || data.type === 'HEARTBEAT') {
            setSseStatus('live');
          } else if (data.type === 'PRESENCE_EVENT') {
            setLivePresenceEvents((prev) => [
              { ...data, receivedAt: new Date().toISOString() },
              ...prev.slice(0, 9)
            ]);
            showToast(`Presensi live: ${data.fullName || data.userName || 'Anak didik'} (${data.status || 'Hadir'})`);
            loadAttendanceData();
          }
        } catch {
          // ignore malformed event
        }
      };

      es.onerror = () => {
        // Serverless runtimes close long-lived SSE after timeout — gracefully switch to standby instead of hammering
        if (!closed) {
          setSseStatus('standby');
          es.close();
        }
      };
    } catch {
      setSseStatus('standby');
    }

    return () => {
      closed = true;
      if (es) es.close();
    };
  }, []);

  const loadTimeBankLedger = async (menteeId) => {
    if (!menteeId) return;
    try {
      setTbLoading(true);
      const res = await api.get(`/time-bank/ledger/${menteeId}`, { skipCache: true });
      if (res.data?.success) {
        setTbLedger(res.data);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Gagal memuat buku kas Time-Bank.', 'error');
    } finally {
      setTbLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'timebank' && !tbSelectedMentee && menteesList.length > 0) {
      const firstId = String(menteesList[0].user_id);
      setTbSelectedMentee(firstId);
      loadTimeBankLedger(firstId);
    }
  }, [activeTab, menteesList, tbSelectedMentee]);

  const handleRecordOvertime = async (e) => {
    e.preventDefault();
    if (tbSaving) return;
    if (!tbSelectedMentee || !tbHours || !tbDesc.trim()) {
      showToast('Pilih anak didik, jumlah jam lembur, dan keterangan kegiatan.', 'warning');
      return;
    }
    try {
      setTbSaving(true);
      const res = await api.post('/time-bank/record-overtime', {
        userId: Number(tbSelectedMentee),
        hours: parseFloat(tbHours),
        eventDesc: tbDesc.trim()
      });
      if (res.data?.success) {
        showToast(`Berhasil menambahkan +${tbHours} jam lembur! Saldo baru: ${res.data.newBalance} jam.`);
        setTbDesc('');
        loadTimeBankLedger(tbSelectedMentee);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Gagal mencatat jam lembur.', 'error');
    } finally {
      setTbSaving(false);
    }
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setDetailModalRecord(null);
        setVerifyModalRecord(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleTriggerAutoAbsence = async () => {
    if (runningAutoAlfa) return;
    try {
      setRunningAutoAlfa(true);
      const res = await api.post('/attendance/trigger-auto-absence');
      if (res.data?.success) {
        showToast(res.data.message || 'Evaluasi auto-absence selesai dijalankan.');
        await loadAttendanceData();
      } else {
        showToast(res.data?.message || 'Gagal menjalankan evaluasi auto-absence.', 'error');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Gagal menjalankan evaluasi auto-absence.', 'error');
    } finally {
      setRunningAutoAlfa(false);
    }
  };

  // Reload records whenever month/year change
  useEffect(() => {
    loadAttendanceData();
    if (activeTab === 'izin') {
      loadLeavesData();
    }
  }, [selectedMonth, selectedYear, activeTab]);

  // Load list of mentees assigned to this coordinator
  const loadMentees = async () => {
    try {
      let mentees = [];
      try {
        const res = await userService.getMyParticipants();
        mentees = res.data?.data || (Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        const allRes = await userService.getUsers();
        const raw = allRes.data?.data || allRes.data || [];
        mentees = raw.filter(u => u.role_id === 1 || (u.role && u.role.toLowerCase().includes('peserta')));
      }
      setMenteesList(mentees);
    } catch (err) {
      console.error('Error loading mentees:', err);
    }
  };

  // Load full monthly attendance records (Tab 1 filters apply client-side so KPI & Tab 3 Matrix remain accurate)
  const loadAttendanceData = async () => {
    try {
      setLoading(true);
      const res = await attendanceService.getCoordinatorMenteeAttendance({
        month: selectedMonth,
        year: selectedYear
      });

      if (res.success) {
        setAttendanceRecords(Array.isArray(res.data) ? res.data : []);
      } else {
        setAttendanceRecords([]);
      }
    } catch (error) {
      console.error('Error fetching attendance data:', error);
      setAttendanceRecords([]);
    } finally {
      setLoading(false);
    }
  };

  // Load Leave / Izin data
  const loadLeavesData = async () => {
    if (loadingLeaves) return;
    try {
      setLoadingLeaves(true);
      const res = await attendanceService.getMenteeLeaves();
      if (res.success) {
        setLeaveRequests(res.data || []);
      }
    } catch (err) {
      console.error('Error loading leaves:', err);
    } finally {
      setLoadingLeaves(false);
    }
  };

  // Handle verify attendance
  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    if (!verifyModalRecord || verifyingAttendance) return;

    try {
      setVerifyingAttendance(true);
      const res = await attendanceService.verifyAttendanceRecord(verifyModalRecord.attendance_id, {
        status: verifyStatus,
        notes: verifyNotes
      });

      if (res.success) {
        showToast('Status presensi anak didik berhasil diverifikasi!');
        setAttendanceRecords(prev => prev.map(rec => {
          if (rec.attendance_id === verifyModalRecord.attendance_id) {
            return { ...rec, status: verifyStatus, notes: verifyNotes || rec.notes };
          }
          return rec;
        }));
        setVerifyModalRecord(null);
      } else {
        showToast(res.message || 'Gagal memverifikasi presensi.', 'error');
      }
    } catch (err) {
      showToast('Terjadi kesalahan saat memverifikasi.', 'error');
    } finally {
      setVerifyingAttendance(false);
    }
  };

  // Handle Approve / Reject Leave
  const handleReviewLeave = async (leaveId, status) => {
    if (reviewingLeaveKey) return;
    try {
      setReviewingLeaveKey(`${leaveId}:${status}`);
      const res = await attendanceService.reviewLeaveRequest(leaveId, status);
      if (res.success) {
        showToast(`Permohonan izin berhasil di-${status.toLowerCase()}!`);
        setLeaveRequests(prev => prev.map(item => (item.id || item.leave_id) === leaveId ? { ...item, status } : item));
        await loadAttendanceData();
      } else {
        showToast(res.message || 'Gagal memproses perizinan.', 'error');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Gagal memproses perizinan.', 'error');
    } finally {
      setReviewingLeaveKey(null);
    }
  };

  // Filtered attendance records based on search, mentee, and status
  const filteredRecords = useMemo(() => {
    return attendanceRecords.filter(rec => {
      const matchSearch = searchQuery === '' || 
        (rec.full_name && rec.full_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (rec.unique_id && rec.unique_id.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (rec.notes && rec.notes.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchMentee = selectedMentee === 'all' || String(rec.user_id) === String(selectedMentee);
      const matchStatus = selectedStatus === 'all' || rec.status?.toLowerCase() === selectedStatus.toLowerCase();

      return matchSearch && matchMentee && matchStatus;
    });
  }, [attendanceRecords, searchQuery, selectedMentee, selectedStatus]);

  // Statistics calculation for the current month
  const stats = useMemo(() => {
    const total = attendanceRecords.length;
    if (total === 0) {
      return { total: 0, hadir: 0, terlambat: 0, izin: 0, sakit: 0, alpa: 0, rate: 0 };
    }

    const hadir = attendanceRecords.filter(r => r.status === 'Hadir').length;
    const terlambat = attendanceRecords.filter(r => r.status === 'Terlambat').length;
    const izin = attendanceRecords.filter(r => r.status === 'Izin').length;
    const sakit = attendanceRecords.filter(r => r.status === 'Sakit').length;
    const alpa = attendanceRecords.filter(r => r.status === 'Alfa' || r.status === 'Alpa').length;

    const rate = total > 0 ? Math.round(((hadir + terlambat) / total) * 100) : 0;

    return { total, hadir, terlambat, izin, sakit, alpa, rate };
  }, [attendanceRecords]);

  // Format Date Helper
  const formatDateIndo = (dateStr) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    return `${days[d.getDay()]}, ${String(d.getDate()).padStart(2, '0')} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;
  };

  // Export to CSV Function
  const handleExportCSV = () => {
    if (filteredRecords.length === 0) {
      showToast('Tidak ada data untuk diekspor.', 'warning');
      return;
    }

    const headers = ['Tanggal', 'ID Peserta', 'Nama Anak Didik', 'Penempatan', 'Jam Masuk', 'Status', 'Catatan', 'Lokasi'];
    const rows = filteredRecords.map(r => [
      `"${r.attendance_date}"`,
      `"${r.unique_id || ''}"`,
      `"${r.full_name || ''}"`,
      `"${r.penempatan || ''}"`,
      `"${r.check_in_time || '-'}"`,
      `"${r.status || '-'}"`,
      `"${(r.notes || '').replace(/"/g, '""')}"`,
      `"${(r.location_address || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Rekap_Presensi_Anak_Didik_${MONTH_NAMES[selectedMonth - 1]}_${selectedYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Rekap presensi berhasil diunduh (CSV/Excel)!');
  };

  // Print Official A4 Recap via isolated srcdoc iframe
  const handlePrint = async () => {
    if (printingRecap) return;
    try {
      setPrintingRecap(true);
      const instRes = await api.get('/system/institution').catch(() => null);
      const institution = instRes?.data?.data || {};

      const printTotal = filteredRecords.length;
      const pHadir = filteredRecords.filter(r => r.status === 'Hadir').length;
      const pTerlambat = filteredRecords.filter(r => r.status === 'Terlambat').length;
      const pIzin = filteredRecords.filter(r => r.status === 'Izin').length;
      const pSakit = filteredRecords.filter(r => r.status === 'Sakit').length;
      const pAlpa = filteredRecords.filter(r => r.status === 'Alfa' || r.status === 'Alpa').length;
      const printStats = {
        total: printTotal,
        hadir: pHadir,
        terlambat: pTerlambat,
        izin: pIzin,
        sakit: pSakit,
        alpa: pAlpa,
        rate: printTotal > 0 ? Math.round(((pHadir + pTerlambat) / printTotal) * 100) : 0
      };

      const selectedMenteeObj = selectedMentee !== 'all'
        ? menteesList.find(m => String(m.user_id) === String(selectedMentee))
        : null;
      const filterParts = [];
      if (selectedMenteeObj) filterParts.push(`Anak Didik: ${selectedMenteeObj.full_name} (${selectedMenteeObj.unique_id})`);
      if (selectedStatus !== 'all') filterParts.push(`Status: ${selectedStatus}`);
      if (searchQuery.trim()) filterParts.push(`Pencarian: "${searchQuery.trim()}"`);

      const htmlDoc = buildAttendancePrintHtml({
        institution,
        coordinator: user || {},
        month: selectedMonth,
        year: selectedYear,
        records: filteredRecords,
        mentees: selectedMenteeObj ? [selectedMenteeObj] : menteesList,
        stats: printStats,
        filterDescription: filterParts.length > 0 ? filterParts.join(' • ') : 'Semua Anak Didik & Semua Status'
      });

      await triggerIframeDocumentPrint(htmlDoc);
    } catch (err) {
      showToast('Gagal menyiapkan dokumen cetak rekap presensi.', 'error');
    } finally {
      setPrintingRecap(false);
    }
  };

  // Status Badge UI Helper
  const renderStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'hadir':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
            Hadir
          </span>
        );
      case 'terlambat':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
            <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
            Terlambat
          </span>
        );
      case 'izin':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-sky-500/15 text-sky-400 border border-sky-500/30">
            <FileText className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            Izin
          </span>
        );
      case 'sakit':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30">
            <Info className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
            Sakit
          </span>
        );
      case 'alfa':
      case 'alpa':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[#E85432]/15 text-[#E85432] border border-[#E85432]/30">
            <XCircle className="w-3.5 h-3.5 text-[#E85432]" />
            Alpa
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#1E1E24] text-[#D4D4D8]">
            {status || 'Pending'}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      
      {/* Toast Alert */}
      {toastMessage && typeof document !== 'undefined' && createPortal(
        <div className="fixed top-4 right-4 left-4 sm:left-auto sm:top-6 sm:right-6 z-[140] animate-in fade-in slide-in-from-top-3 duration-300 pointer-events-none flex justify-end">
          <div className={`pointer-events-auto max-w-md w-full sm:w-auto px-4 py-3 rounded-2xl shadow-2xl bg-[#121216]/95 backdrop-blur-md flex items-center gap-3 border ${
            toastMessage.type === 'error'
              ? 'border-[#E85432]/40 text-[#E85432]'
              : toastMessage.type === 'warning'
              ? 'border-[#F59E0B]/40 text-[#F59E0B]'
              : 'border-[#10B981]/40 text-[#10B981]'
          }`}>
            {toastMessage.type === 'error' || toastMessage.type === 'warning' ? (
              <AlertTriangle className={`w-5 h-5 shrink-0 ${toastMessage.type === 'warning' ? 'text-[#F59E0B]' : 'text-[#E85432]'}`} />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-[#10B981] shrink-0" />
            )}
            <p className="text-xs sm:text-sm font-bold text-white leading-snug">{toastMessage.message}</p>
          </div>
        </div>,
        document.body
      )}

      {/* HEADER BANNER */}
      <div className="bg-[#121216] rounded-[20px] p-4 sm:p-6 border border-white/[0.08] shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-[#008F4C]/10 via-[#8B5CF6]/10 to-transparent rounded-full blur-3xl pointer-events-none" />
        
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-xs font-bold text-[#10B981] mb-2 shrink-0">
              <UserCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
              <span>Portal Pembina & Koordinator Lapangan</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight font-heading">
              Absensi Anak Didik
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Pantau riwayat lengkap presensi anak didik binaan Anda per bulan, verifikasi bukti izin/sakit, dan unduh laporan resmi untuk arsip BPJS Ketenagakerjaan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span
              title="Status koneksi Server-Sent Events (SSE) Radar Kehadiran Real-Time"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl border text-[11px] font-bold whitespace-nowrap shrink-0 ${
                sseStatus === 'live'
                  ? 'bg-[#10B981]/15 border-[#10B981]/35 text-[#10B981]'
                  : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA]'
              }`}
            >
              <Radio className={`w-3.5 h-3.5 shrink-0 ${sseStatus === 'live' ? 'animate-pulse text-[#10B981]' : 'text-[#63636E]'}`} />
              <span>{sseStatus === 'live' ? 'Radar Live SSE' : 'Radar Standby'}</span>
            </span>
            <button
              type="button"
              onClick={handleTriggerAutoAbsence}
              disabled={runningAutoAlfa}
              title="Pindai manual & tandai 'Alfa' otomatis bagi anak didik yang belum presensi atau izin melewati batas jam masuk/kerja hari ini (WIB)"
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#F59E0B] border border-[#F59E0B]/30 text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              {runningAutoAlfa ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{runningAutoAlfa ? 'Mengevaluasi...' : 'Evaluasi Auto-Alfa'}</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                if (loading) return;
                await loadAttendanceData();
                showToast('Data presensi berhasil diperbarui!');
              }}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#18181D] hover:bg-[#1E1E24] text-[#D4D4D8] border border-white/[0.08] text-xs font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin text-[#10B981]' : ''}`} />
              <span>{loading ? 'Menyegarkan...' : 'Segarkan'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#18181D] hover:bg-[#1E1E24] text-[#D4D4D8] border border-white/[0.08] text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
              <span>Ekspor CSV</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={printingRecap}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-bold shadow-sm transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              {printingRecap ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Printer className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{printingRecap ? 'Menyiapkan Cetak...' : 'Cetak Rekap'}</span>
            </button>
          </div>
        </div>

        {/* QUICK MONTH SWITCHER TABS */}
        <div className="mt-5 pt-4 border-t border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-xs font-bold text-[#A1A1AA] mr-1 inline-flex items-center gap-1.5 shrink-0">
              <Calendar className="w-3.5 h-3.5 text-[#63636E] shrink-0" />
              Pilih Periode:
            </span>

            {/* Dynamic Quick Period Buttons */}
            {dynamicPeriods.map((period) => {
              const isCurrentSelected = selectedMonth === period.month && selectedYear === period.year;
              return (
                <button
                  type="button"
                  key={`${period.year}-${period.month}`}
                  onClick={() => {
                    setSelectedMonth(period.month);
                    setSelectedYear(period.year);
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                    isCurrentSelected 
                      ? 'bg-[#008F4C] border-[#10B981]/50 text-white shadow-sm' 
                      : 'bg-[#18181D] border-white/[0.08] hover:bg-[#1E1E24] text-[#D4D4D8]'
                  }`}
                >
                  {period.label}
                </button>
              );
            })}

            {/* Dropdown for All Months */}
            <div className="w-40 shrink-0">
              <NeoSelect
                ariaLabel="Pilih Bulan Presensi"
                size="sm"
                placeholder=""
                searchable={false}
                value={String(selectedMonth)}
                onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                options={MONTH_NAMES.map((name, idx) => ({
                  value: String(idx + 1),
                  label: `Bulan: ${name}`
                }))}
              />
            </div>

            {/* Dynamic Year Selector */}
            <div className="w-32 shrink-0">
              <NeoSelect
                ariaLabel="Pilih Tahun Presensi"
                size="sm"
                placeholder=""
                searchable={false}
                value={String(selectedYear)}
                onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                options={availableYears.map((yr) => ({
                  value: String(yr),
                  label: `Tahun ${yr}`
                }))}
              />
            </div>
          </div>

          <div className="text-xs font-bold text-[#A1A1AA] shrink-0 tabular-nums">
            Total Anak Didik Binaan: <span className="text-white font-extrabold">{menteesList.length} Orang</span>
          </div>
        </div>
      </div>

      {/* MONTHLY SUMMARY BENTO CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
        {/* Total Records */}
        <div className="bg-[#121216] rounded-[20px] p-4 border border-white/[0.08] min-w-0">
          <p className="text-[11px] font-bold text-[#A1A1AA] uppercase tracking-wider truncate">Total Presensi</p>
          <p className="text-2xl font-black text-white mt-1 font-heading tabular-nums">{stats.total}</p>
          <span className="text-[11px] text-[#63636E] mt-0.5 block truncate">{MONTH_NAMES[selectedMonth - 1]} {selectedYear}</span>
        </div>

        {/* Rate Kehadiran */}
        <div className="bg-[#121216] rounded-[20px] p-4 border border-white/[0.08] min-w-0">
          <p className="text-[11px] font-bold text-[#10B981] uppercase tracking-wider truncate">Tingkat Hadir</p>
          <p className="text-2xl font-black text-[#10B981] mt-1 font-heading tabular-nums">{stats.rate}%</p>
          <div className="w-full bg-[#1E1E24] rounded-full h-1.5 mt-2 overflow-hidden">
            <div className="bg-[#10B981] h-1.5 rounded-full transition-all" style={{ width: `${stats.rate}%` }} />
          </div>
        </div>

        {/* Hadir Tepat Waktu */}
        <div className="bg-[#121216] rounded-[20px] p-4 border border-white/[0.08] min-w-0">
          <p className="text-[11px] font-bold text-[#10B981] uppercase tracking-wider truncate">Tepat Waktu</p>
          <p className="text-2xl font-black text-white mt-1 font-heading tabular-nums">{stats.hadir}</p>
          <span className="text-[11px] text-[#10B981] font-semibold block mt-0.5 truncate">Sesuai jam kerja</span>
        </div>

        {/* Terlambat */}
        <div className="bg-[#121216] rounded-[20px] p-4 border border-white/[0.08] min-w-0">
          <p className="text-[11px] font-bold text-[#F59E0B] uppercase tracking-wider truncate">Terlambat</p>
          <p className="text-2xl font-black text-[#F59E0B] mt-1 font-heading tabular-nums">{stats.terlambat}</p>
          <span className="text-[11px] text-[#63636E] block mt-0.5 truncate">&gt; 08:00 WIB</span>
        </div>

        {/* Izin & Sakit */}
        <div className="bg-[#121216] rounded-[20px] p-4 border border-white/[0.08] min-w-0">
          <p className="text-[11px] font-bold text-[#A78BFA] uppercase tracking-wider truncate">Izin & Sakit</p>
          <p className="text-2xl font-black text-[#A78BFA] mt-1 font-heading tabular-nums">{stats.izin + stats.sakit}</p>
          <span className="text-[11px] text-[#63636E] block mt-0.5 truncate tabular-nums">{stats.izin} Izin, {stats.sakit} Sakit</span>
        </div>

        {/* Alpa */}
        <div className="bg-[#121216] rounded-[20px] p-4 border border-white/[0.08] min-w-0">
          <p className="text-[11px] font-bold text-[#E85432] uppercase tracking-wider truncate">Tanpa Keterangan</p>
          <p className="text-2xl font-black text-[#E85432] mt-1 font-heading tabular-nums">{stats.alpa}</p>
          <span className="text-[11px] text-[#63636E] block mt-0.5 truncate">Alpa tercatat</span>
        </div>
      </div>

      {/* NAVIGATION TABS (Riwayat, Pengajuan Izin/Sakit, Matriks Bulanan) */}
      <div className="flex overflow-x-auto no-scrollbar border-b border-white/[0.08] gap-4 sm:gap-6 pb-0.5 whitespace-nowrap">
        <button
          onClick={() => setActiveTab('riwayat')}
          className={`pb-3 text-xs sm:text-sm font-extrabold font-heading tracking-wide border-b transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'riwayat'
              ? 'border-[#10B981]/40 text-[#10B981]'
              : 'border-transparent text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Riwayat Presensi ({filteredRecords.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('izin')}
          className={`pb-3 text-xs sm:text-sm font-extrabold font-heading tracking-wide border-b transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'izin'
              ? 'border-[#10B981]/40 text-[#10B981]'
              : 'border-transparent text-[#A1A1AA] hover:text-white'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Persetujuan Izin & Sakit</span>
          {leaveRequests.filter(l => l.status === 'Pending').length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">
              {leaveRequests.filter(l => l.status === 'Pending').length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('matriks')}
          className={`pb-3 text-xs sm:text-sm font-extrabold font-heading tracking-wide border-b transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'matriks'
              ? 'border-[#10B981]/40 text-[#10B981]'
              : 'border-transparent text-[#A1A1AA] hover:text-white'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Matriks Kalender Bulanan</span>
        </button>

        <button
          onClick={() => setActiveTab('timebank')}
          className={`pb-3 text-xs sm:text-sm font-extrabold font-heading tracking-wide border-b transition-all cursor-pointer flex items-center gap-2 shrink-0 ${
            activeTab === 'timebank'
              ? 'border-[#10B981]/40 text-[#10B981]'
              : 'border-transparent text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Time-Bank Lembur</span>
        </button>
      </div>

      {/* Live SSE Presence Event Strip (#51) */}
      {livePresenceEvents.length > 0 && (
        <div className="bg-[#10B981]/10 border border-[#10B981]/30 rounded-2xl p-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-black text-[#10B981] shrink-0">
            <Radio className="w-3.5 h-3.5 animate-pulse" />
            <span>Aktivitas Live:</span>
          </span>
          {livePresenceEvents.slice(0, 3).map((ev, i) => (
            <span key={i} className="px-2.5 py-1 rounded-full bg-[#121216] border border-[#10B981]/25 text-white font-semibold text-[11px]">
              {ev.fullName || ev.userName || 'Peserta'} • {ev.status || 'Hadir'}
            </span>
          ))}
        </div>
      )}

      {/* TAB 1: RIWAYAT LENGKAP PRESENSI */}
      {activeTab === 'riwayat' && (
        <div className="space-y-4">
          
          {/* FILTER TOOLBAR */}
          <div className="bg-[#121216] rounded-[20px] p-4 border border-white/[0.08] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
            <div className="w-full lg:max-w-sm relative min-w-0">
              <Search className="w-4 h-4 text-[#63636E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama anak didik / NIM..."
                className="w-full min-h-[42px] pl-10 pr-3.5 py-2.5 bg-[#18181D] hover:bg-[#1E1E24] focus:bg-[#1E1E24] border border-white/[0.1] rounded-xl text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40 transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2.5 w-full lg:w-auto min-w-0">
              {/* Mentee Filter Dropdown */}
              <div className="w-full lg:w-56 min-w-0">
                <NeoSelect
                  ariaLabel="Filter Anak Didik"
                  value={String(selectedMentee)}
                  onChange={(e) => setSelectedMentee(e.target.value)}
                  placeholder=""
                  searchPlaceholder="Cari anak didik..."
                  options={[
                    { value: 'all', label: `Semua Anak Didik (${menteesList.length})` },
                    ...menteesList.map((m) => ({
                      value: String(m.user_id),
                      label: m.full_name,
                      description: m.penempatan ? `Penempatan ${m.penempatan}` : ''
                    }))
                  ]}
                />
              </div>

              {/* Status Filter */}
              <div className="w-full lg:w-44 min-w-0">
                <NeoSelect
                  ariaLabel="Filter Status Kehadiran"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  placeholder=""
                  searchable={false}
                  options={[
                    { value: 'all', label: 'Semua Status' },
                    { value: 'Hadir', label: 'Hadir' },
                    { value: 'Terlambat', label: 'Terlambat' },
                    { value: 'Izin', label: 'Izin' },
                    { value: 'Sakit', label: 'Sakit' },
                    { value: 'Alfa', label: 'Alpa' }
                  ]}
                />
              </div>
            </div>
          </div>

          {/* ATTENDANCE RECORDS TABLE */}
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
            {loading ? (
              <DataTableRowsSkeleton rows={8} cols={7} minWidthClass="min-w-[820px]" title="Memuat riwayat presensi anak didik..." />
            ) : filteredRecords.length === 0 ? (
              <div className="p-12 text-center text-[#A1A1AA] space-y-2">
                <Calendar className="w-10 h-10 text-[#63636E] mx-auto" />
                <p className="font-bold text-white text-sm">Tidak ada riwayat presensi ditemukan</p>
                <p className="text-xs text-[#A1A1AA]">
                  Tidak ada catatan kehadiran pada {MONTH_NAMES[selectedMonth - 1]} {selectedYear} dengan filter yang dipilih.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Riwayat Presensi Anak Didik">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="bg-[#18181D] border-b border-white/[0.08] text-[#A1A1AA] font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4 whitespace-nowrap">Tanggal</th>
                      <th className="py-3 px-4 whitespace-nowrap">Anak Didik</th>
                      <th className="py-3 px-4 whitespace-nowrap">Jam Masuk</th>
                      <th className="py-3 px-4 whitespace-nowrap">Status</th>
                      <th className="py-3 px-4 whitespace-nowrap">Catatan / Kegiatan</th>
                      <th className="py-3 px-4 whitespace-nowrap">Lokasi & Radius</th>
                      <th className="py-3 px-4 text-center whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.06] text-white font-medium">
                    {filteredRecords.map((rec, idx) => (
                      <tr key={rec.attendance_id || idx} className="hover:bg-[#1E1E24] transition-colors">
                        <td className="py-3.5 px-4 font-bold text-white whitespace-nowrap">
                          {formatDateIndo(rec.attendance_date)}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-white">{rec.full_name}</div>
                          <div className="text-[11px] text-[#63636E] font-mono">{rec.unique_id} • {rec.penempatan || 'Umum'}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {rec.check_in_time ? (
                            <span className="font-mono font-bold text-white flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-[#63636E]" />
                              {rec.check_in_time} WIB
                            </span>
                          ) : (
                            <span className="text-[#63636E] italic">Tidak Check-in</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {renderStatusBadge(rec.status)}
                        </td>
                        <td className="py-3.5 px-4 max-w-xs truncate" title={rec.notes}>
                          {rec.notes || <span className="text-[#63636E] italic">Tidak ada catatan</span>}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1 text-[11px] text-[#A1A1AA] max-w-[200px] truncate" title={rec.location_address}>
                            <MapPin className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                            <span className="truncate">{rec.location_address || 'Medan'}</span>
                          </div>
                          {rec.distance_meters !== null && rec.distance_meters !== undefined && (
                            <span className="text-[10px] text-[#63636E] pl-4 block">
                              Jarak: ±{rec.distance_meters}m
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center whitespace-nowrap">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setDetailModalRecord(rec)}
                              title="Lihat Detail Presensi"
                              aria-label="Lihat Detail Presensi"
                              className="w-8 h-8 rounded-lg bg-[#1E1E24] hover:bg-[#27272A] text-[#D4D4D8] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setVerifyModalRecord(rec);
                                setVerifyStatus(rec.status || 'Hadir');
                                setVerifyNotes(rec.notes || '');
                              }}
                              title="Verifikasi / Sesuaikan Status"
                              className="h-8 px-2.5 rounded-lg bg-[#10B981]/15 hover:bg-[#10B981]/25 border border-[#10B981]/30 text-[#10B981] font-bold text-[11px] transition-colors cursor-pointer inline-flex items-center gap-1 shrink-0"
                            >
                              <Check className="w-3 h-3 shrink-0" />
                              <span>Verifikasi</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PENGAJUAN IZIN & SAKIT ANAK DIDIK */}
      {activeTab === 'izin' && (
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-white/[0.08] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-extrabold text-white text-sm sm:text-base font-heading">
                Daftar Permohonan Izin / Sakit Anak Didik
              </h3>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Verifikasi atau setujui surat keterangan sakit / izin ketidakhadiran dari anak didik.
              </p>
            </div>
            <button
              type="button"
              disabled={loadingLeaves}
              onClick={loadLeavesData}
              aria-label="Segarkan daftar izin"
              className="w-9 h-9 rounded-xl bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-[#A1A1AA] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-4 h-4 ${loadingLeaves ? 'animate-spin text-[#10B981]' : ''}`} />
            </button>
          </div>

          {leaveRequests.length === 0 ? (
            <div className="p-12 text-center text-[#A1A1AA] space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[#10B981] mx-auto" />
              <p className="font-bold text-white text-sm">Tidak ada permohonan izin pending</p>
              <p className="text-xs text-[#A1A1AA]">Semua anak didik hadir atau permohonan telah selesai diproses.</p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {leaveRequests.map(leave => {
                const targetLeaveId = leave.id || leave.leave_id;
                const attachmentHref = leave.proof_file_url || leave.attachment_url || leave.proof_url;
                const isApproved = ['disetujui', 'approved'].includes((leave.status || '').toLowerCase());
                return (
                <div key={targetLeaveId} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#1E1E24] transition-colors">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                        leave.leave_type === 'Sakit'
                          ? 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30'
                          : 'bg-sky-500/15 text-sky-400 border-sky-500/30'
                      }`}>
                        {leave.leave_type}
                      </span>
                      <span className="font-bold text-white text-sm">{leave.participant_name}</span>
                      <span className="text-xs text-[#63636E] font-mono">({leave.participant_nim})</span>
                    </div>

                    <p className="text-xs text-[#D4D4D8]">
                      <strong>Periode:</strong> {formatDateIndo(leave.start_date)} s/d {formatDateIndo(leave.end_date)}
                    </p>
                    <p className="text-xs text-[#A1A1AA] break-words">
                      <strong>Alasan:</strong> {leave.reason || '-'}
                    </p>

                    {attachmentHref && (
                      <button
                        type="button"
                        onClick={() => setPreviewLeaveProof({
                          url: attachmentHref,
                          title: `Bukti ${leave.leave_type} — ${leave.participant_name}`,
                          subtitle: `Periode ${formatDateIndo(leave.start_date)} s/d ${formatDateIndo(leave.end_date)}`
                        })}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#10B981] hover:underline pt-0.5 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 shrink-0" />
                        <span>Lihat Lampiran Bukti Surat</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                    {leave.status === 'Pending' ? (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(reviewingLeaveKey)}
                          onClick={() => handleReviewLeave(targetLeaveId, 'Disetujui')}
                          className="px-3.5 py-2 rounded-xl bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] font-bold text-xs transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {reviewingLeaveKey === `${targetLeaveId}:Disetujui` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{reviewingLeaveKey === `${targetLeaveId}:Disetujui` ? 'Menyetujui...' : 'Setujui'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(reviewingLeaveKey)}
                          onClick={() => handleReviewLeave(targetLeaveId, 'Ditolak')}
                          className="px-3.5 py-2 rounded-xl bg-[#E85432]/10 hover:bg-[#E85432]/20 text-[#E85432] border border-[#E85432]/25 font-bold text-xs transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {reviewingLeaveKey === `${targetLeaveId}:Ditolak` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <X className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{reviewingLeaveKey === `${targetLeaveId}:Ditolak` ? 'Menolak...' : 'Tolak'}</span>
                        </button>
                      </>
                    ) : (
                      <span className={`px-3 py-1 rounded-full text-xs font-black border ${
                        isApproved
                          ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                          : 'bg-[#E85432]/15 text-[#E85432] border-[#E85432]/30'
                      }`}>
                        {isApproved ? 'Disetujui' : 'Ditolak'}
                      </span>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MATRIKS KALENDER BULANAN (Visualisasi Kehadiran 1 Bulan Penuh) */}
      {activeTab === 'matriks' && (
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
          <div>
            <h3 className="font-extrabold text-white text-base font-heading">
              Matriks Presensi: {MONTH_NAMES[selectedMonth - 1]} {selectedYear}
            </h3>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Gambaran visual kehadiran harian setiap anak didik selama bulan ini.
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#D4D4D8] pt-1 flex-wrap">
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-emerald-500 inline-block" /> Hadir</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-amber-500 inline-block" /> Terlambat</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-sky-500 inline-block" /> Izin / Sakit</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-rose-500 inline-block" /> Alpa</span>
            <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-[#1E1E24] border border-white/[0.12] inline-block" /> Libur / Belum ada data</span>
          </div>

          <div className="overflow-x-auto overscroll-x-contain rounded-xl border border-white/[0.08] focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Matriks Presensi Bulanan">
            <table className="w-full min-w-[1040px] text-left text-xs">
              <thead className="bg-[#18181D] text-[10px] text-[#A1A1AA] uppercase font-bold border-b border-white/[0.08]">
                <tr>
                  <th className="py-2.5 px-2.5 sm:px-3 border-r border-white/[0.08] min-w-[125px] max-w-[125px] sm:min-w-[165px] sm:max-w-[165px] sticky left-0 bg-[#18181D] z-10">Anak Didik</th>
                  {Array.from({ length: new Date(selectedYear, selectedMonth, 0).getDate() }, (_, i) => i + 1).map(day => (
                    <th key={day} className="py-2 px-1.5 text-center min-w-[28px] border-r border-white/[0.08] last:border-r-0 tabular-nums">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {menteesList.map(mentee => (
                  <tr key={mentee.user_id} className="group hover:bg-[#1E1E24] transition-colors">
                    <td className="py-2.5 px-2.5 sm:px-3 font-bold text-white border-r border-white/[0.08] sticky left-0 bg-[#121216] group-hover:bg-[#1E1E24] z-10 truncate min-w-[125px] max-w-[125px] sm:min-w-[165px] sm:max-w-[165px] transition-colors" title={mentee.full_name}>
                      {mentee.full_name}
                    </td>
                    {Array.from({ length: new Date(selectedYear, selectedMonth, 0).getDate() }, (_, i) => i + 1).map(day => {
                      const dateStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                      const rec = attendanceRecords.find(r => r.user_id === mentee.user_id && r.attendance_date?.startsWith(dateStr));

                      let dotClass = 'bg-[#1E1E24] text-[#63636E]';
                      let letter = '-';

                      if (rec) {
                        if (rec.status === 'Hadir') { dotClass = 'bg-emerald-500 text-white font-bold'; letter = 'H'; }
                        else if (rec.status === 'Terlambat') { dotClass = 'bg-amber-500 text-white font-bold'; letter = 'T'; }
                        else if (rec.status === 'Izin' || rec.status === 'Sakit') { dotClass = 'bg-sky-500 text-white font-bold'; letter = 'I'; }
                        else if (rec.status === 'Alfa' || rec.status === 'Alpa') { dotClass = 'bg-rose-500 text-white font-bold'; letter = 'A'; }
                      }

                      return (
                        <td key={day} className="p-1 text-center border-r border-white/[0.06] last:border-r-0" title={`${mentee.full_name} (${dateStr}): ${rec?.status || 'Tidak ada data'}`}>
                          <div className={`w-5 h-5 mx-auto rounded-full flex items-center justify-center text-[10px] ${dotClass}`}>
                            {letter}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DETAIL MODAL RECORD */}
      {detailModalRecord && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-[#09090B]/78 backdrop-blur-[8px] animate-in fade-in duration-200 overflow-hidden overscroll-contain" role="dialog" aria-modal="true" aria-label="Detail Catatan Kehadiran" onClick={(e) => { if (e.target === e.currentTarget) setDetailModalRecord(null); }}>
          <div className="relative bg-[#121216] rounded-[22px] sm:rounded-[26px] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-white/[0.08] text-left">
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-4 border-b border-white/[0.08] gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-5 h-5 text-[#10B981] shrink-0" />
                <h3 className="font-extrabold text-white text-sm sm:text-base font-heading truncate">
                  Detail Catatan Kehadiran
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailModalRecord(null)}
                aria-label="Tutup detail"
                className="w-9 h-9 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors cursor-pointer shrink-0 touch-target"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-3 text-xs">
              <div className="p-3.5 bg-[#18181D] rounded-2xl border border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-white text-sm truncate">{detailModalRecord.full_name}</p>
                  <p className="text-[#A1A1AA] font-mono text-[11px] truncate">{detailModalRecord.unique_id} • {detailModalRecord.penempatan || 'Umum'}</p>
                </div>
                {renderStatusBadge(detailModalRecord.status)}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-[#18181D] border border-white/[0.08]">
                  <span className="text-[10px] text-[#63636E] font-bold uppercase">Tanggal</span>
                  <p className="font-bold text-white mt-0.5">{formatDateIndo(detailModalRecord.attendance_date)}</p>
                </div>
                <div className="p-3 rounded-2xl bg-[#18181D] border border-white/[0.08]">
                  <span className="text-[10px] text-[#63636E] font-bold uppercase">Jam Check-In</span>
                  <p className="font-bold text-white mt-0.5 font-mono tabular-nums">{detailModalRecord.check_in_time ? `${detailModalRecord.check_in_time} WIB` : '-'}</p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#18181D] border border-white/[0.08] space-y-1">
                <span className="text-[10px] text-[#63636E] font-bold uppercase">Lokasi & Validasi GPS</span>
                <p className="font-semibold text-white leading-snug break-words">{detailModalRecord.location_address || 'Kantor Cabang BPJSTK'}</p>
                <p className="text-[10px] text-[#A1A1AA] font-mono break-all">Koordinat: {detailModalRecord.location_coordinates || '-'}</p>
                {detailModalRecord.distance_meters !== null && detailModalRecord.distance_meters !== undefined && (
                  <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 tabular-nums">
                    Radius Kantor: ±{detailModalRecord.distance_meters}m
                  </span>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-[#18181D] border border-white/[0.08] space-y-1">
                <span className="text-[10px] text-[#63636E] font-bold uppercase">Catatan Aktivitas Anak Didik</span>
                <p className="text-[#D4D4D8] leading-relaxed italic break-words">
                  "{detailModalRecord.notes || 'Tidak ada catatan harian yang diisi.'}"
                </p>
              </div>

              {detailModalRecord.selfie_image_url && (
                <div className="space-y-1.5">
                  <span className="text-[10px] text-[#63636E] font-bold uppercase">Foto Selfie Validasi Kehadiran</span>
                  <img
                    src={detailModalRecord.selfie_image_url}
                    alt="Selfie Kehadiran"
                    className="w-full max-h-56 object-cover rounded-2xl border border-white/[0.08]"
                  />
                </div>
              )}
            </div>

            <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216]">
              <button
                type="button"
                onClick={() => setDetailModalRecord(null)}
                className="w-full py-2.5 bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-white text-xs font-bold rounded-full transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* VERIFY / ADJUST ATTENDANCE MODAL */}
      {verifyModalRecord && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-[#09090B]/78 backdrop-blur-[8px] animate-in fade-in duration-200 overflow-hidden overscroll-contain" role="dialog" aria-modal="true" aria-label="Verifikasi Status Presensi" onClick={(e) => { if (e.target === e.currentTarget) setVerifyModalRecord(null); }}>
          <div className="relative bg-[#121216] rounded-[22px] sm:rounded-[26px] max-w-md w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl border border-white/[0.08] text-left">
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-4 border-b border-white/[0.08] gap-3">
              <h3 className="font-extrabold text-white text-base font-heading truncate">
                Verifikasi Status Presensi
              </h3>
              <button
                type="button"
                onClick={() => setVerifyModalRecord(null)}
                aria-label="Tutup modal verifikasi"
                className="w-9 h-9 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors cursor-pointer shrink-0 touch-target"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form id="verify-attendance-form" onSubmit={handleVerifySubmit} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4 text-xs">
              <div className="p-3.5 bg-[#18181D] border border-white/[0.08] rounded-2xl">
                <p className="text-[11px] text-[#A1A1AA]">Anak Didik:</p>
                <p className="font-bold text-white text-sm mt-0.5">{verifyModalRecord.full_name}</p>
                <p className="text-[11px] text-[#63636E] font-mono mt-0.5">{formatDateIndo(verifyModalRecord.attendance_date)}</p>
              </div>

              <NeoSelect
                label="Ubah / Konfirmasi Status"
                value={verifyStatus}
                onChange={(e) => setVerifyStatus(e.target.value)}
                placeholder=""
                searchable={false}
                options={[
                  { value: 'Hadir', label: 'Hadir (Sesuai & Tepat Waktu)' },
                  { value: 'Terlambat', label: 'Terlambat' },
                  { value: 'Izin', label: 'Izin Resmi (Dispensasi/Kegiatan)' },
                  { value: 'Sakit', label: 'Sakit (Keterangan Dokter)' },
                  { value: 'Alfa', label: 'Alpa (Tanpa Keterangan)' }
                ]}
              />

              <div>
                <label className="block text-[#D4D4D8] font-bold uppercase text-[11px] mb-1.5">
                  Catatan Pembimbing / Koordinator
                </label>
                <textarea
                  rows={3}
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder="Masukkan catatan verifikasi atau alasan penyesuaian status..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] text-white placeholder-[#63636E] border border-white/[0.1] font-medium focus:ring-2 focus:ring-[#10B981]/40 focus:outline-none"
                />
              </div>
            </form>

            <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setVerifyModalRecord(null)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                form="verify-attendance-form"
                disabled={verifyingAttendance}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-bold transition-colors shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {verifyingAttendance && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>{verifyingAttendance ? 'Menyimpan...' : 'Simpan Verifikasi'}</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* TAB 4: TIME-BANK LEMBUR & KOMPENSASI (#48) */}
      {activeTab === 'timebank' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#10B981] shrink-0" />
                <span>Catat Kredit Jam Lembur (Time-Bank)</span>
              </h3>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                Tambahkan jam kerja lembur lapangan/kegiatan resmi yang dapat diklaim anak didik sebagai cuti kompensasi.
              </p>
            </div>
            <form onSubmit={handleRecordOvertime} className="space-y-3.5">
              <NeoSelect
                label="Pilih Anak Didik"
                value={tbSelectedMentee}
                onChange={(e) => {
                  setTbSelectedMentee(e.target.value);
                  loadTimeBankLedger(e.target.value);
                }}
                placeholder="-- Pilih Anak Didik --"
                options={menteesList.map((m) => ({
                  value: String(m.user_id),
                  label: m.full_name,
                  description: m.unique_id
                }))}
              />
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase text-white block">Jumlah Jam Lembur (0.5 - 24 jam)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="24"
                  required
                  value={tbHours}
                  onChange={(e) => setTbHours(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs font-mono font-bold text-white focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase text-white block">Keterangan Kegiatan Lembur</label>
                <textarea
                  rows={3}
                  required
                  value={tbDesc}
                  onChange={(e) => setTbDesc(e.target.value)}
                  placeholder="Contoh: Sosialisasi BPU akhir pekan di Car Free Day / Pasar Petisah..."
                  className="w-full p-3 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs font-medium text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <button
                type="submit"
                disabled={tbSaving || !tbSelectedMentee}
                className="w-full py-2.5 px-4 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
              >
                {tbSaving && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                <span>{tbSaving ? 'Menyimpan...' : 'Catat Jam Lembur'}</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3.5">
              <div>
                <h3 className="text-sm sm:text-base font-black text-white">Buku Kas Time-Bank Peserta</h3>
                <p className="text-xs text-[#A1A1AA]">Riwayat perolehan lembur &amp; klaim cuti pengganti</p>
              </div>
              <div className="px-3.5 py-1.5 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] text-xs font-black tabular-nums">
                Saldo: {tbLedger?.currentBalanceHours ?? 0} Jam
              </div>
            </div>

            {tbLoading ? (
              <p className="text-xs text-[#A1A1AA] text-center py-8">Memuat ledger Time-Bank...</p>
            ) : !tbLedger || (tbLedger.transactions || []).length === 0 ? (
              <p className="text-xs text-[#A1A1AA] text-center py-8">
                Belum ada riwayat transaksi Time-Bank untuk anak didik ini.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {tbLedger.transactions.map((tx) => {
                  const isEarned = tx.transaction_type === 'EARNED_OVERTIME';
                  return (
                    <div key={tx.ledger_id} className="p-3.5 rounded-2xl bg-[#18181D] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${
                            isEarned
                              ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                              : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                          }`}>
                            {isEarned ? 'LEMBUR (+)' : 'KLAIM CUTI (-)'}
                          </span>
                          <span className="font-bold text-white truncate">{tx.event_description}</span>
                        </div>
                        <p className="text-[11px] text-[#A1A1AA]">
                          {tx.created_at ? new Date(tx.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'} WIB
                          {tx.approved_by_name ? ` • Oleh ${tx.approved_by_name}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className={`font-black text-sm ${isEarned ? 'text-[#10B981]' : 'text-[#F59E0B]'}`}>
                          {isEarned ? '+' : '-'}{tx.hours_amount} jam
                        </p>
                        <p className="text-[10px] text-[#63636E]">Saldo: {tx.balance_after} jam</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <ProofPreviewModal
        isOpen={Boolean(previewLeaveProof)}
        onClose={() => setPreviewLeaveProof(null)}
        url={previewLeaveProof?.url || ''}
        title={previewLeaveProof?.title || 'Pratinjau Bukti Izin'}
        subtitle={previewLeaveProof?.subtitle || ''}
      />

    </div>
  );
}
