import type {
  HeroConfig,
  HeroId,
  JetpackConfig,
  JetpackId,
  LeaderboardEntry,
  PowerUpType,
  SaveData,
  SkateboardConfig,
  SkateboardId,
  WorldId,
} from './types';

const STORAGE_KEY = 'mango_hop_autorunner_v4';

export const WORLD_UNLOCK_COSTS: Record<WorldId, number> = {
  jungle: 0,
  coral: 300,
  metro: 700,
};

export const WORLD_UNLOCK_LEVELS: Record<WorldId, number> = {
  jungle: 1,
  coral: 6,
  metro: 17,
};

export const STORE_ITEM_PRICES = {
  skateboardSingle: 60,
  skateboardPack: 150,
  magnetCharge: 50,
  shoeCharge: 50,
} as const;

export const STORE_ITEM_UNLOCK_LEVELS = {
  skateboardSingle: 1,
  skateboardPack: 2,
  magnetCharge: 2,
  shoeCharge: 3,
} as const;

export const CUSTOM_MUSIC_UNLOCK = {
  level: 50,
  price: 50000,
} as const;

export interface LevelRewardSpec {
  level: number;
  threshold: number;
  title: string;
  coinsBonus: number;
  skateboards: number;
  magnets: number;
  shoes: number;
  scoreMultBonus: number;
}

const BASE_LEVEL_REWARDS: readonly LevelRewardSpec[] = [
  { level: 1, threshold: 0, title: 'Jungle Rookie', coinsBonus: 0, skateboards: 0, magnets: 0, shoes: 0, scoreMultBonus: 0 },
  { level: 2, threshold: 100, title: 'Path Dasher', coinsBonus: 80, skateboards: 1, magnets: 0, shoes: 0, scoreMultBonus: 0 },
  { level: 3, threshold: 240, title: 'Coin Hunter', coinsBonus: 120, skateboards: 0, magnets: 1, shoes: 0, scoreMultBonus: 1 },
  { level: 4, threshold: 420, title: 'Board Cruiser', coinsBonus: 150, skateboards: 1, magnets: 0, shoes: 1, scoreMultBonus: 1 },
  { level: 5, threshold: 650, title: 'Ridge Sprinter', coinsBonus: 200, skateboards: 0, magnets: 1, shoes: 0, scoreMultBonus: 2 },
  { level: 6, threshold: 950, title: 'Coral Explorer', coinsBonus: 260, skateboards: 2, magnets: 0, shoes: 0, scoreMultBonus: 2 },
  { level: 7, threshold: 1300, title: 'Sky Hopper', coinsBonus: 320, skateboards: 0, magnets: 2, shoes: 0, scoreMultBonus: 3 },
  { level: 8, threshold: 1750, title: 'Plasma Rider', coinsBonus: 400, skateboards: 1, magnets: 0, shoes: 2, scoreMultBonus: 3 },
  { level: 9, threshold: 2300, title: 'Temple Legend', coinsBonus: 500, skateboards: 2, magnets: 0, shoes: 0, scoreMultBonus: 4 },
  { level: 10, threshold: 3000, title: 'Island Champion', coinsBonus: 650, skateboards: 0, magnets: 2, shoes: 2, scoreMultBonus: 4 },
  { level: 11, threshold: 3800, title: 'Sunlit Master', coinsBonus: 800, skateboards: 3, magnets: 0, shoes: 0, scoreMultBonus: 5 },
  { level: 12, threshold: 4800, title: 'Mythic Dasher', coinsBonus: 1200, skateboards: 3, magnets: 3, shoes: 3, scoreMultBonus: 6 },
];

const EXTRA_LEVEL_TITLES: readonly string[] = [
  'Neon Drifter',
  'Phonk Rider',
  'Shadow Ace',
  'Storm Breaker',
  'Metro Legend',
  'Apex Sprinter',
  'Cyber Monarch',
  'Cosmic Dasher',
  'Galaxy Runner',
  'Hyper Sultan',
  'Void Phantom',
  'Immortal Boss',
];

function getLevelThreshold(level: number): number {
  const lvl = Math.max(1, Math.floor(level));
  if (lvl <= BASE_LEVEL_REWARDS.length) {
    return BASE_LEVEL_REWARDS[lvl - 1].threshold;
  }
  const baseTop = BASE_LEVEL_REWARDS[BASE_LEVEL_REWARDS.length - 1].threshold; // 4800
  const extra = lvl - BASE_LEVEL_REWARDS.length; // >= 1
  // Sum of (1000 + k * 180) for k = 1..extra = 1000*extra + 90*extra*(extra + 1)
  return baseTop + 1000 * extra + 90 * extra * (extra + 1);
}

export function getLevelSpec(level: number): LevelRewardSpec {
  const lvl = Math.max(1, Math.floor(level));
  if (lvl <= BASE_LEVEL_REWARDS.length) {
    return BASE_LEVEL_REWARDS[lvl - 1];
  }
  const extra = lvl - BASE_LEVEL_REWARDS.length;
  const title =
    extra <= EXTRA_LEVEL_TITLES.length
      ? EXTRA_LEVEL_TITLES[extra - 1]
      : `Eternal Legend ${extra - EXTRA_LEVEL_TITLES.length}`;
  const coinsBonus = Math.round((800 + extra * 120) / 10) * 10;
  const milestone = lvl % 5 === 0 ? 1 : 0;
  const skateboards = (lvl % 3 === 1 ? 2 : 0) + milestone;
  const magnets = (lvl % 3 === 2 ? 2 : 0) + milestone;
  const shoes = (lvl % 3 === 0 ? 2 : 0) + milestone;
  const scoreMultBonus = 6 + Math.floor((extra + 1) / 2);

  return {
    level: lvl,
    threshold: getLevelThreshold(lvl),
    title,
    coinsBonus,
    skateboards,
    magnets,
    shoes,
    scoreMultBonus,
  };
}

export function getLevelRewardsUpTo(maxLevel: number): LevelRewardSpec[] {
  const cap = Math.max(1, Math.floor(maxLevel));
  const list: LevelRewardSpec[] = [];
  for (let lvl = 1; lvl <= cap; lvl++) {
    list.push(getLevelSpec(lvl));
  }
  return list;
}

export const LEVEL_REWARDS: readonly LevelRewardSpec[] = getLevelRewardsUpTo(25);

export interface LevelProgressInfo {
  level: number;
  title: string;
  currentInLevel: number;
  neededForNext: number;
  progressPct: number;
  scoreMultBonus: number;
  nextReward: LevelRewardSpec;
  isMax: boolean;
}

export function getLevelInfo(lifetimeCoins: number): LevelProgressInfo {
  const coins = Math.max(0, Math.floor(lifetimeCoins));
  let lvl = 1;
  while (lvl < BASE_LEVEL_REWARDS.length && coins >= BASE_LEVEL_REWARDS[lvl].threshold) {
    lvl++;
  }
  if (lvl === BASE_LEVEL_REWARDS.length && coins >= BASE_LEVEL_REWARDS[lvl - 1].threshold) {
    while (coins >= getLevelThreshold(lvl + 1)) {
      lvl++;
    }
  }
  const spec = getLevelSpec(lvl);
  const nextSpec = getLevelSpec(lvl + 1);
  const span = Math.max(1, nextSpec.threshold - spec.threshold);
  const currentInLevel = Math.max(0, coins - spec.threshold);
  return {
    level: spec.level,
    title: spec.title,
    currentInLevel,
    neededForNext: span,
    progressPct: Math.min(100, Math.round((currentInLevel / span) * 100)),
    scoreMultBonus: spec.scoreMultBonus,
    nextReward: nextSpec,
    isMax: false,
  };
}

export interface ClaimedRewardBundle {
  levelsReached: number[];
  coinsBonus: number;
  skateboards: number;
  magnets: number;
  shoes: number;
}

export function collectLevelRewards(fromLevel: number, toLevel: number): ClaimedRewardBundle {
  const out: ClaimedRewardBundle = {
    levelsReached: [],
    coinsBonus: 0,
    skateboards: 0,
    magnets: 0,
    shoes: 0,
  };
  const start = Math.max(1, Math.floor(fromLevel));
  const end = Math.max(start, Math.floor(toLevel));
  for (let lvl = start + 1; lvl <= end; lvl++) {
    const spec = getLevelSpec(lvl);
    out.levelsReached.push(spec.level);
    out.coinsBonus += spec.coinsBonus;
    out.skateboards += spec.skateboards;
    out.magnets += spec.magnets;
    out.shoes += spec.shoes;
  }
  return out;
}

export function formatLevelRewardSummary(spec: LevelRewardSpec): string {
  const parts: string[] = [];
  if (spec.coinsBonus > 0) parts.push(`+${spec.coinsBonus.toLocaleString()} Coins`);
  if (spec.skateboards > 0) parts.push(`+${spec.skateboards} Skate`);
  if (spec.magnets > 0) parts.push(`+${spec.magnets} Magnet`);
  if (spec.shoes > 0) parts.push(`+${spec.shoes} Shoes`);
  const prevMult = spec.level > 1 ? getLevelSpec(spec.level - 1).scoreMultBonus : 0;
  if (spec.scoreMultBonus > prevMult) {
    parts.push(`+1x Score Mult`);
  }
  return parts.join(' · ') || 'Starter Rank';
}


export const HERO_CONFIGS: HeroConfig[] = [
  {
    id: 'mango',
    name: 'Mango',
    tagline: 'Starter Jungle Dasher · Base Stats',
    powerRank: 10,
    tierLabel: 'STARTER',
    unlockLevel: 1,
    price: 0,
    scoreBonus: 0,
    coinBonusPct: 0,
    bodyHex: 0xff7b1c,
    bellyHex: 0xffa64d,
    irisHex: 0x22c55e,
    sneakerHex: 0x2589ff,
    rimHex: 0xffd28a,
    badgeGradient: 'from-amber-400 to-orange-600',
  },
  {
    id: 'berry',
    name: 'Berry',
    tagline: 'Berry Pop Sprinter · +1x Score',
    powerRank: 9,
    tierLabel: 'ROOKIE #9',
    unlockLevel: 2,
    price: 450,
    scoreBonus: 1,
    coinBonusPct: 0,
    bodyHex: 0xff4f8b,
    bellyHex: 0xffb3cd,
    irisHex: 0x3b82f6,
    sneakerHex: 0x8b5cf6,
    rimHex: 0xffc7e0,
    badgeGradient: 'from-pink-400 to-rose-600',
  },
  {
    id: 'coco',
    name: 'Coco',
    tagline: 'Canyon Explorer · +1x Score',
    powerRank: 8,
    tierLabel: 'RIVAL #8',
    unlockLevel: 3,
    price: 750,
    scoreBonus: 1,
    coinBonusPct: 0,
    bodyHex: 0xe68a1e,
    bellyHex: 0xfde68a,
    irisHex: 0x14b8a6,
    sneakerHex: 0xef4444,
    rimHex: 0xfff0ad,
    badgeGradient: 'from-yellow-500 to-amber-700',
  },
  {
    id: 'kiwi',
    name: 'Kiwi',
    tagline: 'Lime Leaf Ninja · +1x Score · +5% Coins',
    powerRank: 7,
    tierLabel: 'PRO #7',
    unlockLevel: 5,
    price: 1050,
    scoreBonus: 1,
    coinBonusPct: 5,
    bodyHex: 0x39c956,
    bellyHex: 0xbbf7d0,
    irisHex: 0xf59e0b,
    sneakerHex: 0x3730a3,
    rimHex: 0xbfffab,
    badgeGradient: 'from-emerald-400 to-green-700',
  },
  {
    id: 'tung',
    name: 'Tung Tung Sahur',
    tagline: 'Wooden Bat Legend · +2x Score · +5% Coins',
    powerRank: 6,
    tierLabel: 'RARE #6',
    unlockLevel: 7,
    price: 1500,
    scoreBonus: 2,
    coinBonusPct: 5,
    bodyHex: 0xa86428,
    bellyHex: 0x5c3010,
    irisHex: 0x1e130c,
    sneakerHex: 0xb87638,
    rimHex: 0xf0bd7a,
    badgeGradient: 'from-amber-600 to-yellow-900',
  },
  {
    id: 'motu',
    name: 'Motu',
    tagline: 'Kurta Power Sprinter · +3x Score · +10% Coins',
    powerRank: 5,
    tierLabel: 'EPIC #5',
    unlockLevel: 9,
    price: 2200,
    scoreBonus: 3,
    coinBonusPct: 10,
    bodyHex: 0xc91418,
    bellyHex: 0x0f172a,
    irisHex: 0x1e130c,
    sneakerHex: 0xb48c18,
    rimHex: 0xffa8a8,
    badgeGradient: 'from-red-500 to-rose-800',
  },
  {
    id: 'sm',
    name: 'SM',
    tagline: 'Cyber Street Runner · +4x Score · +15% Coins',
    powerRank: 4,
    tierLabel: 'ELITE #4',
    unlockLevel: 11,
    price: 3200,
    scoreBonus: 4,
    coinBonusPct: 15,
    bodyHex: 0x2d66ca,
    bellyHex: 0x67e8f9,
    irisHex: 0x22d3ee,
    sneakerHex: 0x202531,
    rimHex: 0x67e8f9,
    badgeGradient: 'from-sky-400 to-indigo-700',
  },
  {
    id: 'hamza',
    name: 'Hamza',
    tagline: 'BAN #8 Striker · +5x Score · +20% Coins',
    powerRank: 3,
    tierLabel: 'LEGEND #3',
    unlockLevel: 14,
    price: 4500,
    scoreBonus: 5,
    coinBonusPct: 20,
    bodyHex: 0x006a4e,
    bellyHex: 0xf3f5f6,
    irisHex: 0x1e140e,
    sneakerHex: 0x181c1a,
    rimHex: 0x7ee2b8,
    badgeGradient: 'from-emerald-500 to-teal-800',
  },
  {
    id: 'messia',
    name: 'Messia',
    tagline: '#10 Sky Striker · +6x Score · +25% Coins',
    powerRank: 2,
    tierLabel: 'GOAT #2',
    unlockLevel: 18,
    price: 6200,
    scoreBonus: 6,
    coinBonusPct: 25,
    bodyHex: 0x5db7f2,
    bellyHex: 0xf7fbff,
    irisHex: 0x261810,
    sneakerHex: 0xf5c842,
    rimHex: 0x9be0ff,
    badgeGradient: 'from-sky-300 to-blue-600',
  },
  {
    id: 'sheru',
    name: 'Sheru Vai',
    tagline: 'White Lion Boss · +8x Score · +35% Coins',
    powerRank: 1,
    tierLabel: 'MYTHIC #1',
    unlockLevel: 22,
    price: 8500,
    scoreBonus: 8,
    coinBonusPct: 35,
    bodyHex: 0xe8dfd0,
    bellyHex: 0xf0b933,
    irisHex: 0x0b0e14,
    sneakerHex: 0x3b2c25,
    rimHex: 0xfff3c4,
    badgeGradient: 'from-amber-200 to-yellow-600',
  },
];

export function getHeroConfig(id: HeroId): HeroConfig {
  return HERO_CONFIGS.find((h) => h.id === id) ?? HERO_CONFIGS[0];
}

export const SKATEBOARD_CONFIGS: SkateboardConfig[] = [
  {
    id: 'circuit',
    name: 'Cyber Circuit',
    subtitle: 'Drop-through PCB longboard with glowing green wheels',
    tierLabel: 'STARTER',
    unlockLevel: 1,
    price: 0,
    badgeGradient: 'from-emerald-400 to-green-700',
    accentHex: '#00ff66',
    deckHeight: 0.16,
    scale: 1.48,
    flipY: false,
  },
  {
    id: 'cruiser',
    name: 'Neon Cruiser',
    subtitle: 'Iridescent pearl deck with red neon rim & chrome wheels',
    tierLabel: 'STREET',
    unlockLevel: 4,
    price: 900,
    badgeGradient: 'from-rose-400 to-orange-600',
    accentHex: '#ff3b1f',
    deckHeight: 0.15,
    scale: 1.52,
    flipY: true,
  },
  {
    id: 'plasma',
    name: 'Plasma Hoverboard',
    subtitle: 'Translucent cyan glass deck with quad thruster pods',
    tierLabel: 'PRO',
    unlockLevel: 8,
    price: 1850,
    badgeGradient: 'from-cyan-300 to-sky-600',
    accentHex: '#00e5ff',
    deckHeight: 0.25,
    scale: 1.55,
    flipY: false,
  },
  {
    id: 'energy',
    name: 'Energy Hoverboard',
    subtitle: 'Graphite capsule deck with amber core & stabilizers',
    tierLabel: 'EPIC',
    unlockLevel: 13,
    price: 3400,
    badgeGradient: 'from-amber-300 to-orange-600',
    accentHex: '#ff8800',
    deckHeight: 0.25,
    scale: 1.68,
    flipY: false,
  },
  {
    id: 'rotor',
    name: 'Aero-X Hovercraft',
    subtitle: 'Dual-ducted counter-spinning rotor hovercraft',
    tierLabel: 'MYTHIC',
    unlockLevel: 20,
    price: 5800,
    badgeGradient: 'from-amber-200 to-stone-700',
    accentHex: '#d49a4a',
    deckHeight: 0.29,
    scale: 0.88,
    flipY: true,
  },
];

export const JETPACK_CONFIGS: JetpackConfig[] = [
  {
    id: 'industrial',
    name: 'Tactical Pack',
    subtitle: 'Orange & gunmetal twin-canister industrial pack',
    tierLabel: 'STARTER',
    unlockLevel: 1,
    price: 0,
    badgeGradient: 'from-orange-400 to-stone-700',
    accentHex: '#ff6a00',
    scale: 1.0,
  },
  {
    id: 'retro',
    name: 'Retro-Sci-Fi Pack',
    subtitle: 'Hazard torpedo thrusters, red tanks & cyan gauges',
    tierLabel: 'PRO',
    unlockLevel: 6,
    price: 1400,
    badgeGradient: 'from-red-500 to-cyan-600',
    accentHex: '#00e5ff',
    scale: 0.98,
  },
  {
    id: 'winged',
    name: 'Winged Rocket',
    subtitle: 'Silver deployable swept wings with tip missile pods',
    tierLabel: 'EPIC',
    unlockLevel: 12,
    price: 3000,
    badgeGradient: 'from-slate-200 to-red-600',
    accentHex: '#e11d48',
    scale: 1.05,
  },
  {
    id: 'mech',
    name: 'Mech Plasma Pack',
    subtitle: 'Titanium armored carapace with quad plasma boosters',
    tierLabel: 'MYTHIC',
    unlockLevel: 19,
    price: 5200,
    badgeGradient: 'from-sky-300 to-slate-700',
    accentHex: '#44eeff',
    scale: 0.95,
  },
];

export function getSkateboardConfig(id: SkateboardId): SkateboardConfig {
  return SKATEBOARD_CONFIGS.find((b) => b.id === id) ?? SKATEBOARD_CONFIGS[0];
}

export function getJetpackConfig(id: JetpackId): JetpackConfig {
  return JETPACK_CONFIGS.find((j) => j.id === id) ?? JETPACK_CONFIGS[0];
}

export function getUpgradeCost(level: number): number {
  return 120 + level * 160;
}

export function getUpgradeUnlockLevel(currentUpgradeLevel: number): number {
  const tiers = [1, 5, 10, 15];
  return tiers[Math.min(tiers.length - 1, Math.max(0, Math.floor(currentUpgradeLevel)))];
}

export function getPowerUpDuration(kind: PowerUpType, level: number): number {
  const base = kind === 'jetpack' ? 6.0 : kind === 'multiplier' ? 11.0 : 9.5;
  return base + level * 2.2;
}

const DEFAULT_LEADERBOARD: LeaderboardEntry[] = [
  { id: 'rival-1', name: 'ApexPhonk', heroId: 'sheru', worldId: 'metro', score: 54200, distance: 2890, isPlayer: false },
  { id: 'rival-2', name: 'MessiaGOAT10', heroId: 'messia', worldId: 'metro', score: 41850, distance: 2240, isPlayer: false },
  { id: 'rival-3', name: 'SheruKing_BD', heroId: 'sheru', worldId: 'jungle', score: 33600, distance: 1810, isPlayer: false },
  { id: 'rival-4', name: 'TungMaster', heroId: 'tung', worldId: 'coral', score: 26400, distance: 1420, isPlayer: false },
  { id: 'rival-5', name: 'NeonViper', heroId: 'sm', worldId: 'metro', score: 19750, distance: 1080, isPlayer: false },
  { id: 'rival-6', name: 'MotuPower', heroId: 'motu', worldId: 'jungle', score: 14900, distance: 810, isPlayer: false },
  { id: 'rival-7', name: 'TikiDash', heroId: 'kiwi', worldId: 'metro', score: 10800, distance: 590, isPlayer: false },
  { id: 'rival-8', name: 'CoralQueen', heroId: 'berry', worldId: 'coral', score: 7450, distance: 415, isPlayer: false },
  { id: 'rival-9', name: 'HamzaFan8', heroId: 'hamza', worldId: 'coral', score: 4850, distance: 280, isPlayer: false },
  { id: 'rival-10', name: 'CaptainCoco', heroId: 'coco', worldId: 'jungle', score: 2700, distance: 165, isPlayer: false },
  { id: 'rival-11', name: 'SahurRunner', heroId: 'tung', worldId: 'jungle', score: 1450, distance: 95, isPlayer: false },
  { id: 'rival-12', name: 'NightSprint', heroId: 'motu', worldId: 'coral', score: 780, distance: 52, isPlayer: false },
];

function isValidHeroId(h: unknown): h is HeroId {
  return (
    h === 'mango' ||
    h === 'sheru' ||
    h === 'messia' ||
    h === 'hamza' ||
    h === 'sm' ||
    h === 'motu' ||
    h === 'tung' ||
    h === 'berry' ||
    h === 'coco' ||
    h === 'kiwi'
  );
}

function isValidWorldId(w: unknown): w is WorldId {
  return w === 'jungle' || w === 'coral' || w === 'metro';
}

function isValidSkateboardId(id: unknown): id is SkateboardId {
  return (
    id === 'circuit' ||
    id === 'cruiser' ||
    id === 'plasma' ||
    id === 'energy' ||
    id === 'rotor'
  );
}

function isValidJetpackId(id: unknown): id is JetpackId {
  return (
    id === 'industrial' ||
    id === 'retro' ||
    id === 'winged' ||
    id === 'mech'
  );
}

export function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'You';
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 16);
  return trimmed.length > 0 ? trimmed : 'You';
}

function buildNormalizedLeaderboard(
  rawBoard: LeaderboardEntry[] | undefined,
  playerFallback: {
    name: string;
    heroId: HeroId;
    worldId: WorldId;
    score: number;
    distance: number;
  },
): LeaderboardEntry[] {
  let bestPlayerEntry: LeaderboardEntry | null = null;
  if (Array.isArray(rawBoard)) {
    for (const entry of rawBoard) {
      if (!entry || !entry.isPlayer) continue;
      const score = Math.max(0, Math.floor(Number(entry.score) || 0));
      const distance = Math.max(0, Math.floor(Number(entry.distance) || 0));
      if (!bestPlayerEntry || score > bestPlayerEntry.score) {
        bestPlayerEntry = {
          id: 'you-best',
          name: sanitizePlayerName(playerFallback.name || entry.name),
          heroId: isValidHeroId(entry.heroId) ? entry.heroId : playerFallback.heroId,
          worldId: isValidWorldId(entry.worldId) ? entry.worldId : playerFallback.worldId,
          score,
          distance,
          isPlayer: true,
        };
      }
    }
  }

  const fallbackScore = Math.max(0, Math.floor(Number(playerFallback.score) || 0));
  const fallbackDist = Math.max(0, Math.floor(Number(playerFallback.distance) || 0));
  const playerScore = Math.max(bestPlayerEntry?.score ?? 0, fallbackScore);
  const playerDistance = Math.max(bestPlayerEntry?.distance ?? 0, fallbackDist);

  const playerEntry: LeaderboardEntry = {
    id: 'you-best',
    name: sanitizePlayerName(playerFallback.name),
    heroId:
      bestPlayerEntry && bestPlayerEntry.score > fallbackScore
        ? bestPlayerEntry.heroId
        : playerFallback.heroId,
    worldId:
      bestPlayerEntry && bestPlayerEntry.score > fallbackScore
        ? bestPlayerEntry.worldId
        : playerFallback.worldId,
    score: playerScore,
    distance: playerDistance,
    isPlayer: true,
  };

  return [...DEFAULT_LEADERBOARD, playerEntry].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.isPlayer ? -1 : 1;
  });
}

export function createDefaultSave(): SaveData {
  return {
    playerName: 'You',
    heroProgressionV2: true,
    muted: false,
    musicEnabled: true,
    touchControlsEnabled: false,
    graphicsQuality: 'high',
    selectedWorld: 'jungle',
    unlockedWorlds: ['jungle'],
    selectedHero: 'mango',
    unlockedHeroes: ['mango'],
    selectedSkateboard: 'circuit',
    unlockedSkateboards: ['circuit'],
    selectedJetpack: 'industrial',
    unlockedJetpacks: ['industrial'],
    highScore: 0,
    totalCoins: 150,
    lifetimeCoins: 0,
    hoverboards: 0,
    magnetCharges: 0,
    shoeCharges: 0,
    bestDistance: 0,
    claimedLevel: 1,
    customMusicUnlocked: false,
    customLobbyTrackId: null,
    notificationsEnabled: true,
    upgrades: {
      magnet: 0,
      sneakers: 0,
      jetpack: 0,
      multiplier: 0,
    },
    leaderboard: buildNormalizedLeaderboard(undefined, {
      name: 'You',
      heroId: 'mango',
      worldId: 'jungle',
      score: 0,
      distance: 0,
    }),
  };
}

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;

    const unlockedWorldSet = new Set<WorldId>(['jungle']);
    if (Array.isArray(parsed.unlockedWorlds)) {
      for (const w of parsed.unlockedWorlds) {
        if (isValidWorldId(w)) {
          unlockedWorldSet.add(w);
        }
      }
    }

    const parsedWorld: WorldId = isValidWorldId(parsed.selectedWorld)
      ? parsed.selectedWorld
      : 'jungle';
    const validWorld: WorldId = unlockedWorldSet.has(parsedWorld)
      ? parsedWorld
      : 'jungle';

    const unlockedHeroSet = new Set<HeroId>(['mango']);
    const isV2 = parsed.heroProgressionV2 === true;
    if (Array.isArray(parsed.unlockedHeroes)) {
      for (const h of parsed.unlockedHeroes) {
        if (!isValidHeroId(h)) continue;
        if (isV2 || h === 'berry' || h === 'coco' || h === 'kiwi') {
          unlockedHeroSet.add(h);
        }
      }
    }

    const validHero: HeroId = isValidHeroId(parsed.selectedHero)
      ? parsed.selectedHero
      : 'mango';
    const finalHero: HeroId = unlockedHeroSet.has(validHero) ? validHero : 'mango';

    const unlockedSkateboardSet = new Set<SkateboardId>(['circuit']);
    if (Array.isArray(parsed.unlockedSkateboards)) {
      for (const b of parsed.unlockedSkateboards) {
        if (isValidSkateboardId(b)) unlockedSkateboardSet.add(b);
      }
    }
    const validBoard: SkateboardId = isValidSkateboardId(parsed.selectedSkateboard)
      ? parsed.selectedSkateboard
      : 'circuit';
    const finalBoard: SkateboardId = unlockedSkateboardSet.has(validBoard)
      ? validBoard
      : 'circuit';

    const unlockedJetpackSet = new Set<JetpackId>(['industrial']);
    if (Array.isArray(parsed.unlockedJetpacks)) {
      for (const j of parsed.unlockedJetpacks) {
        if (isValidJetpackId(j)) unlockedJetpackSet.add(j);
      }
    }
    const validJet: JetpackId = isValidJetpackId(parsed.selectedJetpack)
      ? parsed.selectedJetpack
      : 'industrial';
    const finalJet: JetpackId = unlockedJetpackSet.has(validJet)
      ? validJet
      : 'industrial';

    const upg = parsed.upgrades;
    const clampLvl = (v: unknown) => Math.min(4, Math.max(0, Number(v) || 0));

    const playerName = sanitizePlayerName(parsed.playerName);
    const highScore = Math.max(0, Math.floor(Number(parsed.highScore) || 0));
    const bestDistance = Math.max(0, Math.floor(Number(parsed.bestDistance) || 0));

    const leaderboard = buildNormalizedLeaderboard(parsed.leaderboard, {
      name: playerName,
      heroId: finalHero,
      worldId: validWorld,
      score: highScore,
      distance: bestDistance,
    });

    const lifetimeCoins = Math.max(0, Number(parsed.lifetimeCoins) || 0);
    const derivedLevel = getLevelInfo(lifetimeCoins).level;
    const claimedLevel =
      typeof parsed.claimedLevel === 'number' && parsed.claimedLevel >= 1
        ? Math.floor(parsed.claimedLevel)
        : derivedLevel;

    return {
      playerName,
      heroProgressionV2: true,
      muted: Boolean(parsed.muted),
      musicEnabled: parsed.musicEnabled !== undefined ? Boolean(parsed.musicEnabled) : true,
      touchControlsEnabled: Boolean(parsed.touchControlsEnabled),
      graphicsQuality: parsed.graphicsQuality === 'fast' ? 'fast' : 'high',
      selectedWorld: validWorld,
      unlockedWorlds: Array.from(unlockedWorldSet),
      selectedHero: finalHero,
      unlockedHeroes: Array.from(unlockedHeroSet),
      selectedSkateboard: finalBoard,
      unlockedSkateboards: Array.from(unlockedSkateboardSet),
      selectedJetpack: finalJet,
      unlockedJetpacks: Array.from(unlockedJetpackSet),
      highScore,
      totalCoins: Math.max(0, Number(parsed.totalCoins) || 0),
      lifetimeCoins,
      hoverboards: Math.max(0, Number(parsed.hoverboards) || 0),
      magnetCharges: Math.max(0, Number(parsed.magnetCharges) || 0),
      shoeCharges: Math.max(0, Number(parsed.shoeCharges) || 0),
      bestDistance,
      claimedLevel,
      customMusicUnlocked: Boolean(parsed.customMusicUnlocked),
      customLobbyTrackId:
        typeof parsed.customLobbyTrackId === 'string' && parsed.customLobbyTrackId.length > 0
          ? parsed.customLobbyTrackId
          : null,
      notificationsEnabled:
        parsed.notificationsEnabled !== undefined ? Boolean(parsed.notificationsEnabled) : true,
      upgrades: {
        magnet: clampLvl(upg?.magnet),
        sneakers: clampLvl(upg?.sneakers),
        jetpack: clampLvl(upg?.jetpack),
        multiplier: clampLvl(upg?.multiplier),
      },
      leaderboard,
    };
  } catch {
    return createDefaultSave();
  }
}

export function saveProgress(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordLeaderboardRun(
  existing: LeaderboardEntry[],
  run: {
    playerName?: string;
    heroId: HeroId;
    worldId: WorldId;
    score: number;
    distance: number;
  },
): LeaderboardEntry[] {
  const runScore = Math.max(0, Math.floor(run.score));
  const runDistance = Math.max(0, Math.floor(run.distance));
  return buildNormalizedLeaderboard(existing, {
    name: sanitizePlayerName(run.playerName),
    heroId: run.heroId,
    worldId: run.worldId,
    score: runScore,
    distance: runDistance,
  });
}

export function updateLeaderboardPlayerName(
  existing: LeaderboardEntry[],
  playerName: string,
  fallback: { heroId: HeroId; worldId: WorldId; score: number; distance: number },
): LeaderboardEntry[] {
  return buildNormalizedLeaderboard(existing, {
    name: sanitizePlayerName(playerName),
    heroId: fallback.heroId,
    worldId: fallback.worldId,
    score: fallback.score,
    distance: fallback.distance,
  });
}
