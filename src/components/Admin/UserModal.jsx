import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, User, Lock, Briefcase, Shield, Sparkles, Loader2 } from 'lucide-react';
import api from '../../services/api';
import NeoSelect from '../Common/NeoSelect';

const UserModal = ({ user, onClose, onSave, coordinators, loading = false }) => {
  const [formData, setFormData] = useState({
    unique_id: '',
    full_name: '',
    email: '',
    role_id: '1',
    coordinator_id: '',
    penempatan: '',
    status: 'Aktif',
    password: ''
  });

  const [placementOptions, setPlacementOptions] = useState([
    { code: 'kantor', name: 'Kantor', description: 'Penugasan di Kantor Cabang BPJSTK' },
    { code: 'lapangan', name: 'Lapangan', description: 'Penugasan Edukasi & Akuisisi Lapangan BPU' }
  ]);

  useEffect(() => {
    const fetchPlacements = async () => {
      try {
        const res = await api.get('/placements');
        if (res.data?.success && res.data.data?.length > 0) {
          const validOnly = res.data.data.filter(p => ['kantor', 'lapangan'].includes(p.code?.toLowerCase()));
          if (validOnly.length > 0) {
            setPlacementOptions(validOnly);
          }
        }
      } catch (err) {
        console.warn('Using default placement options:', err);
      }
    };
    fetchPlacements();
  }, []);

  useEffect(() => {
    if (user) {
      setFormData({
        unique_id: user.unique_id || '',
        full_name: user.full_name || '',
        email: user.email || '',
        role_id: user.role_id?.toString() || '1',
        coordinator_id: user.coordinator_id?.toString() || '',
        penempatan: user.penempatan || '',
        status: user.status || 'Aktif',
        password: ''
      });
    } else {
      setFormData({
        unique_id: '',
        full_name: '',
        email: '',
        role_id: '1',
        coordinator_id: '',
        penempatan: '',
        status: 'Aktif',
        password: ''
      });
    }
  }, [user]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const [passwordError, setPasswordError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (loading) return;
    setPasswordError('');
    if (formData.password && formData.password.length < 6) {
      setPasswordError('Kata sandi minimal 6 karakter.');
      return;
    }
    const submitData = { ...formData };
    if (user && !submitData.password) {
      delete submitData.password;
    }
    if (!submitData.penempatan) {
      submitData.penempatan = null;
    } else {
      submitData.penempatan = submitData.penempatan.toLowerCase() === 'lapangan' ? 'Lapangan' : 'Kantor';
    }
    onSave(submitData);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const modalContent = (
    <div
      className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-[120] flex items-center justify-center p-3 sm:p-4 overflow-hidden overscroll-contain animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={user ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
      onClick={(e) => { if (e.target === e.currentTarget && !loading) onClose(); }}
    >
      <div className="bg-[#121216] rounded-[22px] sm:rounded-[26px] border border-white/[0.1] shadow-[0_24px_64px_rgba(0,0,0,0.75)] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0 bg-[#121216]">
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-extrabold text-white truncate">
              {user ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
            </h3>
            <p className="text-xs text-[#A1A1AA] mt-0.5 truncate">
              Kelola kredensial dan hak akses akun BPJSTK
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Tutup dialog"
            className="w-9 h-9 rounded-full bg-[#18181D] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center transition-colors cursor-pointer shrink-0 touch-target"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form id="user-modal-form" onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto overscroll-contain flex-1 min-h-0">
          <div>
            <label className="block text-[11px] font-extrabold text-white uppercase tracking-wider mb-1.5">
              ID Pengguna
            </label>
            <input
              type="text"
              name="unique_id"
              value={formData.unique_id}
              onChange={handleChange}
              required
              placeholder="e.g. PES001 / KO001 / ADM001"
              className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-white uppercase tracking-wider mb-1.5">
              Nama Lengkap
            </label>
            <input
              type="text"
              name="full_name"
              value={formData.full_name}
              onChange={handleChange}
              required
              placeholder="Nama lengkap pengguna"
              className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
            />
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-white uppercase tracking-wider mb-1.5">
              Alamat Email (Opsional)
            </label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="nama@bpjsketenagakerjaan.go.id"
              className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
            />
          </div>

          {/* Role Akses Segmented Selector */}
          <div>
            <label className="block text-[11px] font-extrabold text-white uppercase tracking-wider mb-1.5">
              Role Akses Akun
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: '1', label: 'Peserta', badge: 'PES' },
                { id: '2', label: 'Koordinator', badge: 'KO' },
                { id: '3', label: 'Admin', badge: 'ADM' }
              ].map(r => {
                const isActive = formData.role_id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, role_id: r.id }))}
                    className={`min-w-0 py-2.5 px-2 sm:px-3 rounded-2xl border text-[11px] sm:text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#008F4C]/20 border-[#10B981]/60 text-white shadow-[0_0_16px_rgba(16,185,129,0.2)]'
                        : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-white'
                    }`}
                  >
                    <span className="truncate max-w-full">{r.label}</span>
                    <span className={`text-[9px] uppercase font-mono px-2 py-0.5 rounded-full font-bold ${
                      isActive ? 'bg-[#10B981] text-[#09090B]' : 'bg-[#1E1E24] text-[#A1A1AA]'
                    }`}>
                      {r.badge}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Penempatan Segmented Selector */}
          <div>
            <label className="block text-[11px] font-extrabold text-white uppercase tracking-wider mb-1.5">
              Penempatan Kerja
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {placementOptions.map(p => {
                const isSelected = (formData.penempatan || '').toLowerCase() === (p.code || '').toLowerCase();
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => setFormData(prev => ({ ...prev, penempatan: p.code }))}
                    className={`min-w-0 p-3 rounded-2xl border text-left transition-all cursor-pointer multiline whitespace-normal ${
                      isSelected
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/55 text-white'
                        : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-black text-white">{p.name}</div>
                    <div className="text-[11px] text-[#A1A1AA] mt-0.5 font-medium line-clamp-2 leading-snug">{p.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {formData.role_id === '1' && (() => {
            const nameCounts = (coordinators || []).reduce((acc, item) => {
              const key = String(item.full_name || '').trim().toLowerCase();
              acc[key] = (acc[key] || 0) + 1;
              return acc;
            }, {});
            const coordinatorOptions = (coordinators || []).map((c) => {
              const key = String(c.full_name || '').trim().toLowerCase();
              const hasDuplicateName = (nameCounts[key] || 0) > 1;
              const disambiguator = hasDuplicateName
                ? (c.penempatan ? `Penempatan ${c.penempatan}` : c.email || 'Pembimbing Lapangan')
                : (c.penempatan ? `Penempatan ${c.penempatan}` : '');
              return {
                value: String(c.user_id),
                label: c.full_name || 'Koordinator Pembimbing',
                description: disambiguator
              };
            });
            return (
              <NeoSelect
                label="Koordinator Pembimbing"
                name="coordinator_id"
                value={formData.coordinator_id || ''}
                onChange={(e) => setFormData({ ...formData, coordinator_id: e.target.value })}
                placeholder="-- Pilih Koordinator Pembimbing --"
                searchPlaceholder="Cari nama koordinator..."
                emptyText="Belum ada data koordinator aktif"
                options={coordinatorOptions}
              />
            );
          })()}

          <div>
            <label className="block text-[11px] font-extrabold text-white uppercase tracking-wider mb-1.5">
              Status Akun
            </label>
            <div className="grid grid-cols-2 gap-2">
              {['Aktif', 'Nonaktif'].map((st) => {
                const isSelected = (formData.status || 'Aktif') === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, status: st }))}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                      isSelected
                        ? st === 'Aktif'
                          ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#10B981]'
                          : 'bg-[#E85432]/15 border-[#E85432]/50 text-[#FCA5A5]'
                        : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-white uppercase tracking-wider mb-1.5">
              Kata Sandi {user ? '(Opsional)' : ''}
            </label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              placeholder={user ? "Kosongkan jika tidak ingin mengubah sandi" : "Kosongkan untuk sandi default sistem"}
              className="w-full min-h-[42px] px-3.5 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white placeholder-[#63636E] focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
            />
            {passwordError && (
              <p className="text-[11px] font-bold text-[#E85432] mt-1">{passwordError}</p>
            )}
          </div>
        </form>

        {/* Pinned Action Buttons Footer */}
        <div className="shrink-0 px-4 sm:px-6 py-4 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 border-t border-white/[0.08] bg-[#121216]">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition-colors cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="submit"
            form="user-modal-form"
            disabled={loading}
            className="w-full sm:w-auto px-6 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] transition-colors shadow-sm hover:text-[#09090B] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
            <span>{loading ? 'Menyimpan...' : (user ? 'Simpan Perubahan' : 'Buat Akun')}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

export default UserModal;