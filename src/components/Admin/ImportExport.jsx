import React, { useState } from 'react';
import Layout from '../Layout/Layout';
import api from '../../services/api';
import { useToast } from '../../context/ToastContext';
import NeoSelect from '../Common/NeoSelect';
import { 
  Upload, 
  Download, 
  FileSpreadsheet, 
  CheckCircle, 
  AlertCircle, 
  FileText,
  Database,
  ShieldCheck,
  Sparkles,
  Loader2
} from 'lucide-react';

const ImportExport = () => {
  const { toast } = useToast();
  const [importFile, setImportFile] = useState(null);
  const [exportType, setExportType] = useState('all');
  const [loading, setLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  const handleImport = async (e) => {
    e.preventDefault();
    if (!importFile || loading) return;

    setLoading(true);
    setStatusMsg(null);

    const reader = new FileReader();
    reader.onerror = () => {
      setStatusMsg({ type: 'error', message: 'Gagal membaca berkas dari perangkat.' });
      setLoading(false);
    };
    reader.onload = async (evt) => {
      try {
        const XLSX = await import('xlsx');
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const parsedData = XLSX.utils.sheet_to_json(ws);

        if (!parsedData || parsedData.length === 0) {
          throw new Error('File Excel/CSV kosong atau format tidak sesuai.');
        }

        const res = await api.post('/users/import', { users: parsedData });

        setStatusMsg({
          type: 'success',
          message: res.data.message || `${parsedData.length} baris data berhasil diimpor ke sistem!`
        });
        setImportFile(null);
      } catch (error) {
        setStatusMsg({
          type: 'error',
          message: 'Gagal mengimpor file: ' + (error.response?.data?.message || error.message)
        });
      } finally {
        setLoading(false);
      }
    };
    reader.readAsBinaryString(importFile);
  };

  const handleExport = async () => {
    if (exportLoading) return;
    setExportLoading(true);
    setStatusMsg(null);
    try {
      const XLSX = await import('xlsx');
      let url = '/users';
      if (exportType === 'participants') url += '?role_id=1';
      else if (exportType === 'coordinators') url += '?role_id=2';

      const res = await api.get(url);
      const data = res.data.data || res.data || [];

      if (data.length === 0) {
        toast.warning('Tidak ada data untuk diekspor.');
        return;
      }

      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Data Pengguna');

      const wibToday = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      const fileName = `Export_BPJSTK_${exportType}_${wibToday}.xlsx`;
      XLSX.writeFile(wb, fileName);

      setStatusMsg({
        type: 'success',
        message: `File ${fileName} berhasil diunduh.`
      });
    } catch (error) {
      setStatusMsg({
        type: 'error',
        message: 'Gagal mengekspor data: ' + error.message
      });
    } finally {
      setExportLoading(false);
    }
  };

  const handleDownloadTemplate = async () => {
    if (downloadingTemplate) return;
    try {
      setDownloadingTemplate(true);
      const XLSX = await import('xlsx');
      const templateData = [
        {
          unique_id: 'PES999',
          full_name: 'Nama Peserta Contoh',
          role_id: 1,
          status: 'Aktif',
          penempatan: 'Kantor'
        },
        {
          unique_id: 'KO999',
          full_name: 'Nama Koordinator Contoh',
          role_id: 2,
          status: 'Aktif',
          penempatan: 'Lapangan'
        }
      ];

      const ws = XLSX.utils.json_to_sheet(templateData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Template');
      XLSX.writeFile(wb, 'Template_Import_Pengguna_BPJSTK.xlsx');
    } catch (err) {
      toast.error('Gagal mengunduh template: ' + err.message);
    } finally {
      setDownloadingTemplate(false);
    }
  };

  return (
    <Layout>
      <div className="space-y-6 w-full min-w-0">
        
        {/* Header Bento Box */}
        <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </span>
              <span className="text-xs font-black uppercase tracking-wider text-[#A1A1AA]">Integrasi & Sinkronisasi</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">Import & Export Data</h1>
            <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1 font-medium max-w-2xl leading-relaxed">Sinkronisasi data massal akun peserta magang dan koordinator menggunakan berkas Excel / CSV</p>
          </div>

          <button
            type="button"
            disabled={downloadingTemplate}
            onClick={handleDownloadTemplate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full border border-[#F59E0B]/35 bg-[#F59E0B]/15 text-xs font-bold text-[#F59E0B] hover:bg-[#F59E0B]/25 transition self-start lg:self-auto cursor-pointer active:scale-95 whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {downloadingTemplate ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{downloadingTemplate ? 'Menyiapkan...' : 'Unduh Template Excel'}</span>
          </button>
        </div>

        {/* Status Message */}
        {statusMsg && (
          <div className={`p-4 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-bold ${
            statusMsg.type === 'success' 
              ? 'bg-[#10B981]/10 text-[#10B981] border border-[#10B981]/30' 
              : 'bg-[#E85432]/10 text-[#E85432] border border-[#E85432]/25'
          }`}>
            {statusMsg.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-[#9AE636] shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-[#E85432] shrink-0" />
            )}
            <span className="break-words">{statusMsg.message}</span>
          </div>
        )}

        {/* 2 Main Action Bento Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-stretch">
          {/* Import Card */}
          <form onSubmit={handleImport} className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] flex flex-col justify-between gap-5 min-w-0">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] shrink-0"></span>
                  <h2 className="text-base font-black text-white truncate">Impor Data Pengguna</h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] shrink-0">
                  Spreadsheet
                </span>
              </div>
              
              <p className="text-xs text-[#A1A1AA] font-medium leading-relaxed">
                Unggah file spreadsheet (<code className="font-mono text-white font-bold">.xlsx</code>, <code className="font-mono text-white font-bold">.csv</code>) dengan kolom identitas yang valid.
              </p>

              <label
                htmlFor="importFileInput"
                className="block border border-dashed border-white/[0.15] hover:border-[#F59E0B]/50 hover:bg-[#F59E0B]/10 bg-[#18181D] rounded-2xl p-6 text-center transition-all cursor-pointer"
              >
                <FileSpreadsheet className="w-10 h-10 text-[#F59E0B] mx-auto mb-2" />
                <input
                  type="file"
                  id="importFileInput"
                  onChange={(e) => setImportFile(e.target.files[0])}
                  className="hidden"
                  accept=".csv,.xlsx,.xls"
                />
                <span
                  className="text-xs sm:text-sm font-black text-white block truncate max-w-full px-2"
                  title={importFile ? importFile.name : undefined}
                >
                  {importFile ? importFile.name : 'Klik untuk memilih file Excel/CSV'}
                </span>
                <p className="text-[11px] text-[#A1A1AA] font-medium mt-1">Ukuran maksimal file: 10MB</p>
              </label>
            </div>

            <button
              type="submit"
              disabled={!importFile || loading}
              className="w-full py-3 px-4 rounded-full text-xs font-black text-white bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer inline-flex items-center justify-center gap-2"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Upload className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{loading ? 'Mengimpor Data...' : 'Mulai Proses Impor'}</span>
            </button>
          </form>

          {/* Export Card */}
          <div className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] flex flex-col justify-between gap-5 min-w-0">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0"></span>
                  <h2 className="text-base font-black text-white truncate">Ekspor Data ke Excel</h2>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] shrink-0">
                  Basis Data BPJSTK
                </span>
              </div>

              <p className="text-xs text-[#A1A1AA] font-medium leading-relaxed">
                Unduh data akun peserta magang atau koordinator langsung dari basis data sistem BPJSTK.
              </p>

              <NeoSelect
                label="Kategori Data Pengguna"
                value={exportType}
                onChange={(e) => setExportType(e.target.value)}
                placeholder=""
                searchable={false}
                options={[
                  { value: 'all', label: 'Semua Pengguna Terdaftar' },
                  { value: 'participants', label: 'Hanya Peserta Magang' },
                  { value: 'coordinators', label: 'Hanya Koordinator Binaan' }
                ]}
              />
            </div>

            <button
              type="button"
              onClick={handleExport}
              disabled={exportLoading}
              className="w-full py-3 px-4 rounded-full text-xs font-black text-white bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {exportLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{exportLoading ? 'Sedang Mengekspor...' : 'Unduh Berkas Excel (.xlsx)'}</span>
            </button>
          </div>
        </div>

        {/* 3 Feature Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="bg-[#8B5CF6]/12 rounded-[20px] border border-[#8B5CF6]/30 p-4 sm:p-5 min-w-0">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-[#A78BFA] shrink-0">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-white truncate">Format Terstandar</h4>
            </div>
            <p className="text-[11px] text-[#A1A1AA] font-medium leading-relaxed">Mendukung format spreadsheet XLSX dan CSV standar industri.</p>
          </div>

          <div className="bg-[#10B981]/12 rounded-[20px] border border-[#10B981]/30 p-4 sm:p-5 min-w-0">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-[#10B981] shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-white truncate">Validasi Kolom Otomatis</h4>
            </div>
            <p className="text-[11px] text-[#A1A1AA] font-medium leading-relaxed">Mencegah data duplikat atau NIK/ID yang tidak sesuai aturan skema.</p>
          </div>

          <div className="bg-[#F59E0B]/12 rounded-[20px] border border-[#F59E0B]/30 p-4 sm:p-5 min-w-0">
            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-8 h-8 rounded-xl bg-[#18181D]/90 flex items-center justify-center text-[#F59E0B] shrink-0">
                <Database className="w-4 h-4" />
              </div>
              <h4 className="text-xs font-bold text-white truncate">Koneksi Real-Time</h4>
            </div>
            <p className="text-[11px] text-[#A1A1AA] font-medium leading-relaxed">Data diekstrak secara instan langsung dari basis data operasional BPJSTK.</p>
          </div>
        </div>

      </div>
    </Layout>
  );
};

export default ImportExport;