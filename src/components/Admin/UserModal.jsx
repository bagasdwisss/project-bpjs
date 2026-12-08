import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, User, Lock, Briefcase, Shield, Sparkles } from 'lucide-react';
import api from '../../services/api';

const UserModal = ({ user, onClose, onSave, coordinators, loading = false }) => {
  const [formData, setFormData] = useState({
    unique_id: '',
    full_name: '',
    role_id: '1',
    coordinator_id: '',
    penempatan: '',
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
        role_id: user.role_id?.toString() || '1',
        coordinator_id: user.coordinator_id?.toString() || '',
        penempatan: user.penempatan || '',
        password: ''
      });
    } else {
      setFormData({
        unique_id: '',
        full_name: '',
        role_id: '1',
        coordinator_id: '',
        penempatan: '',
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
      className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] z-[100] flex items-center justify-center p-3 sm:p-4 overscroll-contain animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={user ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.1] shadow-[0_24px_64px_rgba(0,0,0,0.75)] max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden overscroll-contain animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between shrink-0 bg-[#121216]">
          <div>
            <h3 className="text-base font-extrabold text-white">
              {user ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
            </h3>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Kelola kredensial dan hak akses akun BPJSTK
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded-full bg-[#18181D] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto overscroll-contain flex-1">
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
              className="w-full px-4 py-3 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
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
              className="w-full px-4 py-3 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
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
                    className={`py-2.5 px-1.5 sm:px-3 rounded-2xl border text-[11px] sm:text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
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
                    className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/55 text-white font-black'
                        : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:bg-[#1E1E24] hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-black truncate">{p.name}</div>
                    <div className="text-[10px] text-[#A1A1AA] mt-0.5 font-medium truncate">{p.description}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {formData.role_id === '1' && (
            <div>
              <label className="block text-[11px] font-extrabold text-white uppercase tracking-wider mb-1.5">
                Koordinator Pembimbing
              </label>
              <select
                value={formData.coordinator_id || ''}
                onChange={(e) => setFormData({...formData, coordinator_id: e.target.value})}
                className="w-full px-4 py-3 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition cursor-pointer"
              >
                <option value="">-- Pilih Koordinator Pembimbing --</option>
                {coordinators.map(c => (
                  <option key={c.user_id} value={c.user_id}>
                    {c.full_name} ({c.unique_id})
                  </option>
                ))}
              </select>
            </div>
          )}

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
              className="w-full px-4 py-3 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs sm:text-sm font-semibold text-white focus:outline-none focus:bg-[#1E1E24] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/30 transition"
            />
            {passwordError && (
              <p className="text-[11px] font-bold text-[#E85432] mt-1">{passwordError}</p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="pt-4 flex items-center justify-end gap-2.5 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-[#008F4C] text-white text-xs font-bold hover:bg-[#10B981] transition-colors shadow-sm hover:text-[#09090B]"
            >
              {user ? 'Simpan Perubahan' : 'Buat Akun'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

export default UserModal;