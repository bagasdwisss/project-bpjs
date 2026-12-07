// src/components/Common/Button.jsx
import React from 'react';

export const Button = ({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  onClick,
  className = '',
  ...props
}) => {
  const baseClasses = 'inline-flex items-center justify-center gap-2 font-semibold rounded-full transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] cursor-pointer whitespace-nowrap shrink-0 keep-surface';
  
  const variants = {
    primary: 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B] shadow-[0_0_16px_rgba(16,185,129,0.22)]',
    secondary: 'bg-[#1E1E24] hover:bg-white/10 text-white border border-white/[0.1]',
    ai: 'bg-gradient-to-br from-[#A78BFA] to-[#7C3AED] hover:brightness-110 text-white shadow-[0_0_20px_rgba(139,92,246,0.35)]',
    pink: 'bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 text-[#DDD6FE] border border-[#8B5CF6]/40',
    yellow: 'bg-[#F59E0B]/20 hover:bg-[#F59E0B]/30 text-[#FDE68A] border border-[#F59E0B]/40',
    green: 'bg-[#10B981]/20 hover:bg-[#10B981]/30 text-[#6EE7B7] border border-[#10B981]/40',
    blue: 'bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 text-[#DDD6FE] border border-[#8B5CF6]/40',
    danger: 'bg-[#E85432] hover:bg-[#d64524] text-white shadow-[0_0_14px_rgba(232,84,50,0.3)]',
    success: 'bg-[#008F4C] hover:bg-[#10B981] text-white hover:text-[#09090B]',
    outline: 'border border-white/[0.14] hover:bg-[#1E1E24] text-white',
    ghost: 'hover:bg-[#1E1E24] text-[#A1A1AA] hover:text-white'
  };

  const sizes = {
    sm: 'px-3.5 py-1.5 text-xs',
    md: 'px-5 py-2.5 text-xs sm:text-sm',
    lg: 'px-7 py-3 text-sm sm:text-base'
  };

  const isDisabled = disabled || loading;
  const disabledClasses = isDisabled ? 'opacity-45 cursor-not-allowed pointer-events-none' : '';

  return (
    <button
      type={type}
      disabled={isDisabled}
      onClick={onClick}
      className={`${baseClasses} ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${disabledClasses} ${className}`}
      {...props}
    >
      {loading && (
        <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0" aria-hidden="true" />
      )}
      {children}
    </button>
  );
};

export default Button;
