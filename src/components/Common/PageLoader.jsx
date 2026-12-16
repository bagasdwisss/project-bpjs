import React from 'react';
import { PageShellSkeleton } from './Skeleton';
import { RoutePageSkeleton, VerifyCertificatePageSkeleton } from './PageSkeletons';

const PageLoader = ({ variant, path }) => {
  const resolvedPath =
    path || (typeof window !== 'undefined' ? window.location.pathname : '');
  const isLoginPath = resolvedPath === '/login' || resolvedPath === '/';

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

  if (variant === 'public' || resolvedPath.startsWith('/verify-certificate')) {
    return <VerifyCertificatePageSkeleton />;
  }

  // Inside PersistentAppShell: render exact 1:1 page skeleton matching the target route
  if (variant === 'content') {
    return <RoutePageSkeleton path={resolvedPath} />;
  }

  // Full page shell load: sidebar + header + exact 1:1 page skeleton for current route
  return (
    <PageShellSkeleton>
      <RoutePageSkeleton path={resolvedPath} />
    </PageShellSkeleton>
  );
};

export default PageLoader;
