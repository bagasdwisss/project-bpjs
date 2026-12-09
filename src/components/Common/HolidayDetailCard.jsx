// src/components/Common/HolidayDetailCard.jsx
// Standardized official Indonesian Holiday detail card following Kemnaker / SKB 3 Menteri format.

import React from 'react';
import { CalendarOff } from 'lucide-react';

export const formatHolidayLongDate = (isoDate) => {
  if (!isoDate) return '-';
  const clean = typeof isoDate === 'string' ? isoDate.slice(0, 10) : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    });
  }
  const dt = new Date(isoDate);
  if (isNaN(dt.getTime())) return String(isoDate);
  return dt.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta'
  });
};

const HolidayDetailCard = ({ holiday, compact = false, className = '' }) => {
  if (!holiday) return null;

  const year = typeof holiday.holiday_date === 'string' ? holiday.holiday_date.slice(0, 4) : '2026';
  const isOfficial = holiday.is_official !== false && !holiday.created_by;
  const formattedDate = formatHolidayLongDate(holiday.holiday_date);
  const badgeLabel = holiday.holiday_badge || 'Hari Libur';
  const typeTag = holiday.holiday_type && holiday.holiday_type !== 'Hari Libur' ? holiday.holiday_type : null;
  const sourceText = holiday.source || (isOfficial ? 'Ditetapkan oleh Pemerintah (Kemnaker)' : 'Input Manual Administrator');
  const scopeText = holiday.scope || (isOfficial ? 'Nasional' : 'Internal / Khusus');
  const keteranganText = holiday.description || `SKB 3 Menteri tentang HARI LIBUR NASIONAL DAN CUTI BERSAMA TAHUN ${year}`;
  const pengisianText = holiday.attendance_note || holiday.custom_message || 'Kehadiran dan laporan harian tidak perlu diisi.';

  return (
    <div
      className={`rounded-2xl bg-[#18181D] border border-white/[0.08] ${
        compact ? 'p-3.5 space-y-2.5' : 'p-4 sm:p-5 space-y-3'
      } ${className}`}
    >
      {/* Date & Status Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#E85432]/15 border border-[#E85432]/30 flex items-center justify-center shrink-0">
            <CalendarOff className="w-3.5 h-3.5 text-[#FCA5A5]" />
          </div>
          <span className="text-xs sm:text-sm font-black text-white tabular-nums truncate">
            {formattedDate}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E85432]/15 text-[#FCA5A5] border border-[#E85432]/35">
            {badgeLabel}
          </span>
          {typeTag && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F59E0B]/15 text-[#FDE68A] border border-[#F59E0B]/30">
              {typeTag}
            </span>
          )}
        </div>
      </div>

      {/* Structured Key-Value Metadata */}
      <dl className="grid grid-cols-1 sm:grid-cols-[112px_1fr] gap-y-1.5 gap-x-3 text-xs">
        <dt className="text-[#A1A1AA] font-semibold">Hari libur</dt>
        <dd className="text-white font-bold break-words">{holiday.holiday_name}</dd>

        <dt className="text-[#A1A1AA] font-semibold">Sumber</dt>
        <dd className="text-[#E4E4E7] font-medium break-words">{sourceText}</dd>

        <dt className="text-[#A1A1AA] font-semibold">Cakupan</dt>
        <dd className="text-[#E4E4E7] font-medium break-words">{scopeText}</dd>

        <dt className="text-[#A1A1AA] font-semibold">Keterangan</dt>
        <dd className="text-[#D4D4D8] font-medium leading-relaxed break-words">{keteranganText}</dd>

        <dt className="text-[#A1A1AA] font-semibold">Pengisian</dt>
        <dd className="text-[#10B981] font-semibold leading-relaxed break-words">{pengisianText}</dd>
      </dl>
    </div>
  );
};

export default HolidayDetailCard;
