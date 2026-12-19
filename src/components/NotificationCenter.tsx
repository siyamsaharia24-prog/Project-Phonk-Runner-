import React from 'react';
import {
  Bell,
  Gift,
  Music,
  ShoppingBag,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  type GameNotification,
  type GameNotificationKind,
} from '../game/notifications';

const KIND_STYLES: Record<
  GameNotificationKind,
  {
    border: string;
    bg: string;
    iconBg: string;
    titleColor: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  level: {
    border: 'border-[#ffd85c]',
    bg: 'bg-[#1e3d28]',
    iconBg: 'bg-[#f4cf86] text-[#2b1a0e]',
    titleColor: 'text-[#ffe596]',
    Icon: Sparkles,
  },
  unlock: {
    border: 'border-emerald-400',
    bg: 'bg-[#153a2a]',
    iconBg: 'bg-emerald-400 text-[#0c2618]',
    titleColor: 'text-emerald-200',
    Icon: Gift,
  },
  record: {
    border: 'border-amber-400',
    bg: 'bg-[#362814]',
    iconBg: 'bg-amber-400 text-[#2b1a0e]',
    titleColor: 'text-[#ffe596]',
    Icon: Trophy,
  },
  purchase: {
    border: 'border-[#f4cf86]',
    bg: 'bg-[#1b3a2e]',
    iconBg: 'bg-[#ded450] text-[#25280a]',
    titleColor: 'text-[#fff0aa]',
    Icon: ShoppingBag,
  },
  music: {
    border: 'border-fuchsia-400',
    bg: 'bg-[#2a1940]',
    iconBg: 'bg-fuchsia-400 text-[#1d092b]',
    titleColor: 'text-fuchsia-200',
    Icon: Music,
  },
  info: {
    border: 'border-cyan-400',
    bg: 'bg-[#133238]',
    iconBg: 'bg-cyan-400 text-[#082226]',
    titleColor: 'text-cyan-200',
    Icon: Bell,
  },
};

interface NotificationToastsProps {
  toasts: GameNotification[];
  onDismiss: (id: string) => void;
}

export const NotificationToasts: React.FC<NotificationToastsProps> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed top-16 left-1/2 z-[65] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 sm:top-5">
      {toasts.map((item) => {
        const style = KIND_STYLES[item.kind];
        const Icon = style.Icon;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onDismiss(item.id)}
            className={`pointer-events-auto flex w-full items-center gap-3 rounded-2xl border-[3px] ${style.border} ${style.bg} px-3.5 py-2.5 text-left text-white shadow-[0_6px_0_rgba(20,12,6,0.72)] transition-transform active:scale-[0.98]`}
          >
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#2b1a0e] ${style.iconBg}`}
            >
              <Icon className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className={`font-display truncate text-sm font-bold ${style.titleColor}`}>
                {item.title}
              </div>
              <div className="truncate text-[11px] font-semibold text-emerald-50/90">
                {item.message}
              </div>
            </div>
            <X className="h-4 w-4 shrink-0 text-white/60" />
          </button>
        );
      })}
    </div>
  );
};
