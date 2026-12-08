import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/**
 * Tombol mikro mengambang untuk kembali cepat ke atas area konten yang digulir.
 */
export default function ScrollToTopButton({ scrollContainerRef }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = scrollContainerRef?.current;
    if (!el) return undefined;

    let lastVisible = false;
    const onScroll = () => {
      const nextVisible = el.scrollTop > 300;
      if (nextVisible !== lastVisible) {
        lastVisible = nextVisible;
        setVisible(nextVisible);
      }
    };

    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollContainerRef]);

  if (!visible) return null;

  const handleClick = () => {
    const el = scrollContainerRef?.current;
    const reduce = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (el) {
      el.scrollTo({
        top: 0,
        behavior: reduce ? 'auto' : 'smooth',
      });
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Kembali ke atas halaman"
      title="Kembali ke atas"
      className="fixed bottom-5 left-4 lg:left-[17rem] z-30 inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#121216]/95 backdrop-blur-md hover:bg-[#1E1E24] text-white border border-white/[0.12] hover:border-[#10B981]/50 shadow-xl text-xs font-bold transition-all duration-150 cursor-pointer animate-in fade-in zoom-in-95"
    >
      <ArrowUp className="w-3.5 h-3.5" />
      <span className="hidden sm:inline">Ke Atas</span>
    </button>
  );
}
