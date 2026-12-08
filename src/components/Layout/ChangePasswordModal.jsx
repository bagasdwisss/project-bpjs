import React, { useState, useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Eye, EyeOff, Key } from 'lucide-react';
import { AuthContext } from '../../context/AuthContext';
import authService from '../../services/authService';

const ChangePasswordModal = ({ isOpen, onClose }) => {
  useContext(AuthContext);
  const [formData, setFormData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('modal-open');
    const onKey = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = 'unset';
      document.body.classList.remove('modal-open');
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, loading, onClose]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
    if (success) setSuccess('');
  };

  const validateForm = () => {
    if (!formData.currentPassword || !formData.newPassword || !formData.confirmPassword) {
      setError('Semua field harus diisi');
      return false;
    }
    if (formData.newPassword.length < 6) {
      setError('Password baru harus minimal 6 karakter');
      return false;
    }
    if (formData.newPassword !== formData.confirmPassword) {
      setError('Password baru dan konfirmasi password tidak cocok');
      return false;
    }
    if (formData.currentPassword === formData.newPassword) {
      setError('Password baru harus berbeda dengan password saat ini');
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const result = await authService.changePassword({
        current_password: formData.currentPassword,
        new_password: formData.newPassword,
        new_password_confirmation: formData.confirmPassword
      });

      if (result.success) {
        setSuccess('Password berhasil diubah');
        setFormData({ currentPassword: '', newPassword: '', confirmPassword: '' });
        setTimeout(() => onClose(), 1800);
      } else {
        setError(result.message || 'Gagal mengubah password');
      }
    } catch (err) {
      setError(err.message || 'Terjadi kesalahan saat mengubah password');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setError('');
    setSuccess('');
    onClose();
  };

  if (!isOpen) return null;

  const modalNode = (
    <div
      className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center p-3 sm:p-4 z-50 animate-in fade-in duration-200 overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Ganti Kata Sandi"
      onClick={(e) => { if (e.target === e.currentTarget && !loading) handleClose(); }}
    >
      <div className="bg-[#121216] text-white rounded-[20px] border border-white/[0.1] shadow-2xl w-full max-w-md max-h-[88dvh] overflow-y-auto overscroll-contain">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 p-5 border-b border-white/[0.08]">
          <div className="flex items-center space-x-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/15 border border-[#8B5CF6]/35 flex items-center justify-center text-[#A78BFA] shrink-0">
              <Key className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white">Ganti Kata Sandi</h2>
              <p className="text-xs text-[#A1A1AA]">Amankan akun Anda dengan kata sandi baru</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup dialog"
            className="w-9 h-9 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white flex items-center justify-center transition-colors shrink-0 touch-target cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {[
            { label: 'Password Saat Ini', name: 'currentPassword', show: showCurrentPassword, toggle: () => setShowCurrentPassword(!showCurrentPassword), ph: 'Masukkan kata sandi saat ini' },
            { label: 'Password Baru', name: 'newPassword', show: showNewPassword, toggle: () => setShowNewPassword(!showNewPassword), ph: 'Min. 6 karakter' },
            { label: 'Konfirmasi Password Baru', name: 'confirmPassword', show: showConfirmPassword, toggle: () => setShowConfirmPassword(!showConfirmPassword), ph: 'Ulangi kata sandi baru' }
          ].map((f) => (
            <div key={f.name}>
              <label className="block text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider mb-1.5">
                {f.label}
              </label>
              <div className="relative">
                <input
                  type={f.show ? 'text' : 'password'}
                  name={f.name}
                  value={formData[f.name]}
                  onChange={handleChange}
                  className="w-full px-4 py-2.5 pr-10 bg-[#18181D] border border-white/[0.1] rounded-xl text-sm text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 transition-all"
                  placeholder={f.ph}
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={f.toggle}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#63636E] hover:text-white cursor-pointer"
                >
                  {f.show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          ))}

          {error && (
            <div className="p-3 bg-[#E85432]/15 border border-[#E85432]/40 rounded-xl text-xs font-medium text-[#FCA5A5]">
              {error}
            </div>
          )}

          {success && (
            <div className="p-3 bg-[#10B981]/15 border border-[#10B981]/40 rounded-xl text-xs font-medium text-[#6EE7B7]">
              {success}
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 px-4 py-2.5 text-xs font-semibold text-[#A1A1AA] hover:text-white bg-[#1E1E24] border border-white/[0.1] rounded-full transition-colors disabled:opacity-50 cursor-pointer"
              disabled={loading}
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2.5 text-xs font-semibold text-white bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] rounded-full transition-colors disabled:opacity-50 flex items-center justify-center cursor-pointer"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-current border-t-transparent mr-2"></div>
                  Menyimpan...
                </>
              ) : (
                'Ubah Password'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

export default ChangePasswordModal;
