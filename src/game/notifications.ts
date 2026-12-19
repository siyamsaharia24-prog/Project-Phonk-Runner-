export type GameNotificationKind =
  | 'unlock'
  | 'level'
  | 'record'
  | 'purchase'
  | 'music'
  | 'info';

export interface GameNotification {
  id: string;
  kind: GameNotificationKind;
  title: string;
  message: string;
  timestamp: number;
}

const ASKED_PERM_KEY = 'phonk_runner_notif_prompted_v1';

export function createNotification(
  kind: GameNotificationKind,
  title: string,
  message: string,
): GameNotification {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind,
    title,
    message,
    timestamp: Date.now(),
  };
}

export type BrowserNotificationPermissionState = NotificationPermission | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function hasAskedBrowserPermission(): boolean {
  try {
    return localStorage.getItem(ASKED_PERM_KEY) === '1';
  } catch {
    return true;
  }
}

export function markAskedBrowserPermission(): void {
  try {
    localStorage.setItem(ASKED_PERM_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  markAskedBrowserPermission();
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return;
  try {
    const opts: NotificationOptions = {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
    };
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      void navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, opts))
        .catch(() => {
          new Notification(title, opts);
        });
    } else {
      new Notification(title, opts);
    }
  } catch {
    // Ignore restricted environments
  }
}
