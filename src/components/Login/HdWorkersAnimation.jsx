import React, { useRef, useEffect, useState, memo } from 'react';
import videoAsset from '../../assets/bpjstk-hero.mp4';
import posterAsset from '../../assets/bpjstk-hero-poster.webp';

/**
 * HdWorkersAnimation (Optimized & Memoized)
 * - Uses 720p H.264 +faststart (1.72 MB, ~1.45 Mbps, no audio track) instead of 26 MB 4K
 * - Renders instant 66 KB WebP poster so LCP is immediate with zero green flash
 * - Removes costly per-frame CSS filter readback so GPU video decode never drops frames
 * - Handles stalled/waiting/visibility recovery for butter-smooth uninterrupted looping
 */
export const HdWorkersAnimation = memo(() => {
  const videoRef = useRef(null);
  const [videoReady, setVideoReady] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) {
      setPrefersReducedMotion(true);
      return;
    }

    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;

    const safePlay = () => {
      if (!video || document.hidden) return;
      const p = video.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    };

    safePlay();

    // Pause when tab hidden (saves GPU/battery), resume seamlessly when tab returns
    const handleVisibility = () => {
      if (!video) return;
      if (document.hidden) {
        video.pause();
      } else {
        safePlay();
      }
    };

    // Recover automatically if network hiccup stalls playback
    const handleStalled = () => {
      if (!video || document.hidden) return;
      if (video.paused || video.readyState < 3) {
        safePlay();
      }
    };

    // Seamless manual loop safeguard in case a browser pauses on final frame
    const handleEnded = () => {
      if (!video) return;
      video.currentTime = 0;
      safePlay();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    video.addEventListener('stalled', handleStalled);
    video.addEventListener('suspend', handleStalled);
    video.addEventListener('ended', handleEnded);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      video.removeEventListener('stalled', handleStalled);
      video.removeEventListener('suspend', handleStalled);
      video.removeEventListener('ended', handleEnded);
    };
  }, []);

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none z-0 bg-[#09090B]">
      {/* 1. Instant WebP Poster Frame (<70 KB) — visible immediately on First Paint */}
      <img
        src={posterAsset}
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover object-[center_70%] sm:object-bottom"
      />

      {/* 2. Web-Optimized 720p H.264 Faststart Video (1.72 MB, Zero CSS Filter Readback) */}
      {!prefersReducedMotion && (
        <video
          ref={videoRef}
          src={videoAsset}
          poster={posterAsset}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          disableRemotePlayback
          onPlaying={() => setVideoReady(true)}
          onCanPlay={() => setVideoReady(true)}
          className={`absolute inset-0 w-full h-full object-cover object-[center_70%] sm:object-bottom transition-opacity duration-500 ease-out ${
            videoReady ? 'opacity-100' : 'opacity-0'
          }`}
          style={{
            transform: 'translate3d(0, 0, 0)',
          }}
        />
      )}

      {/* 3. Subtle Obsidian-Emerald Readability Gradient */}
      <div
        className="absolute inset-0 z-1"
        style={{
          background:
            'linear-gradient(180deg, rgba(9, 9, 11, 0.58) 0%, rgba(12, 46, 28, 0.38) 50%, rgba(9, 9, 11, 0.62) 100%)',
        }}
      />

      {/* Top & Bottom Soft Vignettes */}
      <div className="absolute top-0 inset-x-0 h-40 bg-gradient-to-b from-black/55 via-black/20 to-transparent z-1" />
      <div className="absolute bottom-0 inset-x-0 h-32 bg-gradient-to-t from-black/55 via-black/20 to-transparent z-1" />
    </div>
  );
});

HdWorkersAnimation.displayName = 'HdWorkersAnimation';

export default HdWorkersAnimation;
