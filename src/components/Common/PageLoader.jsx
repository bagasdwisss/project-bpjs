import React from 'react';
import { PageShellSkeleton, DetailCardSkeleton } from './Skeleton';

const PageLoader = ({ variant }) => {
  const path = typeof window !== 'undefined' ? window.location.pathname : '';
  const isPublic = variant === 'public' || path === '/login' || path === '/' || path.startsWith('/verify-certificate');

  if (isPublic) {
    return (
      <div className="min-h-screen supports-[min-height:100dvh]:min-h-dvh bg-[#09090B] flex items-center justify-center p-4">
        <DetailCardSkeleton />
      </div>
    );
  }

  return <PageShellSkeleton />;
};

export default PageLoader;
