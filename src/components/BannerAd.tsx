import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import {
  BANNER_HEIGHT,
  BANNER_WIDTH,
  getBannerSrcDoc,
  SMARTLINK_URL,
} from '../game/ads';

interface BannerAdProps {
  placement: 'gameplay' | 'roundEnd';
  refreshKey?: number;
}

export const BannerAd: React.FC<BannerAdProps> = ({ placement, refreshKey = 0 }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  const srcDoc = useMemo(() => getBannerSrcDoc(), [refreshKey]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const avail = el.clientWidth;
      if (avail <= 0) return;
      const next = Math.min(1, avail / BANNER_WIDTH);
      setScale((prev) => (Math.abs(next - prev) > 0.005 ? next : prev));
    };

    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  const scaledHeight = Math.max(36, Math.round(BANNER_HEIGHT * scale));

  if (placement === 'gameplay') {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-2 pb-1">
        <div
          ref={containerRef}
          className="pointer-events-auto relative w-full max-w-[728px] overflow-hidden rounded-lg border border-white/15 bg-black/45"
          style={{ height: `${scaledHeight}px`, contain: 'layout paint style' }}
        >
          <iframe
            key={refreshKey}
            title="Advertisement"
            srcDoc={srcDoc}
            width={BANNER_WIDTH}
            height={BANNER_HEIGHT}
            scrolling="no"
            loading="eager"
            referrerPolicy="no-referrer-when-downgrade"
            className="border-0"
            style={{
              width: `${BANNER_WIDTH}px`,
              height: `${BANNER_HEIGHT}px`,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-xl border-2 border-[#2b1a0e] bg-[#0e261c] p-1">
      <div className="mb-1 flex items-center justify-between px-1 text-[9px] font-bold tracking-wider text-emerald-100/55 uppercase">
        <span>Sponsored Ad</span>
      </div>
      <div
        ref={containerRef}
        className="relative w-full overflow-hidden rounded-lg bg-black/30"
        style={{ height: `${scaledHeight}px` }}
      >
        <iframe
          key={refreshKey}
          title="Round Complete Advertisement"
          srcDoc={srcDoc}
          width={BANNER_WIDTH}
          height={BANNER_HEIGHT}
          scrolling="no"
          loading="eager"
          referrerPolicy="no-referrer-when-downgrade"
          className="border-0"
          style={{
            width: `${BANNER_WIDTH}px`,
            height: `${BANNER_HEIGHT}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        />
      </div>
    </div>
  );
};

interface SmartlinkAdButtonProps {
  label?: string;
  compact?: boolean;
  onAction?: () => void;
}

export const SmartlinkAdButton: React.FC<SmartlinkAdButtonProps> = ({
  label = 'Sponsored Offer · Support Game',
  compact = false,
  onAction,
}) => {
  return (
    <a
      href={SMARTLINK_URL}
      target="_blank"
      rel="noopener noreferrer sponsored"
      onClick={onAction}
      className={`stone-slab font-display flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 to-amber-500 text-[#2b1a0e] ${
        compact ? 'px-3 py-1.5 text-[11px] font-bold' : 'w-full py-2.5 text-xs font-bold sm:text-sm'
      }`}
    >
      <ExternalLink className={compact ? 'h-3 w-3 shrink-0' : 'h-4 w-4 shrink-0'} />
      <span>{label}</span>
    </a>
  );
};
