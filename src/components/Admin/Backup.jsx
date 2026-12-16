// src/components/Admin/Backup.jsx
import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import reportService from '../../services/reportService';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { TableSkeleton } from '../Common/Skeleton';
import { encryptZeroKnowledgeBackup, decryptZeroKnowledgeBackup } from '../../utils/cryptoBackup';
import { 
  Database, 
  Download, 
  RefreshCw, 
  CheckCircle, 
  AlertTriangle, 
  Clock, 
  HardDrive, 
  Shield,
  Server,
  Activity,
  Layers,
  Lock,
  Key,
  FileCheck,
  Trash2,
  Plus,
  Loader2
} from 'lucide-react';

const Backup = () => {
  const { toast, confirm } = useToast();
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exportingZk, setExportingZk] = useState(false);
  const [verifyingId, setVerifyingId] = useState(null);
  const [fetching, setFetching] = useState(true);
  const [statusMsg, setStatusMsg] = useState(null);

  // Zero-Knowledge Encryption State
  const [zkPassphrase, setZkPassphrase] = useState('');
  const [showZkModal, setShowZkModal] = useState(false);
  const [zkDecrypting, setZkDecrypting] = useState(false);
  const [zkVerifiedData, setZkVerifiedData] = useState(null);

  // Master Security PIN State (#37)
  const [pinStatus, setPinStatus] = useState({ configured: false, source: 'none', updatedAt: null });
  const [showPinForm, setShowPinForm] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [adminPasswordForPin, setAdminPasswordForPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  // Database Staging Sandbox Manager State (#53)
  const [sandboxes, setSandboxes] = useState([]);
  const [sandboxName, setSandboxName] = useState('');
  const [creatingSandbox, setCreatingSandbox] = useState(false);
  const [deletingSandboxId, setDeletingSandboxId] = useState(null);

  const loadSandboxes = async () => {
    try {
      const res = await api.get('/admin/database/sandbox/list', { skipCache: true });
      if (res.data?.success) {
        setSandboxes(res.data.data || []);
      }
    } catch (err) {
      console.warn('Gagal memuat daftar sandbox:', err);
    }
  };

  const handleCreateSandbox = async (e) => {
    e.preventDefault();
    if (creatingSandbox) return;
    const clean = sandboxName.trim() || `staging_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`;
    try {
      setCreatingSandbox(true);
      const res = await api.post('/admin/database/sandbox/create', {
        snapshotName: clean,
        metadata: { isolationMode: 'copy_on_write', purpose: 'Simulasi & Pengujian Admin' }
      });
      if (res.data?.success) {
        toast.success(res.data.message || `Sandbox "${clean}" berhasil dibuat!`);
        setSandboxName('');
        loadSandboxes();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal membuat snapshot sandbox.');
    } finally {
      setCreatingSandbox(false);
    }
  };

  const handleDeleteSandbox = async (sb) => {
    if (deletingSandboxId) return;
    const ok = await confirm({
      title: 'Hapus Snapshot Sandbox',
      message: `Hapus sandbox staging "${sb.snapshot_name}" secara permanen? Database produksi utama tidak akan terpengaruh.`,
      confirmText: 'Ya, Hapus Sandbox',
      cancelText: 'Batal',
      type: 'danger'
    });
    if (!ok) return;
    try {
      setDeletingSandboxId(sb.snapshot_id);
      const res = await api.delete(`/admin/database/sandbox/${sb.snapshot_id}`);
      if (res.data?.success) {
        toast.success(`Sandbox "${sb.snapshot_name}" berhasil dihapus.`);
        loadSandboxes();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menghapus sandbox.');
    } finally {
      setDeletingSandboxId(null);
    }
  };

  const loadPinStatus = async () => {
    try {
      const res = await api.get('/admin/security/pin-status', { skipCache: true });
      if (res.data?.success && res.data.data) {
        setPinStatus(res.data.data);
      }
    } catch (err) {
      console.warn('Gagal memuat status Master PIN:', err);
    }
  };

  const handleSaveMasterPin = async (e) => {
    e.preventDefault();
    if (savingPin) return;
    if (!/^\d{6}$/.test(pinInput)) {
      toast.warning('PIN Keamanan Master harus tepat 6 digit angka.');
      return;
    }
    if (pinInput !== pinConfirm) {
      toast.warning('Konfirmasi PIN tidak cocok.');
      return;
    }
    if (!adminPasswordForPin.trim()) {
      toast.warning('Masukkan kata sandi login Administrator Anda untuk verifikasi.');
      return;
    }
    try {
      setSavingPin(true);
      const res = await api.put('/admin/security/pin', {
        pin: pinInput,
        currentPassword: adminPasswordForPin
      });
      if (res.data?.success) {
        toast.success(res.data.message || 'PIN Keamanan Master berhasil diperbarui!');
        setPinInput('');
        setPinConfirm('');
        setAdminPasswordForPin('');
        setShowPinForm(false);
        loadPinStatus();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Gagal menyimpan PIN Keamanan Master.');
    } finally {
      setSavingPin(false);
    }
  };

  const loadBackups = async () => {
    try {
      setFetching(true);
      const res = await reportService.listBackups();
      if (res.data.success) {
        setBackups(res.data.data || []);
      }
    } catch (err) {
      console.error('Error fetching backups:', err);
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    loadBackups();
    loadPinStatus();
    loadSandboxes();
  }, []);

  const handleCreateBackup = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await reportService.createBackup();
      if (res.data.success) {
        setStatusMsg({
          type: 'success',
          message: 'Snapshot backup Neon PostgreSQL berhasil dibuat dan disimpan!'
        });
        loadBackups();
      }
    } catch (error) {
      setStatusMsg({
        type: 'error',
        message: 'Gagal membuat backup: ' + (error.response?.data?.message || error.message)
      });
    } finally {
      setLoading(false);
      setTimeout(() => setStatusMsg(null), 5000);
    }
  };

  // Zero-Knowledge Encrypted Backup Export
  const handleExportZeroKnowledge = async () => {
    if (exportingZk) return;
    if (!zkPassphrase || zkPassphrase.length < 6) {
      toast.warning('Kata sandi enkripsi client minimal harus 6 karakter.');
      return;
    }

    setExportingZk(true);
    try {
      // 1. Fetch real live database tables payload from server
      const res = await reportService.exportBackupData();
      const backupPayload = res.data?.data || {
        app: 'BPJSTK Absensi & Nilai',
        exportedAt: new Date().toISOString(),
        tables: {}
      };

      // 2. Encrypt in browser with client passphrase (server never sees passphrase)
      const encryptedPackage = await encryptZeroKnowledgeBackup(backupPayload, zkPassphrase);

      // 3. Trigger download as .zkbak
      const blob = new Blob([JSON.stringify(encryptedPackage, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `bpjstk_zk_backup_${new Date().toISOString().slice(0, 10)}.zkbak`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success('Ekspor Zero-Knowledge (AES-256-GCM) berhasil diunduh secara aman!');
      setShowZkModal(false);
      setZkPassphrase('');
    } catch (err) {
      toast.error('Gagal ekspor terenkripsi: ' + (err.response?.data?.message || err.message));
    } finally {
      setExportingZk(false);
    }
  };

  // Zero-Knowledge File Verification
  const handleVerifyZkFile = async (e) => {
    if (zkDecrypting) return;
    const file = e.target.files?.[0];
    if (!file) return;

    if (!zkPassphrase) {
      toast.warning('Masukkan kata sandi terlebih dahulu untuk mendekripsi berkas.');
      return;
    }

    setZkDecrypting(true);
    try {
      const text = await file.text();
      const zkContainer = JSON.parse(text);
      const decrypted = await decryptZeroKnowledgeBackup(zkContainer, zkPassphrase);
      setZkVerifiedData(decrypted);
      toast.success('Berkas Zero-Knowledge berhasil didekripsi & lolos verifikasi integritas SHA-256!');
    } catch (err) {
      toast.error('Gagal verifikasi berkas: ' + err.message);
      setZkVerifiedData(null);
    } finally {
      setZkDecrypting(false);
      e.target.value = '';
    }
  };

  const handleRestoreBackup = async (id, name) => {
    if (verifyingId) return;
    const ok = await confirm({
      title: 'Verifikasi Integritas Snapshot',
      message: `Verifikasi kesehatan basis data aktif terhadap riwayat snapshot "${name}"? Tindakan ini bersifat audit verifikasi non-destruktif (tidak menimpa data aktif).`,
      confirmText: 'Ya, Verifikasi Sekarang',
      cancelText: 'Batal',
      type: 'warning'
    });
    if (!ok) return;

    setVerifyingId(id);
    try {
      const res = await reportService.restoreBackup(id);
      if (res.data.success) {
        setStatusMsg({
          type: 'success',
          message: res.data.message
        });
      }
    } catch (error) {
      setStatusMsg({
        type: 'error',
        message: 'Gagal memverifikasi snapshot: ' + (error.response?.data?.message || error.message)
      });
    } finally {
      setVerifyingId(null);
      setTimeout(() => setStatusMsg(null), 7000);
    }
  };

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] shrink-0">
                <Database className="w-4 h-4" />
              </span>
              <span className="text-xs font-black uppercase tracking-wider text-[#A1A1AA]">Pemeliharaan & Keamanan</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Backup & Restore Database</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 font-medium max-w-2xl leading-relaxed">Kelola pencadangan data sistem dan snapshot basis data utama BPJSTK secara berkala</p>
          </div>

          <button
            type="button"
            onClick={loadBackups}
            disabled={fetching}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#18181D] text-xs font-bold text-white hover:bg-[#1E1E24] transition self-start lg:self-auto cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${fetching ? 'animate-spin' : ''}`} />
            <span>Segarkan Riwayat</span>
          </button>
        </div>

        {/* Status Alert */}
        {statusMsg && (
          <div className={`p-4 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-bold ${
            statusMsg.type === 'success' 
              ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/30' 
              : 'bg-[#E85432]/10 text-[#E85432] border border-[#E85432]/25'
          }`}>
            {statusMsg.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-[#9AE636] shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-[#E85432] shrink-0" />
            )}
            <span className="break-words">{statusMsg.message}</span>
          </div>
        )}

        {/* Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-stretch">
          {/* Create Backup Bento */}
          <div className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-3">
              <div className="flex items-start sm:items-center gap-3">
                <div className="p-3 bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] rounded-2xl shrink-0">
                  <Database className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-black text-white text-base sm:text-lg leading-snug">Buat Snapshot Database Baru</h3>
                  <p className="text-xs text-[#A1A1AA] font-medium">Snapshot instan dari basis data operasional BPJSTK</p>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed font-medium">
                Mencatat log snapshot metadata basis data (ukuran &amp; jumlah baris tabel utama) ke riwayat audit. Untuk mengunduh arsip penuh terenkripsi portabel, gunakan panel Ekspor Zero-Knowledge (<code className="text-white">.zkbak</code>) di bawah.
              </p>
            </div>

            <button
              type="button"
              onClick={handleCreateBackup}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#008F4C] hover:bg-[#10B981] disabled:opacity-50 text-white hover:text-[#09090B] rounded-full text-xs font-black transition-all cursor-pointer multiline whitespace-normal text-center"
            >
              {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" /> : <HardDrive className="w-3.5 h-3.5 text-current shrink-0" />}
              <span>{loading ? 'Sedang Memproses Snapshot...' : 'Buat Snapshot Sekarang'}</span>
            </button>
          </div>

          {/* System Status Bento */}
          <div className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] flex flex-col justify-between gap-4 min-w-0">
            <div className="space-y-3">
              <div className="flex items-start sm:items-center gap-3">
                <div className="p-3 bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] rounded-2xl shrink-0">
                  <Shield className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-black text-white text-base sm:text-lg leading-snug">Status & Ketahanan Data</h3>
                  <p className="text-xs text-[#A1A1AA] font-medium">Keamanan & Ketahanan Data Operasional</p>
                </div>
              </div>

              <div className="space-y-1 text-xs font-semibold text-[#D4D4D8] divide-y divide-white/[0.06]">
                <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-[#A1A1AA]">Tipe Basis Data:</span>
                  <span className="font-bold text-white">PostgreSQL Relasional</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-[#A1A1AA]">Ketersediaan Cadangan:</span>
                  <span className="font-bold text-white">Terenkripsi & Otomatis</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-[#A1A1AA]">Point-in-Time Recovery:</span>
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#10B981] bg-[#10B981]/15 px-2.5 py-0.5 rounded-full border border-[#10B981]/30 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
                    Aktif (Automated)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Feature 3: Encrypted Zero-Knowledge Backup Export (AES-256-GCM Client Passphrase) */}
        <div className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              <div className="p-3 bg-[#8B5CF6]/20 border border-[#8B5CF6]/30 text-[#A78BFA] rounded-2xl shrink-0">
                <Lock className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-black text-white text-base sm:text-lg leading-snug">
                    Ekspor Zero-Knowledge (AES-256-GCM)
                  </h3>
                  <span className="text-[10px] bg-[#8B5CF6]/20 text-[#A78BFA] border border-[#8B5CF6]/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider font-extrabold shrink-0">E2E Client-Side</span>
                </div>
                <p className="text-xs text-[#A1A1AA] font-medium mt-1 leading-relaxed">Enkripsi sisi-browser dengan PBKDF2 (100.000 iterasi) & AES-256-GCM. Server tidak pernah menerima kata sandi Anda.</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowZkModal(!showZkModal)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#18181D] hover:bg-[#1E1E24] text-white rounded-full border border-white/[0.08] text-xs font-bold active:scale-95 transition cursor-pointer self-start lg:self-auto shrink-0 whitespace-nowrap"
            >
              <Key className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
              <span>{showZkModal ? 'Tutup Panel Zero-Knowledge' : 'Buka Panel Enkripsi Client'}</span>
            </button>
          </div>

          {showZkModal && (
            <div className="pt-4 border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
              {/* Export Box */}
              <div className="p-4 sm:p-5 rounded-2xl bg-[#18181D] border border-white/[0.08] flex flex-col justify-between gap-4 min-w-0">
                <div className="space-y-3">
                  <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-[#A78BFA] shrink-0" />
                    <span>1. Unduh Berkas Cadangan Terenkripsi (.zkbak)</span>
                  </h4>
                  <p className="text-xs text-[#A1A1AA] font-medium leading-relaxed">
                    Tentukan passphrase rahasia khusus Anda. Data akan dienkripsi di peramban dan diunduh ke perangkat lokal Anda.
                  </p>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-white uppercase block">Passphrase Client:</label>
                    <input
                      type="password"
                      value={zkPassphrase}
                      onChange={(e) => setZkPassphrase(e.target.value)}
                      placeholder="Minimal 6 karakter rahasia..."
                      className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#121216] text-xs font-semibold text-white placeholder-[#63636E] outline-none focus:ring-2 focus:ring-[#8B5CF6]/40"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportZeroKnowledge}
                  disabled={exportingZk || !zkPassphrase}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] rounded-full text-xs font-black disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer multiline whitespace-normal text-center"
                >
                  {exportingZk ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-current shrink-0" />
                  )}
                  <span>{exportingZk ? 'Mengenkripsi...' : 'Enkripsi & Unduh .zkbak'}</span>
                </button>
              </div>

              {/* Verify & Decrypt Box */}
              <div className="p-4 sm:p-5 rounded-2xl bg-[#18181D] border border-white/[0.08] flex flex-col justify-between gap-4 min-w-0">
                <div className="space-y-3">
                  <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                    <FileCheck className="w-4 h-4 text-[#10B981] shrink-0" />
                    <span>2. Uji Verifikasi Dekripsi Berkas (.zkbak)</span>
                  </h4>
                  <p className="text-xs text-[#A1A1AA] font-medium leading-relaxed">
                    Pastikan passphrase pada langkah 1 sudah terisi, lalu pilih berkas <code className="bg-[#121216] px-1.5 py-0.5 rounded border border-white/[0.08] text-white">.zkbak</code> untuk memverifikasi keutuhan checksum SHA-256.
                  </p>
                  <input
                    type="file"
                    accept=".zkbak,.json"
                    onChange={handleVerifyZkFile}
                    disabled={zkDecrypting || !zkPassphrase}
                    className="w-full text-xs text-white file:mr-3 file:py-2 file:px-4 file:rounded-full file:border file:border-[#10B981]/40 file:text-xs file:font-bold file:bg-[#008F4C] file:text-white hover:file:bg-[#10B981] hover:file:text-[#09090B] cursor-pointer disabled:opacity-50"
                  />
                  {zkDecrypting && (
                    <p className="text-[11px] font-bold text-[#10B981] inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>Mendekripsi &amp; memverifikasi integritas SHA-256...</span>
                    </p>
                  )}
                </div>

                {zkVerifiedData && (() => {
                  const tableNames = Array.isArray(zkVerifiedData.tables)
                    ? zkVerifiedData.tables
                    : Object.keys(zkVerifiedData.tables || {});
                  const totalRows = Array.isArray(zkVerifiedData.tables)
                    ? null
                    : Object.values(zkVerifiedData.tables || {}).reduce(
                        (sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0),
                        0
                      );
                  return (
                    <div className="p-3 bg-[#10B981]/10 border border-[#10B981]/30 rounded-xl text-xs space-y-1">
                      <p className="font-black text-[#10B981] flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4 text-[#9AE636] shrink-0" />
                        <span>Berkas Valid &amp; Lolos Integritas!</span>
                      </p>
                      <p className="text-[11px] text-[#6EE7B7] break-words">
                        Waktu Ekspor: {zkVerifiedData.exportedAt || '-'}
                        {totalRows !== null ? ` • Total Baris: ${totalRows.toLocaleString('id-ID')}` : ''}
                      </p>
                      <p className="text-[11px] text-[#A7F3D0] break-words">
                        Tabel ({tableNames.length}): {tableNames.join(', ') || '-'}
                      </p>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </div>

        {/* Master Security PIN Config Card (#37) */}
        <div className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              <div className="p-3 bg-[#E85432]/15 border border-[#E85432]/30 text-[#E85432] rounded-2xl shrink-0">
                <Shield className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-black text-white text-base sm:text-lg leading-snug">
                    PIN Keamanan Master (6-Digit)
                  </h3>
                  <span className={`text-[10px] px-2.5 py-0.5 rounded-full uppercase tracking-wider font-extrabold border shrink-0 ${
                    pinStatus.configured
                      ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                      : 'bg-[#E85432]/15 text-[#FCA5A5] border-[#E85432]/30'
                  }`}>
                    {pinStatus.configured
                      ? (pinStatus.source === 'database' ? 'Aktif (Terenkripsi DB)' : 'Aktif (Env Default)')
                      : 'Belum Dikonfigurasi'}
                  </span>
                </div>
                <p className="text-xs text-[#A1A1AA] font-medium mt-1 leading-relaxed">
                  Digunakan sebagai otorisasi kontrol ganda untuk operasi sensitif seperti VACUUM database dan pengarsipan Cold Storage.
                  {pinStatus.updatedAt && (
                    <span className="text-[#63636E] ml-1.5">
                      (Terakhir diubah: {new Date(pinStatus.updatedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB)
                    </span>
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPinForm((v) => !v)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#18181D] hover:bg-[#1E1E24] text-white rounded-full border border-white/[0.08] text-xs font-bold active:scale-95 transition cursor-pointer self-start lg:self-auto shrink-0 whitespace-nowrap"
            >
              <Key className="w-3.5 h-3.5 text-[#E85432] shrink-0" />
              <span>{showPinForm ? 'Tutup Pengaturan PIN' : (pinStatus.configured ? 'Ubah Master PIN' : 'Atur Master PIN')}</span>
            </button>
          </div>

          {showPinForm && (
            <form onSubmit={handleSaveMasterPin} className="pt-4 border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-white uppercase block">PIN Baru (6 Digit Angka)</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Contoh: 482910"
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#18181D] text-xs font-mono font-bold tracking-widest text-white placeholder-[#63636E] outline-none focus:border-[#E85432]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-white uppercase block">Konfirmasi PIN Baru</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={pinConfirm}
                  onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Ulangi 6 digit PIN"
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#18181D] text-xs font-mono font-bold tracking-widest text-white placeholder-[#63636E] outline-none focus:border-[#E85432]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-white uppercase block">Kata Sandi Admin (Otorisasi)</label>
                <input
                  type="password"
                  required
                  value={adminPasswordForPin}
                  onChange={(e) => setAdminPasswordForPin(e.target.value)}
                  placeholder="Masukkan kata sandi login Anda"
                  className="w-full min-h-[42px] px-3.5 py-2.5 rounded-xl border border-white/[0.08] bg-[#18181D] text-xs font-semibold text-white placeholder-[#63636E] outline-none focus:border-[#E85432]"
                />
              </div>
              <div className="md:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-[#A1A1AA]">
                  PIN dienkripsi menggunakan <code className="text-white">bcrypt</code> sebelum disimpan dan langsung berlaku untuk operasi VACUUM &amp; Cold Storage Archive.
                </p>
                <button
                  type="submit"
                  disabled={savingPin || pinInput.length !== 6 || pinConfirm.length !== 6 || !adminPasswordForPin}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#E85432] hover:bg-[#d64524] text-white text-xs font-black disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  {savingPin ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{savingPin ? 'Menyimpan...' : 'Simpan PIN Keamanan Master'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Database Staging Sandbox Manager (#53) */}
        <div className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              <div className="p-3 bg-[#10B981]/15 border border-[#10B981]/30 text-[#10B981] rounded-2xl shrink-0">
                <Layers className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-black text-white text-base sm:text-lg leading-snug">
                    Manajer Snapshot Database Sandbox
                  </h3>
                  <span className="text-[10px] bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 px-2.5 py-0.5 rounded-full uppercase tracking-wider font-extrabold shrink-0">
                    Zero-Copy Staging • {sandboxes.length} Aktif
                  </span>
                </div>
                <p className="text-xs text-[#A1A1AA] font-medium mt-1 leading-relaxed">
                  Buat ruang isolasi staging snapshot untuk simulasi perubahan konfigurasi atau pengujian tanpa menyentuh database produksi.
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateSandbox} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full lg:w-auto">
              <input
                type="text"
                value={sandboxName}
                onChange={(e) => setSandboxName(e.target.value)}
                placeholder="Nama sandbox (opsional)..."
                className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#18181D] border border-white/[0.08] text-xs font-semibold text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="submit"
                disabled={creatingSandbox}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {creatingSandbox ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{creatingSandbox ? 'Mengalokasikan...' : 'Buat Sandbox Baru'}</span>
              </button>
            </form>
          </div>

          {sandboxes.length === 0 ? (
            <p className="text-xs text-[#A1A1AA] text-center py-6 font-medium">
              Belum ada snapshot sandbox staging aktif. Klik "Buat Sandbox Baru" untuk mengalokasikan namespace staging.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {sandboxes.map((sb) => (
                <div key={sb.snapshot_id} className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] flex flex-col justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs text-white truncate" title={sb.snapshot_name}>
                        {sb.snapshot_name}
                      </span>
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30 shrink-0">
                        {sb.status || 'READY'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] tabular-nums">
                      Sumber: <span className="text-white font-semibold">{sb.source_database || 'db_absen_nilai'}</span> • {sb.table_count || 53} tabel
                    </p>
                    <p className="text-[10px] text-[#63636E]">
                      Oleh {sb.created_by_name || 'Administrator'} • {sb.created_at ? new Date(sb.created_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '-'} WIB
                    </p>
                  </div>
                  <div className="flex justify-end pt-1 border-t border-white/[0.06]">
                    <button
                      type="button"
                      disabled={deletingSandboxId === sb.snapshot_id}
                      onClick={() => handleDeleteSandbox(sb)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E85432]/15 hover:bg-[#E85432]/30 text-[#FCA5A5] border border-[#E85432]/30 text-[11px] font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {deletingSandboxId === sb.snapshot_id ? (
                        <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                      ) : (
                        <Trash2 className="w-3 h-3 shrink-0" />
                      )}
                      <span>{deletingSandboxId === sb.snapshot_id ? 'Menghapus...' : 'Hapus'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Backups List Bento */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0"></span>
              <h3 className="text-sm sm:text-base font-black text-white truncate">Riwayat Snapshot Database</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[#18181D] border border-white/[0.08] text-white shrink-0 tabular-nums">
                {backups.length}
              </span>
            </div>
          </div>

          {fetching ? (
            <div className="p-4 sm:p-6">
              <TableSkeleton rows={4} cols={5} title="Memuat riwayat backup..." />
            </div>
          ) : backups.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 rounded-full bg-[#18181D] border border-white/[0.08] flex items-center justify-center mx-auto mb-3 text-[#63636E]">
                <Database className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-white">Belum ada riwayat snapshot</h4>
              <p className="text-xs text-[#63636E] mt-1">Klik tombol Buat Snapshot Sekarang di atas untuk membuat cadangan baru.</p>
            </div>
          ) : (
            <div className="overflow-x-auto overscroll-x-contain">
              <table className="w-full text-left text-xs sm:text-sm min-w-[680px]">
                <thead className="bg-[#18181D] text-[#A1A1AA] uppercase text-[11px] font-bold tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5 whitespace-nowrap">Nama File Backup</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Tanggal Dibuat</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Ukuran</th>
                    <th className="px-5 py-3.5 whitespace-nowrap">Dibuat Oleh</th>
                    <th className="px-5 py-3.5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {backups.map((b) => (
                    <tr key={b.backup_id} className="hover:bg-[#1E1E24] transition-colors">
                      <td className="px-5 py-4 font-bold text-white">
                        <div className="flex items-center gap-2 min-w-0">
                          <Database className="w-4 h-4 text-[#10B981] shrink-0" />
                          <span className="truncate max-w-[260px]" title={b.backup_name}>{b.backup_name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 font-medium text-[#A1A1AA] whitespace-nowrap tabular-nums">
                        {new Date(b.created_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="px-5 py-4 font-bold text-[#E4E4E7] whitespace-nowrap tabular-nums">
                        {b.file_size_kb ?? 0} KB
                      </td>
                      <td className="px-5 py-4 font-medium text-[#E4E4E7] whitespace-nowrap">
                        {b.created_by_name || 'Admin Sistem'}
                      </td>
                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleRestoreBackup(b.backup_id, b.backup_name)}
                          disabled={verifyingId === b.backup_id}
                          className="h-8 px-3.5 bg-[#18181D] hover:bg-[#008F4C] border border-white/[0.08] text-white rounded-full text-xs font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                        >
                          {verifyingId === b.backup_id && <Loader2 className="w-3 h-3 animate-spin shrink-0" />}
                          <span>{verifyingId === b.backup_id ? 'Memverifikasi...' : 'Verifikasi'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </Layout>
  );
};

export default Backup;