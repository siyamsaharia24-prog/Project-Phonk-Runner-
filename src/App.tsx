import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Compass,
  Footprints,
  Gamepad2,
  Gift,
  Home,
  Lock,
  Magnet,
  Music,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Settings,
  ShoppingBag,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { AdBlockGate } from './components/AdBlockGate';
import { BannerAd, SmartlinkAdButton } from './components/BannerAd';
import { GearShowcase, GearThumbnail } from './components/GearPreviewShowcase';
import { NotificationToasts } from './components/NotificationCenter';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton, PWAInstallPopup } from './components/PWAInstallButton';
import { TouchControls } from './components/TouchControls';
import { useAdBlockDetect } from './hooks/useAdBlockDetect';
import { loadSocialBarAd, triggerPopunderAd } from './game/ads';
import { SoundManager } from './game/audio';
import {
  type BrowserNotificationPermissionState,
  createNotification,
  type GameNotification,
  type GameNotificationKind,
  getBrowserNotificationPermission,
  hasAskedBrowserPermission,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
} from './game/notifications';
import {
  type CustomTrackMeta,
  deleteCustomTrack,
  formatFileSize,
  listCustomTracksWithBlobs,
  saveCustomTrack,
} from './game/customMusicDb';
import { GameEngine } from './game/GameEngine';
import {
  type ClaimedRewardBundle,
  collectLevelRewards,
  CUSTOM_MUSIC_UNLOCK,
  formatLevelRewardSummary,
  getHeroConfig,
  getJetpackConfig,
  getLevelInfo,
  getLevelRewardsUpTo,
  getLevelSpec,
  getPowerUpDuration,
  getSkateboardConfig,
  getUpgradeCost,
  getUpgradeUnlockLevel,
  HERO_CONFIGS,
  JETPACK_CONFIGS,
  loadSaveData,
  recordLeaderboardRun,
  sanitizePlayerName,
  saveProgress,
  SKATEBOARD_CONFIGS,
  STORE_ITEM_PRICES,
  STORE_ITEM_UNLOCK_LEVELS,
  updateLeaderboardPlayerName,
  WORLD_UNLOCK_COSTS,
  WORLD_UNLOCK_LEVELS,
} from './game/storage';
import type {
  GraphicsQuality,
  HeroId,
  HudSnapshot,
  JetpackId,
  PowerUpType,
  SaveData,
  SkateboardId,
  WorldId,
} from './game/types';
import { WORLD_THEMES } from './game/worlds';

const WORLD_LIST: WorldId[] = ['jungle', 'coral', 'metro'];
const HERO_LIST: HeroId[] = HERO_CONFIGS.map((h) => h.id);

type HomeModal =
  | 'none'
  | 'store'
  | 'leaderboard'
  | 'settings'
  | 'worlds'
  | 'levels'
  | 'music';
type StoreTab = 'heroes' | 'boards' | 'jetpacks' | 'gear' | 'maps' | 'music';

const UPGRADE_META: {
  key: PowerUpType;
  label: string;
  desc: string;
  accent: string;
}[] = [
  {
    key: 'magnet',
    label: 'Coin Magnet',
    desc: 'Pulls all 5 lanes & grants 2x Coins per coin',
    accent: 'text-pink-300',
  },
  {
    key: 'sneakers',
    label: 'Jumping Shoes',
    desc: 'High-spring super jumps over tall trains',
    accent: 'text-cyan-300',
  },
  {
    key: 'jetpack',
    label: 'Sky Jetpack',
    desc: 'Soar above obstacles through sky coins',
    accent: 'text-amber-300',
  },
  {
    key: 'multiplier',
    label: '2x Score Star',
    desc: 'Doubles every score & distance point',
    accent: 'text-yellow-300',
  },
];

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const soundRef = useRef<SoundManager | null>(null);

  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const [selectedWorld, setSelectedWorld] = useState<WorldId>(
    () => loadSaveData().selectedWorld,
  );
  const [previewHero, setPreviewHero] = useState<HeroId>(
    () => loadSaveData().selectedHero,
  );
  const [previewBoard, setPreviewBoard] = useState<SkateboardId>(
    () => loadSaveData().selectedSkateboard,
  );
  const [previewJetpack, setPreviewJetpack] = useState<JetpackId>(
    () => loadSaveData().selectedJetpack,
  );
  const [activeModal, setActiveModal] = useState<HomeModal>('none');
  const [storeTab, setStoreTab] = useState<StoreTab>('gear');
  const [storeNotice, setStoreNotice] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<boolean>(false);
  const [nameDraft, setNameDraft] = useState<string>(() => loadSaveData().playerName);
  const [showIntro, setShowIntro] = useState<boolean>(true);
  const [introFading, setIntroFading] = useState<boolean>(false);
  const [customTracks, setCustomTracks] = useState<CustomTrackMeta[]>([]);
  const [previewingTrackId, setPreviewingTrackId] = useState<string | null>(null);
  const [musicBusy, setMusicBusy] = useState<boolean>(false);
  const [adRoundKey, setAdRoundKey] = useState<number>(0);
  const [installPopupDismissed, setInstallPopupDismissed] = useState<boolean>(false);
  const {
    isBlocked: adBlockDetected,
    isChecking: adBlockChecking,
    recheck: recheckAdBlock,
  } = useAdBlockDetect();
  const adBlockDetectedRef = useRef<boolean>(false);
  adBlockDetectedRef.current = adBlockDetected;
  const customTrackUrlsRef = useRef<Map<string, string>>(new Map());
  const musicInputRef = useRef<HTMLInputElement>(null);
  const [toastQueue, setToastQueue] = useState<GameNotification[]>([]);
  const [browserPerm, setBrowserPerm] = useState<BrowserNotificationPermissionState>(() =>
    getBrowserNotificationPermission(),
  );
  const toastTimersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToastQueue((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushNotification = useCallback(
    (
      kind: GameNotificationKind,
      title: string,
      message: string,
      options?: { toast?: boolean; browser?: boolean },
    ) => {
      const enabled = saveRef.current.notificationsEnabled !== false;
      if (!enabled) return;
      const entry = createNotification(kind, title, message);
      if (options?.toast !== false) {
        setToastQueue((prev) => [entry, ...prev].slice(0, 3));
        const timer = window.setTimeout(() => {
          toastTimersRef.current.delete(entry.id);
          setToastQueue((prev) => prev.filter((t) => t.id !== entry.id));
        }, 3600);
        toastTimersRef.current.set(entry.id, timer);
      }
      if (options?.browser !== false) {
        sendBrowserNotification(title, message);
      }
    },
    [],
  );

  const pushNotificationRef = useRef(pushNotification);
  useEffect(() => {
    pushNotificationRef.current = pushNotification;
  }, [pushNotification]);

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      toastTimersRef.current.clear();
    };
  }, []);

  const [hud, setHud] = useState<HudSnapshot>(() => {
    const s = loadSaveData();
    return {
      phase: 'title',
      worldId: s.selectedWorld,
      heroId: s.selectedHero,
      laneCount: 3,
      score: 0,
      highScore: s.highScore,
      coins: 0,
      distance: 0,
      multiplier: 1,
      hoverboards: s.hoverboards,
      hoverboardTimer: 0,
      magnetCharges: s.magnetCharges,
      shoeCharges: s.shoeCharges,
      playerLevel: getLevelInfo(s.lifetimeCoins).level,
      lifetimeCoins: s.lifetimeCoins,
      powerUps: { magnet: 0, sneakers: 0, jetpack: 0, multiplier: 0 },
      chaserClose: false,
      bannerText: null,
      canContinue: false,
      isRaining: false,
    };
  });

  const [runSummary, setRunSummary] = useState<{
    score: number;
    coins: number;
    distance: number;
    isNewBest: boolean;
    leveledUp: boolean;
    newLevel: number;
    rewards: ClaimedRewardBundle | null;
  } | null>(null);

  const [levelUpModal, setLevelUpModal] = useState<{
    level: number;
    title: string;
    rewards: ClaimedRewardBundle;
  } | null>(null);

  const saveRef = useRef<SaveData>(saveData);
  saveRef.current = saveData;
  const levelModalOpenedAtRef = useRef<number>(0);

  const [touchButtonsVisible, setTouchButtonsVisible] = useState<boolean>(
    () => loadSaveData().touchControlsEnabled,
  );

  const cycleHeroRef = useRef<(dir: -1 | 1) => void>(() => {});

  const cycleHero = useCallback((dir: -1 | 1) => {
    soundRef.current?.playButton();
    setPreviewHero((curr) => {
      const idx = HERO_LIST.indexOf(curr);
      const nextIdx = (idx + dir + HERO_LIST.length) % HERO_LIST.length;
      const nextId = HERO_LIST[nextIdx];
      engineRef.current?.setHero(nextId);
      setSaveData((prev) => {
        if (prev.unlockedHeroes.includes(nextId)) {
          const updated = { ...prev, selectedHero: nextId };
          saveProgress(updated);
          return updated;
        }
        return prev;
      });
      return nextId;
    });
  }, []);

  useEffect(() => {
    cycleHeroRef.current = cycleHero;
  }, [cycleHero]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialSave = loadSaveData();
    const sound = new SoundManager(initialSave.muted, initialSave.musicEnabled);
    soundRef.current = sound;

    const engine = new GameEngine(
      mount,
      sound,
      {
        onHudUpdate: (snap) => {
          setHud(snap);
        },
        onTitleSwipeHero: (dir) => {
          cycleHeroRef.current(dir);
        },
        onGameOver: (summary) => {
          const prev = saveRef.current;
          const isNewBest = summary.score > prev.highScore;
          const prevLvl = getLevelInfo(prev.lifetimeCoins).level;
          const nextLifetimeCoins = prev.lifetimeCoins + summary.coins;
          const nextLvl = getLevelInfo(nextLifetimeCoins).level;
          const rewards = collectLevelRewards(prev.claimedLevel, nextLvl);
          const hasRewards = rewards.levelsReached.length > 0;

          setRunSummary({
            score: summary.score,
            coins: summary.coins,
            distance: summary.distance,
            isNewBest,
            leveledUp: nextLvl > prevLvl,
            newLevel: nextLvl,
            rewards: hasRewards ? rewards : null,
          });

          if (hasRewards) {
            const spec = getLevelSpec(nextLvl);
            levelModalOpenedAtRef.current = performance.now();
            setLevelUpModal({
              level: nextLvl,
              title: spec.title,
              rewards,
            });
            window.setTimeout(() => {
              soundRef.current?.playLevelWin();
            }, 180);
          }

          if (nextLvl > prevLvl) {
            const spec = getLevelSpec(nextLvl);
            pushNotificationRef.current(
              'level',
              `Level ${nextLvl} Reached!`,
              `Rank: ${spec.title} · Score Bonus +${spec.scoreMultBonus}x`,
              { toast: false },
            );
            const unlockedTitles: string[] = [];
            for (const h of HERO_CONFIGS) {
              if (h.price > 0 && h.unlockLevel > prevLvl && h.unlockLevel <= nextLvl) {
                unlockedTitles.push(h.name);
              }
            }
            for (const b of SKATEBOARD_CONFIGS) {
              if (b.price > 0 && b.unlockLevel > prevLvl && b.unlockLevel <= nextLvl) {
                unlockedTitles.push(`${b.name} board`);
              }
            }
            for (const j of JETPACK_CONFIGS) {
              if (j.price > 0 && j.unlockLevel > prevLvl && j.unlockLevel <= nextLvl) {
                unlockedTitles.push(j.name);
              }
            }
            for (const w of WORLD_LIST) {
              if (
                WORLD_UNLOCK_LEVELS[w] > prevLvl &&
                WORLD_UNLOCK_LEVELS[w] <= nextLvl
              ) {
                unlockedTitles.push(WORLD_THEMES[w].name);
              }
            }
            if (
              CUSTOM_MUSIC_UNLOCK.level > prevLvl &&
              CUSTOM_MUSIC_UNLOCK.level <= nextLvl
            ) {
              unlockedTitles.push('Custom Music Studio');
            }
            if (unlockedTitles.length > 0) {
              pushNotificationRef.current(
                'unlock',
                'New Unlocks Ready!',
                `Now available in Store: ${unlockedTitles.join(', ')}`,
                { toast: true },
              );
            }
          }

          if (isNewBest && summary.score > 0 && prev.highScore > 0) {
            pushNotificationRef.current(
              'record',
              'New High Score!',
              `You set a new record of ${summary.score.toLocaleString()} points (${summary.distance}m).`,
            );
          }

          setAdRoundKey((k) => k + 1);
          triggerPopunderAd(
            nextLvl > prevLvl || (isNewBest && summary.score > 0 && prev.highScore > 0)
              ? 'achievement'
              : 'round-end',
          );

          const nextHoverboards =
            Math.max(0, prev.hoverboards - summary.hoverboardsUsed) +
            rewards.skateboards;
          const nextMagnets =
            Math.max(0, summary.remainingMagnets) + rewards.magnets;
          const nextShoes =
            Math.max(0, summary.remainingShoes) + rewards.shoes;
          const nextLeaderboard = recordLeaderboardRun(prev.leaderboard, {
            playerName: prev.playerName,
            heroId: prev.selectedHero,
            worldId: prev.selectedWorld,
            score: summary.score,
            distance: summary.distance,
          });
          const next: SaveData = {
            ...prev,
            highScore: Math.max(prev.highScore, summary.score),
            totalCoins: prev.totalCoins + summary.coins + rewards.coinsBonus,
            lifetimeCoins: nextLifetimeCoins,
            bestDistance: Math.max(prev.bestDistance, summary.distance),
            claimedLevel: Math.max(prev.claimedLevel, nextLvl),
            hoverboards: nextHoverboards,
            magnetCharges: nextMagnets,
            shoeCharges: nextShoes,
            leaderboard: nextLeaderboard,
          };
          saveRef.current = next;
          saveProgress(next);
          setSaveData(next);
          engineRef.current?.syncSaveValues(
            next.highScore,
            next.hoverboards,
            next.magnetCharges,
            next.shoeCharges,
            next.lifetimeCoins,
          );
        },
      },
      initialSave.selectedWorld,
      initialSave.selectedHero,
      initialSave.highScore,
      initialSave.hoverboards,
      initialSave.magnetCharges,
      initialSave.shoeCharges,
      initialSave.lifetimeCoins,
      initialSave.upgrades,
      initialSave.graphicsQuality,
      initialSave.selectedSkateboard,
      initialSave.selectedJetpack,
    );
    engineRef.current = engine;
    engine.setIntroPlaying(true);

    return () => {
      engine.dispose();
      sound.dispose();
      customTrackUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      customTrackUrlsRef.current.clear();
      engineRef.current = null;
      soundRef.current = null;
    };
  }, []);

  // Load saved custom user tracks from IndexedDB and sync into SoundManager
  useEffect(() => {
    let cancelled = false;
    void listCustomTracksWithBlobs()
      .then((rows) => {
        if (cancelled) return;
        const urlMap = customTrackUrlsRef.current;
        const metas: CustomTrackMeta[] = [];
        const urls: string[] = [];
        for (const r of rows) {
          let url = urlMap.get(r.id);
          if (!url) {
            url = URL.createObjectURL(r.blob);
            urlMap.set(r.id, url);
          }
          metas.push({
            id: r.id,
            name: r.name,
            size: r.size,
            mimeType: r.mimeType,
            addedAt: r.addedAt,
          });
          urls.push(url);
        }
        setCustomTracks(metas);
        soundRef.current?.setCustomTracks(urls);
        const lobbyId = saveRef.current.customLobbyTrackId;
        if (lobbyId && urlMap.has(lobbyId)) {
          soundRef.current?.setCustomLobbyTrack(urlMap.get(lobbyId) ?? null);
        }
      })
      .catch(() => {
        // Ignore IndexedDB unavailability
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const finishIntro = useCallback(() => {
    setShowIntro(false);
    engineRef.current?.setIntroPlaying(false);
    if (!adBlockDetectedRef.current) {
      loadSocialBarAd();
    }
  }, []);

  useEffect(() => {
    if (adBlockDetected) {
      if (engineRef.current?.getPhase() === 'playing') {
        engineRef.current.setPhase('paused');
      }
      soundRef.current?.stopMusic(false);
    } else if (!showIntro) {
      loadSocialBarAd();
    }
  }, [adBlockDetected, showIntro]);

  useEffect(() => {
    engineRef.current?.setIntroPlaying(showIntro);
    if (!showIntro) return;
    const fadeTimer = window.setTimeout(() => setIntroFading(true), 3750);
    const endTimer = window.setTimeout(() => finishIntro(), 4100);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(endTimer);
    };
  }, [showIntro, finishIntro]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (adBlockDetected || showIntro) {
        return;
      }
      const engine = engineRef.current;
      if (!engine) return;
      const phase = engine.getPhase();

      if (levelUpModal) {
        if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          if (performance.now() - levelModalOpenedAtRef.current > 450) {
            soundRef.current?.playPowerUp();
            setLevelUpModal(null);
          }
        }
        return;
      }

      if (activeModal !== 'none') {
        if (e.code === 'Escape') {
          setActiveModal('none');
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (phase === 'playing') {
          engine.setPhase('paused');
        } else if (phase === 'paused') {
          engine.setPhase('playing');
        }
      } else if (phase === 'title' && (e.code === 'ArrowLeft' || e.code === 'KeyA')) {
        e.preventDefault();
        cycleHeroRef.current(-1);
      } else if (phase === 'title' && (e.code === 'ArrowRight' || e.code === 'KeyD')) {
        e.preventDefault();
        cycleHeroRef.current(1);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        if (phase === 'gameOver') {
          e.preventDefault();
          soundRef.current?.playButton();
          setRunSummary(null);
          setLevelUpModal(null);
          engine.startRun(selectedWorld, saveData.selectedHero);
        } else if (phase === 'title') {
          e.preventDefault();
          handlePlayTap();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleToggleMute = () => {
    setSaveData((prev) => {
      const nextMuted = !prev.muted;
      soundRef.current?.setMuted(nextMuted);
      if (!nextMuted) {
        const phase = engineRef.current?.getPhase();
        if (phase === 'playing') {
          soundRef.current?.startMusic();
        } else if (phase === 'title' && !showIntro) {
          soundRef.current?.startLobbyMusic();
        }
      }
      const next = { ...prev, muted: nextMuted };
      saveProgress(next);
      return next;
    });
  };

  const handleToggleMusic = () => {
    soundRef.current?.playButton();
    setSaveData((prev) => {
      const nextMusic = !prev.musicEnabled;
      soundRef.current?.setMusicEnabled(nextMusic);
      if (nextMusic) {
        const phase = engineRef.current?.getPhase();
        if (phase === 'playing') {
          soundRef.current?.startMusic();
        } else if (phase === 'title' && !showIntro) {
          soundRef.current?.startLobbyMusic();
        }
      }
      const next = { ...prev, musicEnabled: nextMusic };
      saveProgress(next);
      return next;
    });
  };

  const handleToggleTouchSetting = () => {
    soundRef.current?.playButton();
    setSaveData((prev) => {
      const nextVal = !prev.touchControlsEnabled;
      setTouchButtonsVisible(nextVal);
      const next = { ...prev, touchControlsEnabled: nextVal };
      saveProgress(next);
      return next;
    });
  };

  const handleSetGraphics = (q: GraphicsQuality) => {
    soundRef.current?.playButton();
    engineRef.current?.setGraphicsQuality(q);
    setSaveData((prev) => {
      const next = { ...prev, graphicsQuality: q };
      saveProgress(next);
      return next;
    });
  };

  const handleToggleNotifications = () => {
    soundRef.current?.playButton();
    let turnedOn = false;
    setSaveData((prev) => {
      const nextVal = !(prev.notificationsEnabled !== false);
      turnedOn = nextVal;
      const next: SaveData = { ...prev, notificationsEnabled: nextVal };
      saveRef.current = next;
      saveProgress(next);
      return next;
    });
    if (turnedOn) {
      pushNotification('info', 'Alerts Enabled', 'You will receive unlock, level-up, and store alerts.', {
        toast: true,
        browser: false,
      });
    }
  };

  const handleRequestBrowserAlerts = async () => {
    soundRef.current?.playButton();
    const res = await requestBrowserNotificationPermission();
    setBrowserPerm(res);
    if (res === 'granted') {
      pushNotification(
        'info',
        'Browser Alerts On',
        'Phonk Runner can now notify you when the app is in the background.',
      );
    }
  };

  const handleUnlockOrSelectWorld = (w: WorldId): boolean => {
    if (saveData.unlockedWorlds.includes(w)) {
      soundRef.current?.playButton();
      setSelectedWorld(w);
      setSaveData((prev) => {
        const next = { ...prev, selectedWorld: w };
        saveProgress(next);
        return next;
      });
      engineRef.current?.setWorld(w);
      setStoreNotice(`${WORLD_THEMES[w].name} selected!`);
      return true;
    }

    const reqLevel = WORLD_UNLOCK_LEVELS[w];
    const currentLevel = getLevelInfo(saveData.lifetimeCoins).level;
    const cost = WORLD_UNLOCK_COSTS[w];
    triggerPopunderAd('purchase');
    if (currentLevel < reqLevel) {
      soundRef.current?.playHit();
      setStoreNotice(
        `Reach Level ${reqLevel} to unlock ${WORLD_THEMES[w].name} (${cost.toLocaleString()} coins).`,
      );
      return false;
    }

    if (saveData.totalCoins >= cost) {
      soundRef.current?.playPowerUp();
      setSelectedWorld(w);
      setSaveData((prev) => {
        const next: SaveData = {
          ...prev,
          totalCoins: prev.totalCoins - cost,
          selectedWorld: w,
          unlockedWorlds: [...prev.unlockedWorlds, w],
        };
        saveProgress(next);
        return next;
      });
      engineRef.current?.setWorld(w);
      setStoreNotice(`${WORLD_THEMES[w].name} unlocked!`);
      pushNotification(
        'unlock',
        'Map Unlocked!',
        `${WORLD_THEMES[w].name} is now ready to run!`,
      );
      return true;
    }

    soundRef.current?.playHit();
    setStoreNotice(
      `Need ${(cost - saveData.totalCoins).toLocaleString()} more coins to unlock ${WORLD_THEMES[w].name}.`,
    );
    return false;
  };

  const handleUnlockOrSelectHero = (heroId: HeroId): boolean => {
    const cfg = getHeroConfig(heroId);
    if (saveData.unlockedHeroes.includes(heroId)) {
      soundRef.current?.playButton();
      setPreviewHero(heroId);
      engineRef.current?.setHero(heroId);
      setSaveData((prev) => {
        const next = { ...prev, selectedHero: heroId };
        saveProgress(next);
        return next;
      });
      setStoreNotice(`${cfg.name} equipped!`);
      return true;
    }

    const currentLevel = getLevelInfo(saveData.lifetimeCoins).level;
    triggerPopunderAd('purchase');
    if (currentLevel < cfg.unlockLevel) {
      soundRef.current?.playHit();
      setStoreNotice(
        `Reach Level ${cfg.unlockLevel} to unlock ${cfg.name} (${cfg.price.toLocaleString()} coins).`,
      );
      return false;
    }

    if (saveData.totalCoins >= cfg.price) {
      soundRef.current?.playPowerUp();
      setPreviewHero(heroId);
      engineRef.current?.setHero(heroId);
      setSaveData((prev) => {
        const next: SaveData = {
          ...prev,
          totalCoins: prev.totalCoins - cfg.price,
          selectedHero: heroId,
          unlockedHeroes: [...prev.unlockedHeroes, heroId],
        };
        saveProgress(next);
        return next;
      });
      setStoreNotice(`${cfg.name} unlocked and equipped!`);
      pushNotification(
        'unlock',
        'Hero Unlocked!',
        `${cfg.name} (${cfg.tierLabel}) is unlocked and equipped.`,
      );
      return true;
    }

    soundRef.current?.playHit();
    setStoreNotice(
      `Need ${(cfg.price - saveData.totalCoins).toLocaleString()} more coins to buy ${cfg.name}.`,
    );
    return false;
  };

  const handlePlayTap = () => {
    soundRef.current?.playButton();
    setRunSummary(null);
    setLevelUpModal(null);
    setActiveModal('none');

    if (
      saveRef.current.notificationsEnabled !== false &&
      getBrowserNotificationPermission() === 'default' &&
      !hasAskedBrowserPermission()
    ) {
      void requestBrowserNotificationPermission().then((res) => setBrowserPerm(res));
    }

    if (saveData.unlockedHeroes.includes(previewHero)) {
      engineRef.current?.startRun(selectedWorld, previewHero);
      return;
    }

    const heroCfg = getHeroConfig(previewHero);
    const currentLevel = getLevelInfo(saveData.lifetimeCoins).level;
    if (currentLevel < heroCfg.unlockLevel) {
      setStoreTab('heroes');
      setStoreNotice(
        `Reach Level ${heroCfg.unlockLevel} to unlock ${heroCfg.name}, then buy for ${heroCfg.price.toLocaleString()} coins!`,
      );
      setActiveModal('store');
      return;
    }

    if (saveData.totalCoins >= heroCfg.price) {
      handleUnlockOrSelectHero(previewHero);
      engineRef.current?.startRun(selectedWorld, previewHero);
    } else {
      setStoreTab('heroes');
      setStoreNotice(
        `Collect ${(heroCfg.price - saveData.totalCoins).toLocaleString()} more coins to buy ${heroCfg.name}!`,
      );
      setActiveModal('store');
    }
  };

  const handleContinueTap = () => {
    soundRef.current?.playButton();
    setRunSummary(null);
    setLevelUpModal(null);
    setActiveModal('none');

    if (hud.canContinue && engineRef.current?.continueRun()) {
      return;
    }

    const heroToRun = saveData.unlockedHeroes.includes(previewHero)
      ? previewHero
      : saveData.selectedHero;
    setPreviewHero(heroToRun);
    engineRef.current?.startRun(saveData.selectedWorld, heroToRun);
  };

  const handleBuySkateboard = (qty: 1 | 3) => {
    const reqLevel =
      qty === 1
        ? STORE_ITEM_UNLOCK_LEVELS.skateboardSingle
        : STORE_ITEM_UNLOCK_LEVELS.skateboardPack;
    const currentLevel = getLevelInfo(saveData.lifetimeCoins).level;
    triggerPopunderAd('purchase');
    if (currentLevel < reqLevel) {
      soundRef.current?.playHit();
      setStoreNotice(`Reach Level ${reqLevel} to buy the ${qty}-pack of Skateboards.`);
      return;
    }
    const cost =
      qty === 1
        ? STORE_ITEM_PRICES.skateboardSingle
        : STORE_ITEM_PRICES.skateboardPack;
    if (saveData.totalCoins < cost) {
      soundRef.current?.playHit();
      setStoreNotice(`Need ${cost - saveData.totalCoins} more coins for Skateboard.`);
      return;
    }
    soundRef.current?.playPowerUp();
    setSaveData((prev) => {
      const next: SaveData = {
        ...prev,
        totalCoins: prev.totalCoins - cost,
        hoverboards: prev.hoverboards + qty,
      };
      saveProgress(next);
      engineRef.current?.syncSaveValues(
        next.highScore,
        next.hoverboards,
        next.magnetCharges,
        next.shoeCharges,
        next.lifetimeCoins,
      );
      return next;
    });
    setStoreNotice(`Purchased +${qty} Skateboard${qty > 1 ? 's' : ''}!`);
    pushNotification(
      'purchase',
      'Skateboard Purchased',
      `Added +${qty} Skateboard${qty > 1 ? 's' : ''} to your inventory.`,
    );
  };

  const handleSelectOrBuySkateboard = (boardId: SkateboardId) => {
    setPreviewBoard(boardId);
    const cfg = getSkateboardConfig(boardId);
    if (saveData.unlockedSkateboards.includes(boardId)) {
      soundRef.current?.playButton();
      engineRef.current?.setSkateboard(boardId);
      setSaveData((prev) => {
        const next: SaveData = { ...prev, selectedSkateboard: boardId };
        saveProgress(next);
        return next;
      });
      setStoreNotice(`${cfg.name} equipped!`);
      return;
    }
    const currentLevel = getLevelInfo(saveData.lifetimeCoins).level;
    triggerPopunderAd('purchase');
    if (currentLevel < cfg.unlockLevel) {
      soundRef.current?.playHit();
      setStoreNotice(
        `Reach Level ${cfg.unlockLevel} to unlock ${cfg.name} (${cfg.price.toLocaleString()} coins).`,
      );
      return;
    }
    if (saveData.totalCoins < cfg.price) {
      soundRef.current?.playHit();
      setStoreNotice(
        `Need ${(cfg.price - saveData.totalCoins).toLocaleString()} more coins to buy ${cfg.name}.`,
      );
      return;
    }
    soundRef.current?.playPowerUp();
    engineRef.current?.setSkateboard(boardId);
    setSaveData((prev) => {
      const next: SaveData = {
        ...prev,
        totalCoins: prev.totalCoins - cfg.price,
        selectedSkateboard: boardId,
        unlockedSkateboards: [...prev.unlockedSkateboards, boardId],
      };
      saveProgress(next);
      return next;
    });
    setStoreNotice(`${cfg.name} unlocked and equipped!`);
    pushNotification(
      'purchase',
      'Skateboard Unlocked!',
      `${cfg.name} is now unlocked and equipped.`,
    );
  };

  const handleSelectOrBuyJetpack = (jetpackId: JetpackId) => {
    setPreviewJetpack(jetpackId);
    const cfg = getJetpackConfig(jetpackId);
    if (saveData.unlockedJetpacks.includes(jetpackId)) {
      soundRef.current?.playButton();
      engineRef.current?.setJetpack(jetpackId);
      setSaveData((prev) => {
        const next: SaveData = { ...prev, selectedJetpack: jetpackId };
        saveProgress(next);
        return next;
      });
      setStoreNotice(`${cfg.name} equipped!`);
      return;
    }
    const currentLevel = getLevelInfo(saveData.lifetimeCoins).level;
    triggerPopunderAd('purchase');
    if (currentLevel < cfg.unlockLevel) {
      soundRef.current?.playHit();
      setStoreNotice(
        `Reach Level ${cfg.unlockLevel} to unlock ${cfg.name} (${cfg.price.toLocaleString()} coins).`,
      );
      return;
    }
    if (saveData.totalCoins < cfg.price) {
      soundRef.current?.playHit();
      setStoreNotice(
        `Need ${(cfg.price - saveData.totalCoins).toLocaleString()} more coins to buy ${cfg.name}.`,
      );
      return;
    }
    soundRef.current?.playPowerUp();
    engineRef.current?.setJetpack(jetpackId);
    setSaveData((prev) => {
      const next: SaveData = {
        ...prev,
        totalCoins: prev.totalCoins - cfg.price,
        selectedJetpack: jetpackId,
        unlockedJetpacks: [...prev.unlockedJetpacks, jetpackId],
      };
      saveProgress(next);
      return next;
    });
    setStoreNotice(`${cfg.name} unlocked and equipped!`);
    pushNotification(
      'purchase',
      'Jetpack Unlocked!',
      `${cfg.name} is now unlocked and equipped.`,
    );
  };

  const handleBuyMagnetCharge = () => {
    const reqLevel = STORE_ITEM_UNLOCK_LEVELS.magnetCharge;
    const currentLevel = getLevelInfo(saveData.lifetimeCoins).level;
    triggerPopunderAd('purchase');
    if (currentLevel < reqLevel) {
      soundRef.current?.playHit();
      setStoreNotice(`Reach Level ${reqLevel} to unlock Magnet charges.`);
      return;
    }
    const cost = STORE_ITEM_PRICES.magnetCharge;
    if (saveData.totalCoins < cost) {
      soundRef.current?.playHit();
      setStoreNotice(`Need ${cost - saveData.totalCoins} more coins for Magnet.`);
      return;
    }
    soundRef.current?.playPowerUp();
    setSaveData((prev) => {
      const next: SaveData = {
        ...prev,
        totalCoins: prev.totalCoins - cost,
        magnetCharges: prev.magnetCharges + 1,
      };
      saveProgress(next);
      engineRef.current?.syncSaveValues(
        next.highScore,
        next.hoverboards,
        next.magnetCharges,
        next.shoeCharges,
        next.lifetimeCoins,
      );
      return next;
    });
    setStoreNotice('Purchased +1 Coin Magnet charge!');
    pushNotification('purchase', 'Coin Magnet Ready', 'Added +1 Coin Magnet charge.');
  };

  const handleBuyShoeCharge = () => {
    const reqLevel = STORE_ITEM_UNLOCK_LEVELS.shoeCharge;
    const currentLevel = getLevelInfo(saveData.lifetimeCoins).level;
    triggerPopunderAd('purchase');
    if (currentLevel < reqLevel) {
      soundRef.current?.playHit();
      setStoreNotice(`Reach Level ${reqLevel} to unlock Jumping Shoes charges.`);
      return;
    }
    const cost = STORE_ITEM_PRICES.shoeCharge;
    if (saveData.totalCoins < cost) {
      soundRef.current?.playHit();
      setStoreNotice(`Need ${cost - saveData.totalCoins} more coins for Jumping Shoes.`);
      return;
    }
    soundRef.current?.playPowerUp();
    setSaveData((prev) => {
      const next: SaveData = {
        ...prev,
        totalCoins: prev.totalCoins - cost,
        shoeCharges: prev.shoeCharges + 1,
      };
      saveProgress(next);
      engineRef.current?.syncSaveValues(
        next.highScore,
        next.hoverboards,
        next.magnetCharges,
        next.shoeCharges,
        next.lifetimeCoins,
      );
      return next;
    });
    setStoreNotice('Purchased +1 Jumping Shoes charge!');
    pushNotification('purchase', 'Jump Shoes Ready', 'Added +1 Jumping Shoes charge.');
  };

  const handleBuyUpgrade = (key: PowerUpType) => {
    const currLevel = saveData.upgrades[key];
    if (currLevel >= 4) return;
    const reqLevel = getUpgradeUnlockLevel(currLevel);
    const currentPlayerLevel = getLevelInfo(saveData.lifetimeCoins).level;
    triggerPopunderAd('purchase');
    if (currentPlayerLevel < reqLevel) {
      soundRef.current?.playHit();
      setStoreNotice(`Reach Level ${reqLevel} to unlock Tier ${currLevel + 1} upgrade.`);
      return;
    }
    const cost = getUpgradeCost(currLevel);
    if (saveData.totalCoins < cost) {
      soundRef.current?.playHit();
      setStoreNotice(`Need ${cost - saveData.totalCoins} more coins to upgrade.`);
      return;
    }
    soundRef.current?.playPowerUp();
    setSaveData((prev) => {
      const nextUpgrades = {
        ...prev.upgrades,
        [key]: Math.min(4, prev.upgrades[key] + 1),
      };
      const next: SaveData = {
        ...prev,
        totalCoins: prev.totalCoins - cost,
        upgrades: nextUpgrades,
      };
      saveProgress(next);
      engineRef.current?.syncUpgrades(nextUpgrades);
      return next;
    });
    setStoreNotice('Power-up upgraded!');
    pushNotification('purchase', 'Power-Up Upgraded!', 'Your power-up now lasts even longer.');
  };

  const handleUnlockCustomMusic = () => {
    if (saveData.customMusicUnlocked) return;
    const currentLvl = getLevelInfo(saveData.lifetimeCoins).level;
    triggerPopunderAd('purchase');
    if (currentLvl < CUSTOM_MUSIC_UNLOCK.level) {
      soundRef.current?.playHit();
      setStoreNotice(
        `Reach Level ${CUSTOM_MUSIC_UNLOCK.level} to unlock Custom Music Studio (${CUSTOM_MUSIC_UNLOCK.price.toLocaleString()} coins).`,
      );
      return;
    }
    if (saveData.totalCoins < CUSTOM_MUSIC_UNLOCK.price) {
      soundRef.current?.playHit();
      setStoreNotice(
        `Need ${(CUSTOM_MUSIC_UNLOCK.price - saveData.totalCoins).toLocaleString()} more coins to unlock Custom Music Studio.`,
      );
      return;
    }
    soundRef.current?.playPowerUp();
    setSaveData((prev) => {
      const next: SaveData = {
        ...prev,
        totalCoins: prev.totalCoins - CUSTOM_MUSIC_UNLOCK.price,
        customMusicUnlocked: true,
      };
      saveProgress(next);
      return next;
    });
    setStoreNotice('Custom Music Studio unlocked! Add your own songs.');
    pushNotification(
      'music',
      'Custom Music Studio Unlocked!',
      'Upload your own MP3, M4A, WAV, or OGG songs anytime.',
    );
  };

  const handleAddCustomMusicFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || !saveData.customMusicUnlocked) return;
    setMusicBusy(true);
    let addedCount = 0;
    const urlMap = customTrackUrlsRef.current;
    const newMetas: CustomTrackMeta[] = [];
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('audio/') && !/\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(file.name)) {
          continue;
        }
        const saved = await saveCustomTrack(file);
        const url = URL.createObjectURL(saved.blob);
        urlMap.set(saved.id, url);
        newMetas.push({
          id: saved.id,
          name: saved.name,
          size: saved.size,
          mimeType: saved.mimeType,
          addedAt: saved.addedAt,
        });
        addedCount++;
      }
      if (addedCount > 0) {
        setCustomTracks((prev) => {
          const merged = [...newMetas, ...prev];
          soundRef.current?.setCustomTracks(
            merged.map((m) => urlMap.get(m.id)).filter((u): u is string => Boolean(u)),
          );
          return merged;
        });
        soundRef.current?.playPowerUp();
        setStoreNotice(
          `Added ${addedCount} song${addedCount > 1 ? 's' : ''} to your Music Token playlist!`,
        );
        pushNotification(
          'music',
          'Songs Added!',
          `Added ${addedCount} custom song${addedCount > 1 ? 's' : ''} to your playlist.`,
        );
      } else {
        soundRef.current?.playHit();
        setStoreNotice('Please select valid audio files (MP3, M4A, WAV, OGG).');
      }
    } catch {
      soundRef.current?.playHit();
      setStoreNotice('Could not save audio file in this browser.');
    } finally {
      setMusicBusy(false);
      if (musicInputRef.current) musicInputRef.current.value = '';
    }
  };

  const handleDeleteCustomTrack = async (trackId: string) => {
    if (previewingTrackId === trackId) {
      soundRef.current?.stopPreviewTrack();
      setPreviewingTrackId(null);
    }
    try {
      await deleteCustomTrack(trackId);
    } catch {
      // ignore
    }
    const urlMap = customTrackUrlsRef.current;
    const oldUrl = urlMap.get(trackId);
    if (oldUrl) {
      URL.revokeObjectURL(oldUrl);
      urlMap.delete(trackId);
    }
    setCustomTracks((prev) => {
      const filtered = prev.filter((t) => t.id !== trackId);
      soundRef.current?.setCustomTracks(
        filtered.map((m) => urlMap.get(m.id)).filter((u): u is string => Boolean(u)),
      );
      return filtered;
    });
    if (saveData.customLobbyTrackId === trackId) {
      soundRef.current?.setCustomLobbyTrack(null);
      setSaveData((prev) => {
        const next: SaveData = { ...prev, customLobbyTrackId: null };
        saveProgress(next);
        return next;
      });
    }
    soundRef.current?.playButton();
    setStoreNotice('Track removed from Custom Music Studio.');
  };

  const handleToggleCustomLobbyTrack = (trackId: string) => {
    const isAlreadyLobby = saveData.customLobbyTrackId === trackId;
    const nextId = isAlreadyLobby ? null : trackId;
    const nextUrl = nextId ? customTrackUrlsRef.current.get(nextId) ?? null : null;
    soundRef.current?.setCustomLobbyTrack(nextUrl);
    setSaveData((prev) => {
      const next: SaveData = { ...prev, customLobbyTrackId: nextId };
      saveProgress(next);
      return next;
    });
    soundRef.current?.playButton();
    setStoreNotice(
      nextId ? 'Set as your custom lobby background music!' : 'Restored default lobby music.',
    );
    pushNotification(
      'music',
      'Lobby Music Updated',
      nextId ? 'Playing your custom song in the lobby.' : 'Restored default lobby background music.',
    );
  };

  const handlePreviewCustomTrack = (trackId: string) => {
    const url = customTrackUrlsRef.current.get(trackId);
    if (!url || !soundRef.current) return;
    const started = soundRef.current.togglePreviewTrack(trackId, url, () => {
      setPreviewingTrackId(null);
    });
    setPreviewingTrackId(started ? trackId : null);
  };

  const handleStartRun = () => {
    soundRef.current?.playButton();
    setRunSummary(null);
    setLevelUpModal(null);
    const heroToRun = saveData.unlockedHeroes.includes(previewHero)
      ? previewHero
      : saveData.selectedHero;
    setPreviewHero(heroToRun);
    engineRef.current?.startRun(selectedWorld, heroToRun);
  };

  const handleResume = () => {
    soundRef.current?.playButton();
    engineRef.current?.setPhase('playing');
  };

  const handlePauseToHome = () => {
    soundRef.current?.playButton();
    setPreviewHero(saveData.selectedHero);
    engineRef.current?.pauseToHome();
  };

  const handleReturnTitle = () => {
    soundRef.current?.playButton();
    setRunSummary(null);
    setLevelUpModal(null);
    setPreviewHero(saveData.selectedHero);
    engineRef.current?.setHero(saveData.selectedHero);
    engineRef.current?.returnToLobby(selectedWorld);
  };

  const isPlaying = hud.phase === 'playing';
  const previewCfg = getHeroConfig(previewHero);
  const previewUnlocked = saveData.unlockedHeroes.includes(previewHero);
  const levelInfo = getLevelInfo(saveData.lifetimeCoins);

  const renderCustomMusicPanel = () => {
    const unlocked = Boolean(saveData.customMusicUnlocked);
    const levelMet = levelInfo.level >= CUSTOM_MUSIC_UNLOCK.level;
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-2xl border-[3px] border-[#2b1a0e] bg-[#1d1233] p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[#2b1a0e] bg-gradient-to-b from-fuchsia-400 to-purple-700">
              <Music className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="font-display text-base font-bold text-white">
                {unlocked ? 'Custom Music Studio' : `Unlock at Level ${CUSTOM_MUSIC_UNLOCK.level}`}
              </div>
              <div className="mt-0.5 text-xs text-purple-100/80">
                Upload your own songs (MP3, M4A, WAV, OGG) to play from Music Tokens or set as lobby BGM.
              </div>
              {!unlocked && (
                <div className="mt-1.5 text-[11px] font-bold text-[#ffe596] tabular-nums">
                  Req: Level {CUSTOM_MUSIC_UNLOCK.level} · {CUSTOM_MUSIC_UNLOCK.price.toLocaleString()} Coins (You: LV {levelInfo.level})
                </div>
              )}
            </div>
          </div>

          {!unlocked ? (
            <button
              type="button"
              onClick={handleUnlockCustomMusic}
              className={`stone-slab font-display mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold sm:text-sm ${
                levelMet
                  ? 'bg-gradient-to-b from-[#ded450] to-[#b2a424] text-[#25280a]'
                  : 'bg-[#2a223b] text-purple-100/80'
              }`}
            >
              <Lock className={`h-4 w-4 ${levelMet ? '' : 'text-[#ffd85c]'}`} />
              <span className="tabular-nums">
                {levelMet
                  ? `UNLOCK · ${CUSTOM_MUSIC_UNLOCK.price.toLocaleString()} COINS`
                  : `LOCKED · LV ${CUSTOM_MUSIC_UNLOCK.level} (${CUSTOM_MUSIC_UNLOCK.price.toLocaleString()} COINS)`}
              </span>
            </button>
          ) : (
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <input
                ref={musicInputRef}
                type="file"
                accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac,.flac"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleAddCustomMusicFiles(e.target.files);
                }}
              />
              <button
                type="button"
                disabled={musicBusy}
                onClick={() => musicInputRef.current?.click()}
                className="stone-slab font-display flex items-center gap-2 rounded-xl bg-gradient-to-b from-fuchsia-400 to-purple-700 px-4 py-2 text-xs font-bold text-white sm:text-sm"
              >
                <Upload className="h-4 w-4" />
                <span>{musicBusy ? 'SAVING...' : 'ADD SONG'}</span>
              </button>
              <span className="text-[11px] font-semibold text-purple-200/80">
                {customTracks.length} custom song{customTracks.length === 1 ? '' : 's'} saved locally
              </span>
            </div>
          )}
        </div>

        {unlocked && (
          <div className="flex flex-col gap-2">
            {customTracks.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-purple-300/30 bg-[#142029]/70 p-5 text-center text-xs font-semibold text-purple-100/70">
                No custom songs added yet. Tap ADD SONG to upload music from your device.
              </div>
            ) : (
              customTracks.map((track) => {
                const isLobby = saveData.customLobbyTrackId === track.id;
                const isPrev = previewingTrackId === track.id;
                return (
                  <div
                    key={track.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border-[3px] p-3 ${
                      isLobby
                        ? 'border-[#ffd85c] bg-[#2a1f4a]'
                        : 'border-[#2b1a0e] bg-[#143024]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-display truncate text-sm font-bold text-white">
                        {track.name}
                      </div>
                      <div className="text-[10px] font-semibold text-emerald-100/70 tabular-nums">
                        {formatFileSize(track.size)}
                        {isLobby ? ' · Lobby BGM' : ' · Music Token Pool'}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePreviewCustomTrack(track.id)}
                        className="stone-cube flex h-8 w-8 items-center justify-center rounded-lg bg-[#24523d] text-white"
                        aria-label={isPrev ? 'Pause preview' : 'Play preview'}
                      >
                        {isPrev ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCustomLobbyTrack(track.id)}
                        className={`stone-slab font-display rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${
                          isLobby
                            ? 'bg-gradient-to-b from-[#66cb58] to-[#348a2b] text-white'
                            : 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                        }`}
                      >
                        {isLobby ? 'LOBBY ON' : 'SET LOBBY'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void handleDeleteCustomTrack(track.id);
                        }}
                        className="stone-cube flex h-8 w-8 items-center justify-center rounded-lg bg-[#b83e21] text-white"
                        aria-label={`Delete ${track.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090214]">
      {/* Opening Intro Splash (/assets/aistudio/ai_studio_code__1__359e67b4.html) */}
      {showIntro && (
        <div
          className={`absolute inset-0 z-50 bg-[#0b0b0b] transition-opacity duration-300 ${
            introFading ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <iframe
            src="/assets/aistudio/ai_studio_code__1__359e67b4.html"
            title="Opening Intro"
            className="h-full w-full border-0"
          />
        </div>
      )}

      {/* Isolated Three.js Canvas Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* ================================================================
          HOMEPAGE (CARVED STONE UI + LIVE 3D HERO SWIPE STAGE)
         ================================================================ */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between px-4 py-3 sm:px-7 sm:py-5">
          {/* Top Bar: Level Progress + Coins + Active Map Trigger */}
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                soundRef.current?.playButton();
                setActiveModal('levels');
              }}
              className="pointer-events-auto flex flex-col gap-1.5 rounded-2xl border-[3px] border-[#2b1a0e] bg-[#243d2c]/95 px-3.5 py-2 text-left text-white shadow-lg transition-transform active:scale-[0.98]"
              title="View Level Upgrades & Rewards"
            >
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="font-display rounded-md bg-[#f4cf86] px-2 py-0.5 text-xs font-bold text-[#2b1a0e] tabular-nums">
                    LV {levelInfo.level}
                  </span>
                  <span className="font-display text-xs font-bold text-[#e5ffe9]">
                    {levelInfo.title}
                  </span>
                  <Gift className="h-3.5 w-3.5 text-[#ffd85c]" />
                </div>
                <span className="h-3.5 w-[2px] bg-white/20" />
                <div className="flex items-center gap-1">
                  <Trophy className="h-3.5 w-3.5 text-[#ffd85c]" />
                  <span className="font-display text-xs font-bold text-[#ffe99e] tabular-nums">
                    {saveData.highScore.toLocaleString()}
                  </span>
                </div>
                <span className="h-3.5 w-[2px] bg-white/20" />
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded-full border-2 border-[#fff3b5] bg-[#ffbe1a]" />
                  <span className="font-display text-xs font-bold text-[#ffd85c] tabular-nums">
                    {saveData.totalCoins.toLocaleString()}
                  </span>
                </div>
              </div>
              {/* Coin-based Level Progress Bar */}
              <div className="flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full border border-[#2b1a0e] bg-black/40">
                  <div
                    className="h-full bg-gradient-to-r from-[#ffd85c] to-[#ff9119] transition-all"
                    style={{ width: `${levelInfo.progressPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-emerald-100/85 tabular-nums">
                  {levelInfo.isMax
                    ? 'MAX LV'
                    : `${levelInfo.currentInLevel}/${levelInfo.neededForNext}`}
                </span>
              </div>
            </button>

            <div className="flex flex-col items-end gap-2">
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setStoreNotice(null);
                  setActiveModal('worlds');
                }}
                className="pointer-events-auto stone-slab flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#66a64c] to-[#3f7a2d] px-3.5 py-2 text-xs font-bold text-[#fffbe6] sm:text-sm"
              >
                <Compass className="h-4 w-4" />
                <span className="font-display">{WORLD_THEMES[selectedWorld].name}</span>
              </button>
              <PWAInstallButton
                variant="chip"
                onAction={() => soundRef.current?.playButton()}
              />
            </div>
          </div>

          {/* Stylized Carved Stone Title Art */}
          <div className="mx-auto -mt-1 flex flex-col items-center">
            <div className="animate-float-slow">
              <svg
                viewBox="0 0 540 132"
                className="h-18 w-auto drop-shadow-[0_6px_0_rgba(32,19,10,0.8)] sm:h-26"
                aria-label="Phonk Runner"
              >
                <defs>
                  <linearGradient id="stoneGold" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f8d88e" />
                    <stop offset="55%" stopColor="#d9a554" />
                    <stop offset="100%" stopColor="#a67232" />
                  </linearGradient>
                  <linearGradient id="stoneSlate" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e8e2d0" />
                    <stop offset="60%" stopColor="#b2b5a2" />
                    <stop offset="100%" stopColor="#77846d" />
                  </linearGradient>
                  <linearGradient id="mossLeaf" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#a8e84e" />
                    <stop offset="100%" stopColor="#469629" />
                  </linearGradient>
                </defs>
                <path
                  d="M62 46 C34 14, 78 4, 98 34 C80 46, 70 50, 62 46 Z"
                  fill="url(#mossLeaf)"
                  stroke="#28180d"
                  strokeWidth="4"
                />
                <path
                  d="M476 46 C504 14, 460 4, 440 34 C458 46, 468 50, 476 46 Z"
                  fill="url(#mossLeaf)"
                  stroke="#28180d"
                  strokeWidth="4"
                />
                <text
                  x="270"
                  y="68"
                  textAnchor="middle"
                  fontFamily="Fredoka, Nunito, sans-serif"
                  fontWeight="700"
                  fontSize="68"
                  letterSpacing="4"
                  fill="url(#stoneGold)"
                  stroke="#2b180b"
                  strokeWidth="12"
                  paintOrder="stroke"
                >
                  PHONK
                </text>
                <text
                  x="270"
                  y="116"
                  textAnchor="middle"
                  fontFamily="Fredoka, Nunito, sans-serif"
                  fontWeight="700"
                  fontSize="48"
                  letterSpacing="7"
                  fill="url(#stoneSlate)"
                  stroke="#26170b"
                  strokeWidth="10"
                  paintOrder="stroke"
                >
                  RUNNER
                </text>
              </svg>
            </div>
          </div>

          {/* Open Center Stage for Live 3D Rotating Hero */}
          <div className="my-auto flex items-center justify-between px-1 sm:mx-auto sm:w-full sm:max-w-lg">
            <button
              type="button"
              onClick={() => cycleHero(-1)}
              className="pointer-events-auto stone-cube flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-b from-[#eed090] to-[#c79447] text-[#2b1a0e]"
              aria-label="Previous Hero"
            >
              <ChevronLeft className="h-7 w-7 stroke-[2.8]" />
            </button>
            <div className="h-32 w-32 sm:h-40 sm:w-40" />
            <button
              type="button"
              onClick={() => cycleHero(1)}
              className="pointer-events-auto stone-cube flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-b from-[#eed090] to-[#c79447] text-[#2b1a0e]"
              aria-label="Next Hero"
            >
              <ChevronRight className="h-7 w-7 stroke-[2.8]" />
            </button>
          </div>

          {/* Hero Info + Carved Stone Action Stack + Bottom Cubes */}
          <div className="mx-auto flex w-full max-w-[330px] flex-col items-center gap-2.5 sm:max-w-[360px]">
            <div className="pointer-events-auto flex w-full items-center justify-between gap-2 rounded-xl border-[3px] border-[#2b1a0e] bg-[#1a3325]/92 px-3.5 py-1.5 text-white shadow-md">
              <div className="flex min-w-0 items-center gap-2.5">
                {previewCfg.avatarImage && (
                  <img
                    src={previewCfg.avatarImage}
                    alt={previewCfg.name}
                    className="h-9 w-9 shrink-0 rounded-lg border-2 border-[#f4cf86] object-cover object-top"
                  />
                )}
                <div className="min-w-0">
                  <div className="font-display flex items-center gap-1.5 text-sm font-bold text-[#ffe59c]">
                    <span className="shrink-0">{previewCfg.name}</span>
                    <span className="shrink-0 rounded bg-black/35 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#ffd85c]">
                      {previewCfg.tierLabel}
                    </span>
                  </div>
                  <div className="truncate text-[10px] font-bold tracking-wide text-emerald-100/80">
                    {previewCfg.tagline}
                  </div>
                </div>
              </div>
              {previewUnlocked ? (
                <span className="font-display shrink-0 rounded-lg bg-[#2b6a44] px-2.5 py-1 text-[11px] font-bold text-[#b8ffcf]">
                  READY
                </span>
              ) : levelInfo.level < previewCfg.unlockLevel ? (
                <button
                  type="button"
                  onClick={() => {
                    soundRef.current?.playHit();
                    setStoreTab('heroes');
                    setStoreNotice(
                      `Reach Level ${previewCfg.unlockLevel} to unlock ${previewCfg.name}, then buy for ${previewCfg.price.toLocaleString()} coins.`,
                    );
                    setActiveModal('store');
                  }}
                  className="font-display flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#2b1a0e] bg-[#2c3b34] px-2 py-1 text-[10px] font-bold text-emerald-100 transition-transform active:scale-95"
                >
                  <Lock className="h-3 w-3 text-[#ffd85c]" />
                  <span className="tabular-nums">LV {previewCfg.unlockLevel}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleUnlockOrSelectHero(previewHero)}
                  className="font-display flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#2b1a0e] bg-[#f4c653] px-2.5 py-1 text-[11px] font-bold text-[#2b1a0e] transition-transform active:scale-95"
                >
                  <Lock className="h-3 w-3" />
                  <span className="tabular-nums">{previewCfg.price}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handlePlayTap}
              className="pointer-events-auto stone-slab font-display flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-b from-[#f4cf86] to-[#cf994b] py-2.5 text-2xl font-bold tracking-wider text-[#2c190c]"
            >
              <Play className="h-6 w-6 fill-[#2c190c]" />
              <span>
                {previewUnlocked
                  ? 'START'
                  : levelInfo.level < previewCfg.unlockLevel
                    ? `LOCKED · LV ${previewCfg.unlockLevel}`
                    : `BUY · ${previewCfg.price}`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleContinueTap}
              className="pointer-events-auto stone-slab font-display flex w-full items-center justify-between rounded-xl bg-gradient-to-b from-[#ba3e21] to-[#87240f] px-4 py-2 text-white"
            >
              <span className="flex items-center gap-2 text-lg font-bold tracking-wide text-[#ffe07d]">
                <Sparkles className="h-5 w-5 fill-[#ffe07d] text-[#ffe07d]" />
                <span>CONTINUE</span>
              </span>
              <span className="text-xs font-bold tracking-wide text-[#ffe9b5] tabular-nums">
                {hud.canContinue
                  ? `RESUME ${hud.distance}m`
                  : `${WORLD_THEMES[saveData.selectedWorld].name.split(' ')[0].toUpperCase()} · ${saveData.bestDistance}m`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundRef.current?.playButton();
                setStoreNotice(null);
                setActiveModal('store');
              }}
              className="pointer-events-auto stone-slab font-display flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#ded450] to-[#b2a424] py-2 text-xl font-bold tracking-wider text-[#25280a]"
            >
              <ShoppingBag className="h-5 w-5" />
              <span>STORE</span>
            </button>

            {/* More Games & Join Telegram External Links */}
            <div className="pointer-events-auto grid w-full grid-cols-2 gap-2.5">
              <a
                href="https://untitled-9035.ai.studio/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => soundRef.current?.playButton()}
                className="stone-slab font-display flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#e8e3d5] to-[#b5b1a0] py-2 text-xs font-bold tracking-wide text-[#241c14] sm:text-sm"
              >
                <Gamepad2 className="h-4 w-4 shrink-0" />
                <span>MORE GAMES</span>
              </a>
              <a
                href="https://t.me/ShadowPulseOfficial"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => soundRef.current?.playButton()}
                className="stone-slab font-display flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#44bcf5] to-[#1a7bc4] py-2 text-xs font-bold tracking-wide text-white sm:text-sm"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4 shrink-0 fill-current"
                  aria-hidden="true"
                >
                  <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                </svg>
                <span>JOIN TELEGRAM</span>
              </a>
            </div>

            {/* Bottom Row of Chunky Carved Stone Icon Cubes */}
            <div className="pointer-events-auto mt-1 flex w-full items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setActiveModal('leaderboard');
                }}
                className="stone-cube flex h-13 w-13 -rotate-2 items-center justify-center rounded-xl bg-gradient-to-b from-[#edd59c] to-[#c49b5a] text-[#2b1a0e]"
                aria-label="Leaderboard"
                title="Leaderboard"
              >
                <Trophy className="h-6 w-6" />
              </button>

              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setStoreNotice(null);
                  setActiveModal('worlds');
                }}
                className="stone-cube flex h-13 w-13 rotate-2 items-center justify-center rounded-xl bg-gradient-to-b from-[#9ecb8e] to-[#639458] text-[#172814]"
                aria-label="Maps and Worlds"
                title="Unlock & Select Maps"
              >
                <Compass className="h-6 w-6" />
              </button>

              <button
                type="button"
                onClick={handleToggleMute}
                className="stone-cube flex h-13 w-13 -rotate-1 items-center justify-center rounded-xl bg-gradient-to-b from-[#e09d78] to-[#b3623e] text-[#2b1309]"
                aria-label={saveData.muted ? 'Unmute Sound' : 'Mute Sound'}
                title={saveData.muted ? 'Unmute Sound' : 'Mute Sound'}
              >
                {saveData.muted ? (
                  <VolumeX className="h-6 w-6" />
                ) : (
                  <Volume2 className="h-6 w-6" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setStoreNotice(null);
                  setActiveModal('music');
                }}
                className="stone-cube flex h-13 w-13 -rotate-2 items-center justify-center rounded-xl bg-gradient-to-b from-fuchsia-400 to-purple-700 text-white"
                aria-label="Add Custom Music"
                title="Custom Music Studio (Unlock at Level 50)"
              >
                <Music className="h-6 w-6" />
              </button>

              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setActiveModal('settings');
                }}
                className="stone-cube flex h-13 w-13 rotate-2 items-center justify-center rounded-xl bg-gradient-to-b from-[#b7b4c2] to-[#7d7b8c] text-[#1f1e29]"
                aria-label="Settings"
                title="Settings"
              >
                <Settings className="h-6 w-6" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          ACTIVE RUNNER HUD
         ================================================================ */}
      {isPlaying && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
          {/* Top Bar */}
          <div className="flex items-start justify-between gap-2">
            {/* Top-Left: Coins + Multiplier + Level + Lane Count */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 rounded-2xl border-2 border-[#ffe15c]/65 bg-[#123829]/90 px-3.5 py-1.5 text-white shadow-md">
                <svg viewBox="0 0 24 24" className="h-5 w-5">
                  <circle
                    cx="12"
                    cy="12"
                    r="10"
                    fill="#ffd233"
                    stroke="#fff4b8"
                    strokeWidth="2"
                  />
                  <polygon
                    points="12,6 14,10 18,10.5 15,13.2 15.8,17.2 12,15.2 8.2,17.2 9,13.2 6,10.5 10,10"
                    fill="#d48800"
                  />
                </svg>
                <span className="font-display text-base font-bold tabular-nums">
                  {hud.coins}
                </span>
              </div>

              <div className="rounded-2xl border-2 border-[#ffd233]/70 bg-[#ff8f1f] px-3 py-1.5 shadow-md">
                <span className="font-display text-sm font-bold text-white tabular-nums">
                  x{hud.multiplier}
                </span>
              </div>

              <div className="hidden rounded-2xl border-2 border-white/25 bg-[#123829]/90 px-3 py-1.5 shadow-md sm:block">
                <span className="font-display text-xs font-bold tracking-wide text-emerald-100 tabular-nums">
                  LV {hud.playerLevel} · {hud.laneCount} PATHS
                </span>
              </div>

              {hud.isRaining && (
                <div className="flex items-center gap-1 rounded-2xl border-2 border-sky-300/75 bg-[#133852]/90 px-2.5 py-1.5 text-sky-200 shadow-md">
                  <CloudRain className="h-4 w-4 text-sky-300" />
                  <span className="font-display hidden text-xs font-bold tracking-wide sm:inline">
                    STORM
                  </span>
                </div>
              )}
            </div>

            {/* Top-Right: Score + High Score + Utility */}
            <div className="flex items-start gap-2">
              <div className="flex flex-col items-end rounded-2xl border-2 border-white/25 bg-[#123829]/90 px-3.5 py-1.5 text-white shadow-md">
                <span className="font-display text-lg leading-tight font-bold text-[#ffe15c] tabular-nums">
                  {hud.score.toLocaleString()}
                </span>
                <span className="text-[11px] font-bold text-emerald-100/80 tabular-nums">
                  {hud.distance}m · Best {hud.highScore.toLocaleString()}
                </span>
              </div>

              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTouchButtonsVisible((v) => !v)}
                  className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 transition-transform active:scale-95 ${
                    touchButtonsVisible
                      ? 'border-[#ffe15c] bg-[#1e5e44]/95 text-[#ffe15c]'
                      : 'border-white/25 bg-[#123829]/90 text-white'
                  }`}
                  title="Toggle On-Screen Buttons"
                  aria-label="Toggle On-Screen Buttons"
                >
                  <Gamepad2 className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/25 bg-[#123829]/90 text-white transition-transform active:scale-95"
                  aria-label="Toggle Mute"
                >
                  {saveData.muted ? (
                    <VolumeX className="h-5 w-5" />
                  ) : (
                    <Volume2 className="h-5 w-5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setPhase('paused')}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-white/25 bg-[#123829]/90 text-white transition-transform active:scale-95"
                  aria-label="Pause"
                >
                  <Pause className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>

          {/* Center Transient Banner */}
          {hud.bannerText && (
            <div className="mx-auto mt-2 rounded-2xl border-2 border-[#fff3ad] bg-[#194c37]/92 px-5 py-1.5 shadow-lg">
              <span className="font-display text-sm font-bold tracking-wide text-[#ffe76b] sm:text-base">
                {hud.bannerText}
              </span>
            </div>
          )}

          {/* Bottom Row: Gear Triggers (Skateboard, Magnet, Jumping Shoes) & Active Timers */}
          <div className="flex items-end justify-between gap-2">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => engineRef.current?.activateHoverboard()}
                disabled={hud.hoverboards <= 0 || hud.hoverboardTimer > 0}
                className={`font-display flex items-center gap-1.5 rounded-2xl border-3 px-3 py-2 text-xs font-bold text-white shadow-lg transition-transform active:scale-95 sm:text-sm ${
                  hud.hoverboardTimer > 0
                    ? 'border-[#7ff7ff] bg-[#0e7490]/95'
                    : hud.hoverboards > 0
                      ? 'border-[#ffe07d] bg-gradient-to-b from-[#2ec4ff] to-[#007acc]'
                      : 'border-white/20 bg-[#1a2e27]/75 opacity-60'
                }`}
                title="Activate Skateboard (Shift / Double-Tap)"
              >
                <Zap className="h-4 w-4 text-[#ffe359]" />
                <span className="tabular-nums">
                  {hud.hoverboardTimer > 0
                    ? `SKATE ${hud.hoverboardTimer.toFixed(1)}s · 2x`
                    : `SKATE (${hud.hoverboards})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.activateMagnetGear()}
                disabled={hud.magnetCharges <= 0 || hud.powerUps.magnet > 0}
                className={`font-display flex items-center gap-1.5 rounded-2xl border-3 px-3 py-2 text-xs font-bold text-white shadow-lg transition-transform active:scale-95 sm:text-sm ${
                  hud.powerUps.magnet > 0
                    ? 'border-pink-300 bg-pink-700/95'
                    : hud.magnetCharges > 0
                      ? 'border-pink-200 bg-gradient-to-b from-[#ff5a96] to-[#c9185a]'
                      : 'border-white/20 bg-[#1a2e27]/75 opacity-60'
                }`}
                title="Activate Magnet (M)"
              >
                <Magnet className="h-4 w-4" />
                <span className="tabular-nums">
                  {hud.powerUps.magnet > 0
                    ? `${hud.powerUps.magnet.toFixed(1)}s · 2x`
                    : `MAGNET (${hud.magnetCharges})`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.activateShoeGear()}
                disabled={hud.shoeCharges <= 0 || hud.powerUps.sneakers > 0}
                className={`font-display flex items-center gap-1.5 rounded-2xl border-3 px-3 py-2 text-xs font-bold text-white shadow-lg transition-transform active:scale-95 sm:text-sm ${
                  hud.powerUps.sneakers > 0
                    ? 'border-cyan-200 bg-cyan-700/95'
                    : hud.shoeCharges > 0
                      ? 'border-cyan-100 bg-gradient-to-b from-[#2fd6ff] to-[#0284c7]'
                      : 'border-white/20 bg-[#1a2e27]/75 opacity-60'
                }`}
                title="Activate Jumping Shoes (J)"
              >
                <Footprints className="h-4 w-4" />
                <span className="tabular-nums">
                  {hud.powerUps.sneakers > 0
                    ? `${hud.powerUps.sneakers.toFixed(1)}s`
                    : `SHOES (${hud.shoeCharges})`}
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {hud.powerUps.jetpack > 0 && (
                <div className="rounded-xl border-2 border-amber-300/75 bg-[#123829]/90 px-3 py-1 text-xs font-bold text-amber-200 tabular-nums">
                  Jetpack {hud.powerUps.jetpack.toFixed(1)}s
                </div>
              )}
              {hud.powerUps.multiplier > 0 && (
                <div className="rounded-xl border-2 border-yellow-300/75 bg-[#123829]/90 px-3 py-1 text-xs font-bold text-yellow-200 tabular-nums">
                  2x Star {hud.powerUps.multiplier.toFixed(1)}s
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Optional On-Screen Buttons */}
      {isPlaying && touchButtonsVisible && (
        <TouchControls
          onLeft={() => engineRef.current?.switchLane(-1)}
          onRight={() => engineRef.current?.switchLane(1)}
          onJump={() => engineRef.current?.triggerJump()}
          onSlide={() => engineRef.current?.triggerSlide()}
          liftForBanner
        />
      )}

      {/* Bottom Banner Ad during active gameplay */}
      {isPlaying && <BannerAd placement="gameplay" refreshKey={adRoundKey} />}

      {/* ================================================================
          STORE MODAL (GEAR & SKATEBOARD + HEROES + MAPS)
         ================================================================ */}
      {activeModal === 'store' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="stone-panel flex max-h-[88vh] w-full max-w-lg flex-col rounded-3xl bg-[#1a3e2e] p-5 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-6 w-6 text-[#ffd85c]" />
                <h2 className="font-display text-2xl font-bold text-[#ffe596]">STORE</h2>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#2b1a0e] bg-[#122b20] px-3 py-1">
                  <span className="inline-block h-3.5 w-3.5 rounded-full border-2 border-[#fff3b5] bg-[#ffbe1a]" />
                  <span className="font-display text-sm font-bold text-[#ffd85c] tabular-nums">
                    {saveData.totalCoins.toLocaleString()}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundRef.current?.stopPreviewTrack();
                    setPreviewingTrackId(null);
                    setActiveModal('none');
                  }}
                  className="stone-cube flex h-10 w-10 items-center justify-center rounded-xl bg-[#b83e21] text-white"
                  aria-label="Close Store"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Store Tabs */}
            <div className="mt-4 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setStoreTab('gear');
                }}
                className={`stone-slab font-display rounded-xl py-2 text-[11px] font-bold sm:text-xs ${
                  storeTab === 'gear'
                    ? 'bg-gradient-to-b from-[#ded450] to-[#b2a424] text-[#25280a]'
                    : 'bg-[#132c21] text-emerald-100/75'
                }`}
              >
                ITEMS
              </button>
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setPreviewBoard(saveData.selectedSkateboard);
                  setStoreTab('boards');
                }}
                className={`stone-slab font-display rounded-xl py-2 text-[11px] font-bold sm:text-xs ${
                  storeTab === 'boards'
                    ? 'bg-gradient-to-b from-cyan-300 to-sky-600 text-[#0c2330]'
                    : 'bg-[#132c21] text-emerald-100/75'
                }`}
              >
                BOARDS
              </button>
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setPreviewJetpack(saveData.selectedJetpack);
                  setStoreTab('jetpacks');
                }}
                className={`stone-slab font-display rounded-xl py-2 text-[11px] font-bold sm:text-xs ${
                  storeTab === 'jetpacks'
                    ? 'bg-gradient-to-b from-orange-300 to-red-600 text-white'
                    : 'bg-[#132c21] text-emerald-100/75'
                }`}
              >
                PACKS
              </button>
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setStoreTab('heroes');
                }}
                className={`stone-slab font-display rounded-xl py-2 text-[11px] font-bold sm:text-xs ${
                  storeTab === 'heroes'
                    ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                    : 'bg-[#132c21] text-emerald-100/75'
                }`}
              >
                HEROES
              </button>
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setStoreTab('maps');
                }}
                className={`stone-slab font-display rounded-xl py-2 text-[11px] font-bold sm:text-xs ${
                  storeTab === 'maps'
                    ? 'bg-gradient-to-b from-[#9ecb8e] to-[#639458] text-[#172814]'
                    : 'bg-[#132c21] text-emerald-100/75'
                }`}
              >
                MAPS
              </button>
              <button
                type="button"
                onClick={() => {
                  soundRef.current?.playButton();
                  setStoreTab('music');
                }}
                className={`stone-slab font-display rounded-xl py-2 text-[11px] font-bold sm:text-xs ${
                  storeTab === 'music'
                    ? 'bg-gradient-to-b from-fuchsia-400 to-purple-700 text-white'
                    : 'bg-[#132c21] text-emerald-100/75'
                }`}
              >
                MUSIC
              </button>
            </div>

            {storeNotice && (
              <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border-2 border-[#ffe27d]/60 bg-[#122b20] px-3 py-2 text-center text-xs font-bold text-[#ffe596]">
                <span>{storeNotice}</span>
                <SmartlinkAdButton
                  compact
                  label="Sponsored · Support Phonk Runner"
                  onAction={() => soundRef.current?.playButton()}
                />
              </div>
            )}

            <div className="mt-3 overflow-y-auto pr-1">
              {storeTab === 'heroes' && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {HERO_CONFIGS.map((hero) => {
                    const unlocked = saveData.unlockedHeroes.includes(hero.id);
                    const equipped = saveData.selectedHero === hero.id;
                    const levelMet = levelInfo.level >= hero.unlockLevel;
                    return (
                      <div
                        key={hero.id}
                        className={`flex flex-col justify-between rounded-2xl border-[3px] p-3 ${
                          equipped
                            ? 'border-[#ffd85c] bg-[#24523d]'
                            : 'border-[#2b1a0e] bg-[#143024]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {hero.avatarImage ? (
                            <img
                              src={hero.avatarImage}
                              alt={hero.name}
                              className="h-12 w-12 shrink-0 rounded-2xl border-2 border-[#2b1a0e] object-cover object-top"
                            />
                          ) : (
                            <div
                              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[#2b1a0e] bg-gradient-to-b ${hero.badgeGradient}`}
                            >
                              <span className="font-display text-xl font-bold text-white">
                                {hero.name[0]}
                              </span>
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <div className="font-display text-base font-bold text-white">
                                {hero.name}
                              </div>
                              <span
                                className={`font-display rounded-md px-1.5 py-0.5 text-[9px] font-bold tracking-wide ${
                                  hero.powerRank === 1
                                    ? 'bg-[#ffd85c] text-[#2b1a0e]'
                                    : hero.powerRank <= 3
                                      ? 'bg-emerald-400/25 text-emerald-200'
                                      : 'bg-black/35 text-emerald-100/80'
                                }`}
                              >
                                {hero.tierLabel}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] leading-snug text-emerald-100/80">
                              {hero.tagline}
                            </div>
                            {!unlocked && (
                              <div className="mt-1 text-[10px] font-bold tracking-wide text-[#ffe596] tabular-nums">
                                Req: LV {hero.unlockLevel} · {hero.price.toLocaleString()} Coins
                              </div>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleUnlockOrSelectHero(hero.id)}
                          className={`stone-slab font-display mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold sm:text-sm ${
                            equipped
                              ? 'bg-gradient-to-b from-[#66cb58] to-[#348a2b] text-white'
                              : unlocked
                                ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                                : levelMet
                                  ? 'bg-gradient-to-b from-[#ded450] to-[#b2a424] text-[#25280a]'
                                  : 'bg-[#1a2922] text-emerald-100/75'
                          }`}
                        >
                          {equipped ? (
                            <span>EQUIPPED</span>
                          ) : unlocked ? (
                            <span>EQUIP HERO</span>
                          ) : levelMet ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span className="tabular-nums">BUY · {hero.price.toLocaleString()}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5 text-[#ffd85c]" />
                              <span className="tabular-nums">
                                LV {hero.unlockLevel} · {hero.price.toLocaleString()} COINS
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {storeTab === 'boards' && (() => {
                const activeBoard = getSkateboardConfig(previewBoard);
                const activeUnlocked = saveData.unlockedSkateboards.includes(activeBoard.id);
                const activeEquipped = saveData.selectedSkateboard === activeBoard.id;
                return (
                  <div>
                    <GearShowcase
                      kind="skateboard"
                      id={activeBoard.id}
                      name={activeBoard.name}
                      tierLabel={activeBoard.tierLabel}
                      subtitle={activeBoard.subtitle}
                      accentHex={activeBoard.accentHex}
                      statusLabel={
                        activeEquipped
                          ? 'EQUIPPED'
                          : activeUnlocked
                            ? 'OWNED'
                            : levelInfo.level < activeBoard.unlockLevel
                              ? `LV ${activeBoard.unlockLevel} · ${activeBoard.price.toLocaleString()}`
                              : `${activeBoard.price.toLocaleString()} COINS`
                      }
                    />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {SKATEBOARD_CONFIGS.map((board) => {
                        const unlocked = saveData.unlockedSkateboards.includes(board.id);
                        const equipped = saveData.selectedSkateboard === board.id;
                        const previewing = previewBoard === board.id;
                        const levelMet = levelInfo.level >= board.unlockLevel;
                        return (
                          <div
                            key={board.id}
                            onClick={() => {
                              soundRef.current?.playButton();
                              setPreviewBoard(board.id);
                            }}
                            className={`flex cursor-pointer flex-col justify-between rounded-2xl border-[3px] p-3 transition-colors ${
                              equipped
                                ? 'border-[#ffd85c] bg-[#24523d]'
                                : previewing
                                  ? 'border-[#e879f9] bg-[#261242]'
                                  : 'border-[#2b1a0e] bg-[#143024]'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <GearThumbnail
                                kind="skateboard"
                                id={board.id}
                                badgeGradient={board.badgeGradient}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                  <div className="font-display text-base font-bold text-white">
                                    {board.name}
                                  </div>
                                  <span
                                    className="font-display rounded-md px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#0b1318]"
                                    style={{ backgroundColor: board.accentHex }}
                                  >
                                    {board.tierLabel}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] leading-snug text-emerald-100/80">
                                  {board.subtitle}
                                </div>
                                {!unlocked && (
                                  <div className="mt-1 text-[10px] font-bold tracking-wide text-[#ffe596] tabular-nums">
                                    Req: LV {board.unlockLevel} · {board.price.toLocaleString()} Coins
                                  </div>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectOrBuySkateboard(board.id);
                              }}
                              className={`stone-slab font-display mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold sm:text-sm ${
                                equipped
                                  ? 'bg-gradient-to-b from-[#66cb58] to-[#348a2b] text-white'
                                  : unlocked
                                    ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                                    : levelMet
                                      ? 'bg-gradient-to-b from-[#ded450] to-[#b2a424] text-[#25280a]'
                                      : 'bg-[#1a2922] text-emerald-100/75'
                              }`}
                            >
                              {equipped ? (
                                <span>EQUIPPED</span>
                              ) : unlocked ? (
                                <span>EQUIP BOARD</span>
                              ) : levelMet ? (
                                <>
                                  <Lock className="h-3.5 w-3.5" />
                                  <span className="tabular-nums">
                                    BUY · {board.price.toLocaleString()}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3.5 w-3.5 text-[#ffd85c]" />
                                  <span className="tabular-nums">
                                    LV {board.unlockLevel} · {board.price.toLocaleString()} COINS
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {storeTab === 'jetpacks' && (() => {
                const activePack = getJetpackConfig(previewJetpack);
                const activeUnlocked = saveData.unlockedJetpacks.includes(activePack.id);
                const activeEquipped = saveData.selectedJetpack === activePack.id;
                return (
                  <div>
                    <GearShowcase
                      kind="jetpack"
                      id={activePack.id}
                      name={activePack.name}
                      tierLabel={activePack.tierLabel}
                      subtitle={activePack.subtitle}
                      accentHex={activePack.accentHex}
                      statusLabel={
                        activeEquipped
                          ? 'EQUIPPED'
                          : activeUnlocked
                            ? 'OWNED'
                            : levelInfo.level < activePack.unlockLevel
                              ? `LV ${activePack.unlockLevel} · ${activePack.price.toLocaleString()}`
                              : `${activePack.price.toLocaleString()} COINS`
                      }
                    />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {JETPACK_CONFIGS.map((pack) => {
                        const unlocked = saveData.unlockedJetpacks.includes(pack.id);
                        const equipped = saveData.selectedJetpack === pack.id;
                        const previewing = previewJetpack === pack.id;
                        const levelMet = levelInfo.level >= pack.unlockLevel;
                        return (
                          <div
                            key={pack.id}
                            onClick={() => {
                              soundRef.current?.playButton();
                              setPreviewJetpack(pack.id);
                            }}
                            className={`flex cursor-pointer flex-col justify-between rounded-2xl border-[3px] p-3 transition-colors ${
                              equipped
                                ? 'border-[#ffd85c] bg-[#24523d]'
                                : previewing
                                  ? 'border-[#e879f9] bg-[#261242]'
                                  : 'border-[#2b1a0e] bg-[#143024]'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <GearThumbnail
                                kind="jetpack"
                                id={pack.id}
                                badgeGradient={pack.badgeGradient}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                  <div className="font-display text-base font-bold text-white">
                                    {pack.name}
                                  </div>
                                  <span
                                    className="font-display rounded-md px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#0b1318]"
                                    style={{ backgroundColor: pack.accentHex }}
                                  >
                                    {pack.tierLabel}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-[11px] leading-snug text-emerald-100/80">
                                  {pack.subtitle}
                                </div>
                                {!unlocked && (
                                  <div className="mt-1 text-[10px] font-bold tracking-wide text-[#ffe596] tabular-nums">
                                    Req: LV {pack.unlockLevel} · {pack.price.toLocaleString()} Coins
                                  </div>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSelectOrBuyJetpack(pack.id);
                              }}
                              className={`stone-slab font-display mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold sm:text-sm ${
                                equipped
                                  ? 'bg-gradient-to-b from-[#66cb58] to-[#348a2b] text-white'
                                  : unlocked
                                    ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                                    : levelMet
                                      ? 'bg-gradient-to-b from-[#ded450] to-[#b2a424] text-[#25280a]'
                                      : 'bg-[#1a2922] text-emerald-100/75'
                              }`}
                            >
                              {equipped ? (
                                <span>EQUIPPED</span>
                              ) : unlocked ? (
                                <span>EQUIP PACK</span>
                              ) : levelMet ? (
                                <>
                                  <Lock className="h-3.5 w-3.5" />
                                  <span className="tabular-nums">
                                    BUY · {pack.price.toLocaleString()}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3.5 w-3.5 text-[#ffd85c]" />
                                  <span className="tabular-nums">
                                    LV {pack.unlockLevel} · {pack.price.toLocaleString()} COINS
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {storeTab === 'gear' && (
                <div className="flex flex-col gap-2.5">
                  {/* Skateboard (Must purchase from Store) */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] p-3">
                    <div>
                      <div className="font-display flex items-center gap-1.5 text-base font-bold text-cyan-300">
                        <Zap className="h-4 w-4" />
                        <span>Skateboard (Owned: {saveData.hoverboards})</span>
                      </div>
                      <div className="text-xs text-emerald-100/75">
                        2x Coins + spawns golden coin trail & shields 1 crash!
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleBuySkateboard(1)}
                        className="stone-slab font-display rounded-xl bg-gradient-to-b from-[#44c7ff] to-[#007acc] px-3 py-1.5 text-xs font-bold text-white tabular-nums"
                      >
                        +1 · {STORE_ITEM_PRICES.skateboardSingle}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBuySkateboard(3)}
                        className={`stone-slab font-display rounded-xl px-3 py-1.5 text-xs font-bold tabular-nums ${
                          levelInfo.level >= STORE_ITEM_UNLOCK_LEVELS.skateboardPack
                            ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                            : 'bg-[#1a2922] text-emerald-100/75'
                        }`}
                      >
                        {levelInfo.level >= STORE_ITEM_UNLOCK_LEVELS.skateboardPack
                          ? `+3 · ${STORE_ITEM_PRICES.skateboardPack}`
                          : `LV ${STORE_ITEM_UNLOCK_LEVELS.skateboardPack} · ${STORE_ITEM_PRICES.skateboardPack}`}
                      </button>
                    </div>
                  </div>

                  {/* Magnet & Jumping Shoes Consumable Charges */}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="flex flex-col justify-between rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] p-3">
                      <div>
                        <div className="font-display flex items-center gap-1.5 text-sm font-bold text-pink-300">
                          <Magnet className="h-4 w-4" />
                          <span>Magnet ({saveData.magnetCharges})</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-emerald-100/75">
                          All-lane pull + 2x Coins (M or HUD)
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleBuyMagnetCharge}
                        className={`stone-slab font-display mt-2.5 rounded-xl py-1.5 text-xs font-bold tabular-nums ${
                          levelInfo.level >= STORE_ITEM_UNLOCK_LEVELS.magnetCharge
                            ? 'bg-gradient-to-b from-[#ff5a96] to-[#c9185a] text-white'
                            : 'bg-[#1a2922] text-emerald-100/75'
                        }`}
                      >
                        {levelInfo.level >= STORE_ITEM_UNLOCK_LEVELS.magnetCharge
                          ? `BUY +1 · ${STORE_ITEM_PRICES.magnetCharge}`
                          : `LV ${STORE_ITEM_UNLOCK_LEVELS.magnetCharge} · ${STORE_ITEM_PRICES.magnetCharge} COINS`}
                      </button>
                    </div>

                    <div className="flex flex-col justify-between rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] p-3">
                      <div>
                        <div className="font-display flex items-center gap-1.5 text-sm font-bold text-cyan-300">
                          <Footprints className="h-4 w-4" />
                          <span>Jumping Shoes ({saveData.shoeCharges})</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-emerald-100/75">
                          Super bounce jumps mid-run (J or HUD)
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleBuyShoeCharge}
                        className={`stone-slab font-display mt-2.5 rounded-xl py-1.5 text-xs font-bold tabular-nums ${
                          levelInfo.level >= STORE_ITEM_UNLOCK_LEVELS.shoeCharge
                            ? 'bg-gradient-to-b from-[#2fd6ff] to-[#0284c7] text-white'
                            : 'bg-[#1a2922] text-emerald-100/75'
                        }`}
                      >
                        {levelInfo.level >= STORE_ITEM_UNLOCK_LEVELS.shoeCharge
                          ? `BUY +1 · ${STORE_ITEM_PRICES.shoeCharge}`
                          : `LV ${STORE_ITEM_UNLOCK_LEVELS.shoeCharge} · ${STORE_ITEM_PRICES.shoeCharge} COINS`}
                      </button>
                    </div>
                  </div>

                  {/* Power-up Duration Upgrades */}
                  {UPGRADE_META.map((item) => {
                    const lvl = saveData.upgrades[item.key];
                    const cost = getUpgradeCost(lvl);
                    const reqLevel = getUpgradeUnlockLevel(lvl);
                    const levelMet = levelInfo.level >= reqLevel;
                    const dur = getPowerUpDuration(item.key, lvl);
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] p-3"
                      >
                        <div>
                          <div className={`font-display text-sm font-bold ${item.accent}`}>
                            {item.label} Upgrade
                          </div>
                          <div className="text-xs text-emerald-100/75">
                            {item.desc} · {dur.toFixed(1)}s
                          </div>
                          <div className="mt-1.5 flex items-center gap-1">
                            {[0, 1, 2, 3].map((pip) => (
                              <span
                                key={pip}
                                className={`h-2 w-6 rounded-sm border border-[#2b1a0e] ${
                                  pip < lvl ? 'bg-[#ffd85c]' : 'bg-black/35'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={lvl >= 4}
                          onClick={() => handleBuyUpgrade(item.key)}
                          className={`stone-slab font-display shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold tabular-nums ${
                            lvl >= 4
                              ? 'bg-[#284d3a] text-emerald-200/70 opacity-75'
                              : levelMet
                                ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                                : 'bg-[#1a2922] text-emerald-100/75'
                          }`}
                        >
                          {lvl >= 4
                            ? 'MAXED'
                            : levelMet
                              ? `UP · ${cost}`
                              : `LV ${reqLevel} · ${cost}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {storeTab === 'maps' && (
                <div className="flex flex-col gap-2.5">
                  {WORLD_LIST.map((wId) => {
                    const th = WORLD_THEMES[wId];
                    const unlocked = saveData.unlockedWorlds.includes(wId);
                    const active = selectedWorld === wId;
                    const cost = WORLD_UNLOCK_COSTS[wId];
                    const reqLevel = WORLD_UNLOCK_LEVELS[wId];
                    const levelMet = levelInfo.level >= reqLevel;
                    return (
                      <div
                        key={wId}
                        className={`flex items-center justify-between gap-3 rounded-2xl border-[3px] p-3 ${
                          active
                            ? 'border-[#ffd85c] bg-[#24523d]'
                            : 'border-[#2b1a0e] bg-[#143024]'
                        }`}
                      >
                        <div>
                          <div className="font-display flex items-center gap-2 text-base font-bold text-white">
                            <span
                              className="inline-block h-3.5 w-3.5 rounded-full border border-white/60"
                              style={{ backgroundColor: th.badgeColor }}
                            />
                            <span>{th.name}</span>
                          </div>
                          <div className="mt-0.5 text-xs text-emerald-100/75">
                            {th.subtitle}
                          </div>
                          {!unlocked && (
                            <div className="mt-1 text-[10px] font-bold tracking-wide text-[#ffe596] tabular-nums">
                              Req: LV {reqLevel} · {cost.toLocaleString()} Coins
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleUnlockOrSelectWorld(wId)}
                          className={`stone-slab font-display flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold tabular-nums ${
                            active
                              ? 'bg-gradient-to-b from-[#66cb58] to-[#348a2b] text-white'
                              : unlocked
                                ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                                : levelMet
                                  ? 'bg-gradient-to-b from-[#ded450] to-[#b2a424] text-[#25280a]'
                                  : 'bg-[#1a2922] text-emerald-100/75'
                          }`}
                        >
                          {active ? (
                            <span>SELECTED</span>
                          ) : unlocked ? (
                            <span>SELECT</span>
                          ) : levelMet ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>UNLOCK · {cost}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="h-3.5 w-3.5 text-[#ffd85c]" />
                              <span>LV {reqLevel} · {cost}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {storeTab === 'music' && renderCustomMusicPanel()}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          LEADERBOARD MODAL
         ================================================================ */}
      {activeModal === 'leaderboard' && (() => {
        const playerIdx = saveData.leaderboard.findIndex((e) => e.isPlayer);
        const playerRank = playerIdx >= 0 ? playerIdx + 1 : saveData.leaderboard.length;
        const playerEntry = playerIdx >= 0 ? saveData.leaderboard[playerIdx] : null;
        const nextRival = playerIdx > 0 ? saveData.leaderboard[playerIdx - 1] : null;

        const commitPlayerName = () => {
          const cleanName = sanitizePlayerName(nameDraft);
          setNameDraft(cleanName);
          setEditingName(false);
          setSaveData((prev) => {
            const nextLeaderboard = updateLeaderboardPlayerName(prev.leaderboard, cleanName, {
              heroId: prev.selectedHero,
              worldId: prev.selectedWorld,
              score: prev.highScore,
              distance: prev.bestDistance,
            });
            const updated: SaveData = {
              ...prev,
              playerName: cleanName,
              leaderboard: nextLeaderboard,
            };
            saveRef.current = updated;
            saveProgress(updated);
            return updated;
          });
          soundRef.current?.playButton();
        };

        return (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
            <div className="stone-panel flex max-h-[86vh] w-full max-w-md flex-col rounded-3xl bg-[#1a3e2e] p-5 text-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Trophy className="h-6 w-6 text-[#ffd85c]" />
                  <h2 className="font-display text-2xl font-bold text-[#ffe596]">
                    LEADERBOARD
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingName(false);
                    setActiveModal('none');
                  }}
                  className="stone-cube flex h-10 w-10 items-center justify-center rounded-xl bg-[#b83e21] text-white"
                  aria-label="Close Leaderboard"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Player Rank & Name Summary Banner */}
              <div className="mt-3 rounded-2xl border-2 border-[#ffd85c]/70 bg-[#122b20] px-3.5 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-display rounded-lg bg-[#ffd85c] px-2 py-0.5 text-xs font-bold text-[#2b1a0e] tabular-nums">
                      RANK #{playerRank}
                    </span>
                    {editingName ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          commitPlayerName();
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={nameDraft}
                          maxLength={16}
                          autoFocus
                          onChange={(e) => setNameDraft(e.target.value)}
                          placeholder="Your name"
                          className="w-28 rounded-lg border border-[#ffd85c]/70 bg-[#0d2118] px-2 py-0.5 text-xs font-bold text-white outline-none"
                        />
                        <button
                          type="submit"
                          className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#2f9e44] text-white"
                          aria-label="Save Runner Name"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setNameDraft(saveData.playerName);
                          setEditingName(true);
                        }}
                        className="flex items-center gap-1 text-xs font-bold text-white hover:text-[#ffd85c]"
                        title="Edit your runner name"
                      >
                        <span>{saveData.playerName}</span>
                        <Pencil className="h-3 w-3 text-[#ffd85c]" />
                      </button>
                    )}
                  </div>
                  <div className="font-display text-sm font-bold text-[#ffd85c] tabular-nums">
                    {(playerEntry?.score ?? saveData.highScore).toLocaleString()} pts
                  </div>
                </div>
                <div className="mt-1 text-[11px] font-semibold text-emerald-100/80 tabular-nums">
                  {nextRival
                    ? `Next rival: ${nextRival.name} (${(nextRival.score - (playerEntry?.score ?? 0) + 1).toLocaleString()} pts to pass)`
                    : 'Rank #1 Champion — You lead the board!'}
                </div>
              </div>

              <div className="mt-3 flex flex-col gap-2 overflow-y-auto pr-1">
                {saveData.leaderboard.map((entry, idx) => {
                  const rank = idx + 1;
                  const hero = getHeroConfig(entry.heroId);
                  const worldName = (WORLD_THEMES[entry.worldId]?.name ?? 'Jungle').split(' ')[0];
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between rounded-2xl border-[3px] px-3.5 py-2.5 ${
                        entry.isPlayer
                          ? 'border-[#ffd85c] bg-[#24563f]'
                          : 'border-[#2b1a0e] bg-[#143024]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`font-display flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#2b1a0e] text-sm font-bold tabular-nums ${
                            rank === 1
                              ? 'bg-[#ffd85c] text-[#2b1a0e]'
                              : rank === 2
                                ? 'bg-[#d5dce6] text-[#21262e]'
                                : rank === 3
                                  ? 'bg-[#e39b66] text-[#2b1507]'
                                  : 'bg-[#10261c] text-emerald-100'
                          }`}
                        >
                          {rank}
                        </span>
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border-2 border-[#2b1a0e] bg-gradient-to-b ${hero.badgeGradient}`}
                        >
                          <span className="font-display text-xs font-bold text-white">
                            {hero.name[0]}
                          </span>
                        </div>
                        <div>
                          <div className="font-display flex items-center gap-1.5 text-sm font-bold text-white">
                            <span>{entry.name}</span>
                            {entry.isPlayer && entry.name.toLowerCase() !== 'you' && (
                              <span className="rounded bg-[#ffd85c]/20 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-[#ffd85c]">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-semibold text-emerald-100/75 tabular-nums">
                            {hero.name} · {worldName} · {entry.distance}m
                          </div>
                        </div>
                      </div>
                      <div className="font-display text-base font-bold text-[#ffd85c] tabular-nums">
                        {entry.score.toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================================================================
          CUSTOM MUSIC POP-UP MODAL (UNLOCK AT LEVEL 50)
         ================================================================ */}
      {activeModal === 'music' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="stone-panel flex max-h-[86vh] w-full max-w-md flex-col rounded-3xl bg-[#1a3e2e] p-5 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Music className="h-6 w-6 text-fuchsia-300" />
                <h2 className="font-display text-2xl font-bold text-[#ffe596]">
                  ADD MUSIC
                </h2>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#2b1a0e] bg-[#122b20] px-2.5 py-1">
                  <span className="inline-block h-3 w-3 rounded-full border-2 border-[#fff3b5] bg-[#ffbe1a]" />
                  <span className="font-display text-xs font-bold text-[#ffd85c] tabular-nums">
                    {saveData.totalCoins.toLocaleString()}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundRef.current?.stopPreviewTrack();
                    setPreviewingTrackId(null);
                    setActiveModal('none');
                  }}
                  className="stone-cube flex h-10 w-10 items-center justify-center rounded-xl bg-[#b83e21] text-white"
                  aria-label="Close Music Modal"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {storeNotice && (
              <div className="mt-3 rounded-xl border-2 border-[#ffe27d]/60 bg-[#122b20] px-3 py-1.5 text-center text-xs font-bold text-[#ffe596]">
                {storeNotice}
              </div>
            )}

            <div className="mt-4 overflow-y-auto pr-1">
              {renderCustomMusicPanel()}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          WORLDS / MAPS MODAL (UNLOCKABLE WITH EARNED COINS)
         ================================================================ */}
      {activeModal === 'worlds' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="stone-panel w-full max-w-md rounded-3xl bg-[#1a3e2e] p-5 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Compass className="h-6 w-6 text-[#9ecb8e]" />
                <h2 className="font-display text-2xl font-bold text-[#ffe596]">
                  MAPS & WORLDS
                </h2>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-1.5 rounded-xl border-2 border-[#2b1a0e] bg-[#122b20] px-2.5 py-1">
                  <span className="inline-block h-3 w-3 rounded-full border-2 border-[#fff3b5] bg-[#ffbe1a]" />
                  <span className="font-display text-xs font-bold text-[#ffd85c] tabular-nums">
                    {saveData.totalCoins.toLocaleString()}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('none')}
                  className="stone-cube flex h-10 w-10 items-center justify-center rounded-xl bg-[#b83e21] text-white"
                  aria-label="Close Maps"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {storeNotice && (
              <div className="mt-3 rounded-xl border-2 border-[#ffe27d]/60 bg-[#122b20] px-3 py-1.5 text-center text-xs font-bold text-[#ffe596]">
                {storeNotice}
              </div>
            )}

            <div className="mt-4 flex flex-col gap-3">
              {WORLD_LIST.map((wId) => {
                const th = WORLD_THEMES[wId];
                const unlocked = saveData.unlockedWorlds.includes(wId);
                const active = selectedWorld === wId;
                const cost = WORLD_UNLOCK_COSTS[wId];
                const reqLevel = WORLD_UNLOCK_LEVELS[wId];
                const levelMet = levelInfo.level >= reqLevel;
                return (
                  <button
                    key={wId}
                    type="button"
                    onClick={() => {
                      const ok = handleUnlockOrSelectWorld(wId);
                      if (ok && unlocked) {
                        setActiveModal('none');
                      }
                    }}
                    className={`stone-slab flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left ${
                      active
                        ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                        : unlocked
                          ? 'bg-[#143024] text-white'
                          : 'bg-[#11241c] text-white/90'
                    }`}
                  >
                    <div>
                      <div className="font-display flex items-center gap-2 text-lg font-bold">
                        <span
                          className="h-4 w-4 shrink-0 rounded-full border-2 border-[#2b1a0e]"
                          style={{ backgroundColor: th.badgeColor }}
                        />
                        <span>{th.name}</span>
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          active ? 'text-[#422a16]' : 'text-emerald-100/75'
                        }`}
                      >
                        {th.subtitle}
                      </div>
                    </div>

                    {!unlocked ? (
                      <span
                        className={`font-display flex shrink-0 items-center gap-1 rounded-xl border-2 border-[#2b1a0e] px-3 py-1.5 text-xs font-bold tabular-nums ${
                          levelMet
                            ? 'bg-[#ded450] text-[#25280a]'
                            : 'bg-[#1a2922] text-emerald-100/80'
                        }`}
                      >
                        <Lock className={`h-3.5 w-3.5 ${levelMet ? '' : 'text-[#ffd85c]'}`} />
                        <span>{levelMet ? cost : `LV ${reqLevel} · ${cost}`}</span>
                      </span>
                    ) : (
                      <span className="font-display shrink-0 text-xs font-bold uppercase">
                        {active ? 'Active' : 'Select'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          SETTINGS MODAL
         ================================================================ */}
      {activeModal === 'settings' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="stone-panel flex max-h-[86vh] w-full max-w-md flex-col rounded-3xl bg-[#1a3e2e] p-5 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Settings className="h-6 w-6 text-[#cfced9]" />
                <h2 className="font-display text-2xl font-bold text-[#ffe596]">
                  SETTINGS
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('none')}
                className="stone-cube flex h-10 w-10 items-center justify-center rounded-xl bg-[#b83e21] text-white"
                aria-label="Close Settings"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-col gap-3 overflow-y-auto pr-1">
              <div className="flex items-center justify-between rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  {saveData.muted ? (
                    <VolumeX className="h-5 w-5 text-rose-300" />
                  ) : (
                    <Volume2 className="h-5 w-5 text-emerald-300" />
                  )}
                  <span className="font-display text-base font-bold">Sound Effects</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className={`stone-slab font-display rounded-xl px-4 py-1.5 text-sm font-bold ${
                    !saveData.muted
                      ? 'bg-gradient-to-b from-[#66cb58] to-[#348a2b] text-white'
                      : 'bg-[#2a3832] text-emerald-100/75'
                  }`}
                >
                  {saveData.muted ? 'OFF' : 'ON'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Music className="h-5 w-5 text-amber-300" />
                  <span className="font-display text-base font-bold">Game Music</span>
                </div>
                <button
                  type="button"
                  onClick={handleToggleMusic}
                  className={`stone-slab font-display rounded-xl px-4 py-1.5 text-sm font-bold ${
                    saveData.musicEnabled
                      ? 'bg-gradient-to-b from-[#66cb58] to-[#348a2b] text-white'
                      : 'bg-[#2a3832] text-emerald-100/75'
                  }`}
                >
                  {saveData.musicEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Gamepad2 className="h-5 w-5 text-cyan-300" />
                  <div>
                    <div className="font-display text-base font-bold">
                      On-Screen Buttons
                    </div>
                    <div className="text-[11px] text-emerald-100/70">
                      Swipe controls are always active
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleTouchSetting}
                  className={`stone-slab font-display rounded-xl px-4 py-1.5 text-sm font-bold ${
                    saveData.touchControlsEnabled
                      ? 'bg-gradient-to-b from-[#66cb58] to-[#348a2b] text-white'
                      : 'bg-[#2a3832] text-emerald-100/75'
                  }`}
                >
                  {saveData.touchControlsEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] px-4 py-3">
                <div>
                  <div className="font-display text-base font-bold">Graphics Quality</div>
                  <div className="text-[11px] text-emerald-100/70">
                    Fast disables shadows for max FPS
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSetGraphics('high')}
                    className={`stone-slab font-display rounded-xl px-3 py-1.5 text-xs font-bold ${
                      saveData.graphicsQuality === 'high'
                        ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                        : 'bg-[#2a3832] text-emerald-100/75'
                    }`}
                  >
                    HIGH
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetGraphics('fast')}
                    className={`stone-slab font-display rounded-xl px-3 py-1.5 text-xs font-bold ${
                      saveData.graphicsQuality === 'fast'
                        ? 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                        : 'bg-[#2a3832] text-emerald-100/75'
                    }`}
                  >
                    FAST
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Bell className="h-5 w-5 text-[#ffd85c]" />
                  <div>
                    <div className="font-display text-base font-bold">Notifications</div>
                    <div className="text-[11px] text-emerald-100/70">
                      Unlocks, level-ups, records & store alerts
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleNotifications}
                  className={`stone-slab font-display rounded-xl px-4 py-1.5 text-sm font-bold ${
                    saveData.notificationsEnabled !== false
                      ? 'bg-gradient-to-b from-[#66cb58] to-[#348a2b] text-white'
                      : 'bg-[#2a3832] text-emerald-100/75'
                  }`}
                >
                  {saveData.notificationsEnabled !== false ? 'ON' : 'OFF'}
                </button>
              </div>

              {browserPerm !== 'unsupported' && (
                <div className="flex items-center justify-between rounded-2xl border-[3px] border-[#2b1a0e] bg-[#143024] px-4 py-3">
                  <div>
                    <div className="font-display text-base font-bold">Browser Alerts</div>
                    <div className="text-[11px] text-emerald-100/70">
                      {browserPerm === 'granted'
                        ? 'Enabled for background alerts'
                        : browserPerm === 'denied'
                          ? 'Blocked in browser settings'
                          : 'Allow alerts when tab is hidden'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRequestBrowserAlerts}
                    disabled={browserPerm === 'granted' || browserPerm === 'denied'}
                    className={`stone-slab font-display rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-60 ${
                      browserPerm === 'granted'
                        ? 'bg-[#2b6a44] text-[#b8ffcf]'
                        : 'bg-gradient-to-b from-[#f4cf86] to-[#cf994b] text-[#2b1a0e]'
                    }`}
                  >
                    {browserPerm === 'granted'
                      ? 'ON'
                      : browserPerm === 'denied'
                        ? 'BLOCKED'
                        : 'ENABLE'}
                  </button>
                </div>
              )}

              <PWAInstallButton
                variant="card"
                onAction={() => soundRef.current?.playButton()}
              />
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          LEVELS & REWARDS MODAL
         ================================================================ */}
      {activeModal === 'levels' && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="stone-panel flex max-h-[86vh] w-full max-w-md flex-col rounded-3xl bg-[#1a3e2e] p-5 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Gift className="h-6 w-6 text-[#ffd85c]" />
                <h2 className="font-display text-2xl font-bold text-[#ffe596]">
                  LEVEL REWARDS
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('none')}
                className="stone-cube flex h-10 w-10 items-center justify-center rounded-xl bg-[#b83e21] text-white"
                aria-label="Close Level Rewards"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 rounded-2xl border-2 border-[#2b1a0e] bg-[#122b20] px-3.5 py-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="font-display text-[#ffe596]">
                  LV {levelInfo.level} · {levelInfo.title}
                </span>
                <span className="text-emerald-200 tabular-nums">
                  Base Score +{levelInfo.scoreMultBonus}x
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full border border-[#2b1a0e] bg-black/45">
                <div
                  className="h-full bg-gradient-to-r from-[#ffd85c] to-[#ff9119]"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
              <div className="mt-1 text-[11px] font-semibold text-emerald-100/80 tabular-nums">
                Lifetime Coins: {saveData.lifetimeCoins.toLocaleString()} · Unlimited Levels · Next LV {levelInfo.nextReward.level} at {levelInfo.nextReward.threshold.toLocaleString()} coins
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2 overflow-y-auto pr-1">
              {getLevelRewardsUpTo(Math.max(50, levelInfo.level + 6)).map((spec) => {
                const reached = levelInfo.level >= spec.level;
                const current = levelInfo.level === spec.level;
                const unlockHero = HERO_CONFIGS.find(
                  (h) => h.unlockLevel === spec.level && h.price > 0,
                );
                const unlockBoard = SKATEBOARD_CONFIGS.find(
                  (b) => b.unlockLevel === spec.level && b.price > 0,
                );
                const unlockPack = JETPACK_CONFIGS.find(
                  (j) => j.unlockLevel === spec.level && j.price > 0,
                );
                const unlockWorldId = WORLD_LIST.find(
                  (w) => WORLD_UNLOCK_LEVELS[w] === spec.level && WORLD_UNLOCK_COSTS[w] > 0,
                );
                return (
                  <div
                    key={spec.level}
                    className={`flex items-center justify-between gap-3 rounded-2xl border-[3px] px-3.5 py-2.5 ${
                      current
                        ? 'border-[#ffd85c] bg-[#24563f]'
                        : reached
                          ? 'border-[#2b1a0e] bg-[#19402e]'
                          : 'border-[#2b1a0e] bg-[#12281e] opacity-85'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-display flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#2b1a0e] text-sm font-bold tabular-nums ${
                          reached
                            ? 'bg-[#ffd85c] text-[#2b1a0e]'
                            : 'bg-[#10241b] text-emerald-100/75'
                        }`}
                      >
                        {spec.level}
                      </span>
                      <div>
                        <div className="font-display text-sm font-bold text-white">
                          {spec.title}
                        </div>
                        <div className="text-[11px] font-semibold text-[#ffe596]">
                          {formatLevelRewardSummary(spec)}
                        </div>
                        {unlockWorldId && (
                          <div className="text-[10px] font-bold text-fuchsia-300">
                            Map Unlock: {WORLD_THEMES[unlockWorldId].name} ({WORLD_UNLOCK_COSTS[unlockWorldId].toLocaleString()} coins)
                          </div>
                        )}
                        {unlockHero && (
                          <div className="text-[10px] font-bold text-cyan-300">
                            Store Hero Unlock: {unlockHero.name} ({unlockHero.price.toLocaleString()} coins)
                          </div>
                        )}
                        {unlockBoard && (
                          <div className="text-[10px] font-bold text-emerald-300">
                            Skateboard Unlock: {unlockBoard.name} ({unlockBoard.price.toLocaleString()} coins)
                          </div>
                        )}
                        {unlockPack && (
                          <div className="text-[10px] font-bold text-amber-300">
                            Jetpack Unlock: {unlockPack.name} ({unlockPack.price.toLocaleString()} coins)
                          </div>
                        )}
                        {spec.level === CUSTOM_MUSIC_UNLOCK.level && (
                          <div className="text-[10px] font-bold text-purple-300">
                            Feature Unlock: Custom Music Studio ({CUSTOM_MUSIC_UNLOCK.price.toLocaleString()} coins)
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`font-display shrink-0 rounded-lg px-2 py-1 text-[10px] font-bold uppercase tabular-nums ${
                        reached
                          ? 'bg-[#2b6a44] text-[#b8ffcf]'
                          : 'bg-black/35 text-emerald-100/70'
                      }`}
                    >
                      {reached ? 'UNLOCKED' : `${spec.threshold.toLocaleString()} COINS`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          PAUSE MODAL
         ================================================================ */}
      {hud.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="stone-panel w-full max-w-sm rounded-3xl bg-[#164734] p-6 text-center text-white">
            <h2 className="font-display text-3xl font-bold text-[#ffe07d]">PAUSED</h2>
            <p className="mt-1 text-sm text-emerald-100/85">
              {WORLD_THEMES[hud.worldId].name} · {getHeroConfig(hud.heroId).name}
            </p>
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={handleResume}
                className="stone-slab font-display flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#49e365] to-[#1aa335] py-3 text-lg font-bold text-white"
              >
                <Play className="h-5 w-5 fill-white" />
                <span>RESUME</span>
              </button>
              <button
                type="button"
                onClick={handleStartRun}
                className="stone-slab font-display flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#f4cf86] to-[#cf994b] py-2.5 text-base font-bold text-[#2b1a0e]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>RESTART RUN</span>
              </button>
              <button
                type="button"
                onClick={handlePauseToHome}
                className="stone-slab font-display flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#ba3e21] to-[#87240f] py-2.5 text-base font-bold text-[#ffe07d]"
              >
                <Home className="h-4 w-4" />
                <span>SAVE & HOME</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          GAME OVER MODAL (WITH COIN LEVEL PROGRESS & REWARDS)
         ================================================================ */}
      {hud.phase === 'gameOver' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/58 p-4">
          <div className="stone-panel max-h-[92vh] w-full max-w-sm overflow-y-auto rounded-3xl bg-[#164734] p-5 text-center text-white">
            <h2 className="font-display text-3xl font-bold text-[#ffe25c]">
              {runSummary?.leveledUp
                ? `LEVEL ${runSummary.newLevel} REACHED!`
                : runSummary?.isNewBest
                  ? 'NEW HIGH SCORE!'
                  : 'GREAT RUN!'}
            </h2>
            <p className="mt-1 text-sm text-emerald-100/85">
              {WORLD_THEMES[hud.worldId].name} · {getHeroConfig(hud.heroId).name}
            </p>

            {/* Level-Up Reward Bundle Earned */}
            {runSummary?.rewards && (
              <div className="mt-3 rounded-2xl border-2 border-[#ffd85c] bg-[#255b41] px-3 py-2 text-center">
                <div className="font-display flex items-center justify-center gap-1.5 text-xs font-bold text-[#ffe596]">
                  <Gift className="h-4 w-4 text-[#ffd85c]" />
                  <span>LEVEL UP REWARD CLAIMED!</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-white tabular-nums">
                  {runSummary.rewards.coinsBonus > 0 && (
                    <span className="rounded-lg bg-black/30 px-2 py-0.5 text-[#ffd85c]">
                      +{runSummary.rewards.coinsBonus} Coins
                    </span>
                  )}
                  {runSummary.rewards.skateboards > 0 && (
                    <span className="rounded-lg bg-black/30 px-2 py-0.5 text-cyan-300">
                      +{runSummary.rewards.skateboards} Skate
                    </span>
                  )}
                  {runSummary.rewards.magnets > 0 && (
                    <span className="rounded-lg bg-black/30 px-2 py-0.5 text-pink-300">
                      +{runSummary.rewards.magnets} Magnet
                    </span>
                  )}
                  {runSummary.rewards.shoes > 0 && (
                    <span className="rounded-lg bg-black/30 px-2 py-0.5 text-sky-300">
                      +{runSummary.rewards.shoes} Shoes
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Level XP Bar */}
            <div className="mt-3 rounded-2xl border-2 border-[#2b1a0e] bg-[#112e22] px-3 py-2 text-left">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="font-display text-[#ffe596]">
                  LV {levelInfo.level} · {levelInfo.title}
                </span>
                <span className="text-emerald-100/80 tabular-nums">
                  {levelInfo.isMax
                    ? 'MAX'
                    : `${levelInfo.currentInLevel}/${levelInfo.neededForNext} coins`}
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full border border-[#2b1a0e] bg-black/45">
                <div
                  className="h-full bg-gradient-to-r from-[#ffd85c] to-[#ff9119]"
                  style={{ width: `${levelInfo.progressPct}%` }}
                />
              </div>
              {levelInfo.nextReward && (
                <div className="mt-1 text-[10px] font-semibold text-emerald-200/80">
                  Next LV {levelInfo.nextReward.level}:{' '}
                  {formatLevelRewardSummary(levelInfo.nextReward)}
                </div>
              )}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl border-2 border-[#2b1a0e] bg-black/25 p-3">
              <div>
                <div className="text-[11px] font-bold text-emerald-200/75 uppercase">
                  Score
                </div>
                <div className="font-display text-lg font-bold text-[#ffe25c] tabular-nums">
                  {(runSummary?.score ?? hud.score).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-emerald-200/75 uppercase">
                  Coins
                </div>
                <div className="font-display text-lg font-bold text-[#ffe25c] tabular-nums">
                  {runSummary?.coins ?? hud.coins}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-emerald-200/75 uppercase">
                  Dist
                </div>
                <div className="font-display text-lg font-bold text-white tabular-nums">
                  {runSummary?.distance ?? hud.distance}m
                </div>
              </div>
            </div>

            {/* End-of-Round Banner Ad & Smartlink */}
            <div className="mt-3 flex flex-col gap-2">
              <BannerAd placement="roundEnd" refreshKey={adRoundKey} />
              <SmartlinkAdButton
                label="Sponsored Offer · Support Game"
                onAction={() => soundRef.current?.playButton()}
              />
            </div>

            <div className="mt-4 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleStartRun}
                className="stone-slab font-display flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#f4cf86] to-[#cf994b] py-3 text-lg font-bold text-[#2b1a0e]"
              >
                <RotateCcw className="h-5 w-5" />
                <span>RUN AGAIN</span>
              </button>
              <button
                type="button"
                onClick={handleReturnTitle}
                className="stone-slab font-display flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#ba3e21] to-[#87240f] py-2.5 text-base font-bold text-[#ffe07d]"
              >
                <Home className="h-4 w-4" />
                <span>HOME MENU</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          LEVEL-UP REWARD CELEBRATION POP-UP MODAL
         ================================================================ */}
      {hud.phase === 'gameOver' && levelUpModal && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/68 p-4">
          <div className="stone-panel w-full max-w-sm rounded-3xl border-[4px] border-[#ffd85c] bg-gradient-to-b from-[#21593f] to-[#123826] p-6 text-center text-white shadow-2xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border-[3px] border-[#2b1a0e] bg-gradient-to-b from-[#ffe27a] to-[#e69f1f] text-[#2b1a0e] shadow-lg">
              <Gift className="h-9 w-9" />
            </div>

            <div className="font-display mt-3 text-xs font-bold tracking-widest text-[#ffe596] uppercase">
              {levelUpModal.rewards.levelsReached.length > 1
                ? 'Multi-Level Upgrade Bonus'
                : 'Level Upgrade Bonus'}
            </div>
            <h2 className="font-display mt-0.5 text-3xl font-bold text-[#ffd85c]">
              {levelUpModal.rewards.levelsReached.length > 1
                ? `${levelUpModal.rewards.levelsReached.length} LEVELS UP!`
                : `LEVEL ${levelUpModal.level}!`}
            </h2>
            <p className="font-display text-base font-bold text-emerald-100">
              {levelUpModal.rewards.levelsReached.length > 1
                ? `LV ${levelUpModal.rewards.levelsReached[0]} → LV ${levelUpModal.level} · ${levelUpModal.title}`
                : levelUpModal.title}
            </p>

            {levelUpModal.rewards.levelsReached.length > 1 && (
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
                {levelUpModal.rewards.levelsReached.map((lvl) => {
                  const lvlSpec = getLevelSpec(lvl);
                  return (
                    <span
                      key={lvl}
                      className="font-display rounded-lg border border-[#ffd85c]/60 bg-black/35 px-2 py-0.5 text-[11px] font-bold text-[#ffe596] tabular-nums"
                    >
                      LV {lvl} · {lvlSpec.title}
                    </span>
                  );
                })}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl border-2 border-[#2b1a0e] bg-black/30 p-3.5 text-left tabular-nums">
              {levelUpModal.rewards.coinsBonus > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-[#1a4330] px-3 py-2">
                  <Sparkles className="h-4 w-4 shrink-0 text-[#ffd85c]" />
                  <div>
                    <div className="font-display text-sm font-bold text-[#ffd85c]">
                      +{levelUpModal.rewards.coinsBonus}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-100/80">
                      Bonus Coins
                    </div>
                  </div>
                </div>
              )}
              {levelUpModal.rewards.skateboards > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-[#1a4330] px-3 py-2">
                  <Zap className="h-4 w-4 shrink-0 text-cyan-300" />
                  <div>
                    <div className="font-display text-sm font-bold text-cyan-300">
                      +{levelUpModal.rewards.skateboards}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-100/80">
                      Skateboard{levelUpModal.rewards.skateboards > 1 ? 's' : ''}
                    </div>
                  </div>
                </div>
              )}
              {levelUpModal.rewards.magnets > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-[#1a4330] px-3 py-2">
                  <Magnet className="h-4 w-4 shrink-0 text-pink-300" />
                  <div>
                    <div className="font-display text-sm font-bold text-pink-300">
                      +{levelUpModal.rewards.magnets}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-100/80">
                      Coin Magnet{levelUpModal.rewards.magnets > 1 ? 's' : ''}
                    </div>
                  </div>
                </div>
              )}
              {levelUpModal.rewards.shoes > 0 && (
                <div className="flex items-center gap-2 rounded-xl bg-[#1a4330] px-3 py-2">
                  <Footprints className="h-4 w-4 shrink-0 text-sky-300" />
                  <div>
                    <div className="font-display text-sm font-bold text-sky-300">
                      +{levelUpModal.rewards.shoes}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-100/80">
                      Jump Shoes
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                soundRef.current?.playPowerUp();
                setLevelUpModal(null);
              }}
              className="stone-slab font-display mt-5 w-full rounded-2xl bg-gradient-to-b from-[#49e365] to-[#1aa335] py-3 text-lg font-bold text-white"
            >
              CLAIM REWARDS!
            </button>
          </div>
        </div>
      )}
      <PWAInstallPopup
        visible={!adBlockDetected && !showIntro && !installPopupDismissed && hud.phase === 'title'}
        onClose={() => setInstallPopupDismissed(true)}
        onAction={() => soundRef.current?.playButton()}
      />
      <NotificationToasts toasts={toastQueue} onDismiss={dismissToast} />
      <OfflineIndicator />
      <AdBlockGate
        visible={adBlockDetected}
        isChecking={adBlockChecking}
        onRecheck={recheckAdBlock}
      />
    </div>
  );
}
