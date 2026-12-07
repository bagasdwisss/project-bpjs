import React from 'react';

/**
 * Neo-Dark Bento AI Skeleton Components
 * Obsidian surfaces with subtle dark-shimmer pulses.
 */

export const Skeleton = ({ className = '', ...props }) => (
  <div 
    className={`animate-pulse bg-[#1E1E24] rounded-xl ${className}`} 
    {...props} 
  />
);

export const CardSkeleton = ({ className = '' }) => (
  <div className={`p-5 bg-[#121216] rounded-[20px] border border-white/[0.08] space-y-3 ${className}`}>
    <div className="flex items-center justify-between">
      <Skeleton className="w-8 h-8 rounded-lg" />
      <Skeleton className="w-16 h-5 rounded-full" />
    </div>
    <Skeleton className="w-28 h-4 rounded-md" />
    <Skeleton className="w-36 h-8 rounded-lg" />
    <div className="pt-2 border-t border-white/[0.06] flex justify-between">
      <Skeleton className="w-20 h-3 rounded-md" />
      <Skeleton className="w-12 h-3 rounded-md" />
    </div>
  </div>
);

export const StatRowSkeleton = ({ count = 4, className = '' }) => (
  <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full ${className}`}>
    {Array.from({ length: count }).map((_, i) => (
      <CardSkeleton key={i} />
    ))}
  </div>
);

export const TableSkeleton = ({ rows = 5, cols = 5, title = 'Memuat Data...' }) => (
  <div className="w-full bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
    <div className="p-3 sm:p-4 bg-[#18181D] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
      <Skeleton className="w-24 sm:w-36 h-6 rounded-md" />
      <Skeleton className="w-32 sm:w-48 h-8 rounded-full" />
    </div>
    <div className="overflow-x-auto focus:outline-none" tabIndex={0} role="region" aria-label={title}>
      <table className="min-w-full divide-y divide-white/[0.06]">
        <thead className="bg-[#18181D]">
          <tr>
            {Array.from({ length: cols }).map((_, c) => (
              <th key={c} className="px-5 py-3.5 text-left">
                <Skeleton className="w-20 h-4 rounded-md" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }).map((_, c) => (
                <td key={c} className="px-5 py-4 whitespace-nowrap">
                  <Skeleton className={c === 0 ? 'w-16 h-5 rounded-full' : 'w-24 h-4 rounded-md'} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

export const ListSkeleton = ({ items = 4 }) => (
  <div className="divide-y divide-white/[0.06] bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
    {Array.from({ length: items }).map((_, i) => (
      <div key={i} className="p-4 flex items-center gap-3">
        <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="w-1/3 h-4 rounded-md" />
          <Skeleton className="w-3/4 h-3 rounded-md" />
        </div>
        <Skeleton className="w-16 h-3 rounded-md shrink-0" />
      </div>
    ))}
  </div>
);

export const DashboardSkeleton = () => (
  <div className="space-y-4 w-full animate-in fade-in duration-200">
    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
      <div className="space-y-2">
        <Skeleton className="w-56 h-7 rounded-lg" />
        <Skeleton className="w-72 h-4 rounded-md" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="w-28 h-9 rounded-full" />
        <Skeleton className="w-28 h-9 rounded-full" />
      </div>
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
      <CardSkeleton />
      <CardSkeleton />
      <CardSkeleton />
      <div className="lg:row-span-2 bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-4">
        <Skeleton className="w-32 h-5 rounded-md" />
        <Skeleton className="w-full h-40 rounded-xl" />
        <Skeleton className="w-full h-24 rounded-xl" />
      </div>
      <div className="lg:col-span-2 bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-4">
        <Skeleton className="w-40 h-5 rounded-md" />
        <Skeleton className="w-full h-48 rounded-xl" />
      </div>
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-3">
        <Skeleton className="w-36 h-5 rounded-md" />
        <Skeleton className="w-full h-44 rounded-xl" />
      </div>
    </div>
  </div>
);

export default Skeleton;
