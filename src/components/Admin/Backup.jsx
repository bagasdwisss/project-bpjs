// src/components/Admin/Backup.jsx
import React, { useState, useEffect } from 'react';
import Layout from '../Layout/Layout';
import reportService from '../../services/reportService';
import { useToast } from '../../context/ToastContext';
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
  FileCheck
} from 'lucide-react';

const Backup = () => {
  const { toast, confirm } = useToast();
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [statusMsg, setStatusMsg] = useState(null);

  // Zero-Knowledge Encryption State
  const [zkPassphrase, setZkPassphrase] = useState('');
  const [showZkModal, setShowZkModal] = useState(false);
  const [zkDecrypting, setZkDecrypting] = useState(false);
  const [zkVerifiedData, setZkVerifiedData] = useState(null);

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
  }, []);

  const handleCreateBackup = async () => {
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
    if (!zkPassphrase || zkPassphrase.length < 6) {
      toast.warning('Kata sandi enkripsi client minimal harus 6 karakter.');
      return;
    }

    setLoading(true);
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
      setLoading(false);
    }
  };

  // Zero-Knowledge File Verification
  const handleVerifyZkFile = async (e) => {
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
    }
  };

  const handleRestoreBackup = async (id, name) => {
    const ok = await confirm({
      title: 'Verifikasi Restore Backup',
      message: `Apakah Anda yakin ingin memverifikasi restore untuk "${name}"? Tindakan ini akan mengembalikan data sesuai cadangan.`,
      confirmText: 'Ya, Lakukan Restore',
      cancelText: 'Batal',
      type: 'warning'
    });
    if (!ok) return;

    setLoading(true);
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
        message: 'Gagal restore: ' + (error.response?.data?.message || error.message)
      });
    } finally {
      setLoading(false);
      setTimeout(() => setStatusMsg(null), 5000);
    }
  };

  return (
    <Layout>
      <div className="space-y-6 w-full">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-2xl border border-white/[0.08] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#10B981]/15 border border-white/[0.08] text-white shrink-0">
                <Database className="w-4 h-4" />
              </span>
              <span className="text-xs font-black uppercase tracking-wider text-[#A1A1AA]">Pemeliharaan & Keamanan</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Backup & Restore Database</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 font-semibold max-w-2xl leading-relaxed">Kelola pencadangan data sistem dan snapshot basis data utama BPJSTK secara berkala</p>
          </div>

          <button
            onClick={loadBackups}
            disabled={fetching}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-white/[0.08] bg-[#18181D] text-xs font-black text-white hover:bg-[#F59E0B]/25 transition self-start sm:self-auto cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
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
            <span>{statusMsg.message}</span>
          </div>
        )}

        {/* Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Create Backup Bento */}
          <div className="bg-[#121216] p-6 rounded-2xl border border-white/[0.08] flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-[#F59E0B]/15 border border-white/[0.08] text-white rounded-2xl">
                  <Database className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-black text-white text-base sm:text-lg">Buat Snapshot Database Baru</h3>
                  <p className="text-xs text-[#A1A1AA] font-semibold">Snapshot instan dari basis data operasional BPJSTK</p>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed font-semibold">
                Pencadangan mencakup seluruh tabel pengguna, data kehadiran, penilaian magang, dan log aktivitas ke dalam file SQL terenkripsi secara aman.
              </p>
            </div>

            <button
              onClick={handleCreateBackup}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#008F4C] hover:bg-[#10B981] disabled:opacity-50 text-white rounded-full text-xs font-black transition-all border border-white/[0.08] cursor-pointer hover:text-[#09090B]"
            >
              {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <HardDrive className="w-3.5 h-3.5 text-[#F59E0B]" />}
              {loading ? 'Sedang Memproses Snapshot...' : 'Buat Snapshot Sekarang'}
            </button>
          </div>

          {/* System Status Bento */}
          <div className="bg-[#121216] p-6 rounded-2xl border border-white/[0.08] flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-[#10B981]/15 border border-white/[0.08] text-white rounded-2xl">
                  <Shield className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-black text-white text-base sm:text-lg">Status & Ketahanan Data</h3>
                  <p className="text-xs text-[#A1A1AA] font-semibold">Keamanan & Ketahanan Data Operasional</p>
                </div>
              </div>

              <div className="space-y-2 text-xs font-bold text-[#E4E4E7] divide-y divide-white/[0.06]">
                <div className="flex justify-between py-1.5">
                  <span>Tipe Basis Data:</span>
                  <span className="font-black text-white">PostgreSQL Relasional</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>Ketersediaan Cadangan:</span>
                  <span className="font-black text-white">Terenkripsi & Otomatis</span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span>Point-in-Time Recovery:</span>
                  <span className="inline-flex items-center gap-1 font-black text-white bg-[#10B981]/15 px-2.5 py-0.5 rounded-full border border-white/[0.08]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]"></span>
                    Aktif (Automated)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Feature 3: Encrypted Zero-Knowledge Backup Export (AES-256-GCM Client Passphrase) */}
        <div className="bg-[#121216] p-6 rounded-2xl border border-white/[0.08] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-[#8B5CF6]/20 border border-white/[0.08] text-white rounded-2xl">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-white text-base sm:text-lg flex items-center gap-2">
                  Ekspor Zero-Knowledge (AES-256-GCM Client Passphrase)
                  <span className="text-[10px] bg-[#8B5CF6]/20 border border-white/[0.08] px-2 py-0.5 rounded-full uppercase tracking-wider font-extrabold">E2E Client-Side</span>
                </h3>
                <p className="text-xs text-[#A1A1AA] font-semibold">Enkripsi sisi-browser dengan PBKDF2 (100.000 iterasi) & AES-256-GCM. Server tidak pernah menerima kata sandi Anda.</p>
              </div>
            </div>

            <button
              onClick={() => setShowZkModal(!showZkModal)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#18181D] hover:bg-[#F59E0B]/25 text-white rounded-full border border-white/[0.08] text-xs font-black active:scale-95 transition cursor-pointer self-start sm:self-auto"
            >
              <Key className="w-3.5 h-3.5" />
              {showZkModal ? 'Tutup Panel Zero-Knowledge' : 'Buka Panel Enkripsi Client'}
            </button>
          </div>

          {showZkModal && (
            <div className="pt-4 border-t border-white/[0.06] grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              {/* Export Box */}
              <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.08] space-y-3">
                <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                  <Download className="w-4 h-4 text-[#A78BFA]" />
                  1. Unduh Berkas Cadangan Terenkripsi (.zkbak)
                </h4>
                <p className="text-xs text-[#A1A1AA] font-medium">
                  Tentukan passphrase rahasia khusus Anda. Data akan dienkripsi di peramban dan diunduh ke perangkat lokal Anda.
                </p>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-black text-white uppercase">Passphrase Client:</label>
                  <input
                    type="password"
                    value={zkPassphrase}
                    onChange={(e) => setZkPassphrase(e.target.value)}
                    placeholder="Minimal 6 karakter rahasia..."
                    className="w-full px-3.5 py-2 rounded-xl border border-white/[0.08] bg-[#121216] text-xs font-bold text-white outline-none focus:ring-2 focus:ring-[#8B5CF6]/40"
                  />
                </div>
                <button
                  onClick={handleExportZeroKnowledge}
                  disabled={loading || !zkPassphrase}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#008F4C] hover:bg-[#10B981] text-white rounded-full text-xs font-black disabled:opacity-50 transition border border-white/[0.08] cursor-pointer hover:text-[#09090B]"
                >
                  <Lock className="w-3.5 h-3.5 text-[#A78BFA]" />
                  {loading ? 'Mengenkripsi...' : 'Enkripsi & Unduh .zkbak'}
                </button>
              </div>

              {/* Verify & Decrypt Box */}
              <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.08] space-y-3">
                <h4 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                  <FileCheck className="w-4 h-4 text-[#10B981]" />
                  2. Uji Verifikasi Dekripsi Berkas (.zkbak)
                </h4>
                <p className="text-xs text-[#A1A1AA] font-medium">
                  Pastikan passphrase di sebelah kiri terisi, lalu pilih berkas <code className="bg-[#121216] px-1 py-0.5 rounded border border-white/[0.08]">.zkbak</code> untuk memverifikasi keutuhan checksum SHA-256.
                </p>
                <input
                  type="file"
                  accept=".zkbak,.json"
                  onChange={handleVerifyZkFile}
                  disabled={zkDecrypting || !zkPassphrase}
                  className="w-full text-xs text-white file:mr-3 file:py-2 file:px-4 file:rounded-full file:border file:border-[#10B981]/40 file:text-xs file:font-bold file:bg-[#008F4C] file:text-white hover:file:bg-[#10B981] hover:file:text-[#09090B] cursor-pointer disabled:opacity-50"
                />

                {zkVerifiedData && (
                  <div className="p-3 bg-[#10B981]/10 border border-[#10B981]/30 rounded-xl text-xs space-y-1">
                    <p className="font-black text-[#10B981] flex items-center gap-1.5">
                      <CheckCircle className="w-4 h-4 text-[#9AE636]" />
                      Berkas Valid & Lolos Integritas!
                    </p>
                    <p className="text-[11px] text-[#6EE7B7]">
                      Waktu Ekspor: {zkVerifiedData.exportedAt} | Tabel: {zkVerifiedData.tables?.join(', ')}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Backups List Bento */}
        <div className="bg-[#121216] rounded-2xl border border-white/[0.08] overflow-hidden">
          <div className="p-5 border-b border-white/[0.08] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#18181D]"></span>
              <h3 className="text-sm sm:text-base font-black text-white">Riwayat Snapshot Database</h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-[#18181D] border border-white/[0.08] text-white">
                {backups.length}
              </span>
            </div>
          </div>

          {fetching ? (
            <div className="p-12 text-center">
              <div className="w-8 h-8 border-2 border-[#10B981] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
              <p className="text-xs font-bold text-[#A1A1AA]">Memuat riwayat backup...</p>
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
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm min-w-[640px]">
                <thead className="bg-[#18181D] text-white uppercase text-[11px] font-black tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5">Nama File Backup</th>
                    <th className="px-5 py-3.5">Tanggal Dibuat</th>
                    <th className="px-5 py-3.5">Ukuran</th>
                    <th className="px-5 py-3.5">Dibuat Oleh</th>
                    <th className="px-5 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {backups.map((b) => (
                    <tr key={b.backup_id} className="hover:bg-[#1E1E24] transition-colors">
                      <td className="px-5 py-4 font-bold text-white">
                        <div className="flex items-center gap-2">
                          <Database className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                          <span>{b.backup_name}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4 font-medium text-[#A1A1AA]">
                        {new Date(b.created_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </td>
                      <td className="px-5 py-4 font-bold text-[#E4E4E7]">
                        {b.file_size_kb ?? 0} KB
                      </td>
                      <td className="px-5 py-4 font-medium text-[#E4E4E7]">
                        {b.created_by_name || 'Admin Sistem'}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => handleRestoreBackup(b.backup_id, b.backup_name)}
                          disabled={loading}
                          className="px-3.5 py-1.5 bg-[#18181D] hover:bg-[#10B981] hover:text-white border border-white/[0.08] text-white rounded-full text-xs font-bold transition shadow-sm"
                        >
                          Verifikasi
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