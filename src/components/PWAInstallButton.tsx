import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'chip' | 'card';
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'chip',
  onAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    onAction?.();
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (!isInstallable && !isIOS) {
    return null;
  }

  const iosModal = showIOSGuide && (
    <div className="pointer-events-auto fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4">
      <div className="stone-panel w-full max-w-sm rounded-3xl bg-[#1a3e2e] p-5 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-[#ffd85c]" />
            <h3 className="font-display text-xl font-bold text-[#ffe596]">
              INSTALL APP
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            className="stone-cube flex h-9 w-9 items-center justify-center rounded-xl bg-[#b83e21] text-white"
            aria-label="Close Install Guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-emerald-100/90">
          Add <strong className="text-[#ffe596]">Phonk Runner</strong> to your home screen for
          full-screen play and offline access:
        </p>

        <ol className="mt-3 space-y-2 rounded-2xl border-2 border-[#2b1a0e] bg-[#143024] p-3.5 text-sm text-emerald-50">
          <li className="flex items-center gap-2.5">
            <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f4cf86] text-xs font-bold text-[#2b1a0e]">
              1
            </span>
            <span className="flex items-center gap-1.5">
              Tap <Share className="inline h-4 w-4 text-cyan-300" />
              <strong>Share</strong> in Safari.
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f4cf86] text-xs font-bold text-[#2b1a0e]">
              2
            </span>
            <span>
              Tap <strong>Add to Home Screen</strong>.
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="stone-slab font-display mt-4 w-full rounded-xl bg-gradient-to-b from-[#66cb58] to-[#348a2b] py-2.5 text-sm font-bold text-white"
        >
          GOT IT
        </button>
      </div>
    </div>
  );

  if (variant === 'card') {
    return (
      <>
        <div className="flex items-center justify-between rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Download className="h-5 w-5 text-[#ffd85c]" />
            <div>
              <div className="font-display text-base font-bold">Install App</div>
              <div className="text-[11px] text-emerald-100/70">
                Add to home screen for offline play
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleInstallClick}
            className="stone-slab font-display rounded-xl bg-gradient-to-b from-[#f4cf86] to-[#cf994b] px-4 py-1.5 text-sm font-bold text-[#2b1a0e]"
          >
            {isIOS && !isInstallable ? 'HOW' : 'INSTALL'}
          </button>
        </div>
        {iosModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="pointer-events-auto stone-slab flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#f4cf86] to-[#cf994b] px-3 py-1.5 text-xs font-bold text-[#2b1a0e]"
        title="Install Phonk Runner as an app"
      >
        <Download className="h-3.5 w-3.5 stroke-[2.5]" />
        <span className="font-display">INSTALL APP</span>
      </button>
      {iosModal}
    </>
  );
};

interface PWAInstallPopupProps {
  visible: boolean;
  onClose: () => void;
  onAction?: () => void;
}

export const PWAInstallPopup: React.FC<PWAInstallPopupProps> = ({
  visible,
  onClose,
  onAction,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  if (!visible || isInstalled) {
    return null;
  }

  const handleInstall = async () => {
    onAction?.();
    const accepted = await install();
    if (accepted) {
      onClose();
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-[75] flex items-center justify-center bg-black/68 p-4">
      <div className="stone-panel w-full max-w-sm rounded-3xl border-[4px] border-[#ffd85c] bg-gradient-to-b from-[#21593f] to-[#123826] p-5 text-center text-white shadow-2xl">
        <div className="flex items-start justify-between">
          <div className="w-9" />
          <img
            src="/pwa-192x192.png"
            alt="Phonk Runner"
            className="h-16 w-16 rounded-2xl border-[3px] border-[#ffd85c] shadow-lg"
          />
          <button
            type="button"
            onClick={() => {
              onAction?.();
              onClose();
            }}
            className="stone-cube flex h-9 w-9 items-center justify-center rounded-xl bg-[#b83e21] text-white"
            aria-label="Close Install Popup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2 className="font-display mt-3 text-2xl font-bold text-[#ffe596]">
          ADD SHORTCUT
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-emerald-100/90">
          Install <strong className="text-[#ffe596]">Phonk Runner</strong> on your home
          screen for instant one-tap launch and smooth full-screen play!
        </p>

        {isInstallable ? (
          <div className="mt-4 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleInstall}
              className="stone-slab font-display flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#f4cf86] to-[#cf994b] py-3 text-base font-bold text-[#2b1a0e]"
            >
              <Download className="h-5 w-5 stroke-[2.5]" />
              <span>INSTALL NOW</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onAction?.();
                onClose();
              }}
              className="stone-slab font-display w-full rounded-xl bg-[#183d2d] py-2 text-xs font-bold text-emerald-100/85"
            >
              NOT NOW
            </button>
          </div>
        ) : isIOS ? (
          <div className="mt-4 text-left">
            <ol className="space-y-2 rounded-2xl border-2 border-[#2b1a0e] bg-[#143024] p-3.5 text-xs text-emerald-50">
              <li className="flex items-center gap-2.5">
                <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f4cf86] text-xs font-bold text-[#2b1a0e]">
                  1
                </span>
                <span className="flex items-center gap-1.5">
                  Tap <Share className="inline h-3.5 w-3.5 text-cyan-300" />
                  <strong>Share</strong> in Safari.
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f4cf86] text-xs font-bold text-[#2b1a0e]">
                  2
                </span>
                <span>
                  Tap <strong>Add to Home Screen</strong>.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => {
                onAction?.();
                onClose();
              }}
              className="stone-slab font-display mt-3 w-full rounded-xl bg-gradient-to-b from-[#66cb58] to-[#348a2b] py-2.5 text-sm font-bold text-white"
            >
              GOT IT
            </button>
          </div>
        ) : (
          <div className="mt-4 text-left">
            <ol className="space-y-2 rounded-2xl border-2 border-[#2b1a0e] bg-[#143024] p-3.5 text-xs text-emerald-50">
              <li className="flex items-center gap-2.5">
                <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f4cf86] text-xs font-bold text-[#2b1a0e]">
                  1
                </span>
                <span>
                  Tap your browser menu (<strong>⋮</strong> or <strong>⋯</strong>).
                </span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#f4cf86] text-xs font-bold text-[#2b1a0e]">
                  2
                </span>
                <span>
                  Select <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => {
                onAction?.();
                onClose();
              }}
              className="stone-slab font-display mt-3 w-full rounded-xl bg-gradient-to-b from-[#66cb58] to-[#348a2b] py-2.5 text-sm font-bold text-white"
            >
              PLAY NOW
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

