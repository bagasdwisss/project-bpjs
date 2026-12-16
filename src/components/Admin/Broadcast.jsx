// src/components/Admin/Broadcast.jsx
import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { 
  Send, 
  Megaphone, 
  CheckCircle, 
  AlertCircle, 
  Users, 
  Clock, 
  Calendar,
  Sparkles, 
  AlertTriangle,
  Trash2,
  Repeat,
  Info,
  Eye,
  Loader2
} from 'lucide-react';
import NeoDatePicker from '../Common/NeoDatePicker';
import NeoSelect from '../Common/NeoSelect';
import { BroadcastHistoryListSkeleton } from '../Common/PageSkeletons';
import { useAutoSaveForm } from '../../hooks/useAutoSaveForm';

const formatLocalDatetime = (date) => {
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const MM = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  return `${yyyy}-${MM}-${dd}T${hh}:${mm}`;
};

const Broadcast = () => {
  const { toast, confirm } = useToast();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState('all');
  const [priority, setPriority] = useState('Biasa');
  const [displayMode, setDisplayMode] = useState('toast');
  
  // Schedule and persistence states
  const now = new Date();
  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const [startType, setStartType] = useState('immediate'); // 'immediate' | 'custom'
  const [endType, setEndType] = useState('7d'); // '7d' | '30d' | 'never' | 'custom'
  const [startAt, setStartAt] = useState(formatLocalDatetime(now));
  const [endAt, setEndAt] = useState(formatLocalDatetime(nextWeek));
  const [showOnLogin, setShowOnLogin] = useState(true);

  const [loading, setLoading] = useState(false);
  const [deletingBroadcastId, setDeletingBroadcastId] = useState(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [history, setHistory] = useState([]);
  const [alertMsg, setAlertMsg] = useState(null);

  // Feature 12: Graceful Browser Crash Recovery (State Auto-Save)
  const { hasSavedDraft, restoreDraft, discardDraft, clearDraft } = useAutoSaveForm(
    'admin_broadcast_form',
    { title, message, target, priority },
    !loading
  );

  const handleRestoreDraft = () => {
    const d = restoreDraft();
    if (d) {
      if (d.title) setTitle(d.title);
      if (d.message) setMessage(d.message);
      if (d.target) setTarget(d.target);
      if (d.priority) setPriority(d.priority);
      toast.info('Draf siaran berhasil dipulihkan dari sesi sebelumnya.');
    }
  };

  const loadHistory = async () => {
    try {
      setLoadingHistory(true);
      const res = await api.get('/notifications/admin/broadcast/history');
      if (res.data?.success) {
        setHistory(res.data.data || []);
      }
    } catch (err) {
      console.error('Error loading broadcast history:', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    if (!message.trim() || !title.trim()) return;

    if (startType === 'custom' && endType === 'custom' && startAt && endAt) {
      if (new Date(endAt) <= new Date(startAt)) {
        toast.error('Batas akhir tayang harus lebih besar dari waktu mulai tayang!');
        return;
      }
    }

    setLoading(true);
    setAlertMsg(null);
    try {
      const payloadStartAt = startType === 'immediate' ? null : (startAt ? new Date(startAt).toISOString() : null);
      
      const payloadEndAt = endType === 'never' 
        ? null 
        : endType === '7d' 
        ? new Date(Date.now() + 7 * 86400000).toISOString()
        : endType === '30d'
        ? new Date(Date.now() + 30 * 86400000).toISOString()
        : (endAt ? new Date(endAt).toISOString() : null);

      const res = await api.post('/notifications/admin/broadcast/send', {
        title,
        message,
        priority,
        target,
        display_mode: displayMode,
        start_at: payloadStartAt,
        end_at: payloadEndAt,
        show_on_login: showOnLogin
      });

      if (res.data?.success) {
        toast.success(res.data.message || 'Broadcast berhasil dikirim ke seluruh penerima!');
        setAlertMsg({ 
          type: 'success', 
          text: res.data.message || 'Broadcast berhasil dikirim ke seluruh penerima sasaran!' 
        });
        setTitle('');
        setMessage('');
        clearDraft();
        loadHistory();

        // Clear cache and trigger immediate popup
        if (api.clearCache) api.clearCache();
        sessionStorage.removeItem('dismissed_broadcasts');
        window.dispatchEvent(new CustomEvent('broadcast-sent', { detail: res.data.data }));
      }
    } catch (err) {
      toast.error('Gagal mengirim broadcast: ' + (err.response?.data?.message || err.message));
      setAlertMsg({ type: 'error', text: 'Gagal mengirim broadcast: ' + (err.response?.data?.message || err.message) });
    } finally {
      setLoading(false);
      setTimeout(() => setAlertMsg(null), 6000);
    }
  };

  const handleDeleteBroadcast = async (broadcastId, e) => {
    e.stopPropagation();
    if (deletingBroadcastId) return;
    const ok = await confirm({
      title: 'Hapus Siaran Pengumuman',
      message: 'Apakah Anda yakin ingin menghapus siaran pengumuman ini? Pop-up tidak akan ditampilkan lagi ke pengguna.',
      confirmText: 'Ya, Hapus Siaran',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;

    try {
      setDeletingBroadcastId(broadcastId);
      const res = await api.delete(`/notifications/admin/broadcast/${broadcastId}`);
      if (res.data?.success) {
        setAlertMsg({ type: 'success', text: 'Pesan siaran pengumuman berhasil dihapus.' });
        setHistory(prev => prev.filter(item => item.broadcast_id !== broadcastId));
      }
    } catch (err) {
      setAlertMsg({ type: 'error', text: 'Gagal menghapus broadcast: ' + (err.response?.data?.message || err.message) });
    } finally {
      setDeletingBroadcastId(null);
      setTimeout(() => setAlertMsg(null), 5000);
    }
  };

  const getPriorityBadge = (p) => {
    if (p === 'Sangat Penting') {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#E85432]/15 text-[#E85432] border border-white/[0.08]">
          Sangat Penting (Tengah 3s)
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#8B5CF6]/15 text-[#A78BFA] border border-white/[0.08]">
        Biasa (Pojok Kanan)
      </span>
    );
  };

  const getStatusBadge = (item) => {
    const nowTime = new Date();
    const start = item.start_at ? new Date(item.start_at) : null;
    const end = item.end_at ? new Date(item.end_at) : null;

    if (end && nowTime > end) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#1E1E24] text-[#A1A1AA]">
          Berakhir
        </span>
      );
    }
    if (start && nowTime < start) {
      return (
        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#8B5CF6]/15 text-[#A78BFA]">
          Terjadwal
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#10B981]/15 text-[#10B981]">
        ● Aktif Tayang
      </span>
    );
  };

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#E85432]/15 text-[#E85432] shrink-0">
                <Megaphone className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">Komunikasi Terpadu</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Broadcast Pengumuman & Pop-up</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed">
              Atur siaran pengumuman instan dengan toast pop-up pojok kanan atau dialog peringatan tengah layar untuk seluruh pengguna BPJSTK.
            </p>
          </div>
        </div>

        {/* Status Alert Message */}
        {alertMsg && (
          <div className={`p-4 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-bold ${
            alertMsg.type === 'success' 
              ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/30' 
              : 'bg-[#E85432]/10 text-[#E85432] border border-[#E85432]/25'
          }`}>
            {alertMsg.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-[#9AE636] shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-[#E85432] shrink-0" />
            )}
            <span className="break-words">{alertMsg.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
          {/* Send Broadcast Form (Left Side - 50%) */}
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col gap-5 min-w-0">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0"></span>
                <h2 className="text-base font-bold text-white truncate">Buat Siaran Pengumuman Baru</h2>
              </div>
              <span className="text-xs font-semibold text-[#63636E] shrink-0">BPJSTK</span>
            </div>

            {/* Feature 12: Browser Crash Recovery Draft Banner */}
            {hasSavedDraft && (
              <div className="bg-[#18181D] border border-white/[0.08] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start sm:items-center gap-2 text-xs font-bold text-white min-w-0">
                  <Sparkles className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5 sm:mt-0" />
                  <span>Draf siaran yang belum terkirim ditemukan dari sesi browser sebelumnya.</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={handleRestoreDraft}
                    className="px-3 py-1.5 bg-[#008F4C] text-white rounded-lg text-xs font-bold hover:bg-[#10B981] transition hover:text-[#09090B] cursor-pointer"
                  >
                    Pulihkan
                  </button>
                  <button
                    type="button"
                    onClick={discardDraft}
                    className="px-3 py-1.5 border border-white/[0.08] text-white rounded-lg text-xs font-bold hover:bg-[#1E1E24] transition cursor-pointer"
                  >
                    Abaikan
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-white mb-1.5">Judul Pengumuman</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Pengingat Batas Akhir Input Akuisisi BPU Bulan Ini"
                  className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-medium text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] transition"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <NeoSelect
                  label="Target Penerima"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  options={[
                    { value: 'all', label: 'Semua Pengguna' },
                    { value: 'participants', label: 'Hanya Peserta Magang' },
                    { value: 'coordinators', label: 'Hanya Koordinator' }
                  ]}
                />

                <NeoSelect
                  label="Tingkat Prioritas Siaran"
                  value={priority}
                  onChange={(e) => {
                    setPriority(e.target.value);
                    setDisplayMode(e.target.value === 'Sangat Penting' ? 'modal' : 'toast');
                  }}
                  options={[
                    { value: 'Biasa', label: 'Biasa (Toast Standar Pojok Kanan)' },
                    { value: 'Sangat Penting', label: 'Sangat Penting (Modal Tengah - Auto Tutup 3s)' }
                  ]}
                />
              </div>

              {/* Schedule Duration (Start At & End At) */}
              <div className="p-4 bg-[#18181D] rounded-2xl border border-white/[0.08] space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span className="text-xs font-bold text-white">Waktu Mulai Tayang</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setStartType('immediate')}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                        startType === 'immediate'
                          ? 'bg-[#008F4C] text-white border-[#10B981]/50'
                          : 'bg-[#121216] text-[#A1A1AA] border-white/[0.08] hover:border-white/[0.18]'
                      }`}
                    >
                      ✓ Langsung Sekarang
                    </button>
                    <button
                      type="button"
                      onClick={() => setStartType('custom')}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                        startType === 'custom'
                          ? 'bg-[#008F4C] text-white border-[#10B981]/50'
                          : 'bg-[#121216] text-[#A1A1AA] border-white/[0.08] hover:border-white/[0.18]'
                      }`}
                    >
                      Pilih Tanggal
                    </button>
                  </div>
                </div>

                {startType === 'custom' && (
                  <div>
                    <NeoDatePicker
                      label="Mulai Ditampilkan Pada"
                      type="datetime-local"
                      required={startType === 'custom'}
                      value={startAt}
                      onChange={(e) => setStartAt(e.target.value)}
                    />
                  </div>
                )}

                {/* End Duration Options */}
                <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">Batas Akhir Penayangan</span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { id: '7d', label: '7 Hari' },
                        { id: '30d', label: '30 Hari' },
                        { id: 'never', label: 'Selamanya' },
                        { id: 'custom', label: 'Kustom' }
                      ].map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setEndType(p.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                            endType === p.id
                              ? 'bg-[#008F4C] text-white border-[#10B981]/50'
                              : 'bg-[#121216] text-[#A1A1AA] border-white/[0.08] hover:border-white/[0.18]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {endType === 'custom' && (
                    <div>
                      <NeoDatePicker
                        label="Berakhir Pada"
                        type="datetime-local"
                        required={endType === 'custom'}
                        value={endAt}
                        onChange={(e) => setEndAt(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                {/* Show on login option toggle */}
                <div className="pt-3 border-t border-white/[0.08] flex items-start gap-3">
                  <input
                    type="checkbox"
                    id="show_on_login"
                    checked={showOnLogin}
                    onChange={(e) => setShowOnLogin(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[#10B981] shrink-0 cursor-pointer"
                  />
                  <label htmlFor="show_on_login" className="text-xs cursor-pointer select-none min-w-0">
                    <span className="font-bold text-white block">
                      Muncul Terus-Menerus Setiap Kali Login
                    </span>
                    <span className="text-[11px] text-[#A1A1AA] font-medium leading-relaxed">
                      Jika dicentang, pop-up akan otomatis tampil kembali setiap pengguna login selama periode siaran masih berlaku.
                    </span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-white mb-1.5">Isi Pesan Broadcast</label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tuliskan instruksi operasional, tenggat waktu penugasan, atau pengumuman secara rinci..."
                  className="w-full px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-medium text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] transition"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full sm:w-auto px-6 py-2.5 bg-[#008F4C] hover:bg-[#10B981] disabled:opacity-50 disabled:cursor-not-allowed text-white hover:text-[#09090B] rounded-full text-xs font-bold transition-all inline-flex items-center justify-center gap-2 active:scale-95 cursor-pointer multiline whitespace-normal text-center"
                >
                  {loading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Send className="w-3.5 h-3.5 text-current shrink-0" />
                  )}
                  <span>{loading ? 'Mengirim Siaran...' : 'Kirim Siaran Sekarang'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!title.trim() && !message.trim()) {
                      toast.warning('Tuliskan judul atau pesan terlebih dahulu untuk melihat preview');
                      return;
                    }
                    window.dispatchEvent(
                      new CustomEvent('preview-broadcast', {
                        detail: {
                          broadcast_id: 'preview-' + Date.now(),
                          title: title || 'Pengumuman Operasional BPJSTK',
                          content: message || 'Ini adalah contoh preview tampilan siaran broadcast sistem BPJSTK.',
                          priority,
                          display_mode: priority === 'Sangat Penting' ? 'center_toast' : 'toast',
                          sent_at: new Date().toISOString()
                        }
                      })
                    );
                  }}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#18181D] hover:bg-[#1E1E24] border border-white/[0.08] text-white rounded-full text-xs font-bold transition-all active:scale-95 inline-flex items-center justify-center gap-2 cursor-pointer multiline whitespace-normal text-center"
                >
                  <Eye className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                  <span>Preview ({priority === 'Sangat Penting' ? 'Modal Tengah 3s' : 'Toast Pojok'})</span>
                </button>
              </div>
            </form>
          </div>

          {/* Broadcast History List (Right Side - 50%) */}
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col gap-4 min-w-0">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6] shrink-0"></span>
                <h3 className="font-bold text-white text-sm sm:text-base truncate">Riwayat Broadcast</h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] shrink-0 tabular-nums">
                {history.length} Siaran
              </span>
            </div>

            <div className="space-y-3 max-h-[640px] overflow-y-auto overscroll-contain pr-1">
              {loadingHistory ? (
                <BroadcastHistoryListSkeleton items={4} />
              ) : history.length === 0 ? (
                <div className="py-16 text-center">
                  <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-2 text-[#63636E]">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-[#A1A1AA]">Belum ada riwayat pengiriman siaran.</p>
                </div>
              ) : (
                history.map((item) => (
                  <div 
                    key={item.broadcast_id} 
                    className="p-4 bg-[#18181D] rounded-2xl space-y-2.5 border border-white/[0.08] hover:bg-[#1E1E24] hover:border-white/[0.15] transition-all relative group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                          {getStatusBadge(item)}
                          {getPriorityBadge(item.priority)}
                        </div>
                        <h4 className="font-bold text-xs sm:text-sm text-white leading-snug line-clamp-1">
                          {item.title}
                        </h4>
                      </div>

                      {/* Working Delete Button */}
                      <button
                        type="button"
                        disabled={deletingBroadcastId === item.broadcast_id}
                        onClick={(e) => handleDeleteBroadcast(item.broadcast_id, e)}
                        className="w-8 h-8 rounded-xl bg-[#121216] hover:bg-[#E85432]/15 text-[#A1A1AA] hover:text-[#E85432] border border-white/[0.08] hover:border-[#E85432]/40 transition inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Hapus Broadcast Ini"
                        aria-label="Hapus Broadcast"
                      >
                        {deletingBroadcastId === item.broadcast_id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E85432]" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    <p className="text-xs text-[#D4D4D8] line-clamp-2 font-medium leading-relaxed break-words">
                      {item.content}
                    </p>

                    <div className="space-y-1 text-[11px] text-[#A1A1AA] font-medium pt-2 border-t border-white/[0.06]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span>Target: <strong className="text-white">{item.target_role === 'all' ? 'Semua Pengguna' : item.target_role === 'participants' ? 'Peserta Magang' : 'Koordinator'}</strong></span>
                        <span className="shrink-0">{item.show_on_login ? 'Muncul Setiap Login' : '1x Tampil'}</span>
                      </div>
                      
                      {(item.start_at || item.end_at) && (
                        <div className="text-[10px] text-[#63636E] truncate">
                          Periode: {item.start_at ? new Date(item.start_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }) : 'Sekarang'} s/d {item.end_at ? new Date(item.end_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Seterusnya'}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

      </div>
    </Layout>
  );
};

export default Broadcast;