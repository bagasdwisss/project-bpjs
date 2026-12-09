import React, { useRef, useId } from 'react';
import { Calendar, Clock, ChevronDown, X } from 'lucide-react';

/**
 * NeoDatePicker - Neo-Dark Bento AI styled Date and DateTime Picker
 */
const NeoDatePicker = ({
  label,
  value,
  onChange,
  type ='date',
  placeholder,
  min,
  max,
  disabled = false,
  required = false,
  className ='',
  helperText,
  quickChips = false,
  name
}) => {
  const inputRef = useRef(null);
  const inputId = useId();

  const handleContainerClick = () => {
    if (disabled) return;
    if (inputRef.current) {
      if (typeof inputRef.current.showPicker === 'function') {
        try {
          inputRef.current.showPicker();
        } catch {
          inputRef.current.focus();
        }
      } else {
        inputRef.current.focus();
      }
    }
  };

  const handleQuickChip = (daysToAdd) => {
    const d = new Date();
    d.setDate(d.getDate() + daysToAdd);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    
    if (type === 'datetime-local') {
      const hh = String(d.getHours()).padStart(2, '0');
      const minStr = String(d.getMinutes()).padStart(2, '0');
      onChange({ target: { name: name ||'', value: `${yyyy}-${mm}-${dd}T${hh}:${minStr}` } });
    } else {
      onChange({ target: { name: name ||'', value: `${yyyy}-${mm}-${dd}` } });
    }
  };

  const formatDisplay = (val) => {
    if (!val) return '';
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return val;
      if (type === 'time') return val;
      if (type === 'datetime-local') {
        return d.toLocaleString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        });
      }
      return d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return val;
    }
  };

  const IconComponent = type === 'time' ? Clock : Calendar;

  return (
    <div className={`w-full min-w-0 space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
          {label} {required && <span className="text-[#E85432]">*</span>}
        </label>
      )}

      <div
        onClick={handleContainerClick}
        className={`group relative flex items-center justify-between min-h-[42px] px-3 py-1.5 bg-[#18181D] border border-white/[0.08] hover:border-white/[0.16] focus-within:border-[#10B981] focus-within:bg-[#1E1E24] rounded-xl transition-all cursor-pointer select-none ${
          disabled ? 'opacity-50 cursor-not-allowed bg-[#1E1E24]' : 'active:scale-[0.99]'
        }`}
      >
        <div className="flex items-center gap-2.5 flex-1 min-w-0 pr-2 pointer-events-none">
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
                {placeholder || (type === 'datetime-local' ? 'Pilih tanggal & waktu' : 'Pilih tanggal')}
              </span>
            )}
          </div>
        </div>

        {/* Clear or Calendar Icon */}
        <div className="flex items-center gap-1.5 shrink-0">
          {value && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange({ target: { name: name ||'', value: '' } });
              }}
              className="relative z-20 p-1 rounded-full text-[#A1A1AA] hover:text-white hover:bg-[#1E1E24] transition cursor-pointer"
              title="Hapus tanggal"
              aria-label="Hapus tanggal"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown className="w-4 h-4 text-[#A1A1AA] group-hover:text-white group-hover:translate-y-0.5 transition-all pointer-events-none" />
        </div>

        {/* Native Input layered for keyboard & iOS Safari accessibility */}
        <input
          id={inputId}
          ref={inputRef}
          type={type}
          name={name}
          value={value ||''}
          onChange={onChange}
          min={min}
          max={max}
          required={required}
          disabled={disabled}
          className="absolute inset-0 z-10 opacity-0 w-full h-full cursor-pointer disabled:cursor-not-allowed"
        />
      </div>

      {/* Quick selection chips */}
      {quickChips && !disabled && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => handleQuickChip(0)}
            className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#008F4C]/20 hover:border-[#10B981]/40 transition"
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => handleQuickChip(1)}
            className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#008F4C]/20 hover:border-[#10B981]/40 transition"
          >
            Besok
          </button>
          <button
            type="button"
            onClick={() => handleQuickChip(7)}
            className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#008F4C]/20 hover:border-[#10B981]/40 transition"
          >
            +7 Hari
          </button>
          <button
            type="button"
            onClick={() => handleQuickChip(30)}
            className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#18181D] border border-white/[0.08] text-[#A1A1AA] hover:text-white hover:bg-[#008F4C]/20 hover:border-[#10B981]/40 transition"
          >
            +30 Hari
          </button>
        </div>
      )}

      {helperText && (
        <p className="text-[10px] text-[#63636E] font-medium pl-1">{helperText}</p>
      )}
    </div>
  );
};

export default NeoDatePicker;
