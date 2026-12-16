// src/components/Common/PuAssignments.jsx
import React, { useState, useEffect, useContext, useMemo, useCallback } from 'react';
import Layout from '../Layout/Layout';
import { AuthContext } from '../../context/AuthContext';
import { useDashboard } from '../../context/DashboardContext';
import { useToast } from '../../context/ToastContext';
import api from '../../services/api';
import Modal from './Modal';
import NeoDatePicker from './NeoDatePicker';
import { PuAssignmentCardsSkeleton } from './PageSkeletons';
import {
  Building2, MapPin, FileText, Calendar, Upload, Download,
  Plus, Search, CheckCircle2, Clock, AlertCircle, Users,
  Trash2, Edit2, Send, Check, X, Sparkles, RefreshCw, Paperclip, Loader2
} from 'lucide-react';

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

const STATUS_BADGE = {
  'Terverifikasi': {
    bg: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    label: 'Terverifikasi (+1 Kunjungan PU)'
  },
  'Menunggu Verifikasi': {
    bg: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    label: 'Menunggu Verifikasi Koordinator'
  },
  'Perlu Revisi': {
    bg: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    label: 'Perlu Revisi'
  },
  'Belum Dilaporkan': {
    bg: 'bg-white/[0.06] text-[#A1A1AA] border-white/[0.12]',
    label: 'Belum Dilaporkan'
  }
};

const readFileAsDataUri = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
    reader.readAsDataURL(file);
  });

const PuAssignments = () => {
  const { user } = useContext(AuthContext);
  const { setRefreshNeeded } = useDashboard();
  const { toast, confirm } = useToast();

  const roleLower = String(user?.role || '').toLowerCase();
  const isCoordinatorOrAdmin =
    roleLower.includes('koordinator') ||
    roleLower.includes('coordinator') ||
    roleLower.includes('admin') ||
    user?.role_id === 2 ||
    user?.role_id === 3;

  const [loading, setLoading] = useState(true);
  const [assignments, setAssignments] = useState([]);
  const [mentees, setMentees] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Coordinator Create/Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [savingForm, setSavingForm] = useState(false);
  const [menteeSearch, setMenteeSearch] = useState('');
  const [formState, setFormState] = useState({
    company_name: '',
    company_address: '',
    subject: '',
    visit_date: '',
    details: '',
    content: '',
    target_participant_ids: [],
    attachment: null
  });

  // Participant Submission Modal
  const [submitModalItem, setSubmitModalItem] = useState(null);
  const [submitNotes, setSubmitNotes] = useState('');
  const [submitAttachment, setSubmitAttachment] = useState(null);
  const [submittingReport, setSubmittingReport] = useState(false);

  // Coordinator Verification Modal
  const [verifyTarget, setVerifyTarget] = useState(null); // { assignment, target }
  const [verifyNotes, setVerifyNotes] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [downloadingDocId, setDownloadingDocId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const reqs = [api.get('/pu-assignments')];
      if (isCoordinatorOrAdmin) {
        reqs.push(api.get('/pu-assignments/mentees'));
      }
      const [assignRes, menteesRes] = await Promise.all(reqs);
      if (assignRes.data?.success) {
        setAssignments(Array.isArray(assignRes.data.data) ? assignRes.data.data : []);
      }
      if (menteesRes?.data?.success) {
        setMentees(Array.isArray(menteesRes.data.data) ? menteesRes.data.data : []);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal memuat data penugasan PU.');
    } finally {
      setLoading(false);
    }
  }, [isCoordinatorOrAdmin, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDownloadAttachment = async (docId, fallbackName = 'lampiran-pu') => {
    if (!docId || downloadingDocId) return;
    setDownloadingDocId(docId);
    try {
      const response = await api.get(`/pu-assignments/attachment/${docId}`, {
        responseType: 'blob'
      });
      const blobUrl = URL.createObjectURL(response.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fallbackName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengunduh lampiran.');
    } finally {
      setDownloadingDocId(null);
    }
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setMenteeSearch('');
    setFormState({
      company_name: '',
      company_address: '',
      subject: '',
      visit_date: '',
      details: '',
      content: '',
      target_participant_ids: mentees.map((m) => m.user_id),
      attachment: null
    });
    setFormOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setMenteeSearch('');
    setFormState({
      company_name: item.company_name || '',
      company_address: item.company_address || '',
      subject: item.subject || '',
      visit_date: item.visit_date || '',
      details: item.details || '',
      content: item.content || '',
      target_participant_ids: Array.isArray(item.target_participant_ids) ? item.target_participant_ids : [],
      attachment: null
    });
    setFormOpen(true);
  };

  const handleFormAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.warning('Ukuran lampiran maksimal 5 MB.');
      e.target.value = '';
      return;
    }
    try {
      const dataUri = await readFileAsDataUri(file);
      setFormState((prev) => ({
        ...prev,
        attachment: { file_name: file.name, file_data: dataUri }
      }));
    } catch (err) {
      toast.error(err.message);
    }
  };

  const toggleTargetMentee = (uid) => {
    setFormState((prev) => {
      const exists = prev.target_participant_ids.includes(uid);
      return {
        ...prev,
        target_participant_ids: exists
          ? prev.target_participant_ids.filter((id) => id !== uid)
          : [...prev.target_participant_ids, uid]
      };
    });
  };

  const handleSelectAllMentees = () => {
    const allIds = mentees.map((m) => m.user_id);
    const isAllSelected = allIds.length > 0 && allIds.every((id) => formState.target_participant_ids.includes(id));
    setFormState((prev) => ({
      ...prev,
      target_participant_ids: isAllSelected ? [] : allIds
    }));
  };

  const handleSaveAssignment = async (e) => {
    e.preventDefault();
    if (savingForm) return;
    if (!formState.company_name.trim() || !formState.company_address.trim() || !formState.subject.trim()) {
      toast.warning('Nama perusahaan, alamat, dan perihal wajib diisi.');
      return;
    }
    if (formState.target_participant_ids.length === 0) {
      toast.warning('Pilih minimal satu peserta binaan yang ditugaskan.');
      return;
    }

    setSavingForm(true);
    try {
      if (editingItem) {
        await api.put(`/pu-assignments/${editingItem.id}`, formState);
        toast.success('Penugasan PU berhasil diperbarui.');
      } else {
        await api.post('/pu-assignments', formState);
        toast.success(`Penugasan PU diterbitkan ke ${formState.target_participant_ids.length} peserta.`);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyimpan penugasan PU.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleDeleteAssignment = async (item) => {
    if (deletingId) return;
    const ok = await confirm({
      title: 'Hapus Penugasan PU',
      message: `Hapus penugasan kunjungan ke "${item.company_name}"?`,
      confirmText: 'Hapus',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      setDeletingId(item.id);
      await api.delete(`/pu-assignments/${item.id}`);
      toast.success('Penugasan PU dihapus.');
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menghapus penugasan PU.');
    } finally {
      setDeletingId(null);
    }
  };

  const openSubmitModal = (item) => {
    const mySub = item.submissions?.[String(user?.user_id)] || {};
    setSubmitModalItem(item);
    setSubmitNotes(mySub.notes || '');
    setSubmitAttachment(null);
  };

  const handleSubmitFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      toast.warning('Ukuran bukti kunjungan maksimal 5 MB.');
      e.target.value = '';
      return;
    }
    try {
      const dataUri = await readFileAsDataUri(file);
      setSubmitAttachment({ file_name: file.name, file_data: dataUri });
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!submitModalItem || submittingReport) return;
    if (!submitNotes.trim() && !submitAttachment) {
      toast.warning('Tuliskan ringkasan hasil kunjungan atau unggah file bukti.');
      return;
    }
    setSubmittingReport(true);
    try {
      await api.post(`/pu-assignments/${submitModalItem.id}/submit`, {
        notes: submitNotes.trim(),
        attachment: submitAttachment
      });
      toast.success('Laporan kunjungan PU berhasil dikirim ke Koordinator untuk verifikasi.');
      setSubmitModalItem(null);
      setRefreshNeeded();
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal mengirim laporan kunjungan.');
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleVerifyDecision = async (approved) => {
    if (!verifyTarget || verifying) return;
    if (!approved && !verifyNotes.trim()) {
      toast.warning('Berikan catatan revisi singkat agar peserta tahu apa yang perlu diperbaiki.');
      return;
    }
    setVerifying(true);
    try {
      await api.put(`/pu-assignments/${verifyTarget.assignment.id}/verify`, {
        participant_id: verifyTarget.target.user_id,
        approved,
        coordinator_notes: verifyNotes.trim()
      });
      toast.success(
        approved
          ? `Kunjungan ${verifyTarget.target.full_name} disetujui & +1 Kunjungan PU tercatat otomatis.`
          : `Permintaan revisi dikirim ke ${verifyTarget.target.full_name}.`
      );
      setVerifyTarget(null);
      setVerifyNotes('');
      setRefreshNeeded();
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal memproses verifikasi.');
    } finally {
      setVerifying(false);
    }
  };

  const stats = useMemo(() => {
    if (isCoordinatorOrAdmin) {
      let totalTargets = 0;
      let waitingVerify = 0;
      let verified = 0;
      assignments.forEach((a) => {
        const tList = a.targets || [];
        totalTargets += tList.length;
        tList.forEach((t) => {
          const st = t.submission?.status;
          if (st === 'Menunggu Verifikasi') waitingVerify += 1;
          else if (st === 'Terverifikasi') verified += 1;
        });
      });
      return {
        totalAssignments: assignments.length,
        totalTargets,
        waitingVerify,
        verified
      };
    }
    let waiting = 0;
    let verified = 0;
    let unsubmitted = 0;
    assignments.forEach((a) => {
      const sub = a.submissions?.[String(user?.user_id)];
      if (!sub || sub.status === 'Perlu Revisi') unsubmitted += 1;
      else if (sub.status === 'Menunggu Verifikasi') waiting += 1;
      else if (sub.status === 'Terverifikasi') verified += 1;
    });
    return {
      totalAssignments: assignments.length,
      totalTargets: unsubmitted,
      waitingVerify: waiting,
      verified
    };
  }, [assignments, isCoordinatorOrAdmin, user?.user_id]);

  const filteredAssignments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return assignments.filter((a) => {
      const matchesQuery =
        !q ||
        (a.company_name || '').toLowerCase().includes(q) ||
        (a.company_address || '').toLowerCase().includes(q) ||
        (a.subject || '').toLowerCase().includes(q) ||
        (a.targets || []).some((t) => (t.full_name || '').toLowerCase().includes(q));

      if (!matchesQuery) return false;
      if (statusFilter === 'all') return true;

      if (isCoordinatorOrAdmin) {
        const targets = a.targets || [];
        if (statusFilter === 'waiting') return targets.some((t) => t.submission?.status === 'Menunggu Verifikasi');
        if (statusFilter === 'verified') return targets.length > 0 && targets.every((t) => t.submission?.status === 'Terverifikasi');
        if (statusFilter === 'pending') return targets.some((t) => !t.submission || t.submission?.status === 'Perlu Revisi');
        return true;
      } else {
        const myStatus = a.submissions?.[String(user?.user_id)]?.status || 'Belum Dilaporkan';
        if (statusFilter === 'waiting') return myStatus === 'Menunggu Verifikasi';
        if (statusFilter === 'verified') return myStatus === 'Terverifikasi';
        if (statusFilter === 'pending') return myStatus === 'Belum Dilaporkan' || myStatus === 'Perlu Revisi';
        return true;
      }
    });
  }, [assignments, searchTerm, statusFilter, isCoordinatorOrAdmin, user?.user_id]);

  const filteredModalMentees = useMemo(() => {
    const q = menteeSearch.trim().toLowerCase();
    if (!q) return mentees;
    return mentees.filter(
      (m) =>
        (m.full_name || '').toLowerCase().includes(q) ||
        (m.unique_id || '').toLowerCase().includes(q)
    );
  }, [mentees, menteeSearch]);

  return (
    <Layout>
      <div className="space-y-6 pb-8">
        {/* Hero Header */}
        <div className="relative overflow-hidden rounded-[20px] bg-[#121216] border border-white/[0.08] p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-medium mb-3">
                <Building2 className="w-3.5 h-3.5" />
                <span>Penugasan Kunjungan PU (Pemberi Upah)</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-medium tracking-tight text-white">
                {isCoordinatorOrAdmin ? 'Manajemen Penugasan PU' : 'Daftar Penugasan PU Saya'}
              </h1>
              <p className="text-sm text-[#A1A1AA] mt-1 max-w-2xl">
                {isCoordinatorOrAdmin
                  ? 'Tetapkan daftar perusahaan PU target beserta alamat, rincian, perihal, dan lampiran langsung ke peserta binaan Anda. Notifikasi dikirim otomatis ke peserta terpilih.'
                  : 'Lihat target kunjungan perusahaan PU dari Koordinator Pembimbing, unduh surat/lampiran tugas, dan unggah bukti kunjungan agar progres Kunjungan PU tercatat otomatis.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={loadData}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#202027] transition-all cursor-pointer touch-target"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                <span>Muat Ulang</span>
              </button>
              {isCoordinatorOrAdmin && (
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#008F4C] hover:bg-[#059669] text-white text-sm font-medium shadow-lg shadow-emerald-950/30 transition-all cursor-pointer active:scale-[0.98] touch-target"
                >
                  <Plus className="w-4 h-4" />
                  <span>Buat Penugasan PU</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-5">
            <div className="flex items-center justify-between text-xs text-[#A1A1AA] font-medium">
              <span>Total Penugasan PU</span>
              <Building2 className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-medium text-white mt-2">{stats.totalAssignments}</p>
            <p className="text-xs text-[#71717A] mt-1">Surat tugas & agenda kunjungan perusahaan</p>
          </div>
          <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-5">
            <div className="flex items-center justify-between text-xs text-[#A1A1AA] font-medium">
              <span>{isCoordinatorOrAdmin ? 'Total Peserta Ditugaskan' : 'Perlu Dilaporkan'}</span>
              <Users className="w-4 h-4 text-violet-400" />
            </div>
            <p className="text-2xl font-medium text-white mt-2">{stats.totalTargets}</p>
            <p className="text-xs text-[#71717A] mt-1">
              {isCoordinatorOrAdmin ? 'Akumulasi slot penugasan anak didik' : 'Belum dilaporkan / butuh revisi'}
            </p>
          </div>
          <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-5">
            <div className="flex items-center justify-between text-xs text-[#A1A1AA] font-medium">
              <span>Menunggu Verifikasi</span>
              <Clock className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-2xl font-medium text-amber-300 mt-2">{stats.waitingVerify}</p>
            <p className="text-xs text-[#71717A] mt-1">Laporan kunjungan siap diperiksa Koordinator</p>
          </div>
          <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-5">
            <div className="flex items-center justify-between text-xs text-[#A1A1AA] font-medium">
              <span>Terverifikasi (+Kunjungan PU)</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-2xl font-medium text-emerald-300 mt-2">{stats.verified}</p>
            <p className="text-xs text-[#71717A] mt-1">Masuk ke perhitungan progres KPI Kunjungan PU</p>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-4 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nama perusahaan PU, alamat, perihal, atau nama peserta..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white placeholder-[#71717A] focus:outline-none focus:border-emerald-500/50"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'pending', label: 'Belum Lapor' },
              { id: 'waiting', label: 'Menunggu Verifikasi' },
              { id: 'verified', label: 'Terverifikasi' }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : 'bg-[#18181D] text-[#A1A1AA] border-white/[0.08] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Assignment Cards */}
        {loading ? (
          <PuAssignmentCardsSkeleton count={3} />
        ) : filteredAssignments.length === 0 ? (
          <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-10 text-center">
            <Building2 className="w-10 h-10 text-[#52525B] mx-auto mb-3" />
            <h3 className="text-base font-medium text-white">Belum ada penugasan PU yang sesuai</h3>
            <p className="text-sm text-[#A1A1AA] mt-1">
              {isCoordinatorOrAdmin
                ? 'Klik "Buat Penugasan PU" untuk menugaskan kunjungan perusahaan ke anak didik binaan Anda.'
                : 'Penugasan perusahaan PU dari Koordinator Pembimbing Anda akan muncul di halaman ini.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredAssignments.map((item) => {
              const mySubmission = item.submissions?.[String(user?.user_id)] || null;
              const myStatus = mySubmission?.status || 'Belum Dilaporkan';
              const myBadge = STATUS_BADGE[myStatus] || STATUS_BADGE['Belum Dilaporkan'];

              return (
                <div
                  key={item.id}
                  className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-5 sm:p-6 hover:border-white/[0.14] transition-all"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pb-4 border-b border-white/[0.06]">
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-[11px] font-mono text-[#A1A1AA]">
                          {item.id}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-lg bg-violet-500/15 border border-violet-500/25 text-[11px] font-medium text-violet-300">
                          Perihal: {item.subject}
                        </span>
                        {item.visit_date && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] font-medium text-emerald-300">
                            <Calendar className="w-3 h-3" />
                            <span>Target: {item.visit_date}</span>
                          </span>
                        )}
                        {!isCoordinatorOrAdmin && (
                          <span className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-medium ${myBadge.bg}`}>
                            {myBadge.label}
                          </span>
                        )}
                      </div>

                      <h2 className="text-lg font-medium text-white flex items-start gap-2">
                        <Building2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{item.company_name}</span>
                      </h2>
                      <p className="text-xs sm:text-sm text-[#A1A1AA] flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-[#71717A] shrink-0 mt-0.5" />
                        <span>{item.company_address}</span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.document_id && (
                        <button
                          type="button"
                          onClick={() => handleDownloadAttachment(item.document_id, item.file_name || 'lampiran-pu.pdf')}
                          disabled={downloadingDocId === item.document_id}
                          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs font-medium text-emerald-300 hover:bg-[#202028] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {downloadingDocId === item.document_id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          ) : (
                            <Download className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{downloadingDocId === item.document_id ? 'Mengunduh...' : (item.file_name || 'Unduh Lampiran')}</span>
                        </button>
                      )}
                      {isCoordinatorOrAdmin ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#18181D] border border-white/[0.08] text-xs font-medium text-[#D4D4D8] hover:text-white transition-all cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === item.id}
                            onClick={() => handleDeleteAssignment(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {deletingId === item.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>{deletingId === item.id ? 'Menghapus...' : 'Hapus'}</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openSubmitModal(item)}
                          disabled={myStatus === 'Terverifikasi'}
                          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-all ${
                            myStatus === 'Terverifikasi'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-default'
                              : 'bg-[#008F4C] hover:bg-[#059669] text-white cursor-pointer'
                          }`}
                        >
                          {myStatus === 'Terverifikasi' ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Kunjungan Terverifikasi</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-3.5 h-3.5" />
                              <span>{mySubmission ? 'Perbarui Laporan & Bukti' : 'Laporkan Kunjungan & Upload Bukti'}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Details & Content */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 py-4">
                    <div className="rounded-2xl bg-[#18181D] border border-white/[0.06] p-4">
                      <p className="text-[11px] uppercase tracking-wider font-semibold text-[#71717A] mb-1.5">
                        Rincian Kunjungan
                      </p>
                      <p className="text-sm text-[#E4E4E7] whitespace-pre-line leading-relaxed">
                        {item.details || '-'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#18181D] border border-white/[0.06] p-4">
                      <p className="text-[11px] uppercase tracking-wider font-semibold text-[#71717A] mb-1.5">
                        Isi Instruksi / Catatan Koordinator ({item.coordinator_name})
                      </p>
                      <p className="text-sm text-[#E4E4E7] whitespace-pre-line leading-relaxed">
                        {item.content || '-'}
                      </p>
                    </div>
                  </div>

                  {/* Participant Self Submission Info or Coordinator Mentee Tracking Table */}
                  {!isCoordinatorOrAdmin ? (
                    mySubmission && (
                      <div className="rounded-2xl bg-[#18181D]/80 border border-white/[0.08] p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-white">Laporan Kunjungan Anda</span>
                          {mySubmission.proof_document_id && (
                            <button
                              type="button"
                              disabled={downloadingDocId === mySubmission.proof_document_id}
                              onClick={() => handleDownloadAttachment(mySubmission.proof_document_id, mySubmission.proof_file_name || 'bukti-kunjungan.jpg')}
                              className="inline-flex items-center gap-1.5 text-xs text-emerald-300 hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {downloadingDocId === mySubmission.proof_document_id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                              ) : (
                                <Paperclip className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{downloadingDocId === mySubmission.proof_document_id ? 'Mengunduh...' : (mySubmission.proof_file_name || 'Lihat Bukti Terlampir')}</span>
                            </button>
                          )}
                        </div>
                        <p className="text-sm text-[#D4D4D8]">{mySubmission.notes || '-'}</p>
                        {mySubmission.coordinator_notes && (
                          <div className="pt-2 border-t border-white/[0.06] text-xs text-amber-300">
                            Catatan Koordinator: {mySubmission.coordinator_notes}
                          </div>
                        )}
                      </div>
                    )
                  ) : (
                    <div className="pt-3 border-t border-white/[0.06]">
                      <p className="text-xs font-medium text-[#A1A1AA] mb-2.5 flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Peserta Binaan Ditargetkan ({(item.targets || []).length})</span>
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {(item.targets || []).map((t) => {
                          const sub = t.submission;
                          const st = sub?.status || 'Belum Dilaporkan';
                          const badge = STATUS_BADGE[st] || STATUS_BADGE['Belum Dilaporkan'];
                          return (
                            <div
                              key={t.user_id}
                              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl bg-[#18181D] border border-white/[0.06] px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-white truncate">
                                  {t.full_name} <span className="text-xs font-normal text-[#71717A]">({t.unique_id})</span>
                                </p>
                                <span className={`inline-flex mt-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${badge.bg}`}>
                                  {badge.label}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {sub?.proof_document_id && (
                                  <button
                                    type="button"
                                    disabled={downloadingDocId === sub.proof_document_id}
                                    onClick={() => handleDownloadAttachment(sub.proof_document_id, sub.proof_file_name || 'bukti-pu.jpg')}
                                    className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] text-xs text-[#D4D4D8] hover:text-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                    title="Unduh Bukti Peserta"
                                  >
                                    {downloadingDocId === sub.proof_document_id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Paperclip className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                                {sub && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setVerifyTarget({ assignment: item, target: t });
                                      setVerifyNotes(sub.coordinator_notes || '');
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-[#008F4C]/20 border border-emerald-500/35 text-xs font-medium text-emerald-300 hover:bg-[#008F4C]/35 transition-all cursor-pointer"
                                  >
                                    {st === 'Terverifikasi' ? 'Tinjau' : 'Verifikasi'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal 1: Coordinator Create / Edit PU Assignment */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingItem ? 'Edit Penugasan Kunjungan PU' : 'Buat Penugasan Kunjungan PU'}
        subtitle="Target otomatis dikirimkan ke peserta binaan terpilih beserta notifikasi sistem."
        maxWidth="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2.5 rounded-xl bg-[#202028] border border-white/[0.08] text-sm font-medium text-[#D4D4D8] hover:text-white cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="pu-assignment-form"
              disabled={savingForm}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#008F4C] hover:bg-[#059669] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium cursor-pointer"
            >
              {savingForm && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
              <span>{savingForm ? 'Menyimpan...' : (editingItem ? 'Simpan Perubahan' : 'Terbitkan Penugasan PU')}</span>
            </button>
          </>
        }
      >
        <form id="pu-assignment-form" onSubmit={handleSaveAssignment} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Nama Perusahaan PU *
              </label>
              <input
                type="text"
                required
                value={formState.company_name}
                onChange={(e) => setFormState((p) => ({ ...p, company_name: e.target.value }))}
                placeholder="Contoh: PT Maju Sejahtera Nusantara"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <div>
              <NeoDatePicker
                label="Tanggal Rencana Kunjungan"
                value={formState.visit_date}
                onChange={(e) =>
                  setFormState((p) => ({
                    ...p,
                    visit_date: typeof e === 'string' ? e : (e?.target?.value || '')
                  }))
                }
                placeholder="Pilih tanggal kunjungan"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Alamat Lengkap Perusahaan *
            </label>
            <input
              type="text"
              required
              value={formState.company_address}
              onChange={(e) => setFormState((p) => ({ ...p, company_address: e.target.value }))}
              placeholder="Contoh: Jl. Gatot Subroto No. 120, Medan"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Perihal Penugasan *
            </label>
            <input
              type="text"
              required
              value={formState.subject}
              onChange={(e) => setFormState((p) => ({ ...p, subject: e.target.value }))}
              placeholder="Contoh: Sosialisasi Program JKK/JKM & Akuisisi PU Baru"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Rincian Tugas
            </label>
            <textarea
              rows={2}
              value={formState.details}
              onChange={(e) => setFormState((p) => ({ ...p, details: e.target.value }))}
              placeholder="PIC perusahaan yang ditemui, jumlah tenaga kerja target, dokumen yang dibawa..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Isi Instruksi Lengkap
            </label>
            <textarea
              rows={3}
              value={formState.content}
              onChange={(e) => setFormState((p) => ({ ...p, content: e.target.value }))}
              placeholder="Uraikan instruksi lengkap pelaksanaan kunjungan lapangan PU..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          {/* File Upload */}
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Unggah File Lampiran (Surat Tugas / Brosur / Profil Perusahaan, Maks 5 MB)
            </label>
            <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#18181D] border border-dashed border-white/[0.18] hover:border-emerald-500/45 cursor-pointer transition-all">
              <div className="flex items-center gap-2.5 min-w-0">
                <Upload className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs text-[#D4D4D8] truncate">
                  {formState.attachment?.file_name || editingItem?.file_name || 'Pilih berkas PDF, JPG, PNG, atau DOCX...'}
                </span>
              </div>
              <span className="text-[11px] font-medium text-emerald-300 shrink-0">Pilih File</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                onChange={handleFormAttachment}
                className="hidden"
              />
            </label>
          </div>

          {/* Target Mentees Multi-Select */}
          <div className="rounded-2xl bg-[#18181D] border border-white/[0.08] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-white">
                  Target Peserta Binaan ({formState.target_participant_ids.length}/{mentees.length} dipilih)
                </p>
                <p className="text-[11px] text-[#71717A]">
                  Hanya menampilkan anak didik yang dibimbing langsung agar Anda tidak perlu menghubungi satu per satu.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSelectAllMentees}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
              >
                {mentees.length > 0 && mentees.every((m) => formState.target_participant_ids.includes(m.user_id))
                  ? 'Batalkan Semua'
                  : `Pilih Semua (${mentees.length})`}
              </button>
            </div>

            <input
              type="text"
              value={menteeSearch}
              onChange={(e) => setMenteeSearch(e.target.value)}
              placeholder="Filter nama / ID anak didik..."
              className="w-full px-3 py-2 rounded-lg bg-[#121216] border border-white/[0.08] text-xs text-white placeholder-[#71717A] focus:outline-none"
            />

            <div className="max-h-44 overflow-y-auto overscroll-contain space-y-1.5 pr-1">
              {filteredModalMentees.length === 0 ? (
                <p className="text-xs text-[#71717A] py-2 text-center">Tidak ada peserta binaan ditemukan.</p>
              ) : (
                filteredModalMentees.map((m) => {
                  const checked = formState.target_participant_ids.includes(m.user_id);
                  return (
                    <label
                      key={m.user_id}
                      className={`flex items-center justify-between gap-3 px-3 py-2 rounded-xl border cursor-pointer transition-all ${
                        checked
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-white'
                          : 'bg-[#121216] border-white/[0.06] text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTargetMentee(m.user_id)}
                          className="accent-emerald-500 w-4 h-4 rounded"
                        />
                        <span className="text-xs font-medium truncate">{m.full_name}</span>
                      </div>
                      <span className="text-[11px] font-mono text-[#71717A] shrink-0">{m.unique_id}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Participant Submit PU Visit Report */}
      <Modal
        isOpen={Boolean(submitModalItem)}
        onClose={() => setSubmitModalItem(null)}
        title="Laporkan Kunjungan PU"
        subtitle={submitModalItem ? `${submitModalItem.company_name} — ${submitModalItem.subject}` : ''}
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setSubmitModalItem(null)}
              className="px-4 py-2.5 rounded-xl bg-[#202028] border border-white/[0.08] text-sm font-medium text-[#D4D4D8] hover:text-white cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              form="pu-submit-form"
              disabled={submittingReport}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#008F4C] hover:bg-[#059669] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium cursor-pointer"
            >
              {submittingReport && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
              <span>{submittingReport ? 'Mengirim...' : 'Kirim Laporan Kunjungan'}</span>
            </button>
          </>
        }
      >
        <form id="pu-submit-form" onSubmit={handleSubmitReport} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Ringkasan Hasil Kunjungan *
            </label>
            <textarea
              rows={4}
              required
              value={submitNotes}
              onChange={(e) => setSubmitNotes(e.target.value)}
              placeholder="Tuliskan hasil pertemuan dengan pihak perusahaan PU (PIC yang ditemui, respon kepesertaan, tindak lanjut)..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
              Upload Bukti Kunjungan (Foto Dokumentasi / Berita Acara / PDF)
            </label>
            <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#18181D] border border-dashed border-white/[0.18] hover:border-emerald-500/45 cursor-pointer transition-all">
              <div className="flex items-center gap-2.5 min-w-0">
                <Upload className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="text-xs text-[#D4D4D8] truncate">
                  {submitAttachment?.file_name || 'Pilih foto atau dokumen bukti kunjungan...'}
                </span>
              </div>
              <span className="text-[11px] font-medium text-emerald-300 shrink-0">Unggah</span>
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                onChange={handleSubmitFileChange}
                className="hidden"
              />
            </label>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Coordinator Verification Modal */}
      <Modal
        isOpen={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        title="Verifikasi Kunjungan PU"
        subtitle={verifyTarget ? `${verifyTarget.target.full_name} • ${verifyTarget.assignment.company_name}` : ''}
        maxWidth="max-w-lg"
        footer={
          <>
            <button
              type="button"
              disabled={verifying}
              onClick={() => handleVerifyDecision(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:bg-rose-500/25 text-sm font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {verifying ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <X className="w-4 h-4 shrink-0" />}
              <span>{verifying ? 'Memproses...' : 'Minta Revisi'}</span>
            </button>
            <button
              type="button"
              disabled={verifying}
              onClick={() => handleVerifyDecision(true)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#008F4C] hover:bg-[#059669] text-white text-sm font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {verifying ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
              <span>{verifying ? 'Memproses...' : 'Setujui (+1 Kunjungan PU)'}</span>
            </button>
          </>
        }
      >
        {verifyTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[#18181D] border border-white/[0.08] p-3.5 space-y-2">
              <p className="text-xs font-medium text-[#A1A1AA]">Laporan Peserta:</p>
              <p className="text-sm text-white whitespace-pre-line">
                {verifyTarget.target.submission?.notes || 'Tidak ada catatan.'}
              </p>
              {verifyTarget.target.submission?.proof_document_id && (
                <button
                  type="button"
                  disabled={downloadingDocId === verifyTarget.target.submission.proof_document_id}
                  onClick={() =>
                    handleDownloadAttachment(
                      verifyTarget.target.submission.proof_document_id,
                      verifyTarget.target.submission.proof_file_name || 'bukti-pu.jpg'
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs text-emerald-300 hover:underline cursor-pointer pt-1 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {downloadingDocId === verifyTarget.target.submission.proof_document_id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Download className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {downloadingDocId === verifyTarget.target.submission.proof_document_id
                      ? 'Mengunduh Bukti...'
                      : `Unduh Bukti (${verifyTarget.target.submission.proof_file_name || 'Dokumen'})`}
                  </span>
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#A1A1AA] mb-1.5">
                Catatan Koordinator (Wajib jika meminta revisi)
              </label>
              <textarea
                rows={3}
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
                placeholder="Catatan umpan balik untuk peserta..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#18181D] border border-white/[0.08] text-sm text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  );
};

export default PuAssignments;
