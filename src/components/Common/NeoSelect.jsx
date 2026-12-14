import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search, X, Loader2 } from 'lucide-react';

/**
 * NeoSelect - Bespoke Portaled Neo-Dark Bento AI Custom Dropdown
 * Replaces all native OS/browser <select> elements with a consistent, searchable,
 * keyboard-accessible, collision-aware Obsidian dropdown matching NeoDatePicker.
 */
const NeoSelect = ({
  label,
  value,
  onChange,
  options = [],
  placeholder = 'Pilih salah satu',
  name = '',
  disabled = false,
  loading = false,
  required = false,
  error = '',
  helperText = '',
  className = '',
  triggerClassName = '',
  icon: Icon,
  searchable = 'auto', // true | false | 'auto' (>= 6 options)
  searchPlaceholder = 'Cari pilihan...',
  emptyText = 'Tidak ada pilihan tersedia',
  noMatchText = 'Pilihan tidak ditemukan',
  size = 'md', // 'sm' | 'md'
  ariaLabel,
  align = 'left' // 'left' | 'right'
}) => {
  const selectId = useId();
  const listboxId = useId();
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const searchInputRef = useRef(null);
  const optionRefs = useRef([]);

  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [coords, setCoords] = useState(null);

  // Normalize options array to uniform objects
  const normalizedOptions = useMemo(() => {
    const list = [];
    if (placeholder) {
      const hasEmptyOpt = (options || []).some((o) => {
        const v = typeof o === 'object' && o !== null ? o.value : o;
        return String(v ?? '') === '';
      });
      if (!hasEmptyOpt) {
        list.push({
          value: '',
          label: placeholder,
          description: '',
          badge: '',
          disabled: false,
          isPlaceholder: true
        });
      }
    }
    (options || []).forEach((opt) => {
      if (typeof opt === 'object' && opt !== null) {
        list.push({
          value: String(opt.value ?? ''),
          label: String(opt.label ?? opt.value ?? ''),
          description: opt.description ? String(opt.description) : '',
          badge: opt.badge ? String(opt.badge) : '',
          disabled: Boolean(opt.disabled),
          isPlaceholder: Boolean(opt.isPlaceholder)
        });
      } else {
        list.push({
          value: String(opt ?? ''),
          label: String(opt ?? ''),
          description: '',
          badge: '',
          disabled: false,
          isPlaceholder: false
        });
      }
    });
    return list;
  }, [options, placeholder]);

  const currentValStr = value === null || value === undefined ? '' : String(value);

  const selectedOption = useMemo(
    () => normalizedOptions.find((o) => o.value === currentValStr) || null,
    [normalizedOptions, currentValStr]
  );

  const isSearchEnabled = useMemo(() => {
    if (searchable === true) return true;
    if (searchable === false) return false;
    const realCount = normalizedOptions.filter((o) => !o.isPlaceholder).length;
    return realCount >= 6;
  }, [searchable, normalizedOptions]);

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter(
      (o) =>
        !o.isPlaceholder &&
        (o.label.toLowerCase().includes(q) ||
          (o.description && o.description.toLowerCase().includes(q)) ||
          (o.badge && o.badge.toLowerCase().includes(q)))
    );
  }, [normalizedOptions, searchQuery]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 10;

    const minPanelW = size === 'sm' ? Math.max(rect.width, 130) : Math.max(rect.width, 200);
    const panelW = Math.min(Math.max(rect.width, minPanelW), viewportW - margin * 2);
    const estHeight = Math.min(320, (isSearchEnabled ? 54 : 12) + Math.max(1, filteredOptions.length) * 40 + 16);

    const spaceBelow = viewportH - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUpward = spaceBelow < estHeight && spaceAbove > spaceBelow;

    let left = align === 'right' ? rect.right - panelW : rect.left;
    if (left + panelW > viewportW - margin) {
      left = viewportW - margin - panelW;
    }
    if (left < margin) left = margin;

    const maxHeight = Math.max(150, Math.min(320, openUpward ? spaceAbove - 8 : spaceBelow - 8));
    const top = openUpward ? Math.max(margin, rect.top - Math.min(estHeight, maxHeight) - 6) : rect.bottom + 6;

    setCoords({
      top,
      left,
      width: panelW,
      maxHeight,
      openUpward
    });
  }, [align, filteredOptions.length, isSearchEnabled, size]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition, searchQuery]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    const handleOutside = (e) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target) &&
        panelRef.current &&
        !panelRef.current.contains(e.target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    if (isOpen) {
      const idx = filteredOptions.findIndex((o) => o.value === currentValStr && !o.disabled);
      setHighlightedIndex(idx >= 0 ? idx : filteredOptions.findIndex((o) => !o.disabled));
      if (isSearchEnabled) {
        setTimeout(() => searchInputRef.current?.focus(), 10);
      }
    } else {
      setSearchQuery('');
      setHighlightedIndex(-1);
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isOpen && highlightedIndex >= 0 && optionRefs.current[highlightedIndex]) {
      optionRefs.current[highlightedIndex].scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex, isOpen]);

  const handleSelectOption = (opt) => {
    if (!opt || opt.disabled) return;
    if (typeof onChange === 'function') {
      onChange({ target: { name, value: opt.value } });
    }
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const moveHighlight = (delta) => {
    if (filteredOptions.length === 0) return;
    let next = highlightedIndex;
    for (let step = 0; step < filteredOptions.length; step++) {
      next = (next + delta + filteredOptions.length) % filteredOptions.length;
      if (!filteredOptions[next]?.disabled) {
        setHighlightedIndex(next);
        return;
      }
    }
  };

  const handleKeyDown = (e) => {
    if (disabled || loading) return;

    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveHighlight(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveHighlight(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      const first = filteredOptions.findIndex((o) => !o.disabled);
      if (first >= 0) setHighlightedIndex(first);
    } else if (e.key === 'End') {
      e.preventDefault();
      for (let i = filteredOptions.length - 1; i >= 0; i--) {
        if (!filteredOptions[i].disabled) {
          setHighlightedIndex(i);
          break;
        }
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
        handleSelectOption(filteredOptions[highlightedIndex]);
      }
    } else if (e.key === 'Tab') {
      setIsOpen(false);
    }
  };

  const displayLabel = selectedOption
    ? selectedOption.label
    : placeholder || 'Pilih salah satu';
  const isShowingPlaceholder = !selectedOption || selectedOption.isPlaceholder || currentValStr === '';

  const sizeClasses =
    size === 'sm'
      ? 'min-h-[34px] py-1.5 text-xs rounded-lg'
      : 'min-h-[42px] py-2.5 text-xs rounded-xl';

  const dropdownPanel =
    isOpen && coords ? (
      <div
        ref={panelRef}
        id={listboxId}
        data-neoselect-panel="true"
        role="listbox"
        aria-label={label || ariaLabel || 'Daftar Pilihan'}
        onKeyDown={handleKeyDown}
        style={{
          position: 'fixed',
          top: `${coords.top}px`,
          left: `${coords.left}px`,
          width: `${coords.width}px`,
          maxHeight: `${coords.maxHeight}px`
        }}
        className="z-[9998] bg-[#121216] border border-white/[0.12] rounded-2xl shadow-[0_20px_56px_rgba(0,0,0,0.82)] text-white flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {isSearchEnabled && (
          <div className="shrink-0 p-2 bg-[#18181D] border-b border-white/[0.08]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setHighlightedIndex(0);
                }}
                placeholder={searchPlaceholder}
                className="w-full pl-8 pr-7 py-1.5 bg-[#121216] border border-white/[0.08] focus:border-[#10B981] rounded-lg text-xs text-white placeholder-[#63636E] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5 space-y-0.5">
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-5 text-center text-xs text-[#71717A]">
              {searchQuery ? noMatchText : emptyText}
            </div>
          ) : (
            filteredOptions.map((opt, idx) => {
              const isSelected = opt.value === currentValStr;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => !opt.disabled && setHighlightedIndex(idx)}
                  onClick={() => handleSelectOption(opt)}
                  className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 transition-colors text-xs ${
                    opt.disabled
                      ? 'opacity-40 cursor-not-allowed text-[#71717A]'
                      : isSelected
                        ? 'bg-[#008F4C]/20 text-white border border-[#10B981]/35 font-bold cursor-pointer'
                        : isHighlighted
                          ? 'bg-[#1E1E24] text-white cursor-pointer'
                          : opt.isPlaceholder
                            ? 'text-[#71717A] hover:bg-[#18181D] cursor-pointer'
                            : 'text-[#E4E4E7] hover:bg-[#18181D] hover:text-white cursor-pointer'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="truncate">{opt.label}</span>
                      {opt.badge && (
                        <span className="px-1.5 py-0.5 rounded-md bg-white/[0.08] text-[10px] font-semibold text-[#A1A1AA] shrink-0">
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    {opt.description && (
                      <p className="text-[10px] text-[#A1A1AA] truncate mt-0.5 font-normal">
                        {opt.description}
                      </p>
                    )}
                  </div>
                  {isSelected && !opt.isPlaceholder && (
                    <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    ) : null;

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

        <button
          ref={triggerRef}
          id={selectId}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-label={ariaLabel || label || placeholder}
          disabled={disabled || loading}
          onClick={() => {
            if (!disabled && !loading) setIsOpen((prev) => !prev);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full min-w-0 text-left flex items-center justify-between gap-2 bg-[#18181D] border transition-all focus:outline-none ${sizeClasses} ${
            Icon ? 'pl-10 pr-3' : size === 'sm' ? 'px-2.5' : 'px-3.5'
          } ${
            error
              ? 'border-[#E85432] focus:border-[#E85432] ring-1 ring-[#E85432]/30'
              : isOpen
                ? 'border-[#10B981] bg-[#1E1E24] ring-2 ring-[#10B981]/25'
                : 'border-white/[0.08] hover:border-white/[0.16] focus:border-[#10B981]'
          } ${
            disabled || loading
              ? 'opacity-50 cursor-not-allowed bg-[#1E1E24]'
              : 'cursor-pointer'
          } ${triggerClassName}`}
        >
          <span
            className={`truncate font-bold flex-1 min-w-0 ${
              isShowingPlaceholder ? 'text-[#71717A] font-semibold' : 'text-white'
            }`}
          >
            {loading ? 'Memuat pilihan...' : displayLabel}
          </span>
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 text-[#10B981] animate-spin shrink-0" />
          ) : (
            <ChevronDown
              className={`w-4 h-4 text-[#A1A1AA] shrink-0 transition-transform duration-200 ${
                isOpen ? 'rotate-180 text-[#10B981]' : ''
              }`}
            />
          )}
        </button>

        {/* Native hidden input for HTML5 required form validation parity without showing browser popup */}
        {required && (
          <input
            tabIndex={-1}
            aria-hidden="true"
            name={name || undefined}
            value={currentValStr}
            onChange={() => {}}
            required
            className="sr-only"
          />
        )}
      </div>

      {error && (
        <p className="text-[11px] font-bold text-[#E85432] pl-0.5">{error}</p>
      )}
      {!error && helperText && (
        <p className="text-[10px] text-[#63636E] font-medium pl-1">{helperText}</p>
      )}

      {dropdownPanel && typeof document !== 'undefined' && createPortal(dropdownPanel, document.body)}
    </div>
  );
};

export default NeoSelect;
