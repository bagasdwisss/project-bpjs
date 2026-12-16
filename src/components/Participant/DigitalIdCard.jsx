// src/components/Participant/DigitalIdCard.jsx - Dynamic Rotating Intern Digital ID Card with Real Scannable Barcode & QR Code
import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  RefreshCw, 
  QrCode, 
  Clock, 
  Award, 
  Building, 
  UserCheck, 
  Copy, 
  Check, 
  Barcode as BarcodeIcon, 
  Printer, 
  MapPin, 
  User, 
  Sparkles,
  ExternalLink
} from 'lucide-react';
import api from '../../services/api';
import { generateQrDataUrl } from '../../utils/qrMatrix';
import { OfficialIdCardSkeleton } from '../Common/PageSkeletons';
import logo from '../../assets/27102023_091008_dorong_universal.png';

// ISO/IEC 15417 Code 128-B Pure JS/SVG Barcode Generator with Modulo-103 Checksum Digit
const CODE128_PATTERNS = [
  '11011001100', '11001101100', '11001100110', '10010011000', '10010001100', '10001001100',
  '10011001000', '10011000100', '10001100100', '11001001000', '11001000100', '11000100100',
  '10110011100', '10011011100', '10011001110', '10111001100', '10011101100', '10011100110',
  '11001110010', '11001011100', '11001001110', '11011100100', '11001110100', '11101101110',
  '11101001100', '11100101100', '11100100110', '11101100100', '11100110100', '11100110010',
  '11011011000', '11011000110', '11000110110', '10100011000', '10001011000', '10001000110',
  '10110001000', '10001101000', '10001100010', '11010001000', '11000101000', '11000100010',
  '10110111000', '10110001110', '10001101110', '10111011000', '10111000110', '10001110110',
  '11101110110', '11010001110', '11000101110', '11011101000', '11011100010', '11011101110',
  '11101011000', '11101000110', '11100010110', '11101101000', '11101100010', '11100011010',
  '11101111010', '11001000010', '11110001010', '10100110000', '10100001100', '10010110000',
  '10010000110', '10000101100', '10000100110', '10110010000', '10110000100', '10011010000',
  '10011000010', '10000110100', '10000110010', '11000010010', '11001010000', '11110111010',
  '11000010100', '10001111010', '10100111100', '10010111100', '10010011110', '10111100100',
  '10011110100', '10011110010', '11110100100', '11110010100', '11110010010', '11011011110',
  '11011110110', '11110110110', '10101111000', '10100011110', '10001011110', '10111101000',
  '10111100010', '11110101000', '11110100010', '10111011110', '10111101110', '11101011110',
  '11110101110'
];

function generateCode128Bars(text) {
  const startCodeB = 104;
  const startPattern = '11010010000'; // Start Code B (value 104)
  const stopPattern = '1100011101011'; // Stop Code

  let bitString = startPattern;
  let checksumSum = startCodeB;
  const raw = String(text || '').toUpperCase();

  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    // Code 128-B maps ASCII 32..126 to values 0..94; fallback unsupported chars to '-' (value 13)
    const val = code >= 32 && code <= 126 ? code - 32 : 13;
    bitString += CODE128_PATTERNS[val] || CODE128_PATTERNS[13];
    checksumSum += val * (i + 1);
  }

  const checkDigit = checksumSum % 103;
  bitString += CODE128_PATTERNS[checkDigit] || CODE128_PATTERNS[0];
  bitString += stopPattern;

  // Convert bit string into SVG bar rects
  const rects = [];
  const barWidth = 2.2;
  let currentX = 10;
  for (let i = 0; i < bitString.length; i++) {
    if (bitString[i] === '1') {
      rects.push({ x: currentX, width: barWidth });
    }
    currentX += barWidth;
  }
  return { rects, totalWidth: currentX + 10 };
}

export default function DigitalIdCard() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cardData, setCardData] = useState(null);
  const [secondsRemaining, setSecondsRemaining] = useState(60);
  const [codeType, setCodeType] = useState('qr'); // 'qr' or 'barcode'
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(null);
  const [localQrDataUrl, setLocalQrDataUrl] = useState('');

  const fetchCardData = async (isManual = false) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    try {
      const res = await api.get('/participant/digital-id-card', { skipCache: true });
      if (res.data?.success) {
        setCardData(res.data);
        setSecondsRemaining(res.data.qr?.secondsRemaining || 60);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchCardData();
  }, []);

  useEffect(() => {
    // Encode the cryptographically signed JSON payload (qr.payload) so POST /api/verify-id-card verifies it authentically
    const payloadStr = cardData?.qr?.payload || cardData?.qr?.scanText;
    if (!payloadStr) return;
    let active = true;
    generateQrDataUrl(payloadStr, { width: 260, colorDark: '#121214', colorLight: '#FFFFFF' })
      .then((url) => { if (active) setLocalQrDataUrl(url); })
      .catch(() => {});
    return () => { active = false; };
  }, [cardData?.qr?.payload, cardData?.qr?.scanText]);

  // 1-second countdown timer for dynamic rolling HMAC TOTP
  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsRemaining(prev => {
        if (prev <= 1) {
          fetchCardData();
          return 60;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const handleCopyScanData = () => {
    if (!cardData?.qr?.scanText) return;
    navigator.clipboard.writeText(cardData.qr.scanText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handlePrintCard = () => {
    window.print();
  };

  if (loading) {
    return <OfficialIdCardSkeleton />;
  }

  if (error || !cardData) {
    return (
      <div className="max-w-md mx-auto my-6 p-4 bg-[#E85432]/15 text-[#FCA5A5] rounded-2xl border border-[#E85432]/30 font-bold text-xs">
        Gagal memuat Kartu Tanda Peserta: {error || 'Data peserta tidak ditemukan'}
      </div>
    );
  }

  const { card, qr } = cardData;
  const progressPct = Math.round((secondsRemaining / 60) * 100);

  // Real scannable QR Data URI rendered locally via ISO/IEC 18004 QR generator
  const realQrImageUrl = localQrDataUrl;

  // Real 1D Barcode SVG Data
  const barcodeValue = card.barcodeValue || `BPJSTK-${card.uniqueId}`;
  const barcodeBars = generateCode128Bars(barcodeValue);

  return (
    <div className="w-full max-w-md mx-auto">
      
      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1 text-xs font-bold">
        <div className="flex items-center gap-1.5 text-white min-w-0">
          <Sparkles className="w-4 h-4 text-[#10B981] shrink-0" />
          <span className="uppercase tracking-wider truncate">Kartu Tanda Peserta Digital</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyScanData}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#18181D] border border-white/[0.1] text-white text-[11px] font-bold hover:bg-[#1E1E24] hover:border-[#8B5CF6]/40 transition-all cursor-pointer touch-target"
            title="Salin isi data yang terbaca saat di-scan kamera"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#10B981]" /> : <Copy className="w-3.5 h-3.5 text-[#A1A1AA]" />}
            <span>{copied ? 'Tersalin!' : 'Salin Teks Scan'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintCard}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-white text-[11px] font-bold transition-all cursor-pointer touch-target"
            title="Cetak ID Card Fisik"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak</span>
          </button>
        </div>
      </div>

      {/* Official BPJS Ketenagakerjaan ID Card Container */}
      <div 
        id="official-intern-id-card"
        className="relative overflow-hidden bg-gradient-to-br from-[#052E1E] via-[#064E3B] to-[#09090B] rounded-[24px] border border-[#10B981]/35 shadow-[0_24px_64px_rgba(0,0,0,0.65)] p-4 sm:p-6 text-white select-none transition-all"
      >
        {/* Holographic Watermark Sheen */}
        <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-[#10B981]/10 to-transparent pointer-events-none transform -skew-y-12 animate-pulse" />

        {/* Card Header with Official BPJS Ketenagakerjaan Branding */}
        <div className="flex items-start justify-between border-b border-[#10B981]/25 pb-4 mb-4 gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-12 h-12 rounded-2xl bg-white border border-white/20 flex items-center justify-center p-1 shadow-md shrink-0">
              <img 
                src={logo} 
                alt="Logo BPJS Ketenagakerjaan" 
                className="w-full h-full object-contain"
                loading="eager"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-sm tracking-wide uppercase text-white truncate">BPJS KETENAGAKERJAAN</span>
              </div>
              <p className="text-[10px] font-bold text-[#10B981] tracking-wider uppercase truncate">
                REPUBLIK INDONESIA
              </p>
              <span className="inline-block mt-0.5 text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#F59E0B]/20 text-[#FDE68A] border border-[#F59E0B]/40">
                KARTU PESERTA RESMI
              </span>
            </div>
          </div>

          <div className="text-right shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#10B981] text-[#09090B]">
              <ShieldCheck className="w-3 h-3" />
              {card.status || 'AKTIF'}
            </span>
          </div>
        </div>

        {/* Participant Identification Details */}
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-4 border border-emerald-400/30 mb-4 space-y-2.5 shadow-inner">
          {/* Full Name */}
          <div>
            <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
              Nama Peserta Magang
            </div>
            <div className="text-base sm:text-lg font-black tracking-tight text-white capitalize break-words">
              {card.fullName}
            </div>
          </div>

          {/* Grid Information: NIM & Coordinator */}
          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-emerald-400/20 text-xs">
            <div className="min-w-0">
              <span className="block text-[9px] font-extrabold uppercase text-emerald-300">NIM / ID Magang</span>
              <span className="font-mono font-black text-white bg-black/30 px-2 py-0.5 rounded border border-white/20 inline-block text-[11px] max-w-full truncate">
                {card.uniqueId}
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-[9px] font-extrabold uppercase text-emerald-300">Gelombang / Batch</span>
              <span className="font-bold text-white text-[11px] truncate block">
                {card.batch}
              </span>
            </div>
          </div>

          {/* Dedicated Field: Koordinator Pembina */}
          <div className="pt-1.5 border-t border-emerald-400/20 flex items-start gap-2 text-xs">
            <User className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 overflow-hidden">
              <span className="block text-[9px] font-extrabold uppercase text-emerald-300">
                Koordinator Pembina Lapangan
              </span>
              <span className="font-bold text-[#FDE68A] text-[12px] tracking-wide block truncate">
                {card.coordinatorName}
              </span>
            </div>
          </div>

          {/* Placement */}
          <div className="pt-1 border-t border-emerald-400/20 flex items-center gap-2 text-xs">
            <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            <div className="text-[11px] text-emerald-100 truncate min-w-0 flex-1">
              <strong className="text-white font-bold">Penempatan: </strong> {card.penempatan}
            </div>
          </div>
        </div>

        {/* Scannable Code Card with Toggle between QR & Barcode */}
        <div className="bg-[#121216] rounded-2xl p-4 text-white border border-white/[0.1] flex flex-col items-center">
          
          {/* Code Switcher Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 w-full mb-3 pb-2.5 border-b border-white/[0.08]">
            <div className="flex items-center gap-1 bg-[#18181D] p-1 rounded-xl border border-white/[0.08]">
              <button
                type="button"
                onClick={() => setCodeType('qr')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                  codeType === 'qr'
                    ? 'bg-[#008F4C] text-white'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                <QrCode className="w-3 h-3" />
                <span>QR Code</span>
              </button>
              <button
                type="button"
                onClick={() => setCodeType('barcode')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                  codeType === 'barcode'
                    ? 'bg-[#008F4C] text-white'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                <BarcodeIcon className="w-3 h-3" />
                <span>Barcode 1D</span>
              </button>
            </div>

            <span className="flex items-center gap-1 font-mono text-[10px] font-bold text-[#A1A1AA] tabular-nums">
              <Clock className="w-3 h-3 text-[#F59E0B] animate-spin" />
              Rotasi: {secondsRemaining}s
            </span>
          </div>

          {/* VIEW A: REAL SCANNABLE QR CODE (White quiet-zone for camera scanner) */}
          {codeType === 'qr' && (
            <div className="flex flex-col items-center w-full animate-in fade-in duration-200">
              <div className="p-3 bg-white rounded-xl shadow-md flex flex-col items-center">
                {realQrImageUrl ? (
                  <img 
                    src={realQrImageUrl}
                    alt={`QR Code ID Card ${card.uniqueId}`}
                    className="w-44 h-44 object-contain"
                    loading="eager"
                    decoding="async"
                  />
                ) : (
                  <div className="w-44 h-44 flex items-center justify-center bg-zinc-100 rounded-lg">
                    <RefreshCw className="w-6 h-6 text-[#09090B] animate-spin" />
                  </div>
                )}
              </div>

              <div className="mt-2.5 text-center">
                <span className="font-mono text-[10px] font-bold text-[#10B981] bg-[#10B981]/15 px-2.5 py-0.5 rounded-full border border-[#10B981]/30">
                  SIG: {qr.signature.toUpperCase()}
                </span>
                <p className="text-[10px] text-[#A1A1AA] mt-1.5 font-medium">
                  Arahkan kamera HP untuk memindai keaslian identitas peserta &amp; koordinator
                </p>
              </div>
            </div>
          )}

          {/* VIEW B: REAL SCANNABLE 1D BARCODE (White quiet-zone for laser scanner) */}
          {codeType === 'barcode' && (
            <div className="flex flex-col items-center w-full py-2 animate-in fade-in duration-200">
              <div className="w-full bg-white p-3 rounded-xl flex flex-col items-center overflow-x-auto focus:outline-none focus:ring-2 focus:ring-[#10B981]" tabIndex={0} role="region" aria-label="Barcode 1D Kartu Digital">
                <svg 
                  viewBox={`0 0 ${barcodeBars.totalWidth} 75`} 
                  className="w-full max-w-[280px] h-16"
                >
                  {barcodeBars.rects.map((bar, idx) => (
                    <rect 
                      key={idx} 
                      x={bar.x} 
                      y={4} 
                      width={bar.width} 
                      height={60} 
                      fill="#09090B" 
                    />
                  ))}
                </svg>
                <div className="font-mono font-bold text-xs tracking-widest text-[#09090B] mt-1">
                  *{barcodeValue}*
                </div>
              </div>

              <p className="text-[10px] text-[#A1A1AA] mt-2 text-center font-medium">
                Dapat dipindai langsung oleh pemindai barcode / laser scanner barcode lapangan
              </p>
            </div>
          )}

          {/* Rolling HMAC Countdown Progress Bar */}
          <div className="w-full bg-[#1E1E24] h-1.5 rounded-full mt-3 overflow-hidden">
            <div 
              className="bg-[#10B981] h-full transition-all duration-1000 ease-linear rounded-full"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="mt-2.5 text-[10px] font-semibold text-[#A1A1AA] text-center flex items-center justify-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[#10B981] inline" />
            <span>Tunjukkan kode ini kepada Petugas / Koordinator di Lapangan</span>
          </div>
        </div>

        {/* Card Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[10px] text-emerald-200/90 font-bold border-t border-emerald-400/20 pt-2.5">
          <span className="flex items-center gap-1">
            <Award className="w-3 h-3 text-[#F59E0B]" />
            Keaslian Terlindungi Kriptografi
          </span>
          <button 
            type="button"
            disabled={refreshing}
            onClick={() => fetchCardData(true)}
            className="flex items-center gap-1 text-white hover:text-[#10B981] transition-colors bg-white/10 px-2.5 py-1 rounded-lg border border-white/15 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} /> {refreshing ? 'Menyegarkan...' : 'Refresh'}
          </button>
        </div>

      </div>

      {/* Verification Instructions Note */}
      <div className="mt-4 p-4 bg-[#121216] border border-white/[0.08] rounded-[20px] text-xs text-[#A1A1AA] space-y-1">
        <div className="font-bold text-white text-[11px] uppercase tracking-wide flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
          <span>Cara Verifikasi Keaslian ID Card:</span>
        </div>
        <p className="text-[11px] leading-relaxed text-[#A1A1AA]">
          Setiap kode QR &amp; Barcode berputar otomatis setiap 60 detik secara matematis (TOTP RFC 6238). Kamera HP atau Koordinator yang memindai akan langsung menampilkan nama lengkap peserta, nomor ID, dan nama koordinator pembina yang sah.
        </p>
      </div>

    </div>
  );
}
