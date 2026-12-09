import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Clock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  X,
  CalendarOff,
  CheckCircle2,
  Info
} from 'lucide-react';
import HolidayDetailCard from './HolidayDetailCard';

const DAYS_HEADER = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const pad2 = (n) => String(n).padStart(2, '0');

const toIsoDate = (dateObj) =>
  `${dateObj.getFullYear()}-${pad2(dateObj.getMonth() + 1)}-${pad2(dateObj.getDate())}`;

const parseValueParts = (value, type) => {
  if (!value) return { datePart: '', timePart: '08:00' };
  const raw = String(value).trim();
  if (type === 'time') {
    return { datePart: '', timePart: raw.slice(0, 5) || '08:00' };
  }
  if (raw.includes('T')) {
    const [d, t] = raw.split('T');
    return { datePart: d.slice(0, 10), timePart: (t || '08:00').slice(0, 5) };
  }
  return { datePart: raw.slice(0, 10), timePart: '08:00' };
};

const getDayOfWeekIso = (isoStr) => {
  const [y, m, d] = isoStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Min, 6=Sab
};

/**
 * NeoDatePicker - Bespoke Neo-Dark Bento AI Custom Calendar & Time Picker
 * Replaces ugly OS native popups with a portaled, holiday-aware Obsidian calendar.
 */
const NeoDatePicker = ({
  label,
  value,
  onChange,
  type = 'date',
  placeholder,
  min,
  max,
  disabled = false,
  required = false,
  className = '',
  helperText,
  quickChips = false,
  name,
  holidays = [],
  disableWeekends = false,
  disableHolidays = false,
  disabledDatesMap = null
}) => {
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const mobileDetailRef = useRef(null);
  const inputId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [popoverCoords, setPopoverCoords] = useState(null);
  const [inspectedHoliday, setInspectedHoliday] = useState(null);
  const [inspectedNotice, setInspectedNotice] = useState(null);

  const { datePart, timePart } = useMemo(() => parseValueParts(value, type), [value, type]);

  const todayIso = useMemo(
    () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }),
    []
  );

  // Initial visible calendar month
  const [viewYear, setViewYear] = useState(() => {
    const ref = datePart || todayIso;
    return parseInt(ref.slice(0, 4), 10) || new Date().getFullYear();
  });
  const [viewMonth, setViewMonth] = useState(() => {
    const ref = datePart || todayIso;
    return (parseInt(ref.slice(5, 7), 10) || (new Date().getMonth() + 1)) - 1;
  });

  // Sync calendar month when external value changes
  useEffect(() => {
    if (datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
      const y = parseInt(datePart.slice(0, 4), 10);
      const m = parseInt(datePart.slice(5, 7), 10) - 1;
      if (!isNaN(y) && !isNaN(m)) {
        setViewYear(y);
        setViewMonth(m);
      }
    }
  }, [datePart]);

  // Fast holiday lookup map by ISO date
  const holidayMap = useMemo(() => {
    const map = new Map();
    if (Array.isArray(holidays)) {
      holidays.forEach((h) => {
        const iso = typeof h.holiday_date === 'string'
          ? h.holiday_date.slice(0, 10)
          : (h.holiday_date ? new Date(h.holiday_date).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) : '');
        if (iso) map.set(iso, h);
      });
    }
    return map;
  }, [holidays]);

  const getDateBlockReason = (isoStr) => {
    if (!isoStr) return null;
    if (min && isoStr < String(min).slice(0, 10)) {
      return `Tanggal minimum adalah ${String(min).slice(0, 10)}`;
    }
    if (max && isoStr > String(max).slice(0, 10)) {
      return `Tanggal maksimum adalah ${String(max).slice(0, 10)}`;
    }
    const dow = getDayOfWeekIso(isoStr);
    if (disableWeekends && (dow === 0 || dow === 6)) {
      return dow === 6
        ? 'Hari Sabtu (libur akhir pekan — hari kerja Senin–Jumat)'
        : 'Hari Minggu (libur akhir pekan — hari kerja Senin–Jumat)';
    }
    const hol = holidayMap.get(isoStr);
    if (disableHolidays && hol) {
      return `${hol.holiday_type || 'Hari Libur'}: ${hol.holiday_name}`;
    }
    if (disabledDatesMap && disabledDatesMap[isoStr]) {
      return disabledDatesMap[isoStr];
    }
    return null;
  };

  const hasSideDetail = Boolean(inspectedHoliday || inspectedNotice);

  // Compute smart popover position synchronously so it NEVER jumps from (0, 0) on first paint
  const computePosition = useCallback((expanded = false) => {
    if (!triggerRef.current || typeof window === 'undefined') {
      return { top: 0, left: 0, width: 340, mobileCentered: true };
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw < 768) {
      return { top: 0, left: 0, width: Math.min(vw - 24, 360), mobileCentered: true };
    }

    const rect = triggerRef.current.getBoundingClientRect();
    const baseW = type === 'time' ? 240 : 340;
    const popW = expanded && type !== 'time' ? Math.min(vw - 24, 672) : baseW;
    const popH = type === 'datetime-local' ? 440 : type === 'time' ? 250 : 388;

    let left = rect.left;
    if (left + popW > vw - 12) {
      left = Math.max(12, vw - popW - 12);
    }

    let top = rect.bottom + 8;
    if (top + popH > vh - 12 && rect.top - popH - 8 > 12) {
      top = rect.top - popH - 8;
    } else if (top + popH > vh - 12) {
      top = Math.max(12, vh - popH - 12);
    }

    return { top, left, width: popW, mobileCentered: false };
  }, [type]);

  const openPopover = () => {
    setInspectedHoliday(null);
    setInspectedNotice(null);
    setPopoverCoords(computePosition(false));
    setIsOpen(true);
  };

  useLayoutEffect(() => {
    if (!isOpen) return;
    setPopoverCoords(computePosition(hasSideDetail));
  }, [isOpen, hasSideDetail, computePosition]);

  useEffect(() => {
    if (!isOpen) {
      setInspectedHoliday(null);
      setInspectedNotice(null);
      return undefined;
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const onResizeOrScroll = () => setPopoverCoords(computePosition(hasSideDetail));
    const onMouseDown = (e) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    document.addEventListener('mousedown', onMouseDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [isOpen, hasSideDetail, computePosition]);

  // On mobile stacked dialog, smoothly scroll inspected holiday card into view when tapped
  useEffect(() => {
    if (popoverCoords?.mobileCentered && (inspectedHoliday || inspectedNotice) && mobileDetailRef.current) {
      mobileDetailRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [inspectedHoliday, inspectedNotice, popoverCoords?.mobileCentered]);

  const emitChange = (nextVal) => {
    if (typeof onChange === 'function') {
      onChange({ target: { name: name || '', value: nextVal } });
    }
  };

  const handleCellClick = (cell) => {
    // If clicking a holiday cell that cannot be selected (e.g. Leave form), show full official holiday detail card on tap/click (desktop + mobile)
    if (cell.holiday && cell.isBlocked) {
      setInspectedNotice(null);
      setInspectedHoliday(cell.holiday);
      return;
    }
    // If clicking another blocked cell (weekend / already attended / out of min-max), show clear inline reason (works on mobile tap too!)
    if (cell.isBlocked) {
      setInspectedHoliday(null);
      setInspectedNotice({
        iso: cell.iso,
        text: cell.disabledReason
      });
      return;
    }
    // Valid selectable date
    setInspectedHoliday(null);
    setInspectedNotice(null);
    if (type === 'datetime-local') {
      emitChange(`${cell.iso}T${timePart || '08:00'}`);
    } else {
      emitChange(cell.iso);
      setIsOpen(false);
    }
  };

  const handleSelectIsoDate = (isoStr) => {
    const hol = holidayMap.get(isoStr) || null;
    const reason = getDateBlockReason(isoStr);
    handleCellClick({
      iso: isoStr,
      holiday: hol,
      isBlocked: Boolean(reason),
      disabledReason: reason
    });
  };

  const handleTimePartChange = (newHours, newMins) => {
    const tStr = `${pad2(newHours)}:${pad2(newMins)}`;
    if (type === 'time') {
      emitChange(tStr);
    } else {
      const targetDate = datePart || todayIso;
      emitChange(`${targetDate}T${tStr}`);
    }
  };

  const handleQuickChip = (daysToAdd) => {
    const [ty, tm, td] = todayIso.split('-').map(Number);
    const d = new Date(Date.UTC(ty, tm - 1, td));
    d.setUTCDate(d.getUTCDate() + daysToAdd);

    // If weekends/holidays are disabled, smoothly advance to the next valid working day
    if (disableWeekends || disableHolidays || disabledDatesMap) {
      let guard = 0;
      while (guard < 30) {
        const candidate = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
        if (!getDateBlockReason(candidate)) break;
        d.setUTCDate(d.getUTCDate() + 1);
        guard++;
      }
    }

    const iso = `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
    if (getDateBlockReason(iso)) return;
    if (type === 'datetime-local') {
      emitChange(`${iso}T${timePart || '08:00'}`);
    } else {
      emitChange(iso);
    }
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // Build 42-day Monday-first calendar grid
  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    // JS getDay(): 0=Sun..6=Sat -> Monday-first offset: Mon=0..Sun=6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;
    const gridStart = new Date(viewYear, viewMonth, 1 - startOffset);

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const dt = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const iso = toIsoDate(dt);
      const dow = dt.getDay();
      const holiday = holidayMap.get(iso) || null;
      const blockReason = getDateBlockReason(iso);
      cells.push({
        iso,
        dayNum: dt.getDate(),
        inCurrentMonth: dt.getMonth() === viewMonth,
        isToday: iso === todayIso,
        isSelected: iso === datePart,
        isWeekend: dow === 0 || dow === 6,
        holiday,
        disabledReason: blockReason,
        isBlocked: Boolean(blockReason)
      });
    }
    return cells;
  }, [viewYear, viewMonth, datePart, todayIso, holidayMap, disableWeekends, disableHolidays, disabledDatesMap, min, max]);

  const formatDisplay = (val) => {
    if (!val) return '';
    try {
      if (type === 'time') return String(val).slice(0, 5) + ' WIB';
      const { datePart: dp, timePart: tp } = parseValueParts(val, type);
      if (!dp || !/^\d{4}-\d{2}-\d{2}$/.test(dp)) return val;
      const [y, m, d] = dp.split('-').map(Number);
      const formattedDate = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
      });
      if (type === 'datetime-local') {
        return `${formattedDate} • ${tp}`;
      }
      return formattedDate;
    } catch {
      return val;
    }
  };

  const IconComponent = type === 'time' ? Clock : Calendar;
  const [curHour, curMinute] = (timePart || '08:00').split(':').map((n) => parseInt(n, 10) || 0);

  const yearOptions = useMemo(() => {
    const base = new Date().getFullYear();
    const list = [];
    for (let y = base - 3; y <= base + 4; y++) list.push(y);
    if (!list.includes(viewYear)) list.push(viewYear);
    return list.sort((a, b) => a - b);
  }, [viewYear]);

  const coords = popoverCoords || { top: 0, left: 0, width: 340, mobileCentered: true };
  const isDesktopSplit = !coords.mobileCentered && hasSideDetail && type !== 'time';

  const detailContent = inspectedHoliday ? (
    <div className="space-y-2.5 animate-in fade-in duration-200">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] font-black uppercase tracking-wider text-[#FCA5A5] flex items-center gap-1.5 leading-snug">
          <CalendarOff className="w-3.5 h-3.5 shrink-0" />
          <span>Detail Hari Libur (Tidak dapat dipilih untuk cuti)</span>
        </span>
        <button
          type="button"
          onClick={() => setInspectedHoliday(null)}
          aria-label="Tutup detail hari libur"
          className="p-1 rounded-lg bg-[#18181D] hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white cursor-pointer shrink-0 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <HolidayDetailCard holiday={inspectedHoliday} compact />
    </div>
  ) : inspectedNotice ? (
    <div className="p-3 rounded-xl bg-[#E85432]/12 border border-[#E85432]/35 flex items-start justify-between gap-2 text-xs font-semibold text-[#FCA5A5] animate-in fade-in duration-200">
      <div className="flex items-start gap-2 min-w-0">
        <Info className="w-4 h-4 text-[#E85432] shrink-0 mt-0.5" />
        <div className="space-y-1 min-w-0">
          <span className="text-[10px] font-black uppercase tracking-wider text-white block">Tanggal Tidak Tersedia</span>
          <span className="text-[11px] leading-relaxed break-words block">{inspectedNotice.text}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setInspectedNotice(null)}
        aria-label="Tutup info"
        className="p-1 rounded-lg hover:bg-white/10 text-[#FCA5A5] hover:text-white cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  ) : null;

  const calendarPanel = (
    <div
      ref={popoverRef}
      role="dialog"
      aria-modal="true"
      aria-label={label || 'Pemilih Tanggal'}
      style={
        coords.mobileCentered
          ? undefined
          : {
              position: 'fixed',
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              width: `${coords.width}px`
            }
      }
      className={`z-[200] bg-[#121216] border border-white/[0.12] rounded-[22px] shadow-[0_24px_64px_rgba(0,0,0,0.8)] text-white overflow-hidden max-h-[88dvh] flex transition-[width,left,top] duration-200 ease-out animate-in fade-in zoom-in-95 duration-150 ${
        isDesktopSplit ? 'flex-row items-stretch' : 'flex-col'
      } ${coords.mobileCentered ? 'w-full max-w-[360px]' : ''}`}
    >
      {/* Left / Main Calendar Column */}
      <div className={`flex flex-col min-h-0 ${isDesktopSplit ? 'w-[340px] shrink-0' : 'w-full flex-1'}`}>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {type !== 'time' && (
            <>
              {/* Calendar Header */}
              <div className="px-4 py-3.5 bg-[#18181D] border-b border-white/[0.08] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  aria-label="Bulan sebelumnya"
                  className="w-8 h-8 rounded-xl bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-1.5 min-w-0">
                  <select
                    aria-label="Pilih bulan"
                    value={viewMonth}
                    onChange={(e) => setViewMonth(Number(e.target.value))}
                    className="bg-[#121216] border border-white/[0.08] hover:border-white/[0.16] rounded-lg px-2 py-1 text-xs font-bold text-white focus:outline-none focus:border-[#10B981] cursor-pointer"
                  >
                    {MONTHS_ID.map((mName, idx) => (
                      <option key={mName} value={idx} className="bg-[#121216] text-white">
                        {mName}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Pilih tahun"
                    value={viewYear}
                    onChange={(e) => setViewYear(Number(e.target.value))}
                    className="bg-[#121216] border border-white/[0.08] hover:border-white/[0.16] rounded-lg px-2 py-1 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981] cursor-pointer"
                  >
                    {yearOptions.map((yr) => (
                      <option key={yr} value={yr} className="bg-[#121216] text-white">
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={goNextMonth}
                  aria-label="Bulan berikutnya"
                  className="w-8 h-8 rounded-xl bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Days Grid */}
              <div className="p-3.5">
                <div className="grid grid-cols-7 gap-1 mb-2">
                  {DAYS_HEADER.map((d, i) => (
                    <div
                      key={d}
                      className={`text-center text-[10px] font-black uppercase tracking-wider py-1 ${
                        i >= 5 ? 'text-[#FCA5A5]' : 'text-[#A1A1AA]'
                      }`}
                    >
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {calendarDays.map((cell) => {
                    const tooltip = cell.disabledReason
                      || (cell.holiday ? `${cell.holiday.holiday_type || 'Hari Libur'}: ${cell.holiday.holiday_name}` : '');
                    const isInspected = inspectedHoliday?.holiday_date?.slice(0, 10) === cell.iso
                      || inspectedNotice?.iso === cell.iso;

                    let cellStyle = 'bg-transparent text-white hover:bg-[#1E1E24] border-transparent';
                    if (!cell.inCurrentMonth) {
                      cellStyle = 'bg-transparent text-[#52525B] border-transparent';
                    }
                    if (cell.isWeekend && cell.inCurrentMonth) {
                      cellStyle = 'bg-[#E85432]/[0.06] text-[#FCA5A5]/80 hover:bg-[#E85432]/15 border-transparent';
                    }
                    if (cell.holiday && cell.inCurrentMonth) {
                      cellStyle = 'bg-[#E85432]/15 text-[#FCA5A5] border-[#E85432]/35 hover:bg-[#E85432]/25';
                    }
                    if (cell.isBlocked && !cell.holiday) {
                      cellStyle = 'bg-[#18181D]/60 text-[#63636E] border-transparent line-through decoration-[#E85432]/40 hover:bg-[#1E1E24]/70';
                    }
                    if (cell.isBlocked && cell.holiday) {
                      cellStyle = 'bg-[#E85432]/15 text-[#FCA5A5] border-[#E85432]/40 hover:bg-[#E85432]/25';
                    }
                    if (cell.isToday && !cell.isSelected) {
                      cellStyle += ' ring-1 ring-[#8B5CF6] text-[#DDD6FE]';
                    }
                    if (isInspected && !cell.isSelected) {
                      cellStyle += ' ring-2 ring-[#F59E0B]';
                    }
                    if (cell.isSelected) {
                      cellStyle = 'bg-[#008F4C] text-white border-[#10B981] shadow-[0_0_14px_rgba(16,185,129,0.4)] font-black';
                    }

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        aria-disabled={cell.isBlocked || undefined}
                        title={tooltip || undefined}
                        onClick={() => handleCellClick(cell)}
                        className={`relative h-9 rounded-xl border text-xs font-bold tabular-nums flex flex-col items-center justify-center transition-all cursor-pointer active:scale-95 ${cellStyle}`}
                      >
                        <span>{cell.dayNum}</span>
                        {cell.holiday && (
                          <span className={`w-1.5 h-1.5 rounded-full absolute bottom-1 ${cell.isSelected ? 'bg-white' : 'bg-[#E85432]'}`} />
                        )}
                        {!cell.holiday && cell.isToday && !cell.isSelected && (
                          <span className="w-1 h-1 rounded-full absolute bottom-1 bg-[#8B5CF6]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Mobile-only inline detail card below grid (Desktop renders on the right side!) */}
                {coords.mobileCentered && detailContent && (
                  <div ref={mobileDetailRef} className="mt-3 pt-3 border-t border-white/[0.08]">
                    {detailContent}
                  </div>
                )}

                {/* Legend */}
                {(holidayMap.size > 0 || disableWeekends || disabledDatesMap) && (
                  <div className="mt-2.5 pt-2.5 border-t border-white/[0.06] flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#A1A1AA]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#10B981]" /> Dipilih
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#8B5CF6]" /> Hari Ini
                    </span>
                    {holidayMap.size > 0 && (
                      <span className="inline-flex items-center gap-1 text-[#FCA5A5]">
                        <span className="w-2 h-2 rounded-full bg-[#E85432]" /> Libur (Klik/Tap untuk info)
                      </span>
                    )}
                    {(disableWeekends || disabledDatesMap) && (
                      <span className="inline-flex items-center gap-1 text-[#71717A]">
                        <span className="line-through">12</span> Tidak tersedia
                      </span>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Custom Time Section for datetime-local or time */}
          {(type === 'datetime-local' || type === 'time') && (
            <div className="px-4 py-3 bg-[#18181D] border-t border-white/[0.08] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#A1A1AA]">
                <Clock className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Waktu (WIB)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Jam"
                  value={curHour}
                  onChange={(e) => handleTimePartChange(Number(e.target.value), curMinute)}
                  className="bg-[#121216] border border-white/[0.1] rounded-lg px-2 py-1 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981] cursor-pointer"
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h} className="bg-[#121216] text-white">
                      {pad2(h)}
                    </option>
                  ))}
                </select>
                <span className="text-xs font-black text-[#A1A1AA]">:</span>
                <select
                  aria-label="Menit"
                  value={curMinute}
                  onChange={(e) => handleTimePartChange(curHour, Number(e.target.value))}
                  className="bg-[#121216] border border-white/[0.1] rounded-lg px-2 py-1 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-[#10B981] cursor-pointer"
                >
                  {Array.from({ length: 60 }, (_, m) => (
                    <option key={m} value={m} className="bg-[#121216] text-white">
                      {pad2(m)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 px-3.5 py-2.5 bg-[#18181D] border-t border-white/[0.08] flex items-center justify-between gap-2">
          {type !== 'time' ? (
            <button
              type="button"
              disabled={Boolean(getDateBlockReason(todayIso))}
              onClick={() => handleSelectIsoDate(todayIso)}
              className="px-2.5 py-1.5 rounded-lg bg-[#121216] hover:bg-[#1E1E24] border border-white/[0.08] text-[11px] font-bold text-[#A78BFA] disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              Hari Ini
            </button>
          ) : <span />}

          <div className="flex items-center gap-1.5">
            {value && (
              <button
                type="button"
                onClick={() => {
                  emitChange('');
                  setIsOpen(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#121216] hover:bg-[#E85432]/15 border border-white/[0.08] text-[11px] font-bold text-[#A1A1AA] hover:text-[#FCA5A5] transition cursor-pointer"
              >
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-[#008F4C] hover:bg-[#10B981] hover:text-[#09090B] text-[11px] font-black text-white inline-flex items-center gap-1 transition cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Selesai</span>
            </button>
          </div>
        </div>
      </div>

      {/* Desktop Right-Side Panel for Official Holiday Detail / Blocked Date Info */}
      {isDesktopSplit && detailContent && (
        <div className="flex-1 min-w-0 border-l border-white/[0.08] bg-[#0E0E12] p-4 flex flex-col justify-center overflow-y-auto overscroll-contain">
          {detailContent}
        </div>
      )}
    </div>
  );

  return (
    <div className={`w-full min-w-0 space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
          {label} {required && <span className="text-[#E85432]">*</span>}
        </label>
      )}

      <div
        ref={triggerRef}
        id={inputId}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (isOpen) setIsOpen(false);
          else openPopover();
        }}
        onKeyDown={(e) => {
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            if (isOpen) setIsOpen(false);
            else openPopover();
          }
        }}
        className={`group relative flex items-center justify-between min-h-[42px] px-3 py-1.5 bg-[#18181D] border rounded-xl transition-all select-none ${
          isOpen
            ? 'border-[#10B981] bg-[#1E1E24] ring-2 ring-[#10B981]/20'
            : 'border-white/[0.08] hover:border-white/[0.16]'
        } ${disabled ? 'opacity-50 cursor-not-allowed bg-[#1E1E24]' : 'cursor-pointer active:scale-[0.99]'}`}
      >
        <div className="flex items-center gap-2.5 flex-1 min-w-0 pr-2">
          <div className="w-7 h-7 rounded-lg bg-[#008F4C]/15 text-[#10B981] border border-[#10B981]/30 flex items-center justify-center shrink-0">
            <IconComponent className="w-3.5 h-3.5" />
          </div>
          <div className="truncate">
            {value ? (
              <span className="text-xs font-bold text-white tabular-nums">
                {formatDisplay(value)}
              </span>
            ) : (
              <span className="text-xs font-medium text-[#63636E]">
                {placeholder || (type === 'datetime-local' ? 'Pilih tanggal & waktu' : type === 'time' ? 'Pilih waktu' : 'Pilih tanggal')}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {value && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                emitChange('');
              }}
              className="p-1 rounded-full text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition cursor-pointer"
              title="Hapus tanggal"
              aria-label="Hapus tanggal"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown
            className={`w-4 h-4 text-[#A1A1AA] group-hover:text-white transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#10B981]' : ''
            }`}
          />
        </div>
      </div>

      {/* Quick selection chips */}
      {quickChips && !disabled && type !== 'time' && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {[
            { label: 'Hari Ini', offset: 0 },
            { label: 'Besok', offset: 1 },
            { label: '+7 Hari', offset: 7 },
            { label: '+30 Hari', offset: 30 }
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => handleQuickChip(chip.offset)}
              className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#008F4C]/20 hover:border-[#10B981]/40 transition cursor-pointer"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      {helperText && (
        <p className="text-[10px] text-[#63636E] font-medium pl-1">{helperText}</p>
      )}

      {/* Portaled Custom Calendar Overlay */}
      {isOpen && popoverCoords && typeof document !== 'undefined' && createPortal(
        coords.mobileCentered ? (
          <div
            className="fixed inset-0 z-[190] bg-[#09090B]/75 backdrop-blur-[6px] flex items-center justify-center p-3 overflow-hidden overscroll-contain animate-in fade-in duration-150"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsOpen(false);
            }}
          >
            {calendarPanel}
          </div>
        ) : (
          calendarPanel
        ),
        document.body
      )}
    </div>
  );
};

export default NeoDatePicker;
