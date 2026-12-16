import React, { useState } from 'react';
import {
  User, Lock, Eye, EyeOff, ArrowRight, ShieldCheck,
  AlertTriangle, Clock, ShieldAlert, Info, KeyRound,
  Smartphone, Copy, Check, ArrowLeft, Loader2
} from 'lucide-react';

export const LoginFormCard = ({
  uniqueId,
  setUniqueId,
  password,
  setPassword,
  roleDetected,
  loading,
  formError,
  reason,
  handleSubmit,
  handleUniqueIdChange,
  mfaChallenge,
  totpCode,
  setTotpCode,
  recoveryCodeInput,
  setRecoveryCodeInput,
  useRecoveryMode,
  setUseRecoveryMode,
  handleMfaSubmit,
  handleCancelMfa,
  recoveryCodesDisplay,
  handleContinueAfterRecovery
}) => {
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotTip, setShowForgotTip] = useState(false);
  const [isClicked, setIsClicked] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const clickTimerRef = React.useRef(null);

  React.useEffect(() => {
    return () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    };
  }, []);

  const triggerClickAnimation = () => {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    setIsClicked(true);
    clickTimerRef.current = setTimeout(() => setIsClicked(false), 750);
  };

  const handleCopyManualKey = async () => {
    if (!mfaChallenge?.manualKey) return;
    try {
      await navigator.clipboard.writeText(mfaChallenge.manualKey);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {}
  };

  const handleCopyRecoveryCodes = async () => {
    if (!Array.isArray(recoveryCodesDisplay)) return;
    try {
      await navigator.clipboard.writeText(recoveryCodesDisplay.join('\n'));
      setCopiedRecovery(true);
      setTimeout(() => setCopiedRecovery(false), 2500);
    } catch {}
  };

  // STEP 3: One-Time Recovery Codes screen right after first-time TOTP enrollment
  if (Array.isArray(recoveryCodesDisplay) && recoveryCodesDisplay.length > 0) {
    return (
      <div className="w-full max-w-[430px] mx-auto">
        <div className="bg-[#121216]/95 backdrop-blur-md rounded-[24px] p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)] border border-[#10B981]/35 relative overflow-hidden text-white text-left">
          <div className="animate-orb-float absolute -top-20 -right-20 w-44 h-44 bg-[#10B981]/15 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#10B981]/15 border border-[#10B981]/35 flex items-center justify-center text-[#10B981] shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-semibold text-white font-heading leading-tight">
                  MFA Aktif — Simpan Kode Pemulihan
                </h2>
                <p className="text-[11px] text-[#A1A1AA] mt-0.5">
                  Kode ini hanya ditampilkan sekali jika ponsel Authenticator Anda hilang.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2 p-3 bg-[#18181D] border border-white/[0.1] rounded-xl font-mono text-xs text-white select-text">
              {recoveryCodesDisplay.map((rc) => (
                <div key={rc} className="px-2.5 py-1.5 rounded-lg bg-[#09090B]/70 border border-white/[0.06] text-center tracking-wider">
                  {rc}
                </div>
              ))}
            </div>

            <div className="flex flex-col xl:flex-row gap-2">
              <button
                type="button"
                onClick={handleCopyRecoveryCodes}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#1E1E24] hover:bg-white/10 border border-white/[0.12] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition cursor-pointer multiline whitespace-normal text-center"
              >
                {copiedRecovery ? <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0" /> : <Copy className="w-3.5 h-3.5 shrink-0" />}
                <span>{copiedRecovery ? 'Tersalin!' : 'Salin Semua Kode'}</span>
              </button>
              <button
                type="button"
                onClick={handleContinueAfterRecovery}
                className="flex-1 py-2.5 px-3 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition cursor-pointer multiline whitespace-normal text-center"
              >
                <span>Lanjut ke Dashboard</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // STEP 2: Mandatory TOTP MFA Verification / First-Time Enrollment for Admin & Koordinator
  if (mfaChallenge) {
    const isSetup = Boolean(mfaChallenge.mfaSetupRequired);
    return (
      <div className="w-full max-w-[430px] mx-auto">
        <div className="bg-[#121216]/95 backdrop-blur-md rounded-[24px] p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)] border border-white/[0.14] relative overflow-hidden text-white text-left animate-in fade-in duration-200">
          <div className="animate-orb-float absolute -top-20 -right-20 w-44 h-44 bg-[#8B5CF6]/20 rounded-full blur-3xl pointer-events-none" />
          <div className="animate-orb-float absolute -bottom-20 -left-20 w-44 h-44 bg-[#10B981]/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="w-9 h-9 rounded-xl bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 flex items-center justify-center text-[#A78BFA] shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-semibold text-white font-heading leading-tight">
                    {isSetup ? 'Aktivasi Wajib MFA (TOTP)' : 'Verifikasi 2 Langkah (MFA)'}
                  </h2>
                  <p className="text-[11px] text-[#A1A1AA] mt-0.5 truncate">
                    {mfaChallenge.userPreview?.full_name} ({mfaChallenge.userPreview?.role})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelMfa}
                className="text-[11px] text-[#A1A1AA] hover:text-white flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/5 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Batal</span>
              </button>
            </div>

            {formError && (
              <div className="mb-3.5 bg-[#E85432]/15 border border-[#E85432]/40 text-[#FCA5A5] px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#E85432] shrink-0" />
                <span className="leading-tight">{formError}</span>
              </div>
            )}

            {isSetup && mfaChallenge.qrDataUrl && (
              <div className="mb-4 p-3.5 rounded-2xl bg-[#18181D] border border-white/[0.1] space-y-3">
                <p className="text-[11px] text-[#D4D4D8] leading-relaxed">
                  Pindai QR di bawah dengan <strong>Google Authenticator</strong>, <strong>Microsoft Authenticator</strong>, atau <strong>Authy</strong>, lalu masukkan 6 digit kodenya.
                </p>
                <div className="flex justify-center">
                  <div className="p-2.5 bg-white rounded-xl shadow-md">
                    <img
                      src={mfaChallenge.qrDataUrl}
                      alt="QR Code Setup MFA TOTP BPJSTK"
                      className="w-36 h-36 object-contain"
                    />
                  </div>
                </div>
                {mfaChallenge.manualKey && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#09090B]/70 border border-white/[0.08]">
                    <div className="min-w-0">
                      <span className="block text-[9px] uppercase tracking-wider text-[#A1A1AA]">Kunci Manual (Base32)</span>
                      <code className="text-[11px] font-mono text-[#10B981] break-all select-text">
                        {mfaChallenge.manualKey}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyManualKey}
                      className="p-1.5 rounded-lg bg-[#1E1E24] hover:bg-white/10 text-white shrink-0 cursor-pointer"
                      title="Salin kunci manual"
                    >
                      {copiedSecret ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleMfaSubmit} className="space-y-4">
              {!useRecoveryMode ? (
                <div>
                  <label
                    htmlFor="totpCode"
                    className="block text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider font-heading mb-1.5"
                  >
                    Kode 6-Digit Authenticator (TOTP)
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#63636E]">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <input
                      id="totpCode"
                      name="totpCode"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      autoComplete="one-time-code"
                      autoFocus
                      required
                      value={totpCode}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').slice(0, 6);
                        setTotpCode(clean);
                        if (clean.length === 6 && !loading) {
                          handleMfaSubmit(null, clean);
                        }
                      }}
                      placeholder="000000"
                      disabled={loading}
                      className="block w-full px-9 sm:px-10 py-3 bg-[#18181D] hover:bg-[#1E1E24] focus:bg-[#1E1E24] border border-white/[0.12] focus:border-[#10B981] rounded-xl text-center text-lg font-mono font-bold tracking-[0.28em] sm:tracking-[0.45em] text-white placeholder:text-[#63636E] placeholder:tracking-[0.24em] sm:placeholder:tracking-[0.35em] focus:outline-none focus:ring-2 focus:ring-[#10B981]/20 transition-all disabled:opacity-60"
                    />
                  </div>
                  <p className="text-[11px] text-[#63636E] mt-1.5 text-center">
                    Otomatis diverifikasi setelah 6 digit dimasukkan, atau klik tombol di bawah.
                  </p>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="recoveryCode"
                    className="block text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider font-heading mb-1.5"
                  >
                    Kode Pemulihan Sekali Pakai
                  </label>
                  <input
                    id="recoveryCode"
                    name="recoveryCode"
                    type="text"
                    autoFocus
                    required
                    value={recoveryCodeInput}
                    onChange={(e) => setRecoveryCodeInput(e.target.value.toUpperCase())}
                    placeholder="XXXX-XXXX"
                    disabled={loading}
                    className="block w-full px-4 py-3 bg-[#18181D] border border-white/[0.12] focus:border-[#8B5CF6] rounded-xl text-center text-base font-mono font-semibold tracking-widest text-white placeholder:text-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20 transition-all"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-full bg-gradient-to-r from-[#008F4C] to-[#10B981] hover:brightness-110 active:scale-[0.98] disabled:opacity-75 disabled:cursor-not-allowed text-white font-semibold text-xs sm:text-sm font-heading uppercase tracking-wider shadow-[0_0_20px_rgba(16,185,129,0.28)] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Memverifikasi Kode...</span>
                  </>
                ) : (
                  <>
                    <span>{isSetup ? 'Aktifkan MFA & Masuk' : 'Verifikasi & Masuk'}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </>
                )}
              </button>

              {!isSetup && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setUseRecoveryMode(!useRecoveryMode);
                    }}
                    className="text-[11px] font-medium text-[#A78BFA] hover:text-white transition-colors cursor-pointer multiline whitespace-normal text-center leading-snug"
                  >
                    {useRecoveryMode ? 'Kembali ke kode 6-digit Authenticator' : 'Kehilangan ponsel? Gunakan Kode Pemulihan'}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-[410px] mx-auto">
      {/* Obsidian Neo-Dark Bento Glassmorphic Login Card */}
      <div className="bg-[#121216]/90 backdrop-blur-md rounded-[24px] p-5 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.75)] border border-white/[0.12] hover:border-white/[0.18] relative overflow-hidden transition-all duration-300 text-white">
        {/* Dual-Accent Ambient Glows (Emerald + AI Violet) */}
        <div className="animate-orb-float absolute -top-20 -right-20 w-44 h-44 bg-[#10B981]/15 rounded-full blur-3xl pointer-events-none" />
        <div
          style={{ animationDelay: '3s' }}
          className="animate-orb-float absolute -bottom-20 -left-20 w-44 h-44 bg-[#8B5CF6]/15 rounded-full blur-3xl pointer-events-none"
        />

        {/* Card Header */}
        <div style={{ '--hero-delay': '260ms' }} className="animate-hero-field mb-5 text-left relative z-10">
          <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-tight font-heading leading-tight">
            Selamat Datang
          </h2>
          <p className="text-xs text-[#A1A1AA] mt-1">
            Masukkan akun terdaftar Anda untuk melanjutkan ke Intelly BPJSTK
          </p>
        </div>

        {/* Security Alert Notices */}
        {reason === 'concurrent_session' && (
          <div className="mb-3.5 bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#FDE68A] rounded-xl p-3 flex items-start gap-2.5 text-left animate-in fade-in duration-200 relative z-10">
            <div className="w-7 h-7 rounded-lg bg-[#F59E0B]/20 text-[#F59E0B] flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">Login Ganda Terdeteksi</p>
              <p className="text-[11px] text-[#FDE68A]/90 leading-snug mt-0.5">
                Akun aktif di peramban lain. Sesi ini telah ditutup demi keamanan.
              </p>
            </div>
          </div>
        )}

        {reason === 'idle_timeout' && (
          <div className="mb-3.5 bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#FDE68A] rounded-xl p-3 flex items-start gap-2.5 text-left animate-in fade-in duration-200 relative z-10">
            <div className="w-7 h-7 rounded-lg bg-[#F59E0B]/20 text-[#F59E0B] flex items-center justify-center shrink-0 mt-0.5">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">Sesi Berakhir (Inaktivitas)</p>
              <p className="text-[11px] text-[#FDE68A]/90 leading-snug mt-0.5">
                Tidak ada aktivitas melebihi batas waktu. Silakan login kembali.
              </p>
            </div>
          </div>
        )}

        {reason === 'security_revoked' && (
          <div className="mb-3.5 bg-[#E85432]/15 border border-[#E85432]/35 text-[#FCA5A5] rounded-xl p-3 flex items-start gap-2.5 text-left animate-in fade-in duration-200 relative z-10">
            <div className="w-7 h-7 rounded-lg bg-[#E85432]/20 text-[#E85432] flex items-center justify-center shrink-0 mt-0.5">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">Sesi Ditutup Demi Keamanan</p>
              <p className="text-[11px] text-[#FCA5A5]/90 leading-snug mt-0.5">
                Terdeteksi penggunaan ulang token keamanan. Seluruh sesi ditutup — silakan login kembali.
              </p>
            </div>
          </div>
        )}

        {reason === 'session_expired' && (
          <div className="mb-3.5 bg-[#18181D] border border-white/[0.1] text-[#A1A1AA] rounded-xl p-3 flex items-start gap-2.5 text-left animate-in fade-in duration-200 relative z-10">
            <div className="w-7 h-7 rounded-lg bg-[#1E1E24] text-white flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-white">Masa Sesi Habis</p>
              <p className="text-[11px] text-[#A1A1AA] leading-snug mt-0.5">
                Silakan masukkan kredensial kembali untuk memperbarui sesi.
              </p>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {formError && (
          <div className="mb-3.5 bg-[#E85432]/15 border border-[#E85432]/40 text-[#FCA5A5] px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 animate-in fade-in duration-150 text-left relative z-10">
            <AlertTriangle className="w-4 h-4 text-[#E85432] shrink-0" />
            <span className="leading-tight">{formError}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            triggerClickAnimation();
            handleSubmit(e);
          }}
          className="space-y-4 text-left relative z-10"
        >
          {/* ID Pengguna / NIK / KPJ */}
          <div style={{ '--hero-delay': '340ms' }} className="animate-hero-field">
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
              <label
                htmlFor="identifier"
                className="block text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider font-heading"
              >
                ID Pengguna / NIK / KPJ
              </label>

              {roleDetected && (
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35 animate-in fade-in shrink-0">
                  {roleDetected}{roleDetected !== 'Peserta' ? ' • MFA' : ''}
                </span>
              )}
            </div>

            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#63636E]">
                <User className="h-4 w-4" />
              </div>
              <input
                type="text"
                id="identifier"
                name="identifier"
                required
                value={uniqueId}
                onChange={handleUniqueIdChange}
                className="block w-full pl-10 pr-3.5 py-3 bg-[#18181D] hover:bg-[#1E1E24] focus:bg-[#1E1E24] border border-white/[0.1] focus:border-[#10B981] rounded-xl text-sm font-medium text-white placeholder:text-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#10B981]/20 transition-all tabular-nums"
                placeholder="Nomor KPJ / NIK / ID Akun"
                autoComplete="username"
                disabled={loading}
              />
            </div>
          </div>

          {/* Kata Sandi */}
          <div style={{ '--hero-delay': '410ms' }} className="animate-hero-field">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="password"
                className="block text-[11px] font-medium text-[#A1A1AA] uppercase tracking-wider font-heading"
              >
                Kata Sandi
              </label>
              <button
                type="button"
                onClick={() => setShowForgotTip(!showForgotTip)}
                className="text-[11px] font-medium text-[#A78BFA] hover:text-white transition-colors cursor-pointer"
              >
                Lupa Sandi?
              </button>
            </div>

            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#63636E]">
                <Lock className="h-4 w-4" />
              </div>
              <input
                type={showPassword ? 'text' : 'password'}
                id="password"
                name="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="block w-full pl-10 pr-10 py-3 bg-[#18181D] hover:bg-[#1E1E24] focus:bg-[#1E1E24] border border-white/[0.1] focus:border-[#10B981] rounded-xl text-sm font-medium text-white placeholder:text-[#63636E] focus:outline-none focus:ring-2 focus:ring-[#10B981]/20 transition-all"
                placeholder="Masukkan kata sandi"
                autoComplete="current-password"
                disabled={loading}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#63636E] hover:text-white transition-colors cursor-pointer"
                disabled={loading}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {showForgotTip && (
              <div className="mt-2.5 p-3 bg-[#8B5CF6]/15 border border-[#8B5CF6]/35 rounded-xl text-[11px] text-[#DDD6FE] flex items-start gap-2 animate-in fade-in duration-150">
                <Info className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" />
                <p className="leading-snug">
                  Untuk reset kata sandi, silakan hubungi <strong>Layanan Resmi 175</strong> atau Administrator instansi Anda.
                </p>
              </div>
            )}
          </div>

          {/* Primary Submit Button — Click-Triggered Traveling Arrow Sweep (No Hover Sweep) */}
          <div style={{ '--hero-delay': '480ms' }} className="animate-hero-field">
            <button
              type="submit"
              disabled={loading}
              onClick={triggerClickAnimation}
              className="relative w-full mt-2 h-12 sm:h-13 bg-[#18181D] hover:bg-[#1E1E24] hover:border-[#10B981]/75 hover:shadow-[0_0_28px_rgba(16,185,129,0.28)] active:scale-[0.98] disabled:opacity-80 text-white font-semibold rounded-full shadow-[0_0_20px_rgba(16,185,129,0.16)] transition-all duration-200 flex items-center justify-center overflow-hidden cursor-pointer select-none border border-[#10B981]/40"
            >
              <span
                className={`absolute inset-y-0 left-0 bg-gradient-to-r from-[#008F4C] to-[#10B981] rounded-full transition-all duration-500 ease-out z-0 pointer-events-none ${
                  isClicked || loading ? 'w-full opacity-100' : 'w-0 opacity-0'
                }`}
              />

              <span className="relative z-10 text-xs sm:text-sm font-heading font-semibold tracking-wider uppercase transition-colors duration-300 px-11 truncate text-white">
                {loading ? 'Memverifikasi Akun...' : 'Masuk Sekarang'}
              </span>

              <div
                className={`absolute top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-500 ease-out z-10 pointer-events-none ${
                  isClicked || loading
                    ? 'left-[calc(100%-40px)] bg-white text-[#09090B] scale-110 shadow-[0_0_16px_rgba(255,255,255,0.45)]'
                    : 'left-2 sm:left-2.5 bg-[#10B981]/25 text-[#10B981]'
                }`}
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#09090B]" />
                ) : (
                  <ArrowRight
                    className={`w-4 h-4 transition-transform duration-500 ease-out ${
                      isClicked ? 'translate-x-0.5' : ''
                    }`}
                  />
                )}
              </div>
            </button>
          </div>
        </form>

        {/* Card Footer Security Indicator */}
        <div style={{ '--hero-delay': '540ms' }} className="animate-hero-field mt-5 pt-3.5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#63636E] font-medium relative z-10">
          <span className="flex items-center gap-1.5 text-[#A1A1AA]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            <span>Jaringan Aman SSL 256-Bit</span>
          </span>
          <span className="text-[10px] font-semibold text-[#10B981] uppercase tracking-wider shrink-0">
            BPJSTK RESMI
          </span>
        </div>
      </div>
    </div>
  );
};

export default LoginFormCard;
