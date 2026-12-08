import React from 'react';
import { PageShellSkeleton, DetailCardSkeleton } from './Skeleton';

const PageLoader = ({ variant }) => {
  const path = typeof window !== 'undefined' ? window.location.pathname : '';
  const isLoginPath = path === '/login' || path === '/';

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

  return <PageShellSkeleton />;
};

export default PageLoader;
