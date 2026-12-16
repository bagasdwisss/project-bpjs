import React, { useState, useContext, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import { prefetchRoute } from '../../utils/routePrefetch';
import { Navbar } from '../Login/Navbar';
import { LoginFormCard } from '../Login/LoginFormCard';
import { HdWorkersAnimation } from '../Login/HdWorkersAnimation';
import PageLoader from '../Common/PageLoader';
import { ShieldCheck, Sparkles } from 'lucide-react';

const Login = () => {
  const [searchParams] = useSearchParams();
  const reason = searchParams.get('reason');

  const [uniqueId, setUniqueId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [roleDetected, setRoleDetected] = useState('');
  const [formError, setFormError] = useState('');

  // TOTP MFA state for Administrator & Koordinator
  const [mfaChallenge, setMfaChallenge] = useState(null);
  const [totpCode, setTotpCode] = useState('');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);
  const [recoveryCodesDisplay, setRecoveryCodesDisplay] = useState(null);
  const [pendingMfaUser, setPendingMfaUser] = useState(null);
  const mfaSubmittingRef = useRef(false);

  const { user, login, verifyMfa, completeMfaSession, error, clearError, isAuthenticated } = useContext(AuthContext);
  const navigate = useNavigate();

  // Redirect pengguna setelah autentikasi berhasil sesuai role
  useEffect(() => {
    if (isAuthenticated && user && !recoveryCodesDisplay) {
      if (user.role_id === 1 || user.role === 'Peserta') {
        navigate('/participant/dashboard', { replace: true });
      } else if (user.role_id === 2 || user.role === 'Koordinator') {
        navigate('/coordinator/dashboard', { replace: true });
      } else if (user.role_id === 3 || user.role === 'Administrator') {
        navigate('/admin/dashboard', { replace: true });
      } else {
        navigate('/participant/dashboard', { replace: true });
      }
    }
  }, [isAuthenticated, user, recoveryCodesDisplay, navigate]);

  const detectRole = (id) => {
    if (id.startsWith('PES')) return 'Peserta';
    if (id.startsWith('KO')) return 'Koordinator';
    if (id.startsWith('ADM')) return 'Administrator';
    return '';
  };

  const handleUniqueIdChange = (e) => {
    const value = e.target.value.toUpperCase();
    setUniqueId(value);
    const detected = detectRole(value);
    setRoleDetected(detected);
    if (detected === 'Peserta') prefetchRoute('/participant/dashboard');
    else if (detected === 'Koordinator') prefetchRoute('/coordinator/dashboard');
    else if (detected === 'Administrator') prefetchRoute('/admin/dashboard');
    setFormError('');
    clearError();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setFormError('');
    clearError();

    if (!uniqueId.trim()) {
      setFormError('Email / NIK / Nomor Kepesertaan wajib diisi.');
      return;
    }

    if (!password) {
      setFormError('Kata Sandi wajib diisi.');
      return;
    }

    setLoading(true);

    try {
      const result = await login(uniqueId.trim(), password);
      if (!result.success) {
        setFormError(result.message || 'ID Pengguna atau Kata Sandi salah.');
      } else if (result.mfaRequired) {
        setMfaChallenge({
          mfaToken: result.mfaToken,
          mfaSetupRequired: result.mfaSetupRequired,
          qrDataUrl: result.qrDataUrl,
          manualKey: result.manualKey,
          otpauthUrl: result.otpauthUrl,
          userPreview: result.userPreview
        });
        setTotpCode('');
        setRecoveryCodeInput('');
        setUseRecoveryMode(false);
      }
    } catch (err) {
      setFormError(err.message || 'Koneksi ke server terputus.');
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e, codeOverride = null) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (mfaSubmittingRef.current || loading) return;

    const activeTotpCode = (codeOverride !== null ? String(codeOverride) : totpCode).trim();
    setFormError('');
    clearError();

    if (!mfaChallenge?.mfaToken) {
      setMfaChallenge(null);
      setFormError('Sesi tantangan MFA berakhir. Silakan login ulang.');
      return;
    }

    if (useRecoveryMode) {
      if (!recoveryCodeInput.trim()) {
        setFormError('Masukkan salah satu kode pemulihan (format XXXX-XXXX).');
        return;
      }
    } else if (!/^\d{6}$/.test(activeTotpCode)) {
      setFormError('Masukkan 6 digit kode dari aplikasi Authenticator Anda.');
      return;
    }

    mfaSubmittingRef.current = true;
    setLoading(true);
    try {
      const isFirstSetup = Boolean(mfaChallenge.mfaSetupRequired);
      const result = await verifyMfa({
        mfaToken: mfaChallenge.mfaToken,
        code: useRecoveryMode ? undefined : activeTotpCode,
        recoveryCode: useRecoveryMode ? recoveryCodeInput.trim() : undefined,
        deferRedirect: isFirstSetup
      });

      if (!result.success) {
        setFormError(result.message || 'Kode TOTP tidak valid.');
        if (result.code === 'MFA_CHALLENGE_EXPIRED' || result.code === 'INVALID_MFA_TOKEN') {
          setMfaChallenge(null);
        }
      } else if (isFirstSetup && Array.isArray(result.recoveryCodes) && result.recoveryCodes.length > 0) {
        setRecoveryCodesDisplay(result.recoveryCodes);
        setPendingMfaUser(result.user);
      }
    } catch (err) {
      setFormError(err.message || 'Gagal memverifikasi kode MFA.');
    } finally {
      mfaSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const handleCancelMfa = () => {
    setMfaChallenge(null);
    setTotpCode('');
    setRecoveryCodeInput('');
    setUseRecoveryMode(false);
    setFormError('');
    clearError();
  };

  const handleContinueAfterRecovery = () => {
    const targetUser = pendingMfaUser;
    setRecoveryCodesDisplay(null);
    setMfaChallenge(null);
    setPendingMfaUser(null);
    if (targetUser) {
      completeMfaSession(targetUser);
    }
  };

  if (isAuthenticated && !recoveryCodesDisplay) {
    return <PageLoader variant="app" />;
  }

  return (
    <div
      className="relative min-h-[100svh] w-full bg-[#09090B] text-white overflow-x-clip flex flex-col justify-between select-none"
      style={{ fontFamily: "var(--font-body, Inter, sans-serif)" }}
    >
      {/* 04. BACKGROUND VIDEO */}
      <HdWorkersAnimation />

      {/* 05. NAVBAR WITH OFFICIAL BPJS KETENAGAKERJAAN LOGO */}
      <Navbar />

      {/* 06. MAIN CONTENT: RESPONSIVE 2-COLUMN HERO LAYOUT */}
      <main className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-8 lg:px-12 py-6 sm:py-10 lg:py-12 flex-1 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 lg:gap-12 items-center">

          {/* LEFT COLUMN: BRANDING & OFFICIAL TAGLINE */}
          <div className="lg:col-span-7 min-w-0 text-center lg:text-left text-white space-y-3 sm:space-y-4 lg:space-y-6">

            {/* Tagline Badge */}
            <div className="animate-hero-badge inline-flex items-center gap-2 max-w-full bg-white/15 backdrop-blur-md px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-full border border-white/20 text-[11px] sm:text-xs font-bold text-white shadow-sm mx-auto lg:mx-0 hover:bg-white/20 hover:border-white/30 transition-all duration-300">
              <span className="w-2 h-2 rounded-full bg-[#10B981] animate-ping shrink-0" />
              <span className="truncate">Portal Resmi Layanan &amp; Magang Terpadu</span>
            </div>

            {/* MAIN HEADLINE */}
            <h1
              className="text-white uppercase font-black tracking-[-0.035em] leading-[1.08] drop-shadow-md text-2xl sm:text-3xl md:text-4xl lg:text-5xl xl:text-6xl"
              style={{ fontFamily: "var(--font-heading)" }}
            >
              <span className="inline-block animate-hero-headline">Kerja Keras</span>{' '}
              <br className="hidden sm:inline" />
              <span className="inline-block animate-hero-headline-accent text-[#10B981] drop-shadow-[0_0_24px_rgba(16,185,129,0.35)]">
                Bebas Cemas
              </span>
            </h1>

            {/* SUBHEADING */}
            <p className="animate-hero-subheading text-white/90 text-xs sm:text-sm md:text-base font-normal leading-relaxed max-w-xl mx-auto lg:mx-0 drop-shadow-sm">
              Perlindungan jaminan sosial ketenagakerjaan yang menyeluruh bagi seluruh insan pekerja Indonesia. Masuk ke portal resmi untuk mengakses layanan presensi, capaian kinerja, dan pelaporan terpadu.
            </p>

            {/* Trust Indicators */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 sm:gap-3 pt-1">
              <div
                style={{ '--hero-delay': '390ms' }}
                className="animate-hero-pill flex items-center gap-1.5 sm:gap-2 bg-black/35 backdrop-blur-md border border-white/20 hover:border-[#10B981]/50 hover:bg-black/50 hover:-translate-y-0.5 transition-all duration-300 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full sm:rounded-2xl text-white/95 shadow-sm whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#10B981] shrink-0" />
                <span className="font-semibold text-[10px] sm:text-xs">
                  Otentikasi Aman SSL<span className="hidden sm:inline"> 256-Bit + MFA</span>
                </span>
              </div>
              <div
                style={{ '--hero-delay': '470ms' }}
                className="animate-hero-pill flex items-center gap-1.5 sm:gap-2 bg-black/35 backdrop-blur-md border border-white/20 hover:border-[#10B981]/50 hover:bg-black/50 hover:-translate-y-0.5 transition-all duration-300 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-full sm:rounded-2xl text-white/95 shadow-sm whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#10B981] shrink-0" />
                <span className="font-semibold text-[10px] sm:text-xs">
                  Layanan Terintegrasi<span className="hidden sm:inline"> BPJSTK</span>
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: LOGIN / TOTP MFA FORM CARD */}
          <div className="lg:col-span-5 min-w-0 w-full flex justify-center lg:justify-end animate-hero-form">
            <LoginFormCard
              uniqueId={uniqueId}
              setUniqueId={setUniqueId}
              password={password}
              setPassword={setPassword}
              roleDetected={roleDetected}
              loading={loading}
              formError={formError || error}
              reason={reason}
              handleSubmit={handleSubmit}
              handleUniqueIdChange={handleUniqueIdChange}
              mfaChallenge={mfaChallenge}
              totpCode={totpCode}
              setTotpCode={setTotpCode}
              recoveryCodeInput={recoveryCodeInput}
              setRecoveryCodeInput={setRecoveryCodeInput}
              useRecoveryMode={useRecoveryMode}
              setUseRecoveryMode={setUseRecoveryMode}
              handleMfaSubmit={handleMfaSubmit}
              handleCancelMfa={handleCancelMfa}
              recoveryCodesDisplay={recoveryCodesDisplay}
              handleContinueAfterRecovery={handleContinueAfterRecovery}
            />
          </div>

        </div>
      </main>

      <div className="relative z-10 w-full h-3 sm:h-5 pointer-events-none" />
    </div>
  );
};

export default Login;
