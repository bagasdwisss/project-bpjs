import React from 'react';
import { PageShellSkeleton, DetailCardSkeleton, DashboardSkeleton } from './Skeleton';

const PageLoader = ({ variant }) => {
  const path = typeof window !== 'undefined' ? window.location.pathname : '';
  const isLoginPath = path === '/login' || path === '/';

  // Minimal dark auth-verification gate (ZERO dashboard skeleton before session is confirmed)
  if (variant === 'auth') {
    return (
      <div
        className="min-h-screen supports-[min-height:100dvh]:min-h-dvh bg-[#09090B] flex items-center justify-center p-4"
        role="status"
        aria-live="polite"
        aria-label="Memverifikasi sesi autentikasi"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-8 h-8 rounded-full border-2 border-white/[0.1] border-t-[#10B981] animate-spin" />
          <p className="text-xs font-medium text-[#A1A1AA] tracking-wide">
            Memverifikasi sesi...
          </p>
        </div>
      </div>
    );
  }

  // No skeleton loading on /login
  if (variant === 'login' || (variant !== 'app' && isLoginPath)) {
    return <div className="min-h-screen supports-[min-height:100dvh]:min-h-dvh bg-[#09090B]" />;
  }

  if (variant === 'public' || path.startsWith('/verify-certificate')) {
    return (
      <div className="min-h-screen supports-[min-height:100dvh]:min-h-dvh bg-[#09090B] flex items-center justify-center p-4">
        <DetailCardSkeleton />
      </div>
    );
  }

  if (variant === 'content') {
    return <DashboardSkeleton />;
  }

  return <PageShellSkeleton />;
};

export default PageLoader;
