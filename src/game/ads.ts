export const SOCIAL_BAR_SRC = 'https://bauval.org/14/3562d4a6250b04890c66d06190796ee5';
export const BANNER_KEY = '2b42ae611df0b39f20e33433e5091e85';
export const BANNER_SRC = 'https://bauval.org/22/2b42ae611df0b39f20e33433e5091e85';
export const POPUNDER_SRC = 'https://abscloud.org/1/09f519dffe2eab5aca8a7727819a6727';
export const SMARTLINK_URL = 'https://araplhn.org/4/f3496cc532eea6118119c80a36b55c56';

export const BANNER_WIDTH = 728;
export const BANNER_HEIGHT = 90;

// Throttle popunder triggers so rapid clicks or back-to-back events never spam players.
const POPUNDER_COOLDOWN_MS = 90_000;

let socialBarLoaded = false;
let lastPopunderAt = 0;

function isBrowserReady(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

export function loadSocialBarAd(): void {
  if (!isBrowserReady() || socialBarLoaded) return;
  socialBarLoaded = true;
  try {
    const script = document.createElement('script');
    script.src = SOCIAL_BAR_SRC;
    script.async = true;
    script.setAttribute('data-cfasync', 'false');
    script.setAttribute('data-ad-slot', 'social-bar');
    document.body.appendChild(script);
  } catch {
    // Fail silently if blocked by browser or ad blocker
  }
}

export function triggerPopunderAd(_reason: 'purchase' | 'achievement' | 'round-end'): void {
  if (!isBrowserReady()) return;
  const now = Date.now();
  if (lastPopunderAt > 0 && now - lastPopunderAt < POPUNDER_COOLDOWN_MS) {
    return;
  }
  lastPopunderAt = now;
  try {
    const existing = document.querySelector('script[data-ad-slot="popunder"]');
    if (existing) {
      existing.remove();
    }
    const script = document.createElement('script');
    script.src = POPUNDER_SRC;
    script.async = true;
    script.setAttribute('data-cfasync', 'false');
    script.setAttribute('data-ad-slot', 'popunder');
    document.body.appendChild(script);
  } catch {
    // Fail silently if blocked by browser or ad blocker
  }
}

export function getBannerSrcDoc(): string {
  return [
    '<!doctype html>',
    '<html><head><meta charset="utf-8" />',
    '<style>html,body{margin:0;padding:0;overflow:hidden;background:transparent;display:flex;align-items:center;justify-content:center;width:728px;height:90px;}</style>',
    '</head><body>',
    '<script>',
    `atOptions = {'key':'${BANNER_KEY}','format':'iframe','height':${BANNER_HEIGHT},'width':${BANNER_WIDTH},'params':{}};`,
    '</script>',
    `<script data-cfasync="false" src="${BANNER_SRC}"></script>`,
    '</body></html>',
  ].join('');
}
