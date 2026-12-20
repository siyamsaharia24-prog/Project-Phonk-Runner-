import React, { useState } from 'react';
import { RefreshCw, RotateCw, ShieldAlert } from 'lucide-react';

interface AdBlockGateProps {
  visible: boolean;
  isChecking: boolean;
  onRecheck: () => Promise<boolean>;
}

export const AdBlockGate: React.FC<AdBlockGateProps> = ({
  visible,
  isChecking,
  onRecheck,
}) => {
  const [stillBlockedMsg, setStillBlockedMsg] = useState(false);

  if (!visible) {
    return null;
  }

  const handleRecheck = async () => {
    setStillBlockedMsg(false);
    const blocked = await onRecheck();
    if (blocked) {
      setStillBlockedMsg(true);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="adblock-gate-title"
      aria-describedby="adblock-gate-desc"
      className="pointer-events-auto fixed inset-0 z-[120] flex touch-none items-center justify-center bg-[#06120c]/96 p-4 select-none"
    >
      <div className="stone-panel w-full max-w-sm rounded-3xl border-[4px] border-[#ffd85c] bg-gradient-to-b from-[#21593f] to-[#123826] p-5 text-center text-white shadow-2xl">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#ffd85c] bg-[#b83e21] shadow-lg">
          <ShieldAlert className="h-9 w-9 text-[#ffe596]" />
        </div>

        <h2
          id="adblock-gate-title"
          className="font-display mt-3 text-2xl font-bold text-[#ffe596]"
        >
          AD BLOCKER DETECTED
        </h2>

        <p
          id="adblock-gate-desc"
          className="mt-2 text-xs leading-relaxed text-emerald-100/90 sm:text-sm"
        >
          Please turn off your ad blocker to enter{' '}
          <strong className="text-[#ffe596]">Phonk Runner</strong>. Ads keep the game free
          for everyone.
        </p>

        <ol className="mt-4 space-y-2 rounded-2xl border-2 border-[#2b1a0e] bg-[#143024] p-3.5 text-left text-xs text-emerald-50">
          <li className="flex items-center gap-2.5">
            <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f4cf86] text-xs font-bold text-[#2b1a0e]">
              1
            </span>
            <span>Tap your ad blocker or shield icon in your browser bar.</span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f4cf86] text-xs font-bold text-[#2b1a0e]">
              2
            </span>
            <span>Pause or allow ads on this site.</span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f4cf86] text-xs font-bold text-[#2b1a0e]">
              3
            </span>
            <span>Tap the button below to enter the game.</span>
          </li>
        </ol>

        {stillBlockedMsg && (
          <div className="mt-3 rounded-xl border border-rose-400/50 bg-rose-950/60 px-3 py-2 text-xs font-bold text-rose-200">
            Ad blocker is still active. Please turn it off and try again.
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={isChecking}
            onClick={() => void handleRecheck()}
            className="stone-slab font-display flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#f4cf86] to-[#cf994b] py-3 text-base font-bold text-[#2b1a0e] disabled:opacity-70"
          >
            <RefreshCw className={`h-5 w-5 stroke-[2.5] ${isChecking ? 'animate-spin' : ''}`} />
            <span>{isChecking ? 'CHECKING...' : 'I TURNED IT OFF'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="stone-slab font-display flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#183d2d] py-2 text-xs font-bold text-emerald-100/85"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>RELOAD PAGE</span>
          </button>
        </div>
      </div>
    </div>
  );
};
