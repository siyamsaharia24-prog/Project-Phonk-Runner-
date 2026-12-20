import { useCallback, useEffect, useState } from 'react';
import { BANNER_SRC, SOCIAL_BAR_SRC } from '../game/ads';

const BAIT_CLASSES =
  'adsbox ad-banner pub_300x250 pub_300x250m text-ad textAd text_ad ad-placement ad-container adsbygoogle';

async function checkCosmeticBait(): Promise<boolean> {
  if (typeof document === 'undefined' || !document.body) return false;
  const bait = document.createElement('div');
  bait.className = BAIT_CLASSES;
  bait.setAttribute('aria-hidden', 'true');
  bait.style.position = 'fixed';
  bait.style.left = '-9999px';
  bait.style.top = '-9999px';
  bait.style.width = '12px';
  bait.style.height = '12px';
  bait.style.pointerEvents = 'none';
  bait.innerHTML = '&nbsp;';
  document.body.appendChild(bait);

  try {
    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => {
        window.setTimeout(resolve, 140);
      });
    });

    if (!document.body.contains(bait)) {
      return true;
    }

    const style = window.getComputedStyle(bait);
    return (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.opacity === '0' ||
      bait.offsetHeight === 0 ||
      bait.offsetWidth === 0
    );
  } finally {
    if (bait.parentNode) {
      bait.parentNode.removeChild(bait);
    }
  }
}

async function probeAdUrlBlocked(url: string, timeoutMs = 3500): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(url, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller.signal,
    });
    return false;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return false;
    }
    return true;
  } finally {
    window.clearTimeout(timer);
  }
}

async function isAppReachable(): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch('/icon.svg', {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function detectAdBlocker(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  if (!navigator.onLine) {
    return false;
  }

  const baitBlocked = await checkCosmeticBait();
  if (baitBlocked) {
    return true;
  }

  const [socialBlocked, bannerBlocked] = await Promise.all([
    probeAdUrlBlocked(SOCIAL_BAR_SRC),
    probeAdUrlBlocked(BANNER_SRC),
  ]);

  if (socialBlocked && bannerBlocked && navigator.onLine) {
    // Confirm the user actually has working connectivity so flaky networks don't false-positive.
    const reachable = await isAppReachable();
    if (reachable) {
      return true;
    }
  }

  return false;
}

export interface AdBlockStatus {
  isBlocked: boolean;
  isChecking: boolean;
  recheck: () => Promise<boolean>;
}

export function useAdBlockDetect(): AdBlockStatus {
  const [isBlocked, setIsBlocked] = useState<boolean>(false);
  const [isChecking, setIsChecking] = useState<boolean>(false);

  const recheck = useCallback(async (): Promise<boolean> => {
    setIsChecking(true);
    try {
      const blocked = await detectAdBlocker();
      setIsBlocked(blocked);
      return blocked;
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const initialTimer = window.setTimeout(() => {
      if (!active) return;
      void detectAdBlocker().then((blocked) => {
        if (active) setIsBlocked(blocked);
      });
    }, 220);

    const handleReturn = () => {
      if (document.visibilityState !== 'visible') return;
      void detectAdBlocker().then((blocked) => {
        if (active) setIsBlocked(blocked);
      });
    };

    window.addEventListener('focus', handleReturn);
    document.addEventListener('visibilitychange', handleReturn);
    window.addEventListener('online', handleReturn);

    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.removeEventListener('focus', handleReturn);
      document.removeEventListener('visibilitychange', handleReturn);
      window.removeEventListener('online', handleReturn);
    };
  }, []);

  return { isBlocked, isChecking, recheck };
}
