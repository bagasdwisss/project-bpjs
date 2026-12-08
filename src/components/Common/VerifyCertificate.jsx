import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ShieldCheck, AlertCircle, Award, CheckCircle2, Lock, ArrowLeft, Building2, Calendar, FileText } from 'lucide-react';
import api from '../../services/api';

const VerifyCertificate = () => {
  const { certNumber } = useParams();
  const [certData, setCertData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const verifyCert = async () => {
      setLoading(true);
      setError(null);
      try {
        const queryId = certNumber || new URLSearchParams(window.location.search).get('id');
        if (!queryId) {
          setError('Nomor seri sertifikat tidak disertakan.');
          setLoading(false);
          return;
        }
        const res = await api.get(`/certificates/verify/${encodeURIComponent(queryId)}`);
        if (res.data?.success && res.data?.valid) {
          setCertData(res.data.data);
        } else {
          setError(res.data?.message ||'Sertifikat tidak valid');
        }
      } catch (err) {
        setError(err.response?.data?.message ||'Sertifikat tidak terdaftar atau telah dicabut.');
      } finally {
        setLoading(false);
      }
    };

    verifyCert();
  }, [certNumber]);

  return (
    <div className="min-h-screen supports-[min-height:100dvh]:min-h-dvh bg-[#09090B] text-white font-sans flex flex-col justify-between p-4 sm:p-8">
      {/* Top Navbar */}
      <div className="max-w-4xl mx-auto w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 sm:pb-6 border-b border-white/[0.08]">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-[#008F4C]/15 border border-[#10B981]/30 flex items-center justify-center">
            <Building2 className="w-5 h-5 text-[#10B981]" />
          </div>
          <div>
            <h1 className="font-extrabold text-lg text-white leading-tight">BPJSTK</h1>
            <p className="text-xs text-[#A1A1AA] font-medium">Portal Verifikasi Keaslian Sertifikat Magang Resmi</p>
          </div>
        </div>
        <Link
          to="/login"
          className="inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border border-white/[0.1] bg-[#121216] hover:bg-[#1E1E24] font-bold text-xs text-white transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Portal</span>
        </Link>
      </div>

      {/* Main Verification Card */}
      <div className="max-w-2xl mx-auto w-full my-8">
        {loading ? (
          <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-10 text-center space-y-3">
            <Lock className="w-8 h-8 text-[#10B981] animate-spin mx-auto" />
            <h3 className="font-bold text-base text-white">Memverifikasi Tanda Tangan Kriptografis...</h3>
            <p className="text-xs text-[#A1A1AA]">Memeriksa registri pangkalan data BPJSTK</p>
          </div>
        ) : error ? (
          <div className="bg-[#121216] border border-[#E85432]/30 rounded-[20px] p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#E85432]/15 border border-[#E85432]/30 flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7 text-[#E85432]" />
            </div>
            <h3 className="font-extrabold text-xl text-white">Sertifikat Tidak Ditemukan</h3>
            <p className="text-xs text-[#A1A1AA] max-w-md mx-auto">{error}</p>
            <div className="p-3 bg-[#18181D] rounded-xl border border-white/[0.08] text-[11px] font-mono text-[#A1A1AA]">
              ID Pencarian: {certNumber ||'Parameter tidak disertakan'}
            </div>
          </div>
        ) : (
          <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] overflow-hidden shadow-2xl">
            
            {/* Status Banner */}
            <div className="p-5 bg-[#008F4C]/15 border-b border-[#10B981]/25 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-xl bg-[#008F4C]/20 border border-[#10B981]/40 flex items-center justify-center">
                  <CheckCircle2 className="w-7 h-7 text-[#10B981]" />
                </div>
                <div>
                  <span className="bg-[#10B981] text-[#09090B] text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full">
                    Sah &amp; Terverifikasi
                  </span>
                  <h2 className="font-extrabold text-lg text-white mt-1">Sertifikat Kelulusan Resmi</h2>
                </div>
              </div>
              <div className="hidden sm:block text-right">
                <span className="text-[10px] font-bold text-[#A1A1AA] uppercase">Standar Kriptografi</span>
                <p className="text-xs font-bold text-[#10B981]">{certData?.signature_algorithm ||'HMAC-SHA256'} Guard</p>
              </div>
            </div>

            {/* Details */}
            <div className="p-6 space-y-5">
              
              <div className="text-center pb-4 border-b border-white/[0.08]">
                <span className="text-xs font-bold uppercase tracking-wider text-[#63636E]">Diberikan Kepada</span>
                <h3 className="font-extrabold text-2xl text-white mt-1">{certData.participant_name}</h3>
                <p className="text-xs font-mono font-bold text-[#A1A1AA] mt-0.5 tabular-nums">NIM / ID Magang: {certData.participant_nim}</p>
              </div>

              {/* Data Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08]">
                  <span className="text-[10px] uppercase font-bold text-[#63636E]">Nomor Sertifikat</span>
                  <p className="font-mono font-bold text-white mt-0.5 tabular-nums">{certData.certificate_number}</p>
                </div>
                <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08]">
                  <span className="text-[10px] uppercase font-bold text-[#63636E]">Predikat / Nilai Akhir</span>
                  <p className="font-bold text-[#9AE636] mt-0.5 tabular-nums">{certData.predicate} ({certData.score_average})</p>
                </div>
                <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08]">
                  <span className="text-[10px] uppercase font-bold text-[#63636E]">Gelombang / Batch</span>
                  <p className="font-bold text-white mt-0.5">{certData.batch_name}</p>
                </div>
                <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08]">
                  <span className="text-[10px] uppercase font-bold text-[#63636E]">Tanggal Terbit</span>
                  <p className="font-bold text-white mt-0.5 tabular-nums">{certData.issue_date ? new Date(certData.issue_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '-'}</p>
                </div>
              </div>

              {/* Cryptographic Hash Verification Box */}
              <div className="p-4 bg-[#8B5CF6]/10 rounded-xl border border-[#8B5CF6]/30">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center space-x-2">
                    <Lock className="w-4 h-4 text-[#A78BFA]" />
                    <span className="text-xs font-bold uppercase text-white">Tanda Tangan Digital Kriptografis ({certData.signature_algorithm ||'HMAC-SHA256'})</span>
                  </div>
                  <span className="text-[10px] font-bold bg-[#10B981]/15 text-[#10B981] px-2.5 py-0.5 rounded-full border border-[#10B981]/30">
                    Matematis Sah ✓
                  </span>
                </div>
                <p className="font-mono text-[10px] text-[#A1A1AA] break-all bg-[#09090B] p-2.5 rounded-lg border border-white/[0.08] select-all">
                  {certData.digital_signature || certData.digital_signature_hash}
                </p>
                <p className="text-[10px] text-[#A1A1AA] mt-2 font-medium">
                  Tanda tangan kriptografis ini mengunci secara matematis nama peserta, predikat kelulusan, nomor registrasi, dan tanggal penerbitan sehingga mustahil dipalsukan atau diubah.
                </p>
              </div>

            </div>

            {/* Footer */}
            <div className="p-4 bg-[#18181D] border-t border-white/[0.08] text-center text-xs text-[#A1A1AA]">
              Diterbitkan secara sah oleh <strong className="text-white">BPJSTK Republik Indonesia</strong>.
            </div>

          </div>
        )}
      </div>

      {/* Footer */}
      <div className="text-center text-xs text-[#63636E] py-4">
        &copy; {new Date().getFullYear()} BPJSTK. Hak Cipta Dilindungi Undang-Undang.
      </div>
    </div>
  );
};

export default VerifyCertificate;
