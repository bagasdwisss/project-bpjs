// src/components/Common/Input.jsx
import React from 'react';

export const Input = ({
  label,
  error,
  helperText,
  id,
  type = 'text',
  className = '',
  containerClassName = '',
  required = false,
  ...props
}) => {
  return (
    <div className={`space-y-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-[#A1A1AA]">
          {label} {required && <span className="text-[#E85432]">*</span>}
        </label>
      )}
      <input
        id={id}
        type={type}
        required={required}
        className={`w-full px-4 py-2.5 bg-[#18181D] border rounded-xl text-sm text-white placeholder-[#63636E] transition-all focus:outline-none focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 ${
          error ? 'border-[#E85432] focus:border-[#E85432] focus:ring-[#E85432]/25' : 'border-white/[0.1]'
        } ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-[#E85432] mt-1">{error}</p>}
      {helperText && !error && <p className="text-xs text-[#63636E] mt-1">{helperText}</p>}
    </div>
  );
};

export default Input;
