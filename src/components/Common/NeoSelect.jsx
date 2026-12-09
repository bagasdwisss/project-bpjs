import React, { useId } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * NeoSelect - Neo-Dark Bento AI styled Select Dropdown
 */
const NeoSelect = ({
  label,
  value,
  onChange,
  options = [],
  placeholder = 'Pilih salah satu',
  name,
  disabled = false,
  required = false,
  className = '',
  helperText,
  icon: Icon
}) => {
  const selectId = useId();

  return (
    <div className={`w-full min-w-0 space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={selectId} className="block text-[11px] font-bold uppercase tracking-wider text-[#A1A1AA]">
          {label} {required && <span className="text-[#E85432]">*</span>}
        </label>
      )}

      <div className="relative group w-full min-w-0">
        {Icon && (
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#A1A1AA] z-10">
            <Icon className="w-4 h-4" />
          </div>
        )}

        <select
          id={selectId}
          name={name}
          value={value}
          onChange={onChange}
          disabled={disabled}
          required={required}
          className={`w-full min-w-0 min-h-[42px] truncate appearance-none bg-[#18181D] border border-white/[0.08] hover:border-white/[0.16] focus:border-[#10B981] rounded-xl py-2.5 pr-10 text-xs font-bold text-white focus:outline-none focus:bg-[#1E1E24] transition-all cursor-pointer ${
            Icon ? 'pl-10' : 'pl-3.5'
          } ${disabled ? 'opacity-50 cursor-not-allowed bg-[#1E1E24]' : ''}`}
        >
          {placeholder && <option value="" className="bg-[#121216] text-[#A1A1AA]">{placeholder}</option>}
          {options.map((opt) => {
            const optVal = typeof opt === 'object' ? opt.value : opt;
            const optLabel = typeof opt === 'object' ? opt.label : opt;
            return (
              <option key={optVal} value={optVal} className="bg-[#121216] text-white">
                {optLabel}
              </option>
            );
          })}
        </select>

        <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#A1A1AA]">
          <ChevronDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform" />
        </div>
      </div>

      {helperText && (
        <p className="text-[10px] text-[#63636E] font-medium pl-1">{helperText}</p>
      )}
    </div>
  );
};

export default NeoSelect;
