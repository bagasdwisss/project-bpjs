import React from 'react';

/**
 * Neo-Dark Bento AI Skeleton Loading System
 * Obsidian shimmer surfaces (#121216 / #18181D / #1E1E24) with layout-matched geometry
 * to eliminate Cumulative Layout Shift (CLS) and spinners across every page.
 */

export const Skeleton = ({ className = '', ...props }) => (
  <div
    aria-hidden="true"
    className={`skeleton-shimmer rounded-xl ${className}`}
    {...props}
  />
);

export const BentoHeaderSkeleton = ({ withActions = true, className = '' }) => (
  <div className={`bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 ${className}`}>
    <div className="space-y-2.5 flex-1 min-w-0">
      <div className="flex items-center gap-2">
        <Skeleton className="w-8 h-8 rounded-full shrink-0" />
        <Skeleton className="w-36 h-3.5 rounded-md" />
      </div>
      <Skeleton className="w-56 sm:w-72 h-7 rounded-lg" />
      <Skeleton className="w-full max-w-md h-3.5 rounded-md" />
    </div>
    {withActions && (
      <div className="flex items-center gap-2.5 shrink-0">
        <Skeleton className="w-28 h-10 rounded-full" />
        <Skeleton className="w-32 h-10 rounded-full" />
      </div>
    )}
  </div>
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
  <div className={`grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 w-full ${className}`}>
    {Array.from({ length: count }).map((_, i) => (
      <CardSkeleton key={i} />
    ))}
  </div>
);

export const TableSkeleton = ({ rows = 5, cols = 5, title = 'Memuat Data...' }) => (
  <div className="w-full bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
    <div className="p-3 sm:p-4 bg-[#18181D] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
      <Skeleton className="w-28 sm:w-40 h-6 rounded-md" />
      <Skeleton className="w-36 sm:w-52 h-8 rounded-full" />
    </div>
    <div className="overflow-x-auto focus:outline-none" tabIndex={0} role="region" aria-label={title}>
      <table className="min-w-full divide-y divide-white/[0.06]">
        <thead className="bg-[#18181D]">
          <tr>
            {Array.from({ length: cols }).map((_, c) => (
              <th key={c} className="px-5 py-3.5 text-left">
                <Skeleton className="w-20 h-3.5 rounded-md" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }).map((_, c) => (
                <td key={c} className="px-5 py-4 whitespace-nowrap">
                  <Skeleton className={c === 0 ? 'w-20 h-5 rounded-full' : c === cols - 1 ? 'w-16 h-7 rounded-lg' : 'w-28 h-4 rounded-md'} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

export const ListSkeleton = ({ items = 4, className = '' }) => (
  <div className={`divide-y divide-white/[0.06] bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden ${className}`}>
    {Array.from({ length: items }).map((_, i) => (
      <div key={i} className="p-4 flex items-center gap-3">
        <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
        <div className="flex-1 space-y-2 min-w-0">
          <Skeleton className="w-1/3 h-4 rounded-md" />
          <Skeleton className="w-3/4 h-3 rounded-md" />
        </div>
        <Skeleton className="w-16 h-6 rounded-full shrink-0" />
      </div>
    ))}
  </div>
);

export const DashboardSkeleton = () => (
  <div className="space-y-4 w-full animate-in fade-in duration-150">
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

    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      <CardSkeleton />
      <CardSkeleton />
      <CardSkeleton className="md:col-span-2 xl:col-span-1" />
      <div className="md:col-span-2 xl:col-span-1 xl:row-span-2 bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-4">
        <Skeleton className="w-32 h-5 rounded-md" />
        <Skeleton className="w-full h-40 rounded-xl" />
        <Skeleton className="w-full h-24 rounded-xl" />
      </div>
      <div className="md:col-span-2 bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-4">
        <Skeleton className="w-40 h-5 rounded-md" />
        <Skeleton className="w-full h-48 rounded-xl" />
      </div>
      <div className="md:col-span-2 xl:col-span-1 bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-3">
        <Skeleton className="w-36 h-5 rounded-md" />
        <Skeleton className="w-full h-44 rounded-xl" />
      </div>
    </div>
  </div>
);

export const TablePageSkeleton = ({ stats = 4, rows = 6, cols = 5, withHeader = true }) => (
  <div className="space-y-5 w-full animate-in fade-in duration-150">
    {withHeader && <BentoHeaderSkeleton />}
    {stats > 0 && <StatRowSkeleton count={stats} />}
    <TableSkeleton rows={rows} cols={cols} />
  </div>
);

export const ChartAnalyticsSkeleton = ({ withHeader = true }) => (
  <div className="space-y-5 w-full animate-in fade-in duration-150">
    {withHeader && <BentoHeaderSkeleton withActions={false} />}
    <StatRowSkeleton count={4} />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="w-44 h-5 rounded-md" />
            <Skeleton className="w-20 h-6 rounded-full" />
          </div>
          <Skeleton className="w-full h-56 rounded-xl" />
        </div>
      ))}
    </div>
  </div>
);

export const FormPageSkeleton = ({ sections = 2, fieldsPerSection = 4, withHeader = true }) => (
  <div className="space-y-5 w-full animate-in fade-in duration-150">
    {withHeader && <BentoHeaderSkeleton />}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {Array.from({ length: sections }).map((_, s) => (
        <div key={s} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-white/[0.06]">
            <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="w-40 h-4 rounded-md" />
              <Skeleton className="w-56 h-3 rounded-md" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {Array.from({ length: fieldsPerSection }).map((_, f) => (
              <div key={f} className="space-y-2">
                <Skeleton className="w-24 h-3 rounded-md" />
                <Skeleton className="w-full h-11 rounded-xl" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const CalendarSkeleton = ({ withHeader = true }) => (
  <div className="space-y-5 w-full animate-in fade-in duration-150">
    {withHeader && <BentoHeaderSkeleton />}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="w-44 h-7 rounded-lg" />
        <div className="flex gap-2">
          <Skeleton className="w-9 h-9 rounded-xl" />
          <Skeleton className="w-20 h-9 rounded-xl" />
          <Skeleton className="w-9 h-9 rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={`d-${i}`} className="h-7 rounded-lg" />
        ))}
        {Array.from({ length: 35 }).map((_, i) => (
          <Skeleton key={`c-${i}`} className="h-20 sm:h-24 rounded-xl" />
        ))}
      </div>
    </div>
  </div>
);

export const ForumSkeleton = ({ withHeader = true }) => (
  <div className="space-y-5 w-full animate-in fade-in duration-150">
    {withHeader && <BentoHeaderSkeleton />}
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-5 space-y-3">
        <ListSkeleton items={5} />
      </div>
      <div className="lg:col-span-7 bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-white/[0.06]">
          <Skeleton className="w-10 h-10 rounded-full shrink-0" />
          <div className="space-y-1.5 flex-1">
            <Skeleton className="w-48 h-5 rounded-md" />
            <Skeleton className="w-32 h-3 rounded-md" />
          </div>
        </div>
        <Skeleton className="w-full h-24 rounded-xl" />
        <div className="space-y-3 pt-2">
          <Skeleton className="w-5/6 h-16 rounded-xl" />
          <Skeleton className="w-4/6 h-16 rounded-xl ml-auto" />
        </div>
      </div>
    </div>
  </div>
);

export const AttendanceSkeleton = () => (
  <div className="space-y-6 w-full animate-in fade-in duration-150">
    <BentoHeaderSkeleton withActions={false} />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="w-32 h-5 rounded-full" />
          <Skeleton className="w-24 h-6 rounded-full" />
        </div>
        <Skeleton className="w-44 h-12 rounded-xl mx-auto" />
        <Skeleton className="w-full h-36 rounded-2xl" />
        <Skeleton className="w-full h-12 rounded-xl" />
      </div>
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 sm:p-6 space-y-4">
        <Skeleton className="w-44 h-5 rounded-md" />
        <Skeleton className="w-full h-48 rounded-2xl" />
        <Skeleton className="w-full h-12 rounded-xl" />
      </div>
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
      <ListSkeleton items={4} />
      <ListSkeleton items={4} />
    </div>
  </div>
);

export const DetailCardSkeleton = ({ className = '' }) => (
  <div className={`w-full max-w-md mx-auto my-4 bg-[#121216] border border-white/[0.08] rounded-[24px] p-6 space-y-4 animate-in fade-in duration-150 ${className}`}>
    <div className="flex items-center gap-3 pb-4 border-b border-white/[0.08]">
      <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
      <div className="space-y-2 flex-1">
        <Skeleton className="w-40 h-5 rounded-md" />
        <Skeleton className="w-28 h-3.5 rounded-md" />
      </div>
    </div>
    <Skeleton className="w-full h-24 rounded-2xl" />
    <Skeleton className="w-48 h-48 rounded-2xl mx-auto" />
    <div className="grid grid-cols-2 gap-3">
      <Skeleton className="h-14 rounded-xl" />
      <Skeleton className="h-14 rounded-xl" />
    </div>
  </div>
);

export const BrochureGridSkeleton = ({ count = 6 }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 w-full animate-in fade-in duration-150">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
        <Skeleton className="w-full h-40 rounded-none" />
        <div className="p-5 space-y-3">
          <Skeleton className="w-24 h-5 rounded-full" />
          <Skeleton className="w-4/5 h-5 rounded-md" />
          <Skeleton className="w-full h-10 rounded-lg" />
          <Skeleton className="w-full h-10 rounded-xl" />
        </div>
      </div>
    ))}
  </div>
);

export const ChatSkeleton = ({ items = 4 }) => (
  <div className="space-y-3 p-4 animate-in fade-in duration-150">
    {Array.from({ length: items }).map((_, i) => (
      <div key={i} className={`flex items-end gap-2.5 ${i % 2 === 1 ? 'justify-end' : ''}`}>
        {i % 2 === 0 && <Skeleton className="w-8 h-8 rounded-full shrink-0" />}
        <Skeleton className={`h-14 rounded-2xl ${i % 2 === 1 ? 'w-3/5' : 'w-2/3'}`} />
      </div>
    ))}
  </div>
);

export const PageShellSkeleton = ({ children }) => (
  <div className="flex h-screen supports-[height:100dvh]:h-dvh bg-[#09090B] text-white overflow-hidden">
    {/* Desktop Sidebar Skeleton (Full-height match to Sidebar.jsx) */}
    <aside className="hidden lg:flex w-64 shrink-0 h-full bg-[#121216] border-r border-white/[0.08] flex-col justify-between overflow-hidden">
      <div className="flex flex-col flex-1 min-h-0">
        {/* Top Brand Header */}
        <div className="px-5 pt-5 pb-4 flex items-center gap-2.5 border-b border-white/[0.08] shrink-0">
          <Skeleton className="w-8 h-8 rounded-xl shrink-0" />
          <Skeleton className="w-20 h-5 rounded-md" />
          <Skeleton className="w-12 h-4 rounded-full" />
        </div>

        {/* User Mini Card */}
        <div className="px-4 py-3.5 border-b border-white/[0.08] shrink-0">
          <div className="p-2.5 rounded-xl bg-[#18181D] border border-white/[0.06] flex items-center gap-3">
            <Skeleton className="w-9 h-9 rounded-full shrink-0" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <Skeleton className="w-24 h-3.5 rounded-md" />
              <div className="flex items-center gap-1.5">
                <Skeleton className="w-14 h-3.5 rounded-full" />
                <Skeleton className="w-10 h-3 rounded-md" />
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Sections (General & Tools) filling full viewport height */}
        <nav className="px-3 py-4 space-y-5 flex-1 min-h-0 overflow-hidden">
          <div>
            <div className="px-3 mb-2">
              <Skeleton className="w-14 h-2.5 rounded-md" />
            </div>
            <div className="space-y-1.5">
              {['w-24', 'w-28', 'w-32', 'w-28', 'w-36', 'w-28', 'w-24', 'w-28'].map((w, i) => (
                <div key={`gen-${i}`} className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.02]">
                  <Skeleton className="w-4 h-4 rounded-md shrink-0" />
                  <Skeleton className={`${w} h-3.5 rounded-md`} />
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="px-3 mb-2">
              <Skeleton className="w-11 h-2.5 rounded-md" />
            </div>
            <div className="space-y-1.5">
              {['w-32', 'w-28', 'w-24', 'w-28', 'w-24', 'w-32'].map((w, i) => (
                <div key={`tool-${i}`} className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl bg-white/[0.02]">
                  <Skeleton className="w-4 h-4 rounded-md shrink-0" />
                  <Skeleton className={`${w} h-3.5 rounded-md`} />
                </div>
              ))}
            </div>
          </div>
        </nav>
      </div>

      {/* Bottom Logout Footer */}
      <div className="p-3.5 border-t border-white/[0.08] shrink-0">
        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-[#18181D]/60">
          <div className="flex items-center gap-2.5">
            <Skeleton className="w-4 h-4 rounded-md shrink-0" />
            <Skeleton className="w-24 h-3.5 rounded-md" />
          </div>
          <Skeleton className="w-3.5 h-3.5 rounded-md shrink-0" />
        </div>
      </div>
    </aside>

    {/* Main Area Skeleton */}
    <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
      <header className="h-16 bg-[#09090B] border-b border-white/[0.08] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
        <Skeleton className="w-48 sm:w-80 h-9 rounded-full" />
        <div className="flex items-center gap-2.5">
          <Skeleton className="w-9 h-9 rounded-full" />
          <Skeleton className="w-24 h-9 rounded-full" />
        </div>
      </header>
      <main className="flex-1 overflow-hidden px-3 sm:px-6 pt-4 sm:pt-6 pb-24">
        <div className="max-w-[1440px] mx-auto w-full min-w-0">
          {children || <DashboardSkeleton />}
        </div>
      </main>
    </div>
  </div>
);

export default Skeleton;
