import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ShieldCheck, AlertCircle, Award, CheckCircle2, Lock, ArrowLeft, Building2, Calendar, FileText, XCircle, Search, Loader2 } from 'lucide-react';
import api from '../../services/api';
import { VerifyCertificateResultSkeleton } from './PageSkeletons';

const VerifyCertificate = () => {
  const { certNumber } = useParams();
  const navigate = useNavigate();
  const [certData, setCertData] = useState(null);
  const [verifyMeta, setVerifyMeta] = useState({ valid: false, isRevoked: false, isSignatureValid: false, revocationDetails: null, message: '' });
  const [manualQuery, setManualQuery] = useState(certNumber || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const verifyCert = async () => {
      setLoading(true);
      setError(null);
      setCertData(null);
      try {
        const queryId = certNumber || new URLSearchParams(window.location.search).get('id');
        if (queryId) setManualQuery(queryId);
        if (!queryId) {
          setError('Nomor seri sertifikat tidak disertakan. Masukkan nomor sertifikat di kolom pencarian di atas.');
          setLoading(false);
          return;
        }
        const res = await api.get(`/certificates/verify/${encodeURIComponent(queryId)}`, { skipCache: true });
        if (res.data?.success && res.data?.data) {
          setCertData(res.data.data);
          setVerifyMeta({
            valid: Boolean(res.data.valid),
            isRevoked: Boolean(res.data.isRevoked),
            isSignatureValid: res.data.isSignatureValid !== false,
            keyRotated: Boolean(res.data.keyRotated),
            revocationDetails: res.data.revocationDetails || res.data.data?.revocation_details || null,
            message: res.data.message || ''
          });
        } else {
          setError(res.data?.message || 'Sertifikat tidak valid atau tidak terdaftar.');
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Sertifikat tidak terdaftar dalam registri resmi BPJSTK.');
      } finally {
        setLoading(false);
      }
    };

    verifyCert();
  }, [certNumber]);

  const handleManualVerify = (e) => {
    e.preventDefault();
    if (loading) return;
    const cleaned = manualQuery.trim();
    if (!cleaned) return;
    navigate(`/verify-certificate/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-screen supports-[min-height:100dvh]:min-h-dvh bg-[#09090B] text-white font-sans flex flex-col justify-between p-4 sm:p-8 overflow-x-clip">
      {/* Top Navbar */}
      <div className="max-w-4xl mx-auto w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 sm:pb-6 border-b border-white/[0.08]">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-10 h-10 rounded-xl bg-[#008F4C]/15 border border-[#10B981]/30 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-[#10B981]" />
          </div>
          <div className="min-w-0">
            <h1 className="font-extrabold text-lg text-white leading-tight">BPJSTK</h1>
            <p className="text-xs text-[#A1A1AA] font-medium">Portal Verifikasi Keaslian Sertifikat Magang Resmi</p>
          </div>
        </div>
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/[0.1] bg-[#121216] hover:bg-[#1E1E24] font-bold text-xs text-white transition-all self-start sm:self-auto shrink-0 whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Kembali ke Portal</span>
        </Link>
      </div>

      {/* Main Verification Card */}
      <div className="max-w-2xl mx-auto w-full my-6 sm:my-8 space-y-4">
        {/* Quick Verify Search Input */}
        <form onSubmit={handleManualVerify} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-[#121216] p-2.5 rounded-2xl border border-white/[0.08]">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#63636E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={manualQuery}
              onChange={(e) => setManualQuery(e.target.value)}
              placeholder="Masukkan nomor sertifikat (contoh: BPJSTK/MAGANG/2026/001)..."
              className="w-full min-h-[40px] pl-10 pr-3 py-2 bg-[#18181D] border border-white/[0.08] rounded-xl text-xs font-mono font-semibold text-white placeholder-[#63636E] focus:outline-none focus:border-[#10B981]/50"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !manualQuery.trim()}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] text-xs font-black transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
            <span>{loading ? 'Memverifikasi...' : 'Verifikasi'}</span>
          </button>
        </form>

        {loading ? (
          <VerifyCertificateResultSkeleton />
        ) : error ? (
          <div className="bg-[#121216] border border-[#E85432]/30 rounded-[20px] p-5 sm:p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-[#E85432]/15 border border-[#E85432]/30 flex items-center justify-center mx-auto">
              <AlertCircle className="w-7 h-7 text-[#E85432]" />
            </div>
            <h3 className="font-extrabold text-xl text-white">Sertifikat Tidak Ditemukan</h3>
            <p className="text-xs text-[#A1A1AA] max-w-md mx-auto leading-relaxed">{error}</p>
            <div className="p-3 bg-[#18181D] rounded-xl border border-white/[0.08] text-[11px] font-mono text-[#A1A1AA] break-all">
              ID Pencarian: {certNumber || 'Parameter tidak disertakan'}
            </div>
          </div>
        ) : (
          <div className={`bg-[#121216] border rounded-[20px] overflow-hidden shadow-2xl ${
            verifyMeta.isRevoked || !verifyMeta.valid
              ? 'border-[#E85432]/50'
              : 'border-white/[0.08]'
          }`}>
            
            {/* Status Banner — Revoked vs Signature Mismatch vs Valid */}
            {verifyMeta.isRevoked ? (
              <div className="p-4 sm:p-6 bg-[#E85432]/15 border-b border-[#E85432]/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#E85432]/20 border border-[#E85432]/45 flex items-center justify-center shrink-0">
                      <XCircle className="w-6 h-6 sm:w-7 sm:h-7 text-[#E85432]" />
                    </div>
                    <div className="min-w-0">
                      <span className="inline-block bg-[#E85432] text-white text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                        Dicabut (Revoked • OCSP/CRL)
                      </span>
                      <h2 className="font-extrabold text-base sm:text-lg text-[#FCA5A5] mt-1 leading-snug">
                        Sertifikat Tidak Lagi Berlaku
                      </h2>
                    </div>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#09090B]/60 border border-[#E85432]/30 text-xs text-[#FCA5A5] space-y-1">
                  <p className="font-bold">Alasan Pencabutan: {verifyMeta.revocationDetails?.reason || 'Dicabut oleh Administrator BPJSTK.'}</p>
                  {verifyMeta.revocationDetails?.revokedAt && (
                    <p className="text-[11px] text-[#A1A1AA] font-mono">
                      Dicabut pada: {new Date(verifyMeta.revocationDetails.revokedAt).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                    </p>
                  )}
                </div>
              </div>
            ) : !verifyMeta.valid ? (
              <div className="p-4 sm:p-6 bg-[#F59E0B]/15 border-b border-[#F59E0B]/35 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#F59E0B]/20 border border-[#F59E0B]/40 flex items-center justify-center shrink-0">
                    <AlertCircle className="w-6 h-6 sm:w-7 sm:h-7 text-[#F59E0B]" />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-block bg-[#F59E0B] text-[#09090B] text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                      Peringatan Integritas Kriptografi
                    </span>
                    <h2 className="font-extrabold text-base sm:text-lg text-white mt-1 leading-snug">
                      {verifyMeta.message || 'Tanda Tangan Digital Tidak Cocok'}
                    </h2>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 sm:p-6 bg-[#008F4C]/15 border-b border-[#10B981]/25 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#008F4C]/20 border border-[#10B981]/40 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6 sm:w-7 sm:h-7 text-[#10B981]" />
                  </div>
                  <div className="min-w-0">
                    <span className="inline-block bg-[#10B981] text-[#09090B] text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full">
                      Sah &amp; Terverifikasi
                    </span>
                    <h2 className="font-extrabold text-base sm:text-lg text-white mt-1 leading-snug">Sertifikat Kelulusan Resmi</h2>
                  </div>
                </div>
                <div className="hidden sm:block text-right shrink-0">
                  <span className="text-[10px] font-bold text-[#A1A1AA] uppercase">Standar Kriptografi</span>
                  <p className="text-xs font-bold text-[#10B981]">{certData?.signature_algorithm || 'HMAC-SHA256'} + OCSP</p>
                </div>
              </div>
            )}

            {/* Details */}
            <div className="p-4 sm:p-6 space-y-5">
              
              <div className="text-center pb-4 border-b border-white/[0.08]">
                <span className="text-xs font-bold uppercase tracking-wider text-[#63636E]">Diberikan Kepada</span>
                <h3 className="font-extrabold text-xl sm:text-2xl text-white mt-1 break-words">{certData.participant_name}</h3>
                <p className="text-xs font-mono font-bold text-[#A1A1AA] mt-0.5 tabular-nums">NIM / ID Magang: {certData.participant_nim}</p>
              </div>

              {/* Data Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] min-w-0">
                  <span className="text-[10px] uppercase font-bold text-[#63636E]">Nomor Sertifikat</span>
                  <p className="font-mono font-bold text-white mt-0.5 tabular-nums break-all">{certData.certificate_number}</p>
                </div>
                <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] min-w-0">
                  <span className="text-[10px] uppercase font-bold text-[#63636E]">Predikat / Nilai Akhir</span>
                  <p className="font-bold text-[#9AE636] mt-0.5 tabular-nums break-words">{certData.predicate} ({certData.score_average})</p>
                </div>
                <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] min-w-0">
                  <span className="text-[10px] uppercase font-bold text-[#63636E]">Gelombang / Batch</span>
                  <p className="font-bold text-white mt-0.5 break-words">{certData.batch_name}</p>
                </div>
                <div className="p-3.5 bg-[#18181D] rounded-xl border border-white/[0.08] min-w-0">
                  <span className="text-[10px] uppercase font-bold text-[#63636E]">Tanggal Terbit</span>
                  <p className="font-bold text-white mt-0.5 tabular-nums">{certData.issue_date ? new Date(certData.issue_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta' }) : '-'}</p>
                </div>
              </div>

              {/* Cryptographic Hash Verification Box */}
              <div className="p-4 bg-[#8B5CF6]/10 rounded-xl border border-[#8B5CF6]/30">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Lock className="w-4 h-4 text-[#A78BFA] shrink-0" />
                    <span className="text-xs font-bold uppercase text-white">Tanda Tangan Digital ({certData.signature_algorithm || 'HMAC-SHA256'})</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border shrink-0 ${
                    verifyMeta.isRevoked
                      ? 'bg-[#E85432]/15 text-[#FCA5A5] border-[#E85432]/40'
                      : verifyMeta.isSignatureValid
                      ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                      : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/40'
                  }`}>
                    {verifyMeta.isRevoked
                      ? 'Dicabut (CRL) ✕'
                      : verifyMeta.isSignatureValid
                      ? 'Matematis Sah ✓'
                      : verifyMeta.keyRotated
                      ? 'Terdaftar Resmi (Pra-Rotasi Kunci) ✓'
                      : 'Signature Tidak Cocok ⚠'}
                  </span>
                </div>
                <p className="font-mono text-[10px] text-[#A1A1AA] break-all bg-[#09090B] p-2.5 rounded-lg border border-white/[0.08] select-all">
                  {certData.digital_signature || certData.digital_signature_hash}
                </p>
                <p className="text-[10px] text-[#A1A1AA] mt-2 font-medium leading-relaxed">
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
