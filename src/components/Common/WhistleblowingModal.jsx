// src/components/Common/WhistleblowingModal.jsx - Pusat Konseling & Pengaduan Anonim Terisolasi (Portal)
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Shield, EyeOff, Send, CheckCircle2, Copy, Search, AlertCircle, X, HelpCircle, Loader2 } from 'lucide-react';
import api from '../../services/api';
import NeoSelect from './NeoSelect';

export const WhistleblowingModal = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState('submit'); // 'submit' | 'track'
  
  // Submit state
  const [category, setCategory] = useState('Kendala Bimbingan Lapangan');
  const [location, setLocation] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState(null);
  const [copied, setCopied] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Track state
  const [trackCode, setTrackCode] = useState('');
  const [tracking, setTracking] = useState(false);
  const [trackedReport, setTrackedReport] = useState(null);
  const [trackError, setTrackError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');
    setSubmitting(true);

    try {
      const res = await api.post('/whistleblowing/submit', {
        category,
        location_or_unit: location,
        subject,
        description
      });

      if (res.data?.success) {
        setSubmittedTicket(res.data.data.ticket_code);
        setSubject('');
        setDescription('');
        setLocation('');
      } else {
        setSubmitError(res.data?.message || 'Gagal mengirimkan pengaduan.');
      }
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Terjadi kesalahan koneksi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e) => {
    e.preventDefault();
    if (tracking) return;
    setTrackError('');
    setTrackedReport(null);
    if (!trackCode.trim()) return;

    setTracking(true);
    try {
      const res = await api.get(`/whistleblowing/status/${encodeURIComponent(trackCode.trim())}`, { skipCache: true });
      if (res.data?.success) {
        setTrackedReport(res.data.data);
      } else {
        setTrackError(res.data?.message || 'Kode tiket tidak ditemukan.');
      }
    } catch (err) {
      setTrackError(err.response?.data?.message || 'Kode tiket pengaduan tidak ditemukan.');
    } finally {
      setTracking(false);
    }
  };

  const copyTicket = () => {
    if (submittedTicket) {
      navigator.clipboard.writeText(submittedTicket);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'SELESAI':
        return <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35">SELESAI</span>;
      case 'DITINDAKLANJUTI':
        return <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/35">SEDANG DITINDAKLANJUTI</span>;
      case 'DALAM_PENELAAHAN':
        return <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#8B5CF6]/15 text-[#A78BFA] border border-[#8B5CF6]/35">DALAM PENELAAHAN</span>;
      default:
        return <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#1E1E24] text-[#A1A1AA] border border-white/[0.1]">TERKIRIM</span>;
    }
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-50 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-2.5 sm:p-4 overflow-hidden overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Pusat Konseling dan Pengaduan Anonim"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-[#121216] text-white border border-white/[0.1] rounded-[20px] shadow-2xl max-w-xl w-full max-h-[90dvh] flex flex-col overflow-hidden relative animate-in fade-in zoom-in-95 duration-200">
        {/* Pinned Header */}
        <div className="shrink-0 flex items-start sm:items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5 border-b border-white/[0.08] bg-[#18181D]">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5 text-[#10B981]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-white leading-tight">Pusat Konseling &amp; Pengaduan Rahasia</h2>
              <p className="text-xs text-[#A1A1AA] flex items-center gap-1.5 mt-0.5">
                <EyeOff className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
                <span className="truncate">Identitas Anda 100% anonim dan terlindungi</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog pengaduan"
            className="w-9 h-9 rounded-full border border-white/[0.08] bg-[#121216] hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white flex items-center justify-center transition shrink-0 touch-target cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {/* Tab Controls */}
          <div className="flex flex-wrap border border-white/[0.08] rounded-xl p-1 bg-[#18181D] mb-5 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('submit')}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'submit' ? 'bg-white text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              Kirim Pengaduan Baru
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('track')}
              className={`flex-1 py-2 px-3 text-xs font-semibold rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'track' ? 'bg-white text-[#09090B]' : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              Pantau Status Tiket
            </button>
          </div>

        {/* TAB 1: SUBMIT */}
        {activeTab === 'submit' && (
          <div>
            {submittedTicket ? (
              <div className="bg-[#18181D] border border-[#10B981]/35 rounded-2xl p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 flex items-center justify-center mx-auto text-[#10B981]">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-white">Pengaduan Berhasil Terkirim!</h3>
                  <p className="text-xs text-[#A1A1AA] mt-1">
                    Laporan Anda telah diteruskan langsung ke Tim Kepatuhan BPJSTK secara anonim tanpa mencatat akun Anda.
                  </p>
                </div>

                <div className="bg-[#09090B] border border-white/[0.1] rounded-xl p-3 flex items-center justify-between gap-2 max-w-xs mx-auto">
                  <span className="font-mono font-semibold text-sm text-[#10B981] tracking-wider tabular-nums">{submittedTicket}</span>
                  <button
                    type="button"
                    onClick={copyTicket}
                    className="px-2.5 py-1.5 rounded-lg border border-white/[0.1] bg-[#1E1E24] hover:bg-[#008F4C] text-white text-xs font-medium transition flex items-center gap-1 cursor-pointer"
                  >
                    {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-[#9AE636]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-[#F59E0B]">
                  Simpan kode tiket di atas untuk memeriksa tanggapan dan perkembangan laporan Anda.
                </p>

                <button
                  type="button"
                  onClick={() => setSubmittedTicket(null)}
                  className="px-4 py-2 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white rounded-xl text-xs font-semibold cursor-pointer "
                >
                  Kirim Laporan Lain
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {submitError && (
                  <div className="p-3 bg-[#E85432]/15 border border-[#E85432]/35 rounded-xl text-xs font-medium text-[#FCA5A5] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-[#E85432] shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <NeoSelect
                    label="Kategori Pengaduan"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder=""
                    searchable={false}
                    options={[
                      { value: 'Kendala Bimbingan Lapangan', label: 'Kendala Bimbingan Lapangan' },
                      { value: 'Pelecehan / Etika Kerja', label: 'Pelecehan / Etika Kerja' },
                      { value: 'Ketidakadilan Penilaian', label: 'Ketidakadilan Penilaian' },
                      { value: 'Beban Kerja Tidak Sesuai SOP', label: 'Beban Kerja Tidak Sesuai SOP' },
                      { value: 'Lainnya', label: 'Lainnya / Konseling Pribadi' }
                    ]}
                  />

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA] mb-1.5">Unit / Lokasi Kejadian</label>
                    <input
                      type="text"
                      placeholder="Contoh: Kantor Cabang / Lapangan Pasar X"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full text-xs bg-[#18181D] border border-white/[0.1] text-white placeholder-[#63636E] rounded-xl p-2.5 focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA] mb-1.5">Perihal / Judul Singkat</label>
                  <input
                    type="text"
                    required
                    placeholder="Tuliskan pokok persoalan secara ringkas"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full text-xs bg-[#18181D] border border-white/[0.1] text-white placeholder-[#63636E] rounded-xl p-2.5 focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA] mb-1.5">Penjelasan Detail</label>
                  <textarea
                    rows={4}
                    required
                    placeholder="Ceritakan kejadian atau kendala yang dialami secara objektif..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full text-xs bg-[#18181D] border border-white/[0.1] text-white placeholder-[#63636E] rounded-xl p-2.5 focus:outline-none focus:border-[#10B981]"
                  />
                </div>

                <div className="bg-[#8B5CF6]/10 border border-[#8B5CF6]/30 rounded-xl p-3 text-[11px] text-[#DDD6FE] flex items-start gap-2">
                  <HelpCircle className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" />
                  <span>
                    Jaminan Keamanan: Sistem ini menerapkan <em>Blind Ticketing</em>. Alamat IP, identitas akun, dan nama Anda tidak akan pernah ditampilkan kepada pihak mana pun.
                  </span>
                </div>

                <div className="flex flex-col-reverse sm:flex-row justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-white/[0.1] bg-[#1E1E24] text-xs font-semibold text-[#A1A1AA] hover:text-white cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full sm:w-auto multiline whitespace-normal px-5 py-2.5 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white rounded-xl text-xs font-semibold transition inline-flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {submitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Send className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{submitting ? 'Mengirimkan...' : 'Kirim Pengaduan Rahasia'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* TAB 2: TRACK */}
        {activeTab === 'track' && (
          <div className="space-y-4">
            <form onSubmit={handleTrack} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder="Masukkan Kode Tiket (WB-2026-XXXX)"
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                className="flex-1 min-w-0 text-xs font-mono font-semibold uppercase bg-[#18181D] border border-white/[0.1] text-white placeholder-[#63636E] rounded-xl p-2.5 focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="submit"
                disabled={tracking}
                className="px-4 py-2.5 bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white rounded-xl text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed shrink-0 cursor-pointer"
              >
                {tracking ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Search className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{tracking ? 'Mencari...' : 'Periksa'}</span>
              </button>
            </form>

            {trackError && (
              <div className="p-3 bg-[#E85432]/15 border border-[#E85432]/35 rounded-xl text-xs font-medium text-[#FCA5A5] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#E85432] shrink-0" />
                <span>{trackError}</span>
              </div>
            )}

            {trackedReport && (
              <div className="bg-[#18181D] border border-white/[0.1] rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
                  <span className="font-mono font-semibold text-xs text-[#10B981] tabular-nums">{trackedReport.ticket_code}</span>
                  {getStatusBadge(trackedReport.status)}
                </div>

                <div>
                  <h4 className="text-[11px] font-medium uppercase text-[#63636E]">Kategori: {trackedReport.category}</h4>
                  <p className="text-sm font-semibold text-white mt-0.5">{trackedReport.subject}</p>
                </div>

                <div className="bg-[#09090B] border border-white/[0.08] rounded-xl p-3">
                  <h5 className="text-[11px] font-semibold uppercase text-[#A1A1AA] mb-1">Tanggapan Tim Kepatuhan:</h5>
                  <p className="text-xs text-[#E4E4E7] whitespace-pre-wrap leading-relaxed">
                    {trackedReport.admin_response || 'Laporan Anda telah diterima dan saat ini sedang dalam penelaahan oleh Tim Kepatuhan BPJSTK. Kami akan memberikan tindak lanjut segera.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#63636E] tabular-nums">
                  <span>Dikirim pada: {new Date(trackedReport.created_at).toLocaleString('id-ID')}</span>
                  {trackedReport.responded_at && (
                    <span className="text-[#10B981]">
                      Ditanggapi pada: {new Date(trackedReport.responded_at).toLocaleString('id-ID')}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

export default WhistleblowingModal;
