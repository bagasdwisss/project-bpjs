// src/components/Common/Card.jsx
import React from 'react';

export const Card = ({ 
  children, 
  title, 
  subtitle, 
  action, 
  variant = 'dark', 
  interactive = false,
  className = '', 
  headerClassName = '', 
  bodyClassName = '', 
  watermark = null,
  ...props 
}) => {
  const variantStyles = {
    dark: 'bg-[#121216] border border-white/[0.08] text-white',
    white: 'bg-[#121216] border border-white/[0.08] text-white',
    nested: 'bg-[#18181D] border border-white/[0.08] text-white',
    ai: 'bento-ai-spotlight text-white',
    yellow: 'bg-[#121216] border border-[#F59E0B]/30 text-white',
    pink: 'bg-[#121216] border border-[#E85432]/30 text-white',
    green: 'bg-[#121216] border border-[#10B981]/30 text-white',
    blue: 'bg-[#121216] border border-[#8B5CF6]/30 text-white',
    pitch: 'bg-[#09090B] border border-white/[0.08] text-white'
  };

  return (
    <div 
      className={`group rounded-[20px] relative overflow-hidden transition-all duration-200 ${interactive ? 'hover:border-white/[0.16]' : ''} ${variantStyles[variant] || variantStyles.dark} ${className}`} 
      {...props}
    >
      {watermark && (
        <div className="absolute right-3 -bottom-4 pointer-events-none select-none opacity-10 transform translate-x-2 transition-transform duration-300 group-hover:scale-105">
          {watermark}
        </div>
      )}

      {(title || subtitle || action) && (
        <div className={`px-4 sm:px-5 pt-4 sm:pt-5 pb-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 border-b border-white/[0.08] ${headerClassName}`}>
          <div className="min-w-0 flex-1">
            {title && <h3 className="text-sm sm:text-[15px] font-medium tracking-tight text-white truncate">{title}</h3>}
            {subtitle && <p className="text-xs text-[#A1A1AA] mt-0.5 truncate">{subtitle}</p>}
          </div>
          {action && <div className="shrink-0 sm:ml-4">{action}</div>}
        </div>
      )}
      <div className={`p-4 sm:p-5 ${bodyClassName}`}>{children}</div>
    </div>
  );
};

export default Card;
