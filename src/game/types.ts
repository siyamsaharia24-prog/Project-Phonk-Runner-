export type GamePhase = 'title' | 'playing' | 'paused' | 'gameOver';

export type WorldId = 'jungle' | 'coral' | 'metro';

export type HeroId =
  | 'sheru'
  | 'messia'
  | 'hamza'
  | 'sm'
  | 'motu'
  | 'tung'
  | 'kiwi'
  | 'coco'
  | 'berry'
  | 'mango';

export type PowerUpType = 'magnet' | 'sneakers' | 'jetpack' | 'multiplier';

export type SkateboardId = 'circuit' | 'cruiser' | 'plasma' | 'energy' | 'rotor';

export type JetpackId = 'industrial' | 'retro' | 'winged' | 'mech';

export type GraphicsQuality = 'high' | 'fast';

export type ObstacleKind =
  | 'lowBarrier'   // Jump over
  | 'highGate'     // Slide under
  | 'pillar'       // Tall carved block with grass/stone roof
  | 'train'        // Studio train car (climbable roof)
  | 'container'    // Studio cargo container (climbable roof)
  | 'ramp'         // Sloped ramp up onto pillar/train/container roof
  | 'barrel'       // Rolling barrel moving toward player
  | 'boulder';     // Rolling boulder / cracked rock block

export interface HeroConfig {
  id: HeroId;
  name: string;
  tagline: string;
  powerRank: number;
  tierLabel: string;
  unlockLevel: number;
  price: number;
  scoreBonus: number;
  coinBonusPct: number;
  bodyHex: number;
  bellyHex: number;
  irisHex: number;
  sneakerHex: number;
  rimHex: number;
  badgeGradient: string;
  avatarImage?: string;
}

export interface SkateboardConfig {
  id: SkateboardId;
  name: string;
  subtitle: string;
  tierLabel: string;
  unlockLevel: number;
  price: number;
  badgeGradient: string;
  accentHex: string;
  deckHeight: number;
  scale: number;
  flipY: boolean;
}

export interface JetpackConfig {
  id: JetpackId;
  name: string;
  subtitle: string;
  tierLabel: string;
  unlockLevel: number;
  price: number;
  badgeGradient: string;
  accentHex: string;
  scale: number;
}

export interface WorldThemeConfig {
  id: WorldId;
  name: string;
  subtitle: string;
  badgeColor: string;
  skyTop: number;
  skyHorizon: number;
  skyBandA: number;
  skyBandB: number;
  skyCloud: number;
  skyCloudRim: number;
  skySunLow: number;
  skySunHigh: number;
  skyHalo: number;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  groundColor: number;
  sideColor: number;
  accentColor: number;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  heroId: HeroId;
  worldId: WorldId;
  score: number;
  distance: number;
  isPlayer: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  worldId: WorldId;
  heroId: HeroId;
  laneCount: number;
  score: number;
  highScore: number;
  coins: number;
  distance: number;
  multiplier: number;
  hoverboards: number;
  hoverboardTimer: number;
  magnetCharges: number;
  shoeCharges: number;
  playerLevel: number;
  lifetimeCoins: number;
  powerUps: {
    magnet: number;
    sneakers: number;
    jetpack: number;
    multiplier: number;
  };
  chaserClose: boolean;
  isRaining: boolean;
  bannerText: string | null;
  canContinue: boolean;
}

export interface UpgradeLevels {
  magnet: number;     // 0..4
  sneakers: number;   // 0..4
  jetpack: number;    // 0..4
  multiplier: number; // 0..4
}

export interface SaveData {
  playerName: string;
  heroProgressionV2?: boolean;
  muted: boolean;
  musicEnabled: boolean;
  touchControlsEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  selectedWorld: WorldId;
  unlockedWorlds: WorldId[];
  selectedHero: HeroId;
  unlockedHeroes: HeroId[];
  selectedSkateboard: SkateboardId;
  unlockedSkateboards: SkateboardId[];
  selectedJetpack: JetpackId;
  unlockedJetpacks: JetpackId[];
  highScore: number;
  totalCoins: number;
  lifetimeCoins: number;
  hoverboards: number; // Skateboard charges owned (purchased from Store)
  magnetCharges: number;
  shoeCharges: number;
  bestDistance: number;
  claimedLevel: number;
  customMusicUnlocked?: boolean;
  customLobbyTrackId?: string | null;
  notificationsEnabled?: boolean;
  upgrades: UpgradeLevels;
  leaderboard: LeaderboardEntry[];
}


