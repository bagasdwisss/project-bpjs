import React from 'react';
import { Skeleton } from './Skeleton';

/**
 * 1:1 Layout-Matched Page Skeleton Catalog
 * Every skeleton below mirrors the exact outer spacing, header geometry, stat grids,
 * tabs/filters, breakpoints, card heights, and table column counts of its real page
 * so route transitions (Suspense) and data fetching produce near-zero layout shift (CLS ≈ 0).
 */

/* ============================================================================
 * SHARED PRECISION BUILDING BLOCKS
 * ========================================================================== */

export const UnboxedHeaderSkeleton = ({
  eyebrow = false,
  titleWidth = 'w-56 sm:w-72',
  subtitleWidth = 'w-72 sm:w-96',
  actions = [],
  className = ''
}) => (
  <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${className}`}>
    <div className="space-y-2 min-w-0">
      {eyebrow && <Skeleton className="w-40 h-5 rounded-full" />}
      <Skeleton className={`${titleWidth} max-w-full h-7 sm:h-8 rounded-lg`} />
      <Skeleton className={`${subtitleWidth} max-w-full h-3.5 rounded-md`} />
    </div>
    {actions.length > 0 && (
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {actions.map((w, idx) => (
          <Skeleton key={idx} className={`${w} h-10 rounded-full`} />
        ))}
      </div>
    )}
  </div>
);

export const BoxedHeaderSkeleton = ({
  tint = 'bg-[#121216] border-white/[0.08]',
  badgeWidth = 'w-40',
  titleWidth = 'w-56 sm:w-80',
  subtitleWidth = 'w-full max-w-lg',
  actions = [],
  bottomSlot = null
}) => (
  <div className={`rounded-[20px] border p-4 sm:p-6 ${tint}`}>
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="space-y-2.5 flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <Skeleton className="w-7 h-7 rounded-full shrink-0" />
          <Skeleton className={`${badgeWidth} h-4 rounded-full`} />
        </div>
        <Skeleton className={`${titleWidth} max-w-full h-7 sm:h-8 rounded-lg`} />
        <Skeleton className={`${subtitleWidth} h-3.5 rounded-md`} />
      </div>
      {actions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions.map((w, idx) => (
            <Skeleton key={idx} className={`${w} h-10 rounded-full`} />
          ))}
        </div>
      )}
    </div>
    {bottomSlot}
  </div>
);

/**
 * Frameless/inline table skeleton designed to sit directly inside an existing
 * `rounded-[20px] border` table card (prevents double-border & phantom toolbar headers).
 */
export const DataTableRowsSkeleton = ({
  rows = 6,
  cols = 6,
  minWidthClass = 'min-w-[760px]',
  withCardWrapper = false,
  withHeaderBar = false,
  withSearchBar = false,
  title = 'Memuat data...'
}) => {
  const tableEl = (
    <div className="overflow-x-auto focus:outline-none" tabIndex={0} role="region" aria-label={title}>
      <table className={`w-full ${minWidthClass} divide-y divide-white/[0.06]`}>
        <thead className="bg-[#18181D]">
          <tr>
            {Array.from({ length: cols }).map((_, c) => (
              <th key={c} className="px-4 sm:px-5 py-3.5 text-left">
                <Skeleton className={c === 0 ? 'w-20 h-3 rounded-md' : c === cols - 1 ? 'w-14 h-3 rounded-md ml-auto' : 'w-24 h-3 rounded-md'} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06] bg-[#121216]">
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }).map((_, c) => (
                <td key={c} className="px-4 sm:px-5 py-3.5 whitespace-nowrap">
                  {c === 0 ? (
                    <div className="space-y-1.5">
                      <Skeleton className="w-28 h-4 rounded-md" />
                      <Skeleton className="w-20 h-3 rounded-md" />
                    </div>
                  ) : c === cols - 1 ? (
                    <div className="flex items-center justify-end gap-1.5">
                      <Skeleton className="w-8 h-8 rounded-lg" />
                      <Skeleton className="w-8 h-8 rounded-lg" />
                    </div>
                  ) : c === cols - 2 ? (
                    <Skeleton className="w-20 h-6 rounded-full" />
                  ) : (
                    <Skeleton className="w-24 h-4 rounded-md" />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  if (!withCardWrapper) return tableEl;

  return (
    <div className="w-full bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
      {withHeaderBar && (
        <div className="px-4 sm:px-5 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1.5">
            <Skeleton className="w-44 h-4 rounded-md" />
            <Skeleton className="w-56 h-3 rounded-md" />
          </div>
          <Skeleton className="w-24 h-7 rounded-full" />
        </div>
      )}
      {withSearchBar && (
        <div className="px-4 sm:px-5 py-3 border-b border-white/[0.08]">
          <Skeleton className="w-full max-w-sm h-9 rounded-full" />
        </div>
      )}
      {tableEl}
    </div>
  );
};

/* ============================================================================
 * 1. ROLE DASHBOARDS (Exact 3-Row 4-Col Neo-Dark Bento AI Grids)
 * ========================================================================== */

const BentoDashboardGridSkeleton = ({ variant = 'participant' }) => {
  const headerActions =
    variant === 'participant'
      ? ['w-32', 'w-28', 'w-32', 'w-10']
      : variant === 'coordinator'
        ? ['w-28', 'w-28', 'w-36']
        : ['w-28', 'w-36'];

  return (
    <div className={`${variant === 'admin' ? 'space-y-6' : 'space-y-4 sm:space-y-5'} w-full min-w-0 animate-in fade-in duration-150`}>
      {/* Unboxed Bento Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-1">
        <div className="space-y-2 min-w-0">
          <Skeleton className="w-60 sm:w-80 h-6 sm:h-7 rounded-lg" />
          <Skeleton className="w-72 sm:w-[440px] max-w-full h-3.5 rounded-md" />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {headerActions.map((w, i) => (
            <Skeleton key={i} className={`${w} h-9 rounded-full`} />
          ))}
        </div>
      </div>

      {/* Exact 3-Row 4-Column Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        {/* Row 1, Col 1: KPI 1 */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-5 flex flex-col justify-between gap-3 min-h-[168px]">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-28 h-3.5 rounded-md" />
            <Skeleton className="w-16 h-5 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="w-24 h-10 rounded-lg" />
            <Skeleton className="w-40 h-3 rounded-md" />
          </div>
          <Skeleton className="w-full h-1.5 rounded-full" />
        </div>

        {/* Row 1, Col 2: KPI 2 */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-5 flex flex-col justify-between gap-3 min-h-[168px]">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-28 h-3.5 rounded-md" />
            <Skeleton className="w-16 h-5 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="w-28 h-10 rounded-lg" />
            <Skeleton className="w-36 h-3 rounded-md" />
          </div>
          <Skeleton className="w-24 h-3.5 rounded-md" />
        </div>

        {/* Row 1, Col 3: KPI 3 */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-5 md:col-span-2 xl:col-span-1 flex flex-col justify-between gap-3 min-h-[168px]">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-28 h-3.5 rounded-md" />
            <Skeleton className="w-16 h-5 rounded-full" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-3">
            <div className="space-y-1.5">
              <Skeleton className="w-20 h-9 rounded-lg" />
              <Skeleton className="w-36 h-3 rounded-md" />
            </div>
            {variant !== 'admin' && (
              <div className="p-3 rounded-xl bg-[#18181D] border border-white/[0.06] space-y-2">
                <Skeleton className="w-24 h-3 rounded-md" />
                <Skeleton className="w-full h-3 rounded-md" />
              </div>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <Skeleton className="h-2 rounded-full" />
            <Skeleton className="h-2 rounded-full" />
            <Skeleton className="h-2 rounded-full" />
          </div>
        </div>

        {/* Row 1-2, Col 4: Tall Right Feature Panel (row-span-2) */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-5 md:col-span-2 xl:col-span-1 xl:row-span-2 flex flex-col justify-between gap-3.5 min-h-[460px]">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-36 h-4 rounded-md" />
            <Skeleton className="w-16 h-5 rounded-full" />
          </div>
          <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.06] space-y-2.5">
            <Skeleton className="w-28 h-3 rounded-md mx-auto" />
            <Skeleton className="w-40 h-10 rounded-lg mx-auto" />
            <Skeleton className="w-32 h-3 rounded-md mx-auto" />
          </div>
          <div className="p-3.5 rounded-xl bg-[#18181D] border border-white/[0.06] space-y-2.5 flex-1">
            <Skeleton className="w-44 h-4 rounded-md" />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
            <Skeleton className="w-full h-14 rounded-lg" />
          </div>
          <Skeleton className="w-full h-11 rounded-xl" />
        </div>

        {/* Row 2, Cols 1-2: Wide GlowingLineChart (height=196) */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-5 md:col-span-2 flex flex-col justify-between gap-4 min-h-[280px]">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5">
              <Skeleton className="w-44 h-4 rounded-md" />
              <Skeleton className="w-56 h-3 rounded-md" />
            </div>
            <Skeleton className="w-20 h-6 rounded-full" />
          </div>
          <Skeleton className="w-full h-[196px] rounded-xl" />
        </div>

        {/* Row 2, Col 3: SegmentedBarComparison / KPI Breakdown */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-5 flex flex-col justify-between gap-3.5 min-h-[280px]">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-32 h-4 rounded-md" />
            <Skeleton className="w-12 h-3.5 rounded-md" />
          </div>
          <div className="space-y-3 flex-1 flex flex-col justify-center">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex justify-between">
                  <Skeleton className="w-24 h-3 rounded-md" />
                  <Skeleton className="w-14 h-3 rounded-md" />
                </div>
                <Skeleton className="w-full h-2.5 rounded-full" />
              </div>
            ))}
          </div>
        </div>

        {/* Row 3, Col 1: AI Spotlight Card */}
        <div className="bg-[#8B5CF6]/10 border border-[#8B5CF6]/25 rounded-[20px] p-5 flex flex-col justify-between gap-4 min-h-[248px]">
          <Skeleton className="w-28 h-5 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="w-44 h-5 rounded-md" />
            <Skeleton className="w-full h-3.5 rounded-md" />
            <Skeleton className="w-5/6 h-3.5 rounded-md" />
          </div>
          <Skeleton className="w-full h-10 rounded-xl" />
        </div>

        {/* Row 3, Cols 2-3: Dual Nested Panel (Donut/List or ID/Cert) */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-5 md:col-span-2 flex flex-col justify-between gap-4 min-h-[248px]">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-44 h-4 rounded-md" />
            <Skeleton className="w-20 h-3.5 rounded-md" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 flex-1 items-center">
            <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.06] h-full min-h-[164px] flex flex-col justify-center items-center gap-3">
              {variant === 'participant' ? (
                <div className="w-full space-y-2.5">
                  <Skeleton className="w-28 h-4 rounded-md" />
                  <Skeleton className="w-full h-3 rounded-md" />
                  <Skeleton className="w-3/4 h-3 rounded-md" />
                  <Skeleton className="w-full h-9 rounded-lg mt-2" />
                </div>
              ) : (
                <Skeleton className="w-32 h-32 rounded-full" />
              )}
            </div>
            <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.06] h-full min-h-[164px] space-y-2.5 flex flex-col justify-between">
              <Skeleton className="w-32 h-4 rounded-md" />
              <div className="space-y-2">
                <Skeleton className="w-full h-3.5 rounded-md" />
                <Skeleton className="w-5/6 h-3.5 rounded-md" />
                <Skeleton className="w-2/3 h-3.5 rounded-md" />
              </div>
              <Skeleton className="w-full h-8 rounded-lg" />
            </div>
          </div>
        </div>

        {/* Row 3, Col 4: Radial Gauge Card */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-5 md:col-span-2 xl:col-span-1 flex flex-col justify-between items-center gap-3 min-h-[248px]">
          <div className="w-full flex items-center justify-between">
            <Skeleton className="w-28 h-4 rounded-md" />
            <Skeleton className="w-16 h-5 rounded-full" />
          </div>
          <Skeleton className="w-36 h-36 rounded-full" />
          <Skeleton className="w-28 h-3.5 rounded-md" />
        </div>
      </div>
    </div>
  );
};

export const ParticipantDashboardSkeleton = () => <BentoDashboardGridSkeleton variant="participant" />;
export const CoordinatorDashboardSkeleton = () => <BentoDashboardGridSkeleton variant="coordinator" />;
export const AdminDashboardSkeleton = () => <BentoDashboardGridSkeleton variant="admin" />;

/* ============================================================================
 * 2. PARTICIPANT PAGES (1:1 Geometry Match)
 * ========================================================================== */

export const ParticipantAttendanceSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    {/* Unboxed Header with 2 rounded-xl utility buttons */}
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-2 min-w-0">
        <Skeleton className="w-60 sm:w-72 h-7 sm:h-8 rounded-lg" />
        <Skeleton className="w-72 sm:w-96 max-w-full h-3.5 rounded-md" />
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Skeleton className="w-36 h-10 rounded-xl" />
        <Skeleton className="w-36 h-10 rounded-xl" />
      </div>
    </div>

    {/* 2-Tab Bar */}
    <div className="flex flex-col sm:flex-row gap-2 border-b border-white/[0.08] pb-2">
      <Skeleton className="w-full sm:w-44 h-10 rounded-xl" />
      <Skeleton className="w-full sm:w-48 h-10 rounded-xl" />
    </div>

    {/* Row 1: Clock/GPS Card & Selfie/Notes Card */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-stretch">
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="w-36 h-6 rounded-full" />
          <Skeleton className="w-24 h-6 rounded-full" />
        </div>
        <div className="py-3 flex flex-col items-center gap-2">
          <Skeleton className="w-48 sm:w-56 h-12 sm:h-14 rounded-xl" />
          <Skeleton className="w-44 h-3.5 rounded-md" />
        </div>
        <Skeleton className="w-full h-20 rounded-xl" />
        <Skeleton className="w-full h-20 rounded-xl" />
        <Skeleton className="w-full h-20 rounded-xl" />
        <Skeleton className="w-full h-12 rounded-xl" />
      </div>

      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="w-48 h-5 rounded-md" />
          <Skeleton className="w-24 h-6 rounded-full" />
        </div>
        <Skeleton className="w-full flex-1 min-h-[280px] rounded-xl" />
        <div className="space-y-2">
          <Skeleton className="w-40 h-3.5 rounded-md" />
          <Skeleton className="w-full h-24 rounded-xl" />
        </div>
      </div>
    </div>

    {/* Row 2: Attendance History & Upcoming Holidays */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 items-stretch">
      {[0, 1].map((col) => (
        <div key={col} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <div className="space-y-1.5">
              <Skeleton className="w-44 h-4 rounded-md" />
              <Skeleton className="w-56 h-3 rounded-md" />
            </div>
            <Skeleton className="w-20 h-6 rounded-full" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="p-3.5 rounded-xl bg-[#18181D] border border-white/[0.06] flex items-center justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="w-36 h-4 rounded-md" />
                  <Skeleton className="w-52 h-3 rounded-md" />
                </div>
                <Skeleton className="w-16 h-6 rounded-full shrink-0" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const ParticipantScoresSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton titleWidth="w-56 sm:w-72" subtitleWidth="w-72 sm:w-96" actions={['w-36']} />

    {/* Certificate Status Banner */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 flex-1">
        <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
        <div className="space-y-2 flex-1">
          <Skeleton className="w-52 h-5 rounded-md" />
          <Skeleton className="w-72 max-w-full h-3.5 rounded-md" />
        </div>
      </div>
      <div className="flex gap-2 shrink-0">
        <Skeleton className="w-28 h-10 rounded-full" />
        <Skeleton className="w-32 h-10 rounded-full" />
      </div>
    </div>

    {/* 3 Stat Cards (md:grid-cols-3) */}
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
      {[0, 1, 2].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-3 min-h-[164px]">
          <div className="flex items-center justify-between">
            <Skeleton className="w-32 h-3.5 rounded-md" />
            <Skeleton className="w-9 h-9 rounded-xl" />
          </div>
          <Skeleton className="w-24 h-10 rounded-lg" />
          <div className="pt-3 border-t border-white/[0.06] flex justify-between">
            <Skeleton className="w-28 h-3 rounded-md" />
            <Skeleton className="w-16 h-3 rounded-md" />
          </div>
        </div>
      ))}
    </div>

    {/* Filter Card (sm:grid-cols-2) */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
      <Skeleton className="w-40 h-4 rounded-md" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Skeleton className="w-24 h-3 rounded-md" />
          <Skeleton className="w-full h-11 rounded-xl" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="w-24 h-3 rounded-md" />
          <Skeleton className="w-full h-11 rounded-xl" />
        </div>
      </div>
    </div>

    {/* Module Averages Card (xl:grid-cols-4) */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
      <Skeleton className="w-48 h-5 rounded-md" />
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="p-4 rounded-[18px] bg-[#18181D] border border-white/[0.06] space-y-3">
            <Skeleton className="w-28 h-4 rounded-md" />
            <Skeleton className="w-20 h-8 rounded-lg" />
            <Skeleton className="w-full h-2 rounded-full" />
          </div>
        ))}
      </div>
    </div>

    {/* Detail List Card */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08]">
        <Skeleton className="w-44 h-5 rounded-md" />
      </div>
      <div className="divide-y divide-white/[0.06]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2 flex-1">
              <Skeleton className="w-48 h-5 rounded-md" />
              <Skeleton className="w-80 max-w-full h-3.5 rounded-md" />
              <Skeleton className="w-36 h-3 rounded-md" />
            </div>
            <Skeleton className="w-20 h-10 rounded-xl shrink-0" />
          </div>
        ))}
      </div>
    </div>

    {/* Performance Summary Card */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
      <Skeleton className="w-44 h-5 rounded-md" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
    </div>
  </div>
);

export const ParticipantCalendarSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton titleWidth="w-56 sm:w-72" subtitleWidth="w-72 sm:w-96" actions={['w-28', 'w-36']} />

    {/* 4 Stat Cards */}
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5 min-h-[112px]">
          <Skeleton className="w-24 h-3.5 rounded-md" />
          <Skeleton className="w-16 h-8 rounded-lg" />
          <Skeleton className="w-28 h-3 rounded-md" />
        </div>
      ))}
    </div>

    {/* Controls Bar */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Skeleton className="w-32 h-9 rounded-full" />
        <Skeleton className="w-32 h-9 rounded-full" />
        <Skeleton className="w-28 h-9 rounded-full" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="w-9 h-9 rounded-xl" />
        <Skeleton className="w-36 h-9 rounded-full" />
        <Skeleton className="w-9 h-9 rounded-xl" />
        <Skeleton className="w-20 h-9 rounded-xl" />
      </div>
    </div>

    {/* Month Grid */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
      <div className="p-3 sm:p-4 space-y-2">
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={`hdr-${i}`} className="h-8 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: 35 }).map((_, i) => (
            <Skeleton key={`cell-${i}`} className="h-24 sm:h-28 rounded-xl" />
          ))}
        </div>
      </div>
      <div className="px-4 py-3 border-t border-white/[0.08] flex flex-wrap gap-3">
        <Skeleton className="w-24 h-4 rounded-full" />
        <Skeleton className="w-24 h-4 rounded-full" />
        <Skeleton className="w-24 h-4 rounded-full" />
      </div>
    </div>
  </div>
);

export const ParticipantProgressSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    {/* Header with NIM/Coordinator pill + 2 action buttons + Grade pill */}
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-2 min-w-0">
        <Skeleton className="w-52 h-6 rounded-full" />
        <Skeleton className="w-64 sm:w-80 h-7 sm:h-8 rounded-lg" />
        <Skeleton className="w-72 sm:w-96 max-w-full h-3.5 rounded-md" />
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Skeleton className="w-44 h-10 rounded-full" />
        <Skeleton className="w-28 h-10 rounded-full" />
        <Skeleton className="w-24 h-10 rounded-full" />
      </div>
    </div>

    {/* 2x2 Bento Metric Grid */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 items-stretch">
      {/* Card 1: Akuisisi BPU */}
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col justify-between gap-4 min-h-[220px]">
        <div className="flex items-center justify-between">
          <Skeleton className="w-36 h-4 rounded-md" />
          <Skeleton className="w-16 h-6 rounded-full" />
        </div>
        <div className="space-y-3">
          <Skeleton className="w-32 h-10 rounded-lg" />
          <Skeleton className="w-full h-3 rounded-full" />
        </div>
        <Skeleton className="w-48 h-3.5 rounded-md" />
      </div>

      {/* Card 2: Total Poin & Nilai */}
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col justify-between gap-4 min-h-[220px]">
        <div className="flex items-center justify-between">
          <Skeleton className="w-36 h-4 rounded-md" />
          <Skeleton className="w-20 h-6 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
        <Skeleton className="w-52 h-3.5 rounded-md" />
      </div>

      {/* Card 3: Kunjungan BPU & PU */}
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col justify-between gap-4 min-h-[220px]">
        <div className="flex items-center justify-between">
          <Skeleton className="w-40 h-4 rounded-md" />
          <Skeleton className="w-16 h-6 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
        <Skeleton className="w-44 h-3.5 rounded-md" />
      </div>

      {/* Card 4: Video, Seminar, Sosialisasi */}
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 flex flex-col justify-between gap-4 min-h-[220px]">
        <div className="flex items-center justify-between">
          <Skeleton className="w-48 h-4 rounded-md" />
          <Skeleton className="w-16 h-6 rounded-full" />
        </div>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
        <Skeleton className="w-56 h-3.5 rounded-md" />
      </div>
    </div>

    {/* Guidance Card */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-3">
      <div className="flex items-center justify-between">
        <Skeleton className="w-48 h-5 rounded-md" />
        <Skeleton className="w-24 h-5 rounded-full" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Skeleton className="h-20 rounded-xl" />
        <Skeleton className="h-20 rounded-xl" />
      </div>
    </div>
  </div>
);

export const ParticipantDocumentsSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton titleWidth="w-56 sm:w-72" subtitleWidth="w-72 sm:w-96" actions={['w-28']} />

    {/* 4 Stat Cards */}
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5 min-h-[112px]">
          <Skeleton className="w-28 h-3.5 rounded-md" />
          <Skeleton className="w-14 h-8 rounded-lg" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      ))}
    </div>

    {/* Search & 8 Category Pills Card */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
      <Skeleton className="w-full h-11 rounded-full" />
      <div className="flex items-center gap-2 overflow-hidden">
        {['w-16', 'w-24', 'w-28', 'w-24', 'w-20', 'w-28', 'w-24', 'w-20'].map((w, i) => (
          <Skeleton key={i} className={`${w} h-8 rounded-full shrink-0`} />
        ))}
      </div>
    </div>

    {/* Documents List Card */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08]">
        <Skeleton className="w-40 h-5 rounded-md" />
      </div>
      <div className="divide-y divide-white/[0.06]">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="p-4 sm:p-6 flex items-center gap-4">
            <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
            <div className="flex-1 space-y-2 min-w-0">
              <div className="flex items-center gap-2">
                <Skeleton className="w-48 h-4 rounded-md" />
                <Skeleton className="w-16 h-5 rounded-full" />
              </div>
              <Skeleton className="w-72 max-w-full h-3 rounded-md" />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Skeleton className="w-20 h-6 rounded-full hidden sm:block" />
              <Skeleton className="w-9 h-9 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const NotificationRowsSkeleton = ({ items = 5 }) => (
  <div className="divide-y divide-white/[0.06]">
    {Array.from({ length: items }).map((_, i) => (
      <div key={i} className="p-4 sm:p-6 flex items-start gap-4">
        <Skeleton className="w-10 h-10 rounded-2xl shrink-0" />
        <div className="flex-1 space-y-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-48 h-4 rounded-md" />
            <Skeleton className="w-24 h-3 rounded-md" />
          </div>
          <Skeleton className="w-full max-w-xl h-3.5 rounded-md" />
          <Skeleton className="w-3/5 h-3.5 rounded-md" />
        </div>
        <Skeleton className="w-8 h-8 rounded-xl shrink-0" />
      </div>
    ))}
  </div>
);

export const ParticipantNotificationsSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton eyebrow titleWidth="w-56 sm:w-72" subtitleWidth="w-72 sm:w-96" actions={['w-36', 'w-28', 'w-10']} />

    {/* 3 Stat Cards */}
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 space-y-2.5 min-h-[116px]">
          <Skeleton className="w-28 h-3.5 rounded-md" />
          <Skeleton className="w-16 h-8 rounded-lg" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      ))}
    </div>

    {/* List Card */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
        <Skeleton className="w-40 h-5 rounded-md" />
        <Skeleton className="w-20 h-6 rounded-full" />
      </div>
      <NotificationRowsSkeleton items={5} />
    </div>
  </div>
);

export const ParticipantAcquisitionSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton titleWidth="w-56 sm:w-72" subtitleWidth="w-72 sm:w-96" actions={['w-44']} />

    {/* 4 Stat Cards with 44x44 right icon box */}
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-5 flex items-center justify-between gap-3 min-h-[110px]">
          <div className="space-y-2">
            <Skeleton className="w-24 h-3.5 rounded-md" />
            <Skeleton className="w-16 h-8 rounded-lg" />
            <Skeleton className="w-28 h-3 rounded-md" />
          </div>
          <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
        </div>
      ))}
    </div>

    {/* Search & Export Bar */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-3.5 sm:p-4 flex flex-col sm:flex-row justify-between gap-3">
      <Skeleton className="w-full sm:max-w-md h-10 rounded-full" />
      <Skeleton className="w-36 h-10 rounded-full shrink-0" />
    </div>

    {/* 10-Col Table Card */}
    <DataTableRowsSkeleton withCardWrapper rows={6} cols={10} minWidthClass="min-w-[1040px]" title="Memuat data akuisisi BPU..." />
  </div>
);

export const OfficialIdCardSkeleton = () => (
  <div className="w-full max-w-md mx-auto animate-in fade-in duration-150">
    {/* Toolbar */}
    <div className="flex items-center justify-between gap-2 mb-3 px-1">
      <Skeleton className="w-28 h-4 rounded-md" />
      <div className="flex items-center gap-2">
        <Skeleton className="w-28 h-8 rounded-xl" />
        <Skeleton className="w-16 h-8 rounded-xl" />
      </div>
    </div>

    {/* Official ID Card (~650px) */}
    <div className="rounded-[24px] p-4 sm:p-6 bg-[#121216] border border-[#10B981]/25 space-y-4">
      <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3">
          <Skeleton className="w-11 h-11 rounded-xl shrink-0" />
          <div className="space-y-1.5">
            <Skeleton className="w-36 h-4 rounded-md" />
            <Skeleton className="w-28 h-3 rounded-md" />
          </div>
        </div>
        <Skeleton className="w-16 h-6 rounded-full" />
      </div>

      {/* Participant Info Box */}
      <div className="rounded-2xl p-4 bg-[#18181D] border border-white/[0.06] space-y-3">
        <div className="flex items-center gap-3">
          <Skeleton className="w-14 h-14 rounded-full shrink-0" />
          <div className="space-y-2 flex-1">
            <Skeleton className="w-40 h-5 rounded-md" />
            <Skeleton className="w-28 h-3.5 rounded-md" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.06]">
          <Skeleton className="h-12 rounded-xl" />
          <Skeleton className="h-12 rounded-xl" />
        </div>
      </div>

      {/* QR / Barcode Panel */}
      <div className="bg-[#18181D] rounded-2xl p-4 border border-white/[0.06] space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <Skeleton className="h-9 rounded-xl" />
          <Skeleton className="h-9 rounded-xl" />
        </div>
        <Skeleton className="w-44 h-44 rounded-2xl mx-auto" />
        <Skeleton className="w-full h-1.5 rounded-full" />
        <Skeleton className="w-48 h-3 rounded-md mx-auto" />
      </div>

      <div className="pt-2.5 border-t border-white/[0.08] flex justify-between">
        <Skeleton className="w-32 h-3 rounded-md" />
        <Skeleton className="w-20 h-3 rounded-md" />
      </div>
    </div>

    {/* Verification Note */}
    <Skeleton className="mt-4 w-full h-24 rounded-[20px]" />
  </div>
);

export const DigitalIdCardPageSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <div className="text-center space-y-2 flex flex-col items-center">
      <Skeleton className="w-56 h-7 rounded-lg" />
      <Skeleton className="w-80 max-w-full h-3.5 rounded-md" />
    </div>
    <OfficialIdCardSkeleton />
  </div>
);

/* ============================================================================
 * 3. SHARED & PUBLIC PAGES (Forum, Brochures, PU Assignments, VerifyCert)
 * ========================================================================== */

export const ForumTopicCardsSkeleton = ({ count = 6 }) => (
  <>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] flex flex-col justify-between gap-3.5 min-h-[172px]">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="w-20 h-5 rounded-full" />
            <Skeleton className="w-16 h-3.5 rounded-md" />
          </div>
          <Skeleton className="w-5/6 h-5 rounded-md" />
          <Skeleton className="w-full h-3.5 rounded-md" />
          <Skeleton className="w-2/3 h-3.5 rounded-md" />
        </div>
        <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="w-6 h-6 rounded-full" />
            <Skeleton className="w-24 h-3.5 rounded-md" />
          </div>
          <Skeleton className="w-14 h-4 rounded-md" />
        </div>
      </div>
    ))}
  </>
);

export const ForumPageSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 pb-6 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={['w-28', 'w-36']} />
    <div className="space-y-4">
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <Skeleton className="w-full md:max-w-md h-10 rounded-xl" />
        <div className="flex items-center gap-2">
          <Skeleton className="w-20 h-9 rounded-xl" />
          <Skeleton className="w-24 h-9 rounded-xl" />
          <Skeleton className="w-24 h-9 rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        <ForumTopicCardsSkeleton count={6} />
      </div>
    </div>
  </div>
);

export const BrochureCardsSkeleton = ({ count = 6 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 w-full animate-in fade-in duration-150">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] overflow-hidden flex flex-col">
        <div className="h-36 p-4 bg-[#18181D] border-b border-white/[0.06] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <Skeleton className="w-24 h-5 rounded-full" />
            <Skeleton className="w-8 h-8 rounded-xl" />
          </div>
          <Skeleton className="w-3/4 h-5 rounded-md" />
        </div>
        <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
          <div className="space-y-2">
            <Skeleton className="w-full h-3.5 rounded-md" />
            <Skeleton className="w-5/6 h-3.5 rounded-md" />
            <Skeleton className="w-2/3 h-3 rounded-md" />
          </div>
          <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-white/[0.06]">
            <Skeleton className="h-9 rounded-xl" />
            <Skeleton className="h-9 rounded-xl" />
            <Skeleton className="h-9 rounded-xl" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const BrochureCatalogPageSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 pb-8 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={['w-28', 'w-40']} />
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-4 sm:p-5 flex items-center justify-between gap-3 min-h-[92px]">
          <div className="space-y-2">
            <Skeleton className="w-28 h-3.5 rounded-md" />
            <Skeleton className="w-14 h-7 rounded-lg" />
          </div>
          <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
        </div>
      ))}
    </div>
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <Skeleton className="w-full lg:w-80 h-10 rounded-xl" />
      <div className="flex flex-wrap gap-2">
        {['w-16', 'w-20', 'w-24', 'w-24', 'w-20'].map((w, i) => (
          <Skeleton key={i} className={`${w} h-8 rounded-xl`} />
        ))}
      </div>
    </div>
    <BrochureCardsSkeleton count={6} />
  </div>
);

export const PuAssignmentCardsSkeleton = ({ count = 3 }) => (
  <div className="space-y-4 w-full animate-in fade-in duration-150">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
          <div className="space-y-2 flex-1">
            <div className="flex items-center gap-2">
              <Skeleton className="w-24 h-5 rounded-full" />
              <Skeleton className="w-28 h-5 rounded-full" />
            </div>
            <Skeleton className="w-64 max-w-full h-5 rounded-md" />
            <Skeleton className="w-80 max-w-full h-3.5 rounded-md" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Skeleton className="w-24 h-9 rounded-xl" />
            <Skeleton className="w-9 h-9 rounded-xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#18181D] border border-white/[0.06] p-4 space-y-2.5">
            <Skeleton className="w-32 h-3.5 rounded-md" />
            <Skeleton className="w-full h-3.5 rounded-md" />
            <Skeleton className="w-5/6 h-3.5 rounded-md" />
            <Skeleton className="w-36 h-8 rounded-lg mt-2" />
          </div>
          <div className="rounded-2xl bg-[#18181D] border border-white/[0.06] p-4 space-y-2.5">
            <Skeleton className="w-36 h-3.5 rounded-md" />
            <Skeleton className="w-full h-3.5 rounded-md" />
            <Skeleton className="w-4/5 h-3.5 rounded-md" />
            <Skeleton className="w-40 h-8 rounded-lg mt-2" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.06]">
          <Skeleton className="h-14 rounded-xl" />
          <Skeleton className="h-14 rounded-xl" />
        </div>
      </div>
    ))}
  </div>
);

export const PuAssignmentsPageSkeleton = () => (
  <div className="space-y-6 pb-8 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={['w-28', 'w-40']} />
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-5 space-y-2.5 min-h-[118px]">
          <div className="flex items-center justify-between">
            <Skeleton className="w-24 h-3.5 rounded-md" />
            <Skeleton className="w-8 h-8 rounded-xl" />
          </div>
          <Skeleton className="w-16 h-8 rounded-lg" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      ))}
    </div>
    <div className="rounded-[20px] bg-[#121216] border border-white/[0.08] p-4 flex flex-col md:flex-row gap-3 justify-between">
      <Skeleton className="w-full md:max-w-md h-10 rounded-xl" />
      <div className="flex flex-wrap gap-2">
        <Skeleton className="w-20 h-9 rounded-xl" />
        <Skeleton className="w-24 h-9 rounded-xl" />
        <Skeleton className="w-24 h-9 rounded-xl" />
        <Skeleton className="w-20 h-9 rounded-xl" />
      </div>
    </div>
    <PuAssignmentCardsSkeleton count={2} />
  </div>
);

export const VerifyCertificateResultSkeleton = () => (
  <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] overflow-hidden shadow-2xl animate-in fade-in duration-150">
    <div className="p-4 sm:p-6 border-b border-white/[0.08] flex items-center gap-3.5">
      <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
      <div className="space-y-2 flex-1">
        <Skeleton className="w-52 h-5 rounded-md" />
        <Skeleton className="w-72 max-w-full h-3.5 rounded-md" />
      </div>
    </div>
    <div className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-col items-center gap-2 py-2">
        <Skeleton className="w-28 h-5 rounded-full" />
        <Skeleton className="w-56 h-7 rounded-lg" />
        <Skeleton className="w-40 h-3.5 rounded-md" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
      <Skeleton className="w-full h-24 rounded-xl" />
    </div>
    <div className="p-4 border-t border-white/[0.08] flex justify-between">
      <Skeleton className="w-40 h-3.5 rounded-md" />
      <Skeleton className="w-24 h-3.5 rounded-md" />
    </div>
  </div>
);

export const VerifyCertificatePageSkeleton = () => (
  <div className="min-h-screen supports-[min-height:100dvh]:min-h-dvh bg-[#09090B] text-white flex flex-col justify-between p-4 sm:p-8">
    <div className="max-w-4xl mx-auto w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 sm:pb-6 border-b border-white/[0.08]">
      <div className="flex items-center gap-3">
        <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
        <div className="space-y-1.5">
          <Skeleton className="w-44 h-4 rounded-md" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      </div>
      <Skeleton className="w-36 h-9 rounded-xl" />
    </div>
    <div className="max-w-2xl mx-auto w-full my-6 sm:my-8 space-y-4">
      <div className="bg-[#121216] p-2.5 rounded-2xl border border-white/[0.08] flex flex-col sm:flex-row gap-2">
        <Skeleton className="flex-1 h-10 rounded-xl" />
        <Skeleton className="w-full sm:w-28 h-10 rounded-xl" />
      </div>
      <VerifyCertificateResultSkeleton />
    </div>
    <div className="py-4 flex justify-center">
      <Skeleton className="w-64 h-3 rounded-md" />
    </div>
  </div>
);

/* ============================================================================
 * 4. COORDINATOR PAGES (1:1 Geometry Match)
 * ========================================================================== */

export const CoordinatorMenteeAttendanceSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton
      actions={['w-36', 'w-24', 'w-28', 'w-28']}
      bottomSlot={
        <div className="mt-5 pt-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="w-24 h-8 rounded-full" />
            <Skeleton className="w-24 h-8 rounded-full" />
            <Skeleton className="w-28 h-8 rounded-full" />
            <Skeleton className="w-40 h-9 rounded-xl" />
            <Skeleton className="w-28 h-9 rounded-xl" />
          </div>
          <Skeleton className="w-28 h-5 rounded-full" />
        </div>
      }
    />

    {/* 6 Stat Cards */}
    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] p-4 border border-white/[0.08] space-y-2 min-h-[104px]">
          <Skeleton className="w-16 h-3 rounded-md" />
          <Skeleton className="w-12 h-7 rounded-lg" />
          <Skeleton className="w-20 h-3 rounded-md" />
        </div>
      ))}
    </div>

    {/* 4-Tab Underline Bar */}
    <div className="flex gap-4 sm:gap-6 border-b border-white/[0.08] pb-2.5 overflow-hidden">
      <Skeleton className="w-32 h-6 rounded-md shrink-0" />
      <Skeleton className="w-40 h-6 rounded-md shrink-0" />
      <Skeleton className="w-44 h-6 rounded-md shrink-0" />
      <Skeleton className="w-36 h-6 rounded-md shrink-0" />
    </div>

    {/* Filter Bar Card */}
    <div className="bg-[#121216] rounded-[20px] p-4 border border-white/[0.08] flex flex-col lg:flex-row justify-between gap-3">
      <Skeleton className="w-full lg:max-w-sm h-10 rounded-xl" />
      <div className="flex flex-wrap gap-2.5">
        <Skeleton className="w-full sm:w-52 h-10 rounded-xl" />
        <Skeleton className="w-full sm:w-40 h-10 rounded-xl" />
      </div>
    </div>

    {/* 7-Col Table */}
    <DataTableRowsSkeleton withCardWrapper rows={7} cols={7} minWidthClass="min-w-[820px]" title="Memuat riwayat presensi anak didik..." />
  </div>
);

export const CoordinatorParticipantsSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton titleWidth="w-56 sm:w-72" subtitleWidth="w-72 sm:w-96" actions={['w-36', 'w-28', 'w-24']} />

    {/* Filter Bar Card */}
    <div className="bg-[#121216] p-4 rounded-[20px] border border-white/[0.08] flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
      <Skeleton className="flex-1 h-10 rounded-xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex gap-2.5">
        <Skeleton className="w-full lg:w-44 h-10 rounded-xl" />
        <Skeleton className="w-full lg:w-36 h-10 rounded-xl" />
        <Skeleton className="w-full lg:w-44 h-10 rounded-xl" />
        <Skeleton className="w-full lg:w-10 h-10 rounded-xl" />
      </div>
    </div>

    {/* 7-Col Table Card */}
    <DataTableRowsSkeleton withCardWrapper rows={6} cols={7} minWidthClass="min-w-[860px]" title="Memuat daftar anak didik..." />
  </div>
);

export const CoordinatorGradingSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    {/* Unboxed Header with 3 pill buttons */}
    <UnboxedHeaderSkeleton titleWidth="w-56 sm:w-72" subtitleWidth="w-72 sm:w-96" actions={['w-28', 'w-44', 'w-44']} />

    {/* Filter Card */}
    <div className="bg-[#121216] p-4 rounded-[20px] border border-white/[0.08] flex flex-col md:flex-row gap-3">
      <Skeleton className="flex-1 h-10 rounded-xl" />
    </div>

    {/* 6-Col Table Card */}
    <DataTableRowsSkeleton withCardWrapper rows={6} cols={6} minWidthClass="min-w-[780px]" title="Memuat data penilaian peserta..." />
  </div>
);

export const CoordinatorAnalysisSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={[]} />

    {/* 4 Stat Cards */}
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5 min-h-[126px]">
          <div className="flex items-center justify-between">
            <Skeleton className="w-24 h-3.5 rounded-md" />
            <Skeleton className="w-9 h-9 rounded-xl" />
          </div>
          <Skeleton className="w-20 h-8 rounded-lg" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      ))}
    </div>

    {/* Charts Row 1 & Row 2 (h-64 sm:h-72) */}
    {[0, 1].map((row) => (
      <div key={row} className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {[0, 1].map((col) => (
          <div key={col} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-1.5">
                <Skeleton className="w-44 h-4 rounded-md" />
                <Skeleton className="w-56 h-3 rounded-md" />
              </div>
              <Skeleton className="w-20 h-6 rounded-full" />
            </div>
            <Skeleton className="w-full h-64 sm:h-72 rounded-xl" />
          </div>
        ))}
      </div>
    ))}

    {/* 6 Component Averages Card */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
      <Skeleton className="w-52 h-5 rounded-md" />
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.06] space-y-2">
            <Skeleton className="w-20 h-3 rounded-md" />
            <Skeleton className="w-14 h-7 rounded-lg" />
            <Skeleton className="w-16 h-3 rounded-md" />
          </div>
        ))}
      </div>
    </div>

    {/* 9-Col Comparison Table Card */}
    <DataTableRowsSkeleton withCardWrapper withHeaderBar rows={5} cols={9} minWidthClass="min-w-[820px]" title="Memuat perbandingan peserta..." />
  </div>
);

export const TemplateCardsSkeleton = ({ count = 6 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5 items-stretch w-full animate-in fade-in duration-150">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] flex flex-col justify-between gap-4 min-h-[218px]">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
            <Skeleton className="w-20 h-5 rounded-full" />
          </div>
          <Skeleton className="w-4/5 h-5 rounded-md" />
          <Skeleton className="w-full h-3.5 rounded-md" />
          <Skeleton className="w-3/4 h-3.5 rounded-md" />
        </div>
        <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2">
          <Skeleton className="w-24 h-3.5 rounded-md" />
          <div className="flex items-center gap-1.5">
            <Skeleton className="w-24 h-9 rounded-xl" />
            <Skeleton className="w-9 h-9 rounded-xl" />
          </div>
        </div>
      </div>
    ))}
  </div>
);

export const CoordinatorTemplatesSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={['w-28', 'w-44']} />
    <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
      <div className="flex flex-wrap gap-2">
        {['w-16', 'w-24', 'w-20', 'w-24', 'w-24', 'w-20'].map((w, i) => (
          <Skeleton key={i} className={`${w} h-9 rounded-full`} />
        ))}
      </div>
      <Skeleton className="w-full lg:w-80 h-10 rounded-full" />
    </div>
    <TemplateCardsSkeleton count={6} />
  </div>
);

export const CoordinatorCertificatesSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={['w-40', 'w-40']} />
    <Skeleton className="w-full h-[72px] rounded-2xl" />
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5 min-h-[126px]">
          <Skeleton className="w-28 h-3.5 rounded-md" />
          <Skeleton className="w-16 h-8 rounded-lg" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      ))}
    </div>
    <div className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
      <Skeleton className="flex-1 h-10 rounded-xl" />
      <Skeleton className="w-full sm:w-48 h-10 rounded-xl" />
    </div>
    <DataTableRowsSkeleton withCardWrapper withHeaderBar rows={5} cols={6} minWidthClass="min-w-[880px]" title="Memuat daftar sertifikat..." />
  </div>
);

export const ReminderCardsSkeleton = ({ items = 4 }) => (
  <div className="space-y-3 animate-in fade-in duration-150">
    {Array.from({ length: items }).map((_, i) => (
      <div key={i} className="p-4 sm:p-5 rounded-2xl border border-white/[0.08] bg-[#18181D] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 flex-1 min-w-0">
          <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="w-48 h-4 rounded-md" />
              <Skeleton className="w-20 h-5 rounded-full" />
            </div>
            <Skeleton className="w-full max-w-xl h-3.5 rounded-md" />
            <Skeleton className="w-44 h-3 rounded-md" />
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Skeleton className="w-24 h-8 rounded-xl" />
          <Skeleton className="w-8 h-8 rounded-xl" />
        </div>
      </div>
    ))}
  </div>
);

export const CoordinatorRemindersSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 pb-6 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={['w-36', 'w-24', 'w-36']} />
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5 min-h-[126px]">
          <Skeleton className="w-28 h-3.5 rounded-md" />
          <Skeleton className="w-14 h-8 rounded-lg" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      ))}
    </div>
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <Skeleton className="w-40 h-5 rounded-md" />
          <Skeleton className="w-12 h-6 rounded-full" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="w-full sm:w-56 h-9 rounded-xl" />
          <Skeleton className="w-16 h-8 rounded-lg" />
          <Skeleton className="w-20 h-8 rounded-lg" />
          <Skeleton className="w-24 h-8 rounded-lg" />
        </div>
      </div>
      <ReminderCardsSkeleton items={4} />
    </div>
  </div>
);

export const CoordinatorBpuAcquisitionsSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton titleWidth="w-60 sm:w-80" subtitleWidth="w-72 sm:w-96" actions={['w-36']} />
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5 min-h-[116px]">
          <Skeleton className="w-28 h-3.5 rounded-md" />
          <Skeleton className="w-24 h-8 rounded-lg" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      ))}
    </div>
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
        <div className="md:col-span-2 lg:col-span-5 space-y-1.5">
          <Skeleton className="w-28 h-3 rounded-md" />
          <Skeleton className="w-full h-10 rounded-xl" />
        </div>
        <div className="lg:col-span-4 space-y-1.5">
          <Skeleton className="w-24 h-3 rounded-md" />
          <Skeleton className="w-full h-10 rounded-xl" />
        </div>
        <div className="lg:col-span-3 space-y-1.5">
          <Skeleton className="w-24 h-3 rounded-md" />
          <Skeleton className="w-full h-10 rounded-xl" />
        </div>
      </div>
    </div>
    <DataTableRowsSkeleton withCardWrapper rows={6} cols={6} minWidthClass="min-w-[820px]" title="Memuat verifikasi akuisisi BPU..." />
  </div>
);

/* ============================================================================
 * 5. ADMIN PAGES (1:1 Geometry Match)
 * ========================================================================== */

export const AdminUserManagementSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton titleWidth="w-56 sm:w-72" subtitleWidth="w-72 sm:w-96" actions={['w-36', 'w-32', 'w-44']} />
    <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-[#121216] p-4 rounded-[20px] border border-white/[0.08]">
      <Skeleton className="w-full md:max-w-sm h-10 rounded-full" />
      <div className="flex items-center gap-2 overflow-hidden">
        {['w-16', 'w-20', 'w-24', 'w-16', 'w-16', 'w-20'].map((w, i) => (
          <Skeleton key={i} className={`${w} h-8 rounded-full shrink-0`} />
        ))}
      </div>
    </div>
    <DataTableRowsSkeleton withCardWrapper rows={7} cols={7} minWidthClass="min-w-[780px]" title="Memuat daftar pengguna..." />
  </div>
);

export const AdminBatchManagementSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton titleWidth="w-56 sm:w-72" subtitleWidth="w-72 sm:w-96" actions={['w-24', 'w-28', 'w-40']} />
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5 min-h-[112px]">
          <Skeleton className="w-28 h-3.5 rounded-md" />
          <Skeleton className="w-16 h-8 rounded-lg" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      ))}
    </div>
    <DataTableRowsSkeleton withCardWrapper withHeaderBar withSearchBar rows={5} cols={5} minWidthClass="min-w-[680px]" title="Memuat data batch..." />
  </div>
);

export const AdminReportsSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={['w-36']} />
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5 min-h-[132px]">
          <div className="flex items-center justify-between">
            <Skeleton className="w-24 h-3.5 rounded-md" />
            <Skeleton className="w-9 h-9 rounded-xl" />
          </div>
          <Skeleton className="w-16 h-8 rounded-lg" />
          <Skeleton className="w-32 h-3 rounded-md" />
        </div>
      ))}
    </div>
    {/* Generate Controls Card */}
    <div className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] space-y-4">
      <div className="space-y-1.5">
        <Skeleton className="w-48 h-5 rounded-md" />
        <Skeleton className="w-72 max-w-full h-3.5 rounded-md" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-end">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="w-24 h-3 rounded-md" />
            <Skeleton className="w-full h-11 rounded-xl" />
          </div>
        ))}
        <Skeleton className="w-full h-11 rounded-full" />
      </div>
    </div>
    <DataTableRowsSkeleton withCardWrapper withHeaderBar rows={5} cols={5} minWidthClass="min-w-[680px]" title="Memuat riwayat laporan..." />
  </div>
);

export const AdminImportExportSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={['w-44']} />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-stretch">
      {[0, 1].map((i) => (
        <div key={i} className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] flex flex-col justify-between gap-4 min-h-[320px]">
          <div className="flex items-center gap-3">
            <Skeleton className="w-11 h-11 rounded-2xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="w-40 h-5 rounded-md" />
              <Skeleton className="w-56 h-3 rounded-md" />
            </div>
          </div>
          <Skeleton className="w-full h-40 rounded-2xl" />
          <Skeleton className="w-full h-11 rounded-full" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
      {[0, 1, 2].map((i) => (
        <div key={i} className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-5 space-y-2.5 min-h-[120px]">
          <Skeleton className="w-9 h-9 rounded-xl" />
          <Skeleton className="w-36 h-4 rounded-md" />
          <Skeleton className="w-full h-3 rounded-md" />
        </div>
      ))}
    </div>
  </div>
);

export const AdminMonitoringSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <UnboxedHeaderSkeleton titleWidth="w-64 sm:w-80" subtitleWidth="w-72 sm:w-96" actions={['w-44']} />
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="bg-[#121216] p-4 sm:p-5 rounded-[20px] border border-white/[0.08] space-y-3 min-h-[148px]">
          <div className="flex items-center justify-between">
            <Skeleton className="w-28 h-3.5 rounded-md" />
            <Skeleton className="w-9 h-9 rounded-xl" />
          </div>
          <Skeleton className="w-20 h-9 rounded-lg" />
          <Skeleton className="w-36 h-3 rounded-md" />
        </div>
      ))}
    </div>

    {/* 9-Tab Horizontal Bar */}
    <div className="flex items-center gap-2 border-b border-white/[0.08] pb-2.5 overflow-hidden">
      {['w-28', 'w-28', 'w-32', 'w-36', 'w-28', 'w-32', 'w-28', 'w-32', 'w-32'].map((w, i) => (
        <Skeleton key={i} className={`${w} h-9 rounded-xl shrink-0`} />
      ))}
    </div>

    {/* Default Active Tab: Audit Log Card */}
    <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1.5">
          <Skeleton className="w-48 h-5 rounded-md" />
          <Skeleton className="w-72 max-w-full h-3 rounded-md" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="w-full sm:w-64 h-10 rounded-xl" />
          <Skeleton className="w-28 h-10 rounded-xl" />
          <Skeleton className="w-28 h-10 rounded-xl" />
        </div>
      </div>
      <DataTableRowsSkeleton rows={7} cols={5} minWidthClass="min-w-[760px]" title="Memuat log audit forensik..." />
    </div>
  </div>
);

export const AdminBackupSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={['w-36']} />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-stretch">
      {[0, 1].map((i) => (
        <div key={i} className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] flex flex-col justify-between gap-4 min-h-[212px]">
          <div className="flex items-center gap-3">
            <Skeleton className="w-10 h-10 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="w-40 h-4 rounded-md" />
              <Skeleton className="w-56 h-3 rounded-md" />
            </div>
          </div>
          <Skeleton className="w-full h-14 rounded-xl" />
          <Skeleton className="w-full h-10 rounded-full" />
        </div>
      ))}
    </div>
    {/* Collapsible Zero-Knowledge & Master PIN bars */}
    <Skeleton className="w-full h-[100px] rounded-[20px]" />
    <Skeleton className="w-full h-[100px] rounded-[20px]" />
    {/* Staging Sandbox Manager */}
    <div className="bg-[#121216] p-4 sm:p-6 rounded-[20px] border border-white/[0.08] space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Skeleton className="w-52 h-5 rounded-md" />
        <Skeleton className="w-44 h-10 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
    </div>
    <DataTableRowsSkeleton withCardWrapper withHeaderBar rows={4} cols={5} minWidthClass="min-w-[680px]" title="Memuat riwayat backup..." />
  </div>
);

export const BroadcastHistoryListSkeleton = ({ items = 4 }) => (
  <div className="space-y-3 animate-in fade-in duration-150">
    {Array.from({ length: items }).map((_, i) => (
      <div key={i} className="p-4 rounded-2xl bg-[#18181D] border border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="w-44 h-4 rounded-md" />
          <Skeleton className="w-20 h-5 rounded-full" />
        </div>
        <Skeleton className="w-full h-3.5 rounded-md" />
        <Skeleton className="w-3/4 h-3.5 rounded-md" />
        <div className="flex items-center justify-between pt-1">
          <Skeleton className="w-28 h-3 rounded-md" />
          <Skeleton className="w-16 h-7 rounded-lg" />
        </div>
      </div>
    ))}
  </div>
);

export const AdminBroadcastSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton actions={[]} />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
      {/* Left: Composer Form Card */}
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-white/[0.08]">
          <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
          <div className="space-y-1.5 flex-1">
            <Skeleton className="w-44 h-4 rounded-md" />
            <Skeleton className="w-60 h-3 rounded-md" />
          </div>
        </div>
        <div className="space-y-1.5">
          <Skeleton className="w-28 h-3 rounded-md" />
          <Skeleton className="w-full h-11 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Skeleton className="w-24 h-3 rounded-md" />
            <Skeleton className="w-full h-11 rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="w-24 h-3 rounded-md" />
            <Skeleton className="w-full h-11 rounded-xl" />
          </div>
        </div>
        <Skeleton className="w-full h-24 rounded-2xl" />
        <div className="space-y-1.5">
          <Skeleton className="w-28 h-3 rounded-md" />
          <Skeleton className="w-full h-32 rounded-xl" />
        </div>
        <div className="flex gap-2.5 pt-2">
          <Skeleton className="flex-1 h-11 rounded-full" />
          <Skeleton className="w-32 h-11 rounded-full" />
        </div>
      </div>

      {/* Right: History Card */}
      <div className="bg-[#121216] rounded-[20px] border border-white/[0.08] p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
          <Skeleton className="w-40 h-5 rounded-md" />
          <Skeleton className="w-20 h-6 rounded-full" />
        </div>
        <BroadcastHistoryListSkeleton items={4} />
      </div>
    </div>
  </div>
);

export const AdminWorkScheduleSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    {/* Tinted Violet Header Banner */}
    <BoxedHeaderSkeleton tint="bg-[#8B5CF6]/10 border-[#8B5CF6]/25" actions={['w-32']} />

    {/* 2-Tab Bar */}
    <div className="flex items-center gap-2 sm:gap-3 border-b border-white/[0.08] pb-2.5">
      <Skeleton className="w-44 h-10 rounded-xl" />
      <Skeleton className="w-48 h-10 rounded-xl" />
    </div>

    {/* 2-Col Main Grid matching Jam Kerja + Sticky Messages */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
      {/* Left Column: 3 stacked cards */}
      <div className="space-y-6 min-w-0">
        {/* Card 1: Jadwal Jam + Auto-Logout + Preview */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5">
          <div className="flex items-center gap-3 pb-3.5 border-b border-white/[0.08]">
            <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="w-56 h-4 rounded-md" />
              <Skeleton className="w-64 h-3 rounded-md" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="w-32 h-3.5 rounded-md" />
                <Skeleton className="w-full h-[42px] rounded-xl" />
                <Skeleton className="w-44 h-3 rounded-md" />
              </div>
            ))}
            {/* Auto-Logout Toggle Box */}
            <div className="sm:col-span-2 p-4 rounded-xl bg-[#18181D] border border-white/[0.08] space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="w-60 h-4 rounded-md" />
                  <Skeleton className="w-72 max-w-full h-3 rounded-md" />
                </div>
                <Skeleton className="w-11 h-6 rounded-full shrink-0" />
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-white/[0.06]">
                <Skeleton className="flex-1 h-[42px] rounded-xl" />
                <div className="flex gap-1.5">
                  {[0, 1, 2, 3, 4].map((p) => (
                    <Skeleton key={p} className="w-11 h-9 rounded-lg" />
                  ))}
                </div>
              </div>
            </div>
          </div>
          <Skeleton className="w-full h-20 rounded-xl" />
        </div>

        {/* Card 2: Aturan Akhir Pekan */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08]">
            <div className="flex items-center gap-3">
              <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
              <div className="space-y-1.5">
                <Skeleton className="w-48 h-4 rounded-md" />
                <Skeleton className="w-56 h-3 rounded-md" />
              </div>
            </div>
            <Skeleton className="w-11 h-6 rounded-full shrink-0" />
          </div>
          <Skeleton className="w-full h-20 rounded-xl" />
          <Skeleton className="w-full h-16 rounded-xl" />
        </div>

        {/* Card 3: Kuota Izin & Cuti Bulanan */}
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-3 pb-3.5 border-b border-white/[0.08]">
            <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
            <div className="space-y-1.5">
              <Skeleton className="w-44 h-4 rounded-md" />
              <Skeleton className="w-56 h-3 rounded-md" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Skeleton className="h-[42px] rounded-xl" />
            <Skeleton className="h-[42px] rounded-xl" />
          </div>
        </div>
      </div>

      {/* Right Column: Sticky Messages + Save + Info Box */}
      <div className="space-y-6 min-w-0 lg:sticky lg:top-6">
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5">
          <div className="flex items-center gap-3 pb-3.5 border-b border-white/[0.08]">
            <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
            <div className="space-y-1.5 flex-1">
              <Skeleton className="w-48 h-4 rounded-md" />
              <Skeleton className="w-56 h-3 rounded-md" />
            </div>
          </div>
          <div className="space-y-2">
            <Skeleton className="w-44 h-3.5 rounded-md" />
            <Skeleton className="w-full h-20 rounded-xl" />
          </div>
          <div className="space-y-2">
            <Skeleton className="w-44 h-3.5 rounded-md" />
            <Skeleton className="w-full h-20 rounded-xl" />
          </div>
          <Skeleton className="w-full h-12 rounded-xl" />
        </div>
        <Skeleton className="w-full h-28 rounded-[20px]" />
      </div>
    </div>
  </div>
);

export const AdminOfficeLocationSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton tint="bg-[#10B981]/10 border-[#10B981]/25" actions={['w-32']} />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
      {/* Left: Office Geofence Form */}
      <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08]">
          <Skeleton className="w-48 h-5 rounded-md" />
          <Skeleton className="w-32 h-8 rounded-full" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="w-28 h-3 rounded-md" />
          <Skeleton className="w-full h-11 rounded-xl" />
        </div>
        <div className="space-y-1.5">
          <Skeleton className="w-28 h-3 rounded-md" />
          <Skeleton className="w-full h-20 rounded-xl" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 gap-3">
          <Skeleton className="h-11 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
          <Skeleton className="h-11 rounded-xl" />
        </div>
        <Skeleton className="w-full h-24 rounded-xl" />
        <Skeleton className="w-full h-12 rounded-xl" />
      </div>

      {/* Right: Sticky Preview + Petunjuk */}
      <div className="space-y-6 lg:sticky lg:top-6">
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
          <Skeleton className="w-44 h-5 rounded-md" />
          <Skeleton className="w-full h-44 rounded-2xl" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
          </div>
        </div>
        <Skeleton className="w-full h-44 rounded-[20px]" />
      </div>
    </div>

    {/* Multi-Geofence Table Card */}
    <DataTableRowsSkeleton withCardWrapper withHeaderBar rows={4} cols={6} minWidthClass="min-w-[720px]" title="Memuat daftar titik geofence..." />
  </div>
);

export const AdminGradingSettingsSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton tint="bg-[#8B5CF6]/10 border-[#8B5CF6]/25" actions={['w-32']} />
    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
      <Skeleton className="w-full sm:w-56 h-11 rounded-xl" />
      <Skeleton className="w-full sm:w-64 h-11 rounded-xl" />
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
      {/* Left: Target Capaian (6 fields) + Cutoff Grade (4 tiles) */}
      <div className="space-y-6">
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
          <Skeleton className="w-48 h-5 rounded-md" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="w-28 h-3 rounded-md" />
                <Skeleton className="w-full h-11 rounded-xl" />
              </div>
            ))}
          </div>
        </div>
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
          <Skeleton className="w-44 h-5 rounded-md" />
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
        </div>
      </div>

      {/* Right: Bobot Persentase (6 rows + Save) + Info Guide */}
      <div className="space-y-6">
        <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <Skeleton className="w-48 h-5 rounded-md" />
            <Skeleton className="w-20 h-6 rounded-full" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="w-full h-12 rounded-xl" />
            ))}
          </div>
          <Skeleton className="w-full h-12 rounded-xl" />
        </div>
        <Skeleton className="w-full h-32 rounded-[20px]" />
      </div>
    </div>
  </div>
);

export const AdminBpuCalculatorSkeleton = () => (
  <div className="space-y-6 w-full min-w-0 animate-in fade-in duration-150">
    <BoxedHeaderSkeleton tint="bg-[#F59E0B]/10 border-[#F59E0B]/25" actions={['w-32']} />
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
      {/* Left: Rate Config Form Card (4 nested blocks + Save) */}
      <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5">
        <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08]">
          <Skeleton className="w-48 h-5 rounded-md" />
          <Skeleton className="w-28 h-8 rounded-full" />
        </div>
        <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.06] space-y-3">
          <Skeleton className="w-36 h-4 rounded-md" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-11 rounded-xl" />
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.06] space-y-3">
          <Skeleton className="w-36 h-4 rounded-md" />
          <Skeleton className="w-full h-11 rounded-xl" />
        </div>
        <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.06] space-y-3">
          <Skeleton className="w-36 h-4 rounded-md" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-11 rounded-xl" />
          </div>
        </div>
        <div className="p-4 rounded-xl bg-[#18181D] border border-white/[0.06] space-y-3">
          <Skeleton className="w-44 h-4 rounded-md" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-11 rounded-xl" />
          </div>
        </div>
        <Skeleton className="w-full h-12 rounded-xl" />
      </div>

      {/* Right: Sticky Live Simulator Card */}
      <div className="bg-[#121216] border border-white/[0.08] rounded-[20px] p-4 sm:p-6 space-y-5 lg:sticky lg:top-6">
        <div className="flex items-center justify-between pb-3.5 border-b border-white/[0.08]">
          <Skeleton className="w-44 h-5 rounded-md" />
          <Skeleton className="w-20 h-6 rounded-full" />
        </div>
        <div className="space-y-2.5">
          <Skeleton className="w-40 h-3.5 rounded-md" />
          <Skeleton className="w-full h-12 rounded-xl" />
          <div className="flex flex-wrap gap-2">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="w-20 h-8 rounded-full" />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="w-full h-40 rounded-xl" />
        <Skeleton className="w-full h-28 rounded-xl" />
      </div>
    </div>
  </div>
);

/* ============================================================================
 * 6. ROUTE-AWARE 1:1 SKELETON RESOLVER (Suspense & PageShell)
 * ========================================================================== */

export const RoutePageSkeleton = ({ path }) => {
  const rawPath =
    path || (typeof window !== 'undefined' ? window.location.pathname : '');
  const normalized = rawPath.replace(/\/+$/, '') || '/';

  // Public Certificate Verification
  if (normalized.startsWith('/verify-certificate')) {
    return <VerifyCertificatePageSkeleton />;
  }

  // Participant Routes
  switch (normalized) {
    case '/participant/dashboard':
      return <ParticipantDashboardSkeleton />;
    case '/participant/attendance':
      return <ParticipantAttendanceSkeleton />;
    case '/participant/scores':
      return <ParticipantScoresSkeleton />;
    case '/participant/calendar':
    case '/coordinator/calendar':
      return <ParticipantCalendarSkeleton />;
    case '/participant/progress':
      return <ParticipantProgressSkeleton />;
    case '/participant/documents':
      return <ParticipantDocumentsSkeleton />;
    case '/participant/forum':
    case '/coordinator/forum':
      return <ForumPageSkeleton />;
    case '/participant/notifications':
      return <ParticipantNotificationsSkeleton />;
    case '/participant/acquisition-result':
      return <ParticipantAcquisitionSkeleton />;
    case '/participant/id-card':
      return <DigitalIdCardPageSkeleton />;
    case '/participant/brochures':
    case '/coordinator/brochures':
    case '/admin/brochures':
      return <BrochureCatalogPageSkeleton />;
    case '/participant/pu-assignments':
    case '/coordinator/pu-assignments':
    case '/admin/pu-assignments':
      return <PuAssignmentsPageSkeleton />;

    // Coordinator Routes
    case '/coordinator/dashboard':
      return <CoordinatorDashboardSkeleton />;
    case '/coordinator/mentee-attendance':
    case '/coordinator/attendance':
      return <CoordinatorMenteeAttendanceSkeleton />;
    case '/coordinator/participants':
      return <CoordinatorParticipantsSkeleton />;
    case '/coordinator/grading':
      return <CoordinatorGradingSkeleton />;
    case '/coordinator/analysis':
      return <CoordinatorAnalysisSkeleton />;
    case '/coordinator/templates':
      return <CoordinatorTemplatesSkeleton />;
    case '/coordinator/certificates':
      return <CoordinatorCertificatesSkeleton />;
    case '/coordinator/reminders':
      return <CoordinatorRemindersSkeleton />;
    case '/coordinator/bpu-acquisitions':
      return <CoordinatorBpuAcquisitionsSkeleton />;

    // Admin Routes
    case '/admin/dashboard':
      return <AdminDashboardSkeleton />;
    case '/admin/users':
      return <AdminUserManagementSkeleton />;
    case '/admin/batches':
      return <AdminBatchManagementSkeleton />;
    case '/admin/reports':
      return <AdminReportsSkeleton />;
    case '/admin/import-export':
      return <AdminImportExportSkeleton />;
    case '/admin/monitoring':
      return <AdminMonitoringSkeleton />;
    case '/admin/backup':
      return <AdminBackupSkeleton />;
    case '/admin/broadcast':
      return <AdminBroadcastSkeleton />;
    case '/admin/work-schedule':
      return <AdminWorkScheduleSkeleton />;
    case '/admin/office-location':
      return <AdminOfficeLocationSkeleton />;
    case '/admin/grading-settings':
      return <AdminGradingSettingsSkeleton />;
    case '/admin/bpu-calculator':
      return <AdminBpuCalculatorSkeleton />;

    default:
      if (normalized.startsWith('/admin')) return <AdminDashboardSkeleton />;
      if (normalized.startsWith('/coordinator')) return <CoordinatorDashboardSkeleton />;
      return <ParticipantDashboardSkeleton />;
  }
};
