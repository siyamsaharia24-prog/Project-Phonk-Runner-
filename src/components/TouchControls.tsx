import React from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';

interface TouchControlsProps {
  onLeft: () => void;
  onRight: () => void;
  onJump: () => void;
  onSlide: () => void;
  liftForBanner?: boolean;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onLeft,
  onRight,
  onJump,
  onSlide,
  liftForBanner = false,
}) => {
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-4 sm:px-7 ${
        liftForBanner ? 'pb-16 sm:pb-28' : 'pb-4 sm:pb-6'
      }`}
    >
      {/* Left/Right Lane Switch Pads */}
      <div className="pointer-events-auto flex items-center gap-2.5">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onLeft();
          }}
          className="flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-white/60 bg-[#154534]/85 text-white shadow-lg transition-transform active:scale-90"
          aria-label="Move Left"
        >
          <ArrowLeft className="h-7 w-7" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onRight();
          }}
          className="flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-white/60 bg-[#154534]/85 text-white shadow-lg transition-transform active:scale-90"
          aria-label="Move Right"
        >
          <ArrowRight className="h-7 w-7" />
        </button>
      </div>

      {/* Slide & Jump Action Pads */}
      <div className="pointer-events-auto flex items-end gap-2.5">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onSlide();
          }}
          className="font-display flex h-16 w-16 flex-col items-center justify-center rounded-2xl border-4 border-white/60 bg-gradient-to-b from-[#36c9ff] to-[#007fd6] text-white shadow-lg transition-transform active:scale-90"
          aria-label="Slide"
        >
          <ArrowDown className="h-6 w-6" />
          <span className="text-[10px] font-bold">SLIDE</span>
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            onJump();
          }}
          className="font-display flex h-20 w-20 flex-col items-center justify-center rounded-2xl border-4 border-white/75 bg-gradient-to-b from-[#5cf26c] to-[#1ca33a] text-white shadow-xl transition-transform active:scale-90"
          aria-label="Jump"
        >
          <ArrowUp className="h-7 w-7" />
          <span className="text-xs font-bold">JUMP</span>
        </button>
      </div>
    </div>
  );
};
