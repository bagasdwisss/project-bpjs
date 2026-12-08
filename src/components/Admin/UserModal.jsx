import React, { useState, useEffect } from 'react';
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

  return (
    <div
      className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] backdrop-blur-sm z-50 flex items-center justify-center p-4 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={user ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto overscroll-contain animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-5 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-white">
              {user ? 'Edit Pengguna' : 'Tambah Pengguna Baru'}
            </h3>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              Kelola kredensial dan hak akses akun BPJSTK
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#18181D] text-white hover:bg-[#1E1E24] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
                    className={`py-2 px-1.5 sm:px-3 rounded-2xl border border-white/[0.08] text-[11px] sm:text-xs font-bold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#18181D] text-white'
                        : 'bg-[#18181D] text-white hover:bg-[#1E1E24]'
                    }`}
                  >
                    <span className="truncate max-w-full">{r.label}</span>
                    <span className={`text-[9px] uppercase font-mono px-1.5 py-0.2 rounded ${
                      isActive ? 'bg-[#18181D] text-white' : 'bg-[#1E1E24] text-[#A1A1AA]'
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
                    className={`p-2.5 rounded-2xl border border-white/[0.08] text-left transition-all ${
                      isSelected
                        ? 'bg-[#F59E0B]/15 text-white font-black'
                        : 'bg-[#18181D] text-white hover:bg-[#1E1E24]'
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
};

export default UserModal;