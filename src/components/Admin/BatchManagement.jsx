import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import batchService from '../../services/batchService';
import userService from '../../services/userService';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Calendar, Users, Plus, Edit2, Trash2, UserPlus, CheckCircle, Clock, X, RotateCcw, AlertTriangle, Search, QrCode, Printer, Loader2 } from 'lucide-react';
import NeoDatePicker from '../Common/NeoDatePicker';
import NeoSelect from '../Common/NeoSelect';
import { TableSkeleton } from '../Common/Skeleton';
import HtmlDocumentPreviewModal from '../Common/HtmlDocumentPreviewModal';

function AdminBatchManagement() {
  const location = useLocation();
  const { toast, confirm } = useToast();
  const [batches, setBatches] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [batchSearch, setBatchSearch] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null) setBatchSearch(q);
  }, [location.search]);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState('');

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState(null);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [savingBatch, setSavingBatch] = useState(false);
  const [deletingBatchId, setDeletingBatchId] = useState(null);
  const [resettingBatchId, setResettingBatchId] = useState(null);
  const [assigningBatch, setAssigningBatch] = useState(false);
  const [openingAssignId, setOpeningAssignId] = useState(null);
  const [printingBatchId, setPrintingBatchId] = useState(null);
  const [qrPaperSize, setQrPaperSize] = useState('A4');
  const [qrPreview, setQrPreview] = useState({ open: false, title: '', subtitle: '', html: '', filename: '' });

  const handlePrintBatchQrSheet = async (batch = null) => {
    if (printingBatchId) return;
    const key = batch ? batch.batch_id : 'all';
    try {
      setPrintingBatchId(key);
      const params = new URLSearchParams({ paper: qrPaperSize });
      if (batch?.batch_id) params.set('batchId', String(batch.batch_id));
      const res = await api.get(`/admin/print/batch-qr-sheet?${params.toString()}`, { skipCache: true });
      const html = res.data?.html || '';
      const cardsCount = Number(res.data?.cardsCount || 0);
      if (batch && cardsCount === 0) {
        toast.warning(`Batch "${batch.batch_name}" belum memiliki peserta yang ditugaskan. Gunakan tombol "Cetak QR (${qrPaperSize})" di atas untuk mencetak semua peserta.`);
        return;
      }
      if (!html) {
        toast.error('Gagal membentuk lembar QR cetak.');
        return;
      }
      setQrPreview({
        open: true,
        title: `Lembar Cetak QR ${batch ? batch.batch_name : 'Semua Peserta'} (${qrPaperSize})`,
        subtitle: `${cardsCount} Kartu ID Badge siap cetak • Format ${qrPaperSize} dengan Crop Marks`,
        html,
        filename: `QR_Batch_${batch ? batch.batch_id : 'Semua'}_${qrPaperSize}.html`
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal membuat lembar cetak QR Batch.');
    } finally {
      setPrintingBatchId(null);
    }
  };

  // Form state
  const [formData, setFormData] = useState({
    batch_name: '',
    start_date: '',
    end_date: '',
    status: 'Aktif'
  });

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [batchRes, userRes] = await Promise.all([
        batchService.getAll(),
        userService.getUsers({ role_id: 1 })
      ]);

      if (batchRes.data.success) {
        setBatches(batchRes.data.data);
      }
      if (userRes.data && Array.isArray(userRes.data)) {
        setParticipants(userRes.data);
      } else if (userRes.data?.data) {
        setParticipants(userRes.data.data);
      }
    } catch (err) {
      console.error('Error loading batches:', err);
      setError('Gagal memuat data batch.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setShowModal(false);
        setShowAssignModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleOpenCreate = () => {
    setSelectedBatch(null);
    setFormData({
      batch_name: '',
      start_date: '',
      end_date: '',
      status: 'Aktif'
    });
    setShowModal(true);
  };

  const handleOpenEdit = (batch) => {
    setSelectedBatch(batch);
    setFormData({
      batch_name: batch.batch_name,
      start_date: batch.start_date ? batch.start_date.split('T')[0] : '',
      end_date: batch.end_date ? batch.end_date.split('T')[0] : '',
      status: batch.status || 'Aktif'
    });
    setShowModal(true);
  };

  const handleSaveBatch = async (e) => {
    e.preventDefault();
    if (savingBatch) return;
    try {
      setSavingBatch(true);
      if (selectedBatch) {
        await batchService.update(selectedBatch.batch_id, formData);
        toast.success('Batch berhasil diperbarui!');
      } else {
        await batchService.create(formData);
        toast.success('Batch baru berhasil dibuat!');
      }
      setShowModal(false);
      await loadData();
    } catch (err) {
      toast.error('Gagal menyimpan batch: ' + (err.response?.data?.message || err.message));
    } finally {
      setSavingBatch(false);
    }
  };

  const handleDeleteBatch = async (id, name) => {
    if (deletingBatchId) return;
    const ok = await confirm({
      title: 'Hapus Batch',
      message: `Apakah Anda yakin ingin menghapus "${name}"? Tindakan ini tidak dapat dibatalkan.`,
      confirmText: 'Ya, Hapus Batch',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      setDeletingBatchId(id);
      await batchService.delete(id);
      toast.success(`Batch "${name}" berhasil dihapus.`);
      await loadData();
    } catch (err) {
      toast.error('Gagal menghapus batch: ' + (err.response?.data?.message || err.message));
    } finally {
      setDeletingBatchId(null);
    }
  };

  const handleStartFreshBatch = async (batch) => {
    if (resettingBatchId) return;
    const ok = await confirm({
      title: 'Mulai Batch Baru (Reset Akun)',
      message: `PERHATIAN: Memulai "${batch.batch_name}" akan menetapkannya sebagai Batch AKTIF dan mereset SELURUH akun peserta magang lama. Seluruh riwayat presensi, penilaian, progres bimbingan peserta sebelumnya akan dibersihkan untuk periode baru. Akun Administrator dan Koordinator tetap aman. Apakah Anda yakin ingin memulai periode baru sekarang?`,
      confirmText: 'Ya, Mulai Batch & Reset Akun',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;

    try {
      setResettingBatchId(batch.batch_id);
      const res = await batchService.startFresh(batch.batch_id);
      toast.success(res.data?.message || `Batch ${batch.batch_name} berhasil diaktifkan dan akun peserta telah direset.`);
      await loadData();
    } catch (err) {
      toast.error('Gagal memulai batch: ' + (err.response?.data?.message || err.message));
    } finally {
      setResettingBatchId(null);
    }
  };

  const handleOpenAssign = async (batch) => {
    if (openingAssignId) return;
    setSelectedBatch(batch);
    setOpeningAssignId(batch.batch_id);
    try {
      const res = await batchService.getParticipants(batch.batch_id);
      if (res.data?.success) {
        const raw = res.data.data;
        const participantsList = Array.isArray(raw)
          ? raw
          : (raw?.users || raw?.participants || []);
        const assignedIds = participantsList.map(p => p.user_id).filter(Boolean);
        setSelectedUsers(assignedIds);
      } else {
        setSelectedUsers([]);
      }
      setShowAssignModal(true);
    } catch (err) {
      console.error('Error getting batch participants:', err);
      setSelectedUsers([]);
      setShowAssignModal(true);
    } finally {
      setOpeningAssignId(null);
    }
  };

  const handleSaveAssignment = async () => {
    if (!selectedBatch || assigningBatch) return;
    try {
      setAssigningBatch(true);
      await batchService.assignParticipants(selectedBatch.batch_id, selectedUsers);
      toast.success(`Daftar peserta untuk "${selectedBatch.batch_name}" berhasil diperbarui.`);
      setShowAssignModal(false);
      await loadData();
    } catch (err) {
      toast.error('Gagal menugaskan peserta: ' + (err.response?.data?.message || err.message));
    } finally {
      setAssigningBatch(false);
    }
  };

  const toggleUserSelection = (userId) => {
    setSelectedUsers(prev => 
      prev.includes(userId) ? prev.filter(id => id !== userId) : [...prev, userId]
    );
  };

  const filteredBatches = batches.filter((b) => {
    const q = batchSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(b.batch_name || '').toLowerCase().includes(q) ||
      String(b.status || '').toLowerCase().includes(q) ||
      String(b.start_date || '').toLowerCase().includes(q) ||
      String(b.end_date || '').toLowerCase().includes(q)
    );
  });

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Kelola Batch & Gelombang
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Atur periode pelaksanaan program magang dan penugasan peserta per gelombang.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center rounded-full bg-[#121216] border border-white/[0.08] p-0.5 text-[11px] font-bold">
              {['A4', 'A3'].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setQrPaperSize(sz)}
                  className={`px-2.5 py-1 rounded-full transition cursor-pointer ${
                    qrPaperSize === sz ? 'bg-[#8B5CF6] text-white' : 'text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={printingBatchId === 'all'}
              onClick={() => handlePrintBatchQrSheet(null)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#121216] border border-white/[0.08] text-white rounded-full text-xs font-bold hover:bg-[#1E1E24] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {printingBatchId === 'all' ? (
                <Loader2 className="w-3.5 h-3.5 text-[#A78BFA] animate-spin shrink-0" />
              ) : (
                <Printer className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
              )}
              <span>{printingBatchId === 'all' ? 'Menyiapkan...' : `Cetak QR (${qrPaperSize})`}</span>
            </button>
            <button
              type="button"
              onClick={handleOpenCreate}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#008F4C] text-white rounded-full text-xs font-bold hover:bg-[#10B981] shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer hover:text-[#09090B]"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Tambah Batch Baru</span>
            </button>
          </div>
        </div>

        {/* Notifications */}
        {error && (
          <div className="p-4 bg-[#E85432]/12 border border-[#E85432]/30 text-[#E85432] rounded-2xl text-xs font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 bg-[#10B981]/12 border border-[#10B981]/30 text-[#10B981] rounded-2xl text-xs font-bold flex items-center gap-2">
            <CheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* 3 Bento Stat Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="p-4 sm:p-5 rounded-[20px] bg-[#F59E0B]/12 text-white border border-[#F59E0B]/30 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-[11px] font-black text-[#A1A1AA] uppercase tracking-wider truncate">Total Gelombang</p>
              <h3 className="text-3xl font-black mt-1 text-white tabular-nums">{batches.length}</h3>
              <p className="text-[11px] text-[#A1A1AA] font-medium truncate">Terjadwal di sistem</p>
            </div>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-[#18181D] text-[#F59E0B] rounded-xl border border-white/[0.08] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-[20px] bg-[#10B981]/12 text-white border border-[#10B981]/30 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-[11px] font-black text-[#A1A1AA] uppercase tracking-wider truncate">Batch Aktif</p>
              <h3 className="text-3xl font-black mt-1 text-white tabular-nums">
                {batches.filter(b => b.status === 'Aktif').length}
              </h3>
              <p className="text-[11px] text-[#A1A1AA] font-medium truncate">Sedang berjalan</p>
            </div>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-[#18181D] text-[#10B981] rounded-xl border border-white/[0.08] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-[20px] bg-[#E85432]/12 text-white border border-[#E85432]/30 flex items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <p className="text-[11px] font-black text-[#A1A1AA] uppercase tracking-wider truncate">Peserta Terdaftar</p>
              <h3 className="text-3xl font-black mt-1 text-white tabular-nums">{participants.length}</h3>
              <p className="text-[11px] text-[#A1A1AA] font-medium truncate">Akun peserta magang</p>
            </div>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-[#18181D] text-[#E85432] rounded-xl border border-white/[0.08] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
          </div>
        </div>

        {/* Batches Table Card */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-white uppercase tracking-wider truncate">Daftar Gelombang Pelatihan</h2>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/30 shrink-0 tabular-nums">
              {filteredBatches.length} Batch
            </span>
          </div>

          <div className="px-4 sm:px-5 py-3 border-b border-white/[0.06] bg-[#121216]">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-[#63636E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                placeholder="Cari nama batch atau status..."
                className="w-full min-h-[38px] pl-10 pr-8 py-2 bg-[#18181D] border border-white/[0.08] rounded-full text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]/50"
              />
              {batchSearch && (
                <button
                  type="button"
                  onClick={() => setBatchSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-white cursor-pointer"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="p-4 sm:p-6">
              <TableSkeleton rows={5} cols={5} title="Memuat data batch..." />
            </div>
          ) : filteredBatches.length === 0 ? (
            <div className="p-12 text-center text-xs text-[#A1A1AA]">
              {batchSearch ? `Tidak ada batch yang cocok dengan "${batchSearch}".` : 'Belum ada batch terdaftar. Silakan buat batch baru.'}
            </div>
          ) : (
            <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Daftar Gelombang Pelatihan">
              <table className="w-full min-w-[680px] divide-y divide-white/[0.08] text-xs">
                <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Nama Batch</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Periode Pelaksanaan</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Status</th>
                    <th className="px-5 py-3.5 text-left whitespace-nowrap">Peserta</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                  {filteredBatches.map((batch) => (
                    <tr key={batch.batch_id} className="hover:bg-[#1E1E24] transition-colors">
                      <td className="px-5 py-4 font-bold text-white whitespace-nowrap">{batch.batch_name}</td>
                      <td className="px-5 py-4 text-[#A1A1AA] font-medium whitespace-nowrap tabular-nums">
                        {batch.start_date ? new Date(batch.start_date).toLocaleDateString('id-ID') : '-'} s/d{' '}
                        {batch.end_date ? new Date(batch.end_date).toLocaleDateString('id-ID') : '-'}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          batch.status === 'Aktif'
                            ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                            : 'bg-[#1E1E24] text-[#A1A1AA] border-white/[0.08]'
                        }`}>
                          {batch.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#18181D] border border-white/[0.08] text-white rounded-full font-bold text-[10px] tabular-nums">
                          <Users className="w-3 h-3 shrink-0" />
                          {batch.participant_count || 0} Peserta
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={printingBatchId === batch.batch_id}
                            onClick={() => handlePrintBatchQrSheet(batch)}
                            title={`Cetak Lembar QR Batch (${qrPaperSize})`}
                            aria-label={`Cetak Lembar QR ${batch.batch_name}`}
                            className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#8B5CF6]/20 text-[#A78BFA] border border-white/[0.08] transition-colors inline-flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {printingBatchId === batch.batch_id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <QrCode className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={resettingBatchId === batch.batch_id}
                            onClick={() => handleStartFreshBatch(batch)}
                            title="Mulai Batch Ini & Reset Akun Peserta Magang"
                            aria-label={`Mulai ulang ${batch.batch_name}`}
                            className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#E85432]/20 text-[#E85432] border border-white/[0.08] transition-colors inline-flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {resettingBatchId === batch.batch_id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RotateCcw className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={openingAssignId === batch.batch_id}
                            onClick={() => handleOpenAssign(batch)}
                            title="Tugaskan Peserta"
                            aria-label={`Tugaskan peserta ke ${batch.batch_name}`}
                            className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#1E1E24] text-white border border-white/[0.08] transition-colors inline-flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {openingAssignId === batch.batch_id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <UserPlus className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(batch)}
                            title="Edit Batch"
                            aria-label={`Edit ${batch.batch_name}`}
                            className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#1E1E24] text-white border border-white/[0.08] transition-colors inline-flex items-center justify-center cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingBatchId === batch.batch_id}
                            onClick={() => handleDeleteBatch(batch.batch_id, batch.batch_name)}
                            title="Hapus Batch"
                            aria-label={`Hapus ${batch.batch_name}`}
                            className="w-8 h-8 rounded-full bg-[#18181D] hover:bg-[#E85432]/20 text-[#E85432] border border-white/[0.08] transition-colors inline-flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {deletingBatchId === batch.batch_id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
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

        {/* Create/Edit Batch Modal */}
        {showModal && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-[120] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label={selectedBatch ? 'Edit Batch Pelatihan' : 'Tambah Batch Baru'}
            onClick={(e) => { if (e.target === e.currentTarget) setShowModal(false); }}
          >
            <div className="bg-[#121216] rounded-[22px] sm:rounded-[26px] border border-white/[0.08] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">
                    {selectedBatch ? 'Edit Batch Pelatihan' : 'Tambah Batch Baru'}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] truncate">Konfigurasi gelombang dan tanggal periode magang</p>
                </div>
                <button 
                  type="button"
                  onClick={() => setShowModal(false)} 
                  aria-label="Tutup dialog batch"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form id="batch-save-form" onSubmit={handleSaveBatch} className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-extrabold text-white uppercase tracking-wider mb-1.5">
                    Nama Gelombang
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.batch_name}
                    onChange={(e) => setFormData({ ...formData, batch_name: e.target.value })}
                    className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
                    placeholder="Contoh: Gelombang 1 2026"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <NeoDatePicker
                    label="Tanggal Mulai"
                    required
                    value={formData.start_date}
                    onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                    quickChips={true}
                  />
                  <NeoDatePicker
                    label="Tanggal Selesai"
                    required
                    value={formData.end_date}
                    onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                    quickChips={true}
                  />
                </div>

                <NeoSelect
                  label="Status Batch"
                  required
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  options={[
                    { value: 'Aktif', label: 'Aktif' },
                    { value: 'Selesai', label: 'Selesai' },
                    { value: 'Mendatang', label: 'Mendatang' }
                  ]}
                />
              </form>

              <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
                <button
                  type="button"
                  disabled={savingBatch}
                  onClick={() => setShowModal(false)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  form="batch-save-form"
                  disabled={savingBatch}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] shadow-sm hover:text-[#09090B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                >
                  {savingBatch && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                  <span>{savingBatch ? 'Menyimpan...' : 'Simpan Batch'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Assign Participants Modal */}
        {showAssignModal && selectedBatch && typeof document !== 'undefined' && createPortal(
          <div
            className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-[120] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-label="Tugaskan Peserta"
            onClick={(e) => { if (e.target === e.currentTarget) setShowAssignModal(false); }}
          >
            <div className="bg-[#121216] rounded-[22px] sm:rounded-[26px] border border-white/[0.08] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
              <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/[0.08]">
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-white truncate">Tugaskan Peserta</h3>
                  <p className="text-xs text-[#A1A1AA] truncate">Batch: {selectedBatch.batch_name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  aria-label="Tutup modal penugasan"
                  className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-2">
                {participants.length === 0 ? (
                  <p className="text-xs text-[#A1A1AA] text-center py-6">Tidak ada peserta ditemukan.</p>
                ) : (
                  participants.map(p => {
                    const isChecked = selectedUsers.includes(p.user_id);
                    return (
                      <div 
                        key={p.user_id} 
                        onClick={() => toggleUserSelection(p.user_id)}
                        className={`p-3 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isChecked ? 'bg-[#10B981]/15 border-[#10B981]/40' : 'bg-[#18181D] border-white/[0.08] hover:bg-[#1E1E24]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                            className="w-4 h-4 rounded accent-[#10B981] shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{p.full_name}</p>
                            <p className="text-[11px] text-[#A1A1AA] truncate">{p.unique_id} • {p.email || '-'}</p>
                          </div>
                        </div>
                        <span className="text-[10px] font-bold bg-[#121216] border border-white/[0.08] text-[#D4D4D8] px-2.5 py-0.5 rounded-full capitalize shrink-0">
                          {p.penempatan || 'Kantor'}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="shrink-0 px-4 sm:px-6 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-xs font-bold text-white tabular-nums">{selectedUsers.length} Peserta Terpilih</span>
                <div className="flex flex-col-reverse sm:flex-row gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={assigningBatch}
                    onClick={() => setShowAssignModal(false)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={assigningBatch}
                    onClick={handleSaveAssignment}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] shadow-sm hover:text-[#09090B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                  >
                    {assigningBatch && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
                    <span>{assigningBatch ? 'Menyimpan...' : 'Tugaskan'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
        <HtmlDocumentPreviewModal
          isOpen={qrPreview.open}
          onClose={() => setQrPreview((prev) => ({ ...prev, open: false }))}
          title={qrPreview.title}
          subtitle={qrPreview.subtitle}
          htmlContent={qrPreview.html}
          downloadFilename={qrPreview.filename}
        />
      </div>
    </Layout>
  );
}

export default AdminBatchManagement;