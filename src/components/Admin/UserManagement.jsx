import React, { useState, useRef, useEffect, lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import Layout from '../Layout/Layout';
import userService from '../../services/userService';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';

const UserModal = lazy(() => import('./UserModal'));
import { TableSkeleton } from '../Common/Skeleton';
import { 
  Users, UserPlus, Upload, Search, Filter, 
  Edit3, Trash2, CheckCircle2, AlertCircle, X, Shield, Sparkles, KeyRound
} from 'lucide-react';
import { filterWithTypoTolerance } from '../../utils/fuzzySearch';

// Confirm Delete Modal
const ConfirmDeleteModal = ({ isOpen, onClose, onConfirm, userName }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalNode = (
    <div
      className="fixed inset-0 bg-[#09090B]/78 backdrop-blur-[8px] flex items-center justify-center z-[120] p-3 sm:p-4 overflow-hidden overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label="Konfirmasi Hapus Pengguna"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-[#121216] rounded-[22px] border border-white/[0.08] shadow-2xl max-w-sm w-full max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 text-center space-y-3">
          <div className="w-12 h-12 bg-[#E85432]/15 border border-[#E85432]/30 text-[#E85432] rounded-full flex items-center justify-center mx-auto">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Hapus Pengguna</h3>
            <p className="text-xs text-[#A1A1AA] mt-1 leading-relaxed break-words">
              Yakin ingin menghapus akun <span className="font-bold text-white">{userName}</span>? Tindakan ini tidak dapat dibatalkan.
            </p>
          </div>
        </div>
        <div className="shrink-0 px-5 py-4 border-t border-white/[0.08] bg-[#121216] flex flex-col-reverse sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-bold text-white hover:bg-[#1E1E24] transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 py-2.5 px-4 rounded-full bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-colors shadow-sm cursor-pointer"
          >
            Hapus Akun
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
};

const UserManagement = () => {
  const location = useLocation();
  const [users, setUsers] = useState([]);
  const [coordinators, setCoordinators] = useState([]);
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [searchTerm, setSearchTerm] = useState(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q') || '';
  });
  const [loading, setLoading] = useState(true);
  const [savingUser, setSavingUser] = useState(false);
  const [resettingMfaId, setResettingMfaId] = useState(null);
  const { showToast, confirm } = useToast();
  const [deleteModal, setDeleteModal] = useState({ isOpen: false, user: null });
  const fileInputRef = useRef(null);

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('q');
    if (q !== null) {
      setSearchTerm(q);
    }
  }, [location.search]);

  useEffect(() => {
    loadUsers();
  }, []);



  const loadUsers = async () => {
    try {
      setLoading(true);
      const response = await userService.getUsers();
      const rawData = response.data;
      const userList = Array.isArray(rawData) 
        ? rawData 
        : (Array.isArray(rawData?.data) ? rawData.data : []);
      
      setUsers(userList);
      const coordinatorUsers = userList.filter(u => u.role_id === 2);
      setCoordinators(coordinatorUsers);
    } catch (error) {
      console.error('Error loading users:', error);
      showToast('Gagal memuat data pengguna', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAddUser = () => {
    setSelectedUser(null);
    setShowModal(true);
  };

  const handleEditUser = (user) => {
    setSelectedUser(user);
    setShowModal(true);
  };

  const handleSaveUser = async (userData) => {
    try {
      setSavingUser(true);
      const processedData = {
        ...userData,
        coordinator_id: userData.coordinator_id ? parseInt(userData.coordinator_id) : null,
        role_id: parseInt(userData.role_id)
      };

      if (selectedUser) {
        await userService.updateUser(selectedUser.user_id, processedData);
        showToast('Data pengguna berhasil diperbarui!', 'success');
      } else {
        await userService.createUser(processedData);
        showToast('Pengguna baru berhasil ditambahkan!', 'success');
      }
      
      setShowModal(false);
      await loadUsers();
    } catch (error) {
      console.error('Error saving user:', error);
      showToast(`Gagal menyimpan: ${error.response?.data?.message || error.message}`, 'error');
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteClick = (user) => {
    setDeleteModal({ isOpen: true, user });
  };

  const handleDeleteConfirm = async () => {
    if (!deleteModal.user) return;
    try {
      await userService.deleteUser(deleteModal.user.user_id);
      await loadUsers();
      showToast('Pengguna berhasil dihapus!', 'success');
    } catch (error) {
      console.error('Error deleting user:', error);
      showToast('Gagal menghapus pengguna', 'error');
    } finally {
      setDeleteModal({ isOpen: false, user: null });
    }
  };

  const handleResetMfa = async (targetUser) => {
    const ok = await confirm({
      title: 'Reset TOTP MFA Pengguna',
      message: `Reset autentikasi dua faktor (TOTP MFA) untuk ${targetUser.full_name} (${targetUser.unique_id})? Semua sesi aktif akun ini akan dicabut dan pengguna wajib menautkan ulang aplikasi Authenticator saat login berikutnya.`,
      confirmText: 'Ya, Reset MFA',
      cancelText: 'Batal',
      type: 'warning'
    });
    if (!ok) return;

    try {
      setResettingMfaId(targetUser.user_id);
      const res = await api.post(`/auth/mfa/reset/${targetUser.user_id}`);
      if (res.data?.success) {
        showToast(res.data.message || 'MFA berhasil direset!', 'success');
        await loadUsers();
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Gagal mereset MFA pengguna.', 'error');
    } finally {
      setResettingMfaId(null);
    }
  };

  const handleImportClick = () => fileInputRef.current.click();

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const result = await userService.importUsers(file);
      showToast(result.data.message || 'Data pengguna berhasil diimpor!', 'success');
      await loadUsers();
    } catch (error) {
      console.error('Error importing users:', error);
      showToast(error.response?.data?.message || error.message || 'Gagal mengimpor pengguna', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const getRoleBadge = (roleId) => {
    if (roleId === 1) return <span className="text-[10px] font-bold bg-[#F59E0B]/15 text-white px-2.5 py-0.5 rounded-full">Peserta</span>;
    if (roleId === 2) return <span className="text-[10px] font-bold bg-[#E85432]/15 text-white px-2.5 py-0.5 rounded-full">Koordinator</span>;
    if (roleId === 3) return <span className="text-[10px] font-bold bg-[#18181D] text-white px-2.5 py-0.5 rounded-full">Administrator</span>;
    return <span className="text-[10px] font-bold bg-[#1E1E24] text-white px-2.5 py-0.5 rounded-full">User</span>;
  };

  const getCoordinatorName = (coordId) => {
    if (!coordId) return '-';
    const c = coordinators.find(coord => coord.user_id === coordId);
    return c ? c.full_name : '-';
  };

  const roleFiltered = (Array.isArray(users) ? users : []).filter(u => {
    const matchesRole = roleFilter === 'all' || u?.role_id?.toString() === roleFilter;
    const normalizedStatus = u?.status || 'Aktif';
    const matchesStatus = statusFilter === 'all' || normalizedStatus.toLowerCase() === statusFilter.toLowerCase();
    return matchesRole && matchesStatus;
  });

  const filteredUsers = searchTerm.trim()
    ? filterWithTypoTolerance(roleFiltered, searchTerm, ['full_name', 'unique_id', 'email'], 0.45)
    : roleFiltered;

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Kelola Pengguna Sistem
            </h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 max-w-2xl leading-relaxed tabular-nums">
              Total {users.length} pengguna terdaftar ({coordinators.length} koordinator pembimbing aktif).
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap shrink-0">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileImport}
              className="hidden"
              accept=".xlsx, .xls, .csv"
            />
            <button
              type="button"
              onClick={handleImportClick}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#121216] border border-white/[0.08] rounded-full text-xs font-bold text-white hover:bg-[#1E1E24] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Import Excel</span>
            </button>
            <button
              type="button"
              onClick={handleAddUser}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#008F4C] text-white rounded-full text-xs font-bold hover:bg-[#10B981] shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer hover:text-[#09090B]"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Tambah Pengguna Baru</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Pill Group */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-[#121216] p-4 rounded-[20px] border border-white/[0.08]">
          <div className="relative w-full md:max-w-sm">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#63636E] pointer-events-none" />
            <input
              type="text"
              placeholder="Cari nama, ID pengguna..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-h-[42px] pl-10 pr-4 py-2.5 bg-[#18181D] border border-white/[0.08] rounded-full text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]/50"
            />
          </div>

          <div className="flex items-center gap-1.5 w-full md:w-auto overflow-x-auto no-scrollbar pb-0.5 md:pb-0">
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                roleFilter === 'all'
                  ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                  : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
              }`}
            >
              Semua ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setRoleFilter('1')}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === '1'
                  ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                  : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
              }`}
            >
              Peserta
            </button>
            <button
              type="button"
              onClick={() => setRoleFilter('2')}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === '2'
                  ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                  : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
              }`}
            >
              Koordinator
            </button>
            <button
              type="button"
              onClick={() => setRoleFilter('3')}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                roleFilter === '3'
                  ? 'bg-[#008F4C] border-[#10B981]/50 text-white'
                  : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
              }`}
            >
              Admin
            </button>
            <span className="w-px h-5 bg-white/[0.1] mx-1 shrink-0" aria-hidden="true" />
            {['all', 'Aktif', 'Nonaktif'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-2 rounded-full text-xs font-bold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? st === 'Nonaktif'
                      ? 'bg-[#E85432]/20 border-[#E85432]/50 text-[#FCA5A5]'
                      : 'bg-[#10B981]/20 border-[#10B981]/50 text-[#10B981]'
                    : 'bg-[#18181D] border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24]'
                }`}
              >
                {st === 'all' ? 'Semua Status' : st}
              </button>
            ))}
          </div>
        </div>

        {/* Users Table Card */}
        {loading ? (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6">
            <TableSkeleton rows={7} cols={7} />
          </div>
        ) : (
          <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
          <div className="overflow-x-auto overscroll-x-contain focus:outline-none focus:ring-2 focus:ring-[#10B981]/40" tabIndex={0} role="region" aria-label="Daftar Pengguna Sistem">
            <table className="w-full text-left text-xs min-w-[780px] divide-y divide-white/[0.08]">
              <thead className="bg-[#18181D] text-[#A1A1AA]">
                <tr>
                  <th className="px-5 py-3.5 text-left text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">ID</th>
                  <th className="px-5 py-3.5 text-left text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">Nama Lengkap</th>
                  <th className="px-5 py-3.5 text-left text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">Role</th>
                  <th className="px-5 py-3.5 text-left text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">Penempatan</th>
                  <th className="px-5 py-3.5 text-left text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">Koordinator</th>
                  <th className="px-5 py-3.5 text-left text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">Status</th>
                  <th className="px-5 py-3.5 text-right text-[10px] font-bold uppercase tracking-wider whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-6 py-12 text-center text-xs text-[#A1A1AA]">
                      Tidak ada pengguna yang cocok dengan kriteria pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.user_id} className="hover:bg-[#1E1E24] transition-colors">
                      <td className="px-5 py-4 whitespace-nowrap text-xs font-bold text-white">
                        <span className="bg-[#18181D] border border-white/[0.08] px-2.5 py-1 rounded-full font-mono text-[11px]">
                          {u.unique_id}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="text-xs font-bold text-white max-w-[200px] truncate" title={u.full_name}>{u.full_name}</div>
                        <div className="text-[11px] text-[#A1A1AA] max-w-[200px] truncate" title={u.email || '-'}>{u.email || '-'}</div>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        {getRoleBadge(u.role_id)}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full capitalize border ${
                          u.penempatan?.toLowerCase() === 'kantor' ? 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30' :
                          u.penempatan?.toLowerCase() === 'lapangan' ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30' :
                          'bg-[#18181D] text-[#A1A1AA] border-white/[0.08]'
                        }`}>
                          {u.penempatan || 'Kantor'}
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-xs text-[#A1A1AA] font-medium">
                        {getCoordinatorName(u.coordinator_id)}
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                            u.status === 'Aktif' || !u.status
                              ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                              : 'bg-[#E85432]/15 text-[#E85432] border-[#E85432]/30'
                          }`}>
                            {u.status || 'Aktif'}
                          </span>
                          {(u.role_id === 2 || u.role_id === 3) && (
                            <span
                              title={u.totp_enabled ? 'TOTP MFA Aktif' : 'TOTP MFA Belum Ditautkan'}
                              className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${
                                u.totp_enabled
                                  ? 'bg-[#8B5CF6]/15 text-[#A78BFA] border-[#8B5CF6]/30'
                                  : 'bg-[#18181D] text-[#63636E] border-white/[0.08]'
                              }`}
                            >
                              {u.totp_enabled ? 'MFA' : 'No MFA'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-right text-xs">
                        <div className="flex items-center justify-end gap-1.5">
                          {(u.role_id === 2 || u.role_id === 3) && u.totp_enabled && (
                            <button
                              type="button"
                              disabled={resettingMfaId === u.user_id}
                              onClick={() => handleResetMfa(u)}
                              className="w-8 h-8 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#F59E0B]/20 text-[#F59E0B] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                              title="Reset TOTP MFA"
                              aria-label={`Reset MFA ${u.full_name}`}
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleEditUser(u)}
                            className="w-8 h-8 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#1E1E24] text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                            title="Edit Pengguna"
                            aria-label={`Edit ${u.full_name}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(u)}
                            className="w-8 h-8 rounded-full bg-[#18181D] border border-white/[0.08] hover:bg-[#E85432]/20 text-[#E85432] inline-flex items-center justify-center transition-colors cursor-pointer"
                            title="Hapus Pengguna"
                            aria-label={`Hapus ${u.full_name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        )}

        {/* Modal User & Delete */}
        {showModal && (
          <Suspense fallback={null}>
            <UserModal 
              user={selectedUser} 
              onClose={() => setShowModal(false)}
              onSave={handleSaveUser}
              coordinators={coordinators}
              loading={savingUser}
            />
          </Suspense>
        )}

        <ConfirmDeleteModal
          isOpen={deleteModal.isOpen}
          onClose={() => setDeleteModal({ isOpen: false, user: null })}
          onConfirm={handleDeleteConfirm}
          userName={deleteModal.user?.full_name || ''}
        />
      </div>
    </Layout>
  );
};

export default UserManagement;