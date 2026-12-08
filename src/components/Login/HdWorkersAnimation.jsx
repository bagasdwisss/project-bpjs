import React, { useRef, useEffect, useState, memo } from 'react';
import videoAsset from '../../assets/bpjstk-hero.mp4';
import posterAsset from '../../assets/bpjstk-hero-poster.webp';

// Module-level RAM Blob URL cache so revisiting /login plays 4K instantaneously with zero network I/O
let cachedVideoBlobUrl = null;
let pendingVideoBlobPromise = null;

function loadVideoIntoMemory(url) {
  if (cachedVideoBlobUrl) return Promise.resolve(cachedVideoBlobUrl);
  if (pendingVideoBlobPromise) return pendingVideoBlobPromise;

  pendingVideoBlobPromise = fetch(url, { cache: 'force-cache' })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.blob();
    })
    .then((blob) => {
      cachedVideoBlobUrl = URL.createObjectURL(blob);
      return cachedVideoBlobUrl;
    })
    .catch(() => null)
    .finally(() => {
      pendingVideoBlobPromise = null;
    });

  return pendingVideoBlobPromise;
}

/**
 * HdWorkersAnimation (Native 4K 3840x2160 • Zero-Stutter RAM-Buffered Playback)
 * - Displays crisp native 4K WebP poster immediately on First Paint (zero blank flash)
 * - Buffers the full 10-second 4K H.264 +faststart loop into a local RAM Blob URL first,
 *   then plays 100% from memory so network fluctuations NEVER cause buffering/stuttering
 * - Zero CSS filter readback (pure hardware video decode) & React.memo to ignore form typing
 */
export const HdWorkersAnimation = memo(() => {
  const videoRef = useRef(null);
  const [resolvedSrc, setResolvedSrc] = useState(cachedVideoBlobUrl || '');
  const [videoReady, setVideoReady] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches) {
      setPrefersReducedMotion(true);
      return;
    }

    let cancelled = false;
    loadVideoIntoMemory(videoAsset).then((blobUrl) => {
      if (cancelled) return;
      // Fallback to direct asset URL only if Blob fetch fails
      setResolvedSrc(blobUrl || videoAsset);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!resolvedSrc || prefersReducedMotion) return;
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

    const handleVisibility = () => {
      if (!video) return;
      if (document.hidden) {
        video.pause();
      } else {
        safePlay();
      }
    };

    const handleCanPlayThrough = () => {
      safePlay();
    };

    const handleEnded = () => {
      if (!video) return;
      video.currentTime = 0;
      safePlay();
    };

    video.addEventListener('canplaythrough', handleCanPlayThrough);
    video.addEventListener('ended', handleEnded);
    document.addEventListener('visibilitychange', handleVisibility);

    if (video.readyState >= 3) {
      safePlay();
    }

    return () => {
      video.removeEventListener('canplaythrough', handleCanPlayThrough);
      video.removeEventListener('ended', handleEnded);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [resolvedSrc, prefersReducedMotion]);

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none z-0 bg-[#09090B]">
      {/* 1. Native 4K WebP Poster Frame — razor-sharp instant background on First Paint */}
      <img
        src={posterAsset}
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover object-[center_70%] sm:object-bottom"
      />

      {/* 2. Native 4K 3840x2160 H.264 Video played from RAM Blob (Zero Network Stutter) */}
      {!prefersReducedMotion && resolvedSrc && (
        <video
          ref={videoRef}
          src={resolvedSrc}
          poster={posterAsset}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          disableRemotePlayback
          onPlaying={() => setVideoReady(true)}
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
            'linear-gradient(180deg, rgba(9, 9, 11, 0.56) 0%, rgba(12, 46, 28, 0.36) 50%, rgba(9, 9, 11, 0.60) 100%)',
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
