import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { StudioAssetLibrary } from './assets3d';
import type { SoundManager } from './audio';
import { ChaserCharacter, MangoCharacter } from './character';
import { createGameMaterials, type GameMaterials } from './materials';
import { getHeroConfig, getLevelInfo, getPowerUpDuration } from './storage';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import type {
  GamePhase,
  GraphicsQuality,
  HeroId,
  HudSnapshot,
  JetpackId,
  PowerUpType,
  SkateboardId,
  UpgradeLevels,
  WorldId,
} from './types';
import {
  buildTrackChunk,
  CHUNK_LEN,
  createWorldGeoPool,
  disposeChunk,
  getLaneX,
  getRoadCenterX,
  getRoadYaw,
  WORLD_THEMES,
  type LaneCount,
  type TrackChunk,
  type WorldGeoPool,
} from './worlds';

const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _pColor = new THREE.Color();

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  colorHex: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameOver: (summary: {
    score: number;
    coins: number;
    distance: number;
    hoverboardsUsed: number;
    remainingMagnets: number;
    remainingShoes: number;
  }) => void;
  onTitleSwipeHero?: (dir: -1 | 1) => void;
}

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly sound: SoundManager;
  private readonly callbacks: EngineCallbacks;

  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly textures: ProceduralTextures;
  private readonly materials: GameMaterials;
  private readonly assetLib: StudioAssetLibrary;
  private readonly geoPool: WorldGeoPool;
  private readonly mango: MangoCharacter;
  private readonly chaser: ChaserCharacter;
  private readonly titlePedestal: THREE.Group;
  private readonly contactShadowMesh: THREE.Mesh;
  private readonly skyDome: THREE.Mesh;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly trackRoot = new THREE.Group();

  private chunks: TrackChunk[] = [];
  private nextChunkIndex = 0;

  // Pooled particles
  private readonly maxParticles = 120;
  private readonly particles: ParticleSlot[] = [];
  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particleMat: THREE.MeshBasicMaterial;

  // Dynamic 45s Tropical Storm Weather (Rain + Lightning + Thunder within every 5 mins)
  private readonly maxRainDrops = 260;
  private readonly rainGeo: THREE.BoxGeometry;
  private readonly rainMat: THREE.MeshBasicMaterial;
  private readonly rainMesh: THREE.InstancedMesh;
  private readonly rainDrops: { x: number; y: number; z: number; speed: number }[] = [];
  private readonly lightningGeo: THREE.BufferGeometry;
  private readonly lightningMat: THREE.LineBasicMaterial;
  private readonly lightningLine: THREE.Line;
  // Neon Speed Trail Tunnel (music- & speed-reactive)
  private readonly maxSpeedTrails = 48;
  private readonly speedTrailGeo: THREE.BoxGeometry;
  private readonly speedTrailMat: THREE.MeshBasicMaterial;
  private readonly speedTrailMesh: THREE.InstancedMesh;
  private readonly speedTrails: { x: number; y: number; z: number; len: number; speed: number }[] = [];
  private beatPulse = 0;
  private musicSkyMix = 0;
  private musicBassSmooth = 0;
  private musicMidSmooth = 0;
  private musicHighSmooth = 0;

  private readonly baseSkyTop = new THREE.Color();
  private readonly baseSkyHorizon = new THREE.Color();
  private readonly baseFogColor = new THREE.Color();
  private readonly baseSunColor = new THREE.Color();
  private readonly stormSkyTop = new THREE.Color(0x0b0520);
  private readonly stormSkyHorizon = new THREE.Color(0x2c144a);
  private readonly stormFogColor = new THREE.Color(0x1b0b33);
  private readonly flashColor = new THREE.Color(0xd8f3ff);
  private readonly tmpColorA = new THREE.Color();
  private baseFogDensity = 0.008;
  private baseSunIntensity = 2.0;
  private rainScheduleTimer = 45;
  private rainRemaining = 0;
  private rainBlend = 0;
  private lightningCooldown = 5;
  private lightningFlash = 0;
  private rainSplashAccum = 0;

  // Loop state
  private frameId = 0;
  private disposed = false;
  private introPlaying = false;
  private lastTimeMs = 0;
  private elapsed = 0;
  private hudSyncTimer = 0;
  private lastShadowSnapX = Number.NaN;
  private lastShadowSnapZ = Number.NaN;
  private shadowTexelWorld = 44 / 1024;
  private isMobile = false;
  private autoLowDpr = false;
  private slowFrameMsAccum = 0;
  private slowFrameCount = 0;
  private titleShadowSet = false;
  private particleColorsDirty = false;

  // Game state
  private phase: GamePhase = 'title';
  private worldId: WorldId = 'jungle';
  private heroId: HeroId = 'mango';
  private graphicsQuality: GraphicsQuality = 'high';
  private upgrades: UpgradeLevels = {
    magnet: 0,
    sneakers: 0,
    jetpack: 0,
    multiplier: 0,
  };
  private pausedRunActive = false;

  // Runner kinematics
  private activeLaneCount: LaneCount = 3;
  private targetLane = 1; // 0..activeLaneCount-1
  private prevLane = 1;
  private px = 0;
  private py = 0;
  private pz = 0;
  private vy = 0;
  private forwardSpeed = 13.6;
  private grounded = true;
  private jumpsUsed = 0;
  private doubleJumping = false;
  private slideTimer = 0;
  private hurtTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  // Cinematic Run Start, Finish & Return-to-Lobby Animations
  private readonly RUN_START_DUR = 1.35;
  private readonly RUN_FINISH_DUR = 1.45;
  private readonly LOBBY_RETURN_DUR = 0.95;
  private runStartTimer = 0;
  private runStartLaunched = false;
  private runFinishTimer = 0;
  private lobbyReturnTimer = 0;
  private lobbyReturnSparked = false;
  private finishOriginZ = 0;
  private finishOriginY = 0;
  private finishOriginX = 0;
  private pendingGameOver: {
    score: number;
    coins: number;
    distance: number;
    hoverboardsUsed: number;
    remainingMagnets: number;
    remainingShoes: number;
  } | null = null;

  // Chaser
  private chaserCloseTimer = 0;
  private chaserDist = 3.2;
  private chaserLocalX = 0;

  // Score & power-ups
  private score = 0;
  private highScore = 0;
  private coins = 0;
  private distance = 0;
  private coinCombo = 0;
  private coinComboTimer = 0;
  private skateCoinDist = 0;
  private heroCoinFrac = 0;

  private hoverboards = 0;
  private hoverboardsUsed = 0;
  private magnetCharges = 0;
  private magnetChargesUsed = 0;
  private shoeCharges = 0;
  private shoeChargesUsed = 0;
  private lifetimeCoins = 0;
  private hoverboardTimer = 0;
  private magnetTimer = 0;
  private sneakersTimer = 0;
  private jetpackTimer = 0;
  private jetpackLiftEndZ = 0;
  private multiplierTimer = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;

  // Swipe / pointer tracking
  private swipeActive = false;
  private swipeStartX = 0;
  private swipeStartY = 0;
  private swipeTriggered = false;
  private lastTapTime = 0;

  constructor(
    container: HTMLElement,
    sound: SoundManager,
    callbacks: EngineCallbacks,
    initialWorld: WorldId,
    initialHero: HeroId,
    initialHighScore: number,
    initialHoverboards: number,
    initialMagnetCharges: number,
    initialShoeCharges: number,
    initialLifetimeCoins: number,
    initialUpgrades: UpgradeLevels,
    initialQuality: GraphicsQuality,
    initialSkateboard: SkateboardId = 'circuit',
    initialJetpack: JetpackId = 'industrial',
  ) {
    this.container = container;
    this.sound = sound;
    this.callbacks = callbacks;
    this.worldId = initialWorld;
    this.heroId = initialHero;
    this.highScore = initialHighScore;
    this.hoverboards = initialHoverboards;
    this.magnetCharges = initialMagnetCharges;
    this.shoeCharges = initialShoeCharges;
    this.lifetimeCoins = initialLifetimeCoins;
    this.upgrades = { ...initialUpgrades };
    this.graphicsQuality = initialQuality;

    // 1. Software WebGL detection
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.isMobile =
      typeof navigator !== 'undefined' &&
      (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
        navigator.maxTouchPoints > 1);

    // 2. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobile && this.graphicsQuality === 'high',
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.applyQualitySettings();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 3. Scene & RoomEnvironment
    this.scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.2, 240);

    // 4. Cinematic Neon Lighting
    this.hemiLight = new THREE.HemisphereLight(0x9b5cff, 0x140826, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xf5d0fe, 2.0);
    this.sunLight.position.set(14, 26, 12);
    this.sunLight.castShadow = true;
    const shadowSize = this.isMobile ? 512 : 1024;
    const d = this.isMobile ? 18 : 22;
    this.shadowTexelWorld = (d * 2) / shadowSize;
    this.sunLight.shadow.mapSize.width = shadowSize;
    this.sunLight.shadow.mapSize.height = shadowSize;
    this.sunLight.shadow.radius = this.isMobile ? 1.5 : 2.2;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 70;
    this.sunLight.shadow.bias = 0.0007;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight(0x22d3ee, 0.95);
    this.fillLight.position.set(-14, 14, -14);
    this.fillLight.castShadow = false;
    this.fillLight.target = this.sunLight.target;
    this.scene.add(this.fillLight);

    // 5. Textures, Materials, Studio Assets, GeoPool, Characters
    this.textures = createProceduralTextures(this.renderer);
    this.materials = createGameMaterials(this.textures);
    this.assetLib = new StudioAssetLibrary();
    this.geoPool = createWorldGeoPool();

    const skyGeo = new THREE.SphereGeometry(215, 22, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTopColor: { value: new THREE.Color(0x240b54) },
        uHorizonColor: { value: new THREE.Color(0x8b5cf6) },
        uBandA: { value: new THREE.Color(0x7c3aed) },
        uBandB: { value: new THREE.Color(0x38bdf8) },
        uCloudTint: { value: new THREE.Color(0x321469) },
        uCloudRim: { value: new THREE.Color(0xa78bfa) },
        uSunLow: { value: new THREE.Color(0x7c3aed) },
        uSunHigh: { value: new THREE.Color(0xe0d4ff) },
        uHalo: { value: new THREE.Color(0x8b5cf6) },
        uSunDir: { value: new THREE.Vector3(0.0, 0.14, -0.99).normalize() },
        uTime: { value: 0 },
        uStorm: { value: 0 },
        uBeat: { value: 0 },
        uMusicMix: { value: 0 },
        uMusicBass: { value: 0 },
        uMusicMid: { value: 0 },
        uMusicHigh: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uBandA;
        uniform vec3 uBandB;
        uniform vec3 uCloudTint;
        uniform vec3 uCloudRim;
        uniform vec3 uSunLow;
        uniform vec3 uSunHigh;
        uniform vec3 uHalo;
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform float uStorm;
        uniform float uBeat;
        uniform float uMusicMix;
        uniform float uMusicBass;
        uniform float uMusicMid;
        uniform float uMusicHigh;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float cloudFbm(vec2 p) {
          float v = 0.65 * noise2(p);
          v += 0.35 * noise2(p * 2.05 + vec2(1.7, 9.2));
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y * 1.15 + 0.08, 0.0, 1.0);
          vec3 sky = mix(uHorizonColor, uTopColor, pow(h, 0.65));

          // Pulsing map-themed horizon band
          float band = exp(-abs(dir.y - 0.02) * 12.0);
          vec3 bandCol = mix(uBandA, uBandB, 0.25 + 0.25 * sin(uTime * 0.6));
          sky += bandCol * band * (0.28 + uBeat * 0.28) * (1.0 - uStorm * 0.45);

          // Twinkling cyber starfield above horizon
          if (dir.y > 0.06) {
            vec2 starCell = floor((dir.xz / (dir.y + 0.35)) * 75.0);
            float starRand = hash21(starCell);
            if (starRand > 0.986) {
              float twinkle = 0.55 + 0.45 * sin(uTime * (2.5 + starRand * 4.0) + starRand * 30.0);
              float starFade = smoothstep(0.06, 0.34, dir.y) * (1.0 - uStorm * 0.78);
              vec3 starTint = mix(uCloudRim, vec3(1.0, 0.96, 1.0), fract(starRand * 17.3));
              sky += starTint * twinkle * starFade * 0.9;
            }
          }

          // Map-themed clouds rim-lit by neon horizon
          if (dir.y > 0.02) {
            vec2 skyUv = dir.xz / (dir.y + 0.22);
            vec2 drift = vec2(uTime * 0.018, uTime * 0.008);
            float n = cloudFbm(skyUv * 1.35 + drift);
            float cloudMask = smoothstep(0.54 - uStorm * 0.14, 0.78 - uStorm * 0.08, n);
            float horizonFade = smoothstep(0.02, 0.26, dir.y);
            vec3 cloudTint = mix(uCloudTint, vec3(0.11, 0.06, 0.22), uStorm * 0.72);
            vec3 cloudRim = uCloudRim * (0.34 + uBeat * 0.35) * (1.0 - smoothstep(0.08, 0.45, dir.y));
            sky = mix(sky, cloudTint + cloudRim, cloudMask * horizonFade * (0.72 + uStorm * 0.18));
          }

          // Synthwave-Phonk horizon sun disc with horizontal scanline slices
          float sunDot = max(dot(dir, uSunDir), 0.0);
          float sunVis = 1.0 - uStorm * 0.68;
          float disc = smoothstep(0.978, 0.9805, sunDot);
          if (disc > 0.001 && dir.y > -0.02) {
            float relY = clamp((dir.y - (uSunDir.y - 0.18)) / 0.36, 0.0, 1.0);
            float stripeFreq = mix(28.0, 16.0, relY);
            float stripeMask = smoothstep(0.24, 0.36, fract(dir.y * stripeFreq) + relY * 0.62);
            vec3 sunGrad = mix(uSunLow, uSunHigh, relY);
            sky = mix(sky, sunGrad * (1.05 + uBeat * 0.32), disc * stripeMask * sunVis);
          }
          // Atmospheric halo glow
          sky += uHalo * pow(sunDot, 10.0) * (0.4 + uBeat * 0.22) * sunVis;
          sky += uBandB * pow(sunDot, 28.0) * 0.22 * sunVis;

          // Smooth music-reactive sky visualizer (fades in when music plays, fades off when ended)
          if (uMusicMix > 0.002) {
            float mVis = uMusicMix * (1.0 - uStorm * 0.35);
            vec3 neonCyan = vec3(0.14, 0.90, 1.0);
            vec3 neonMag = vec3(1.0, 0.22, 0.84);
            vec3 neonGold = vec3(1.0, 0.78, 0.26);

            // Compute azimuth once for aurora + equalizer (saves expensive trig per pixel)
            float az = atan(dir.x, -dir.z);

            // 1. Flowing Aurora Ribbons across the upper sky
            if (dir.y > 0.03) {
              float waveA = sin(az * 3.0 + uTime * 0.95) * 0.09 + sin(az * 6.0 - uTime * 1.4) * 0.04;
              float waveB = cos(az * 2.5 - uTime * 0.75) * 0.10 + sin(az * 5.0 + uTime * 1.15) * 0.035;
              float curtainA = exp(-abs(dir.y - (0.30 + waveA)) * 10.5);
              float curtainB = exp(-abs(dir.y - (0.44 + waveB)) * 9.0);
              float shimmer = 0.72 + 0.28 * sin(az * 14.0 + uTime * 3.6 + dir.y * 8.0);
              vec3 aurColA = mix(uBandB, neonCyan, 0.45) * (0.55 + uMusicMid * 1.15);
              vec3 aurColB = mix(uBandA, neonMag, 0.52) * (0.50 + uMusicBass * 1.25);
              sky += (aurColA * curtainA + aurColB * curtainB) * shimmer * 0.58 * mVis;
            }

            // 2. Horizon Arc Equalizer Spectrum Bars over the forward sky
            float forwardMask = smoothstep(-0.15, 0.25, -dir.z);
            if (forwardMask > 0.005 && dir.y > -0.01 && dir.y < 0.48) {
              float barCoord = az * 16.0;
              float barId = floor(barCoord);
              float barLocal = abs(fract(barCoord) - 0.5);
              float barShape = 1.0 - smoothstep(0.24, 0.40, barLocal);
              float barSeed = hash21(vec2(barId, 3.7));
              float edgeDist = clamp(abs(az) / 1.35, 0.0, 1.0);
              float bandEnergy = mix(uMusicBass, mix(uMusicMid, uMusicHigh, smoothstep(0.35, 0.95, edgeDist)), smoothstep(0.0, 0.55, edgeDist));
              float waveBounce = 0.52 + 0.48 * sin(uTime * (5.2 + barSeed * 4.8) + barId * 1.45);
              float barHeight = (0.04 + bandEnergy * (0.14 + barSeed * 0.16) * waveBounce) * (1.0 - edgeDist * 0.35);
              float barMask = barShape * smoothstep(0.0, 0.018, dir.y) * (1.0 - smoothstep(barHeight - 0.018, barHeight + 0.015, dir.y));
              float tipGlow = barShape * exp(-abs(dir.y - barHeight) * 55.0) * (0.4 + bandEnergy * 0.8);
              float sideFade = 1.0 - smoothstep(0.95, 1.45, abs(az));
              vec3 eqGrad = mix(neonCyan, neonMag, clamp(dir.y / 0.26, 0.0, 1.0));
              eqGrad = mix(eqGrad, neonGold, uMusicHigh * smoothstep(0.14, 0.28, dir.y) * 0.45);
              sky += eqGrad * (barMask * 0.48 + tipGlow * 0.38) * sideFade * forwardMask * mVis;
            }

            // 3. Expanding Beat Shockwave Rings radiating from the horizon sun (fast angle approx)
            float sunAngle = sqrt(max(0.0, 2.0 - 2.0 * sunDot));
            float ringPhaseA = fract(uTime * 0.55);
            float ringPhaseB = fract(uTime * 0.55 + 0.5);
            float ringR_A = 0.14 + ringPhaseA * 0.58;
            float ringR_B = 0.14 + ringPhaseB * 0.58;
            float ringA = exp(-abs(sunAngle - ringR_A) * 52.0) * (1.0 - ringPhaseA);
            float ringB = exp(-abs(sunAngle - ringR_B) * 52.0) * (1.0 - ringPhaseB);
            float aboveHor = smoothstep(-0.02, 0.08, dir.y);
            sky += mix(neonMag, neonCyan, 0.45) * (ringA + ringB * 0.7) * (0.28 + uMusicBass * 0.75) * aboveHor * mVis;

            // 4. Subtle upper-sky sparkle pulse synced to highs
            sky += uCloudRim * pow(max(0.0, dir.y), 1.4) * uMusicHigh * 0.18 * mVis;
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    // Draw sky after opaque geometry so hardware Early-Z skips occluded sky pixels
    this.skyDome.renderOrder = 5;
    this.scene.add(this.skyDome);

    this.mango = new MangoCharacter(
      this.materials,
      this.assetLib,
      this.heroId,
      initialSkateboard,
      initialJetpack,
      this.isSoftwareGl,
    );
    this.scene.add(this.mango.root);

    this.chaser = new ChaserCharacter();
    this.scene.add(this.chaser.root);

    // Carved stone pedestal for homepage Hero Showcase
    this.titlePedestal = new THREE.Group();
    const pedBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.35, 0.36, 10),
      this.materials.templePillar,
    );
    pedBase.position.y = -0.18;
    pedBase.receiveShadow = true;
    const pedRim = new THREE.Mesh(
      new RoundedBoxGeometry(2.0, 0.16, 2.0, 2, 0.06),
      this.materials.grassTop,
    );
    pedRim.position.y = -0.02;
    pedRim.receiveShadow = true;
    this.titlePedestal.add(pedBase, pedRim);
    this.scene.add(this.titlePedestal);

    const shadowGeo = new THREE.PlaneGeometry(1.3, 1.3);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.56,
    });
    this.contactShadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    this.scene.add(this.contactShadowMesh);

    // 6. Pooled Particles
    this.particleGeo = new THREE.OctahedronGeometry(0.14, 0);
    this.particleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(
      this.particleGeo,
      this.particleMat,
      this.maxParticles,
    );
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(this.maxParticles * 3),
      3,
    );
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0,
        colorHex: 0xffffff,
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleMesh.setColorAt(i, _pColor.setHex(0xffffff));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.particleMesh);
    this.scene.add(this.trackRoot);

    // 7. Rain Streaks, Sky Lightning Bolt & Neon Speed Trails
    this.rainGeo = new THREE.BoxGeometry(0.018, 1.45, 0.018);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xd8b4fe,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(this.rainGeo, this.rainMat, this.maxRainDrops);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    for (let i = 0; i < this.maxRainDrops; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 28,
        y: Math.random() * 18,
        z: 6 - Math.random() * 34,
        speed: 25 + Math.random() * 10,
      });
    }
    this.scene.add(this.rainMesh);

    this.lightningGeo = new THREE.BufferGeometry();
    const boltVerts = new Float32Array(9 * 3);
    this.lightningGeo.setAttribute('position', new THREE.BufferAttribute(boltVerts, 3));
    this.lightningMat = new THREE.LineBasicMaterial({
      color: 0xf0abfc,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.lightningLine = new THREE.Line(this.lightningGeo, this.lightningMat);
    this.lightningLine.frustumCulled = false;
    this.lightningLine.visible = false;
    this.scene.add(this.lightningLine);

    this.speedTrailGeo = new THREE.BoxGeometry(0.045, 0.045, 1.0);
    this.speedTrailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.speedTrailMesh = new THREE.InstancedMesh(
      this.speedTrailGeo,
      this.speedTrailMat,
      this.maxSpeedTrails,
    );
    this.speedTrailMesh.frustumCulled = false;
    this.speedTrailMesh.visible = false;
    const trailPalette = [0xe879f9, 0x22d3ee, 0xa855f7, 0xf472b6];
    for (let i = 0; i < this.maxSpeedTrails; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.speedTrails.push({
        x: side * (4.4 + Math.random() * 9.0),
        y: 0.6 + Math.random() * 7.8,
        z: 4 - Math.random() * 58,
        len: 2.2 + Math.random() * 4.5,
        speed: 1.0 + Math.random() * 0.9,
      });
      this.speedTrailMesh.setColorAt(
        i,
        _pColor.setHex(trailPalette[i % trailPalette.length]),
      );
    }
    if (this.speedTrailMesh.instanceColor) {
      this.speedTrailMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.speedTrailMesh);

    this.setupWorld(this.worldId, 'title');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTimeMs = performance.now();
    this.startLoop();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('blur', this.onWindowBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('blur', this.onWindowBlur);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
  }

  private readonly onResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyQualitySettings();
  };

  private readonly onWindowBlur = (): void => {
    this.swipeActive = false;
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
    if (this.phase !== 'playing' || e.repeat) return;

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.switchLane(-1);
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.switchLane(1);
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
      this.triggerJump();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      this.triggerSlide();
    } else if (
      e.code === 'ShiftLeft' ||
      e.code === 'ShiftRight' ||
      e.code === 'KeyB' ||
      e.code === 'KeyH'
    ) {
      this.activateHoverboard();
    } else if (e.code === 'KeyM') {
      this.activateMagnetGear();
    } else if (e.code === 'KeyJ') {
      this.activateShoeGear();
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (this.phase === 'title') {
      this.swipeActive = true;
      this.swipeTriggered = false;
      this.swipeStartX = e.clientX;
      this.swipeStartY = e.clientY;
      return;
    }
    if (this.phase !== 'playing') return;
    const now = performance.now();
    if (now - this.lastTapTime < 280) {
      this.activateHoverboard();
      this.lastTapTime = 0;
    } else {
      this.lastTapTime = now;
    }
    this.swipeActive = true;
    this.swipeTriggered = false;
    this.swipeStartX = e.clientX;
    this.swipeStartY = e.clientY;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.swipeActive || this.swipeTriggered) return;
    const dx = e.clientX - this.swipeStartX;
    const dy = e.clientY - this.swipeStartY;

    if (this.phase === 'title') {
      if (Math.abs(dx) >= 34 && Math.abs(dx) > Math.abs(dy)) {
        this.swipeTriggered = true;
        this.callbacks.onTitleSwipeHero?.(dx < 0 ? 1 : -1);
      }
      return;
    }

    if (this.phase !== 'playing') return;
    const threshold = 24;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    this.swipeTriggered = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.switchLane(dx > 0 ? 1 : -1);
    } else {
      if (dy < 0) this.triggerJump();
      else this.triggerSlide();
    }
  };

  private readonly onPointerUp = (): void => {
    this.swipeActive = false;
  };

  // Public Action Triggers
  public switchLane(dir: -1 | 1): void {
    const next = THREE.MathUtils.clamp(
      this.targetLane + dir,
      0,
      this.activeLaneCount - 1,
    );
    if (next !== this.targetLane) {
      this.prevLane = this.targetLane;
      this.targetLane = next;
      this.sound.playDash();
    }
  }

  public triggerJump(): void {
    if (this.jetpackTimer > 0) return;
    const jumpImpulse = this.sneakersTimer > 0 ? 18.6 : 14.2;
    if (this.grounded) {
      this.vy = jumpImpulse;
      this.grounded = false;
      this.slideTimer = 0;
      this.jumpsUsed = 1;
      this.doubleJumping = false;
      this.mango.triggerSquash(1.3);
      this.sound.playJump();
      this.spawnParticles(this.worldX(this.px, this.pz), this.py + 0.1, this.pz, 7, 0xe879f9, 3.2, 0.78, 1.5);
    } else if (this.jumpsUsed < 2) {
      this.vy = jumpImpulse * 0.88;
      this.jumpsUsed = 2;
      this.doubleJumping = true;
      this.slideTimer = 0;
      this.mango.triggerSquash(1.26);
      this.sound.playDoubleJump();
      this.spawnParticles(this.worldX(this.px, this.pz), this.py + 0.3, this.pz, 10, 0x22d3ee, 4.0, 0.88, 1.5);
    }
  }

  public triggerSlide(): void {
    if (this.jetpackTimer > 0) return;
    if (!this.grounded) {
      this.vy = -27.0;
      this.slideTimer = 0.55;
      this.sound.playDash();
    } else if (this.slideTimer <= 0.1) {
      this.slideTimer = 0.65;
      this.mango.triggerSquash(0.72);
      this.sound.playDash();
      this.spawnParticles(this.worldX(this.px, this.pz), this.py + 0.12, this.pz, 6, 0xc084fc, 2.8, 0.72, 0.8);
    }
  }

  public activateHoverboard(): void {
    if (this.phase !== 'playing') return;
    if (this.jetpackTimer > 0 || this.hoverboardTimer > 0 || this.hoverboards <= 0) return;
    this.hoverboards -= 1;
    this.hoverboardsUsed += 1;
    this.hoverboardTimer = 12.0;
    this.skateCoinDist = 0;
    this.sound.playPowerUp();
    this.spawnParticles(this.worldX(this.px, this.pz), this.py + 0.4, this.pz, 14, 0x45f5ff, 5.2, 0.95, 2.2);
    this.emitHud();
  }

  public activateMagnetGear(): void {
    if (this.phase !== 'playing') return;
    if (this.magnetTimer > 0 || this.magnetCharges <= 0) return;
    this.magnetCharges -= 1;
    this.magnetChargesUsed += 1;
    this.activatePowerUp('magnet');
    this.sound.playPowerUp();
    this.spawnParticles(this.worldX(this.px, this.pz), this.py + 0.6, this.pz, 14, 0xff3b7f, 5.0, 0.95, 2.4);
    this.emitHud();
  }

  public activateShoeGear(): void {
    if (this.phase !== 'playing') return;
    if (this.sneakersTimer > 0 || this.shoeCharges <= 0) return;
    this.shoeCharges -= 1;
    this.shoeChargesUsed += 1;
    this.activatePowerUp('sneakers');
    this.sound.playPowerUp();
    this.spawnParticles(this.worldX(this.px, this.pz), this.py + 0.25, this.pz, 14, 0x2ec7ff, 5.0, 0.95, 2.4);
    this.emitHud();
  }

  private applyQualitySettings(): void {
    const fast = this.isSoftwareGl || this.graphicsQuality === 'fast';
    const dprCap = this.isSoftwareGl
      ? 1
      : this.autoLowDpr
        ? 1
        : fast
          ? this.isMobile
            ? 1
            : 1.25
          : this.isMobile
            ? 1.25
            : 1.5;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
    this.renderer.shadowMap.enabled = !fast;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  public setGraphicsQuality(q: GraphicsQuality): void {
    this.graphicsQuality = q;
    this.autoLowDpr = false;
    this.slowFrameMsAccum = 0;
    this.slowFrameCount = 0;
    this.onResize();
  }

  public setIntroPlaying(playing: boolean): void {
    const wasPlaying = this.introPlaying;
    this.introPlaying = playing;
    if (playing) {
      this.sound.stopLobbyMusic(true);
    } else {
      this.lastTimeMs = performance.now();
      if (wasPlaying && this.phase === 'title') {
        this.sound.startLobbyMusic();
      }
    }
  }

  public setHero(heroId: HeroId): void {
    this.heroId = heroId;
    this.mango.setHero(heroId);
    this.mango.triggerSquash(1.22);
    this.emitHud();
  }

  public setSkateboard(id: SkateboardId): void {
    this.mango.setSkateboard(id);
  }

  public setJetpack(id: JetpackId): void {
    this.mango.setJetpack(id);
  }

  public syncUpgrades(upgrades: UpgradeLevels): void {
    this.upgrades = { ...upgrades };
  }

  public setWorld(worldId: WorldId): void {
    this.worldId = worldId;
    if (this.phase === 'title') {
      this.pausedRunActive = false;
      this.setupWorld(worldId, 'title');
    }
  }

  public startRun(worldId?: WorldId, heroId?: HeroId): void {
    if (worldId) this.worldId = worldId;
    if (heroId) this.setHero(heroId);
    this.pausedRunActive = false;
    this.sound.unlock();
    this.sound.stopLobbyMusic();
    this.sound.stopMusic(true);
    this.sound.startMusic();
    this.setupWorld(this.worldId, 'playing');
  }

  public pauseToHome(): void {
    if (this.phase === 'playing' || this.phase === 'paused') {
      this.pausedRunActive = true;
      this.phase = 'title';
      this.runStartTimer = 0;
      this.runFinishTimer = 0;
      this.pendingGameOver = null;
      this.sound.pauseMusic();
      this.sound.startLobbyMusic();
      this.sound.setRainSound(false);
      this.rainMesh.visible = false;
      this.lightningLine.visible = false;
      this.speedTrailMesh.visible = false;
      this.trackRoot.visible = false;
      this.chaser.root.visible = false;
      this.titlePedestal.visible = true;
      this.mango.root.position.set(0, 0, 0);
      this.mango.root.rotation.set(0, 0.16, 0);
      this.startLobbyReturnAnim();
      this.emitHud();
    }
  }

  public returnToLobby(worldId?: WorldId): void {
    this.sound.stopMusic(true);
    this.sound.startLobbyMusic();
    this.sound.setRainSound(false);
    this.setupWorld(worldId ?? this.worldId, 'title');
    this.startLobbyReturnAnim();
  }

  private startLobbyReturnAnim(): void {
    this.lobbyReturnTimer = this.LOBBY_RETURN_DUR;
    this.lobbyReturnSparked = false;
    // Start camera at wide elevated side showcase angle for smooth glide into lobby view
    this.camera.position.set(-4.35, 3.05, 4.4);
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(0, 0.45, -0.35);
    this.mango.root.position.set(0, 0.42, 0);
    this.mango.root.rotation.set(0, Math.PI * 1.16, 0);
  }

  public continueRun(): boolean {
    if (!this.pausedRunActive) return false;
    this.pausedRunActive = false;
    this.phase = 'playing';
    this.lobbyReturnTimer = 0;
    this.titlePedestal.visible = false;
    this.trackRoot.visible = true;
    this.mango.root.position.set(this.worldX(this.px, this.pz), this.py, this.pz);
    this.mango.root.rotation.set(0, Math.PI + getRoadYaw(this.pz), 0);
    this.chaser.root.visible = this.chaserDist < 7.8;
    this.sound.unlock();
    this.sound.stopLobbyMusic();
    this.sound.startMusic();
    if (this.rainRemaining > 0) this.sound.setRainSound(true);
    this.showBanner('Welcome Back — Keep Running!');
    this.emitHud();
    return true;
  }

  public setPhase(phase: GamePhase): void {
    if (phase === 'title') {
      this.returnToLobby(this.worldId);
      return;
    }
    this.phase = phase;
    if (phase === 'playing') {
      this.lobbyReturnTimer = 0;
      this.titlePedestal.visible = false;
      this.trackRoot.visible = true;
      this.sound.stopLobbyMusic();
      this.sound.startMusic();
      if (this.rainRemaining > 0) this.sound.setRainSound(true);
    } else if (phase === 'paused') {
      this.sound.stopLobbyMusic();
      this.sound.pauseMusic();
      this.sound.setRainSound(false);
    } else {
      this.sound.stopLobbyMusic();
      this.sound.stopMusic(true);
      this.sound.setRainSound(false);
    }
    this.emitHud();
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public syncSaveValues(
    highScore: number,
    hoverboards: number,
    magnetCharges = this.magnetCharges,
    shoeCharges = this.shoeCharges,
    lifetimeCoins = this.lifetimeCoins,
  ): void {
    this.highScore = highScore;
    this.hoverboards = hoverboards;
    this.magnetCharges = magnetCharges;
    this.shoeCharges = shoeCharges;
    this.lifetimeCoins = lifetimeCoins;
    this.emitHud();
  }

  private setupWorld(worldId: WorldId, targetPhase: GamePhase): void {
    this.worldId = worldId;
    this.phase = targetPhase;
    this.pausedRunActive = false;
    this.titlePedestal.visible = targetPhase === 'title';
    this.trackRoot.visible = true;

    const theme = WORLD_THEMES[worldId];
    this.baseSkyTop.setHex(theme.skyTop);
    this.baseSkyHorizon.setHex(theme.skyHorizon);
    this.baseFogColor.setHex(theme.fogColor);
    this.baseFogDensity = theme.fogDensity;
    this.baseSunColor.setHex(theme.sunColor);
    this.baseSunIntensity = theme.sunIntensity;

    this.scene.background = new THREE.Color(theme.skyHorizon);
    this.scene.fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity);
    this.sunLight.color.setHex(theme.sunColor);
    this.sunLight.intensity = theme.sunIntensity;
    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGround);
    const skyShader = this.skyDome.material as THREE.ShaderMaterial;
    skyShader.uniforms.uTopColor.value.setHex(theme.skyTop);
    skyShader.uniforms.uHorizonColor.value.setHex(theme.skyHorizon);
    skyShader.uniforms.uBandA.value.setHex(theme.skyBandA);
    skyShader.uniforms.uBandB.value.setHex(theme.skyBandB);
    skyShader.uniforms.uCloudTint.value.setHex(theme.skyCloud);
    skyShader.uniforms.uCloudRim.value.setHex(theme.skyCloudRim);
    skyShader.uniforms.uSunLow.value.setHex(theme.skySunLow);
    skyShader.uniforms.uSunHigh.value.setHex(theme.skySunHigh);
    skyShader.uniforms.uHalo.value.setHex(theme.skyHalo);
    skyShader.uniforms.uStorm.value = 0;

    // Reset weather (first 45s storm arrives between 25s and 60s, then repeats within every 5 mins)
    this.rainScheduleTimer = 25 + Math.random() * 35;
    this.rainRemaining = 0;
    this.rainBlend = 0;
    this.lightningCooldown = 4;
    this.lightningFlash = 0;
    this.rainSplashAccum = 0;
    this.rainMesh.visible = false;
    this.lightningLine.visible = false;
    this.speedTrailMesh.visible = false;
    this.sound.setRainSound(false);

    // Clear old chunks
    this.clearChunks();

    // Reset runner state
    this.activeLaneCount = 3;
    this.targetLane = 1;
    this.prevLane = 1;
    this.px = 0;
    this.py = 0;
    this.pz = 0;
    this.vy = 0;
    this.forwardSpeed = targetPhase === 'playing' ? 0 : 13.6;
    this.grounded = true;
    this.jumpsUsed = 0;
    this.doubleJumping = false;
    this.slideTimer = 0;
    this.hurtTimer = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.runStartTimer = targetPhase === 'playing' ? this.RUN_START_DUR : 0;
    this.runStartLaunched = false;
    this.runFinishTimer = 0;
    this.lobbyReturnTimer = 0;
    this.pendingGameOver = null;

    this.chaserCloseTimer = targetPhase === 'playing' ? 4.5 : 0;
    this.chaserDist = targetPhase === 'playing' ? 4.6 : 3.2;
    this.chaserLocalX = 0;

    this.score = 0;
    this.coins = 0;
    this.distance = 0;
    this.coinCombo = 0;
    this.coinComboTimer = 0;
    this.skateCoinDist = 0;
    this.heroCoinFrac = 0;
    this.hoverboardsUsed = 0;
    this.magnetChargesUsed = 0;
    this.shoeChargesUsed = 0;
    this.hoverboardTimer = 0;
    this.magnetTimer = 0;
    this.sneakersTimer = 0;
    this.jetpackTimer = 0;
    this.jetpackLiftEndZ = 0;
    this.multiplierTimer = 0;
    this.bannerText = targetPhase === 'playing' ? `${theme.name} — READY!` : null;
    this.bannerTimer = targetPhase === 'playing' ? 2.1 : 0;

    // Stream initial chunks (7 chunks = 182m, deep horizon inside fog)
    this.nextChunkIndex = 0;
    for (let i = 0; i < 7; i++) {
      this.spawnNextChunk();
    }

    // Face hero toward camera during title & opening start animation!
    this.mango.root.position.set(0, 0, 0);
    this.mango.root.rotation.set(0, targetPhase === 'title' ? 0.16 : 0, 0);
    this.chaser.root.visible = targetPhase === 'playing';
    this.chaser.root.rotation.y = Math.PI;
    this.chaser.root.position.set(0, 0, this.chaserDist);

    if (targetPhase === 'title') {
      this.camera.position.set(0, 1.42, 4.25);
      this.camera.lookAt(0, 0.22, -0.4);
    } else {
      // Dramatic front hero framing for the opening launch swoop
      this.camera.position.set(2.4, 1.85, -3.7);
      this.camera.fov = 50;
      this.camera.updateProjectionMatrix();
      this.camera.lookAt(0, 1.0, 0);
    }

    this.emitHud();
  }

  private worldX(localX: number, z: number): number {
    return getRoadCenterX(z) + localX;
  }

  private spawnNextChunk(): void {
    const chunk = buildTrackChunk(
      this.nextChunkIndex,
      this.worldId,
      this.assetLib,
      this.geoPool,
      this.materials,
    );
    this.trackRoot.add(chunk.group);
    this.chunks.push(chunk);
    if (this.jetpackTimer > 0 && chunk.zStart >= this.jetpackLiftEndZ) {
      this.liftCoinsForJetpack(this.jetpackLiftEndZ);
    }
    this.nextChunkIndex++;
  }

  private clearChunks(): void {
    while (this.chunks.length > 0) {
      const c = this.chunks.pop()!;
      this.trackRoot.remove(c.group);
      disposeChunk(c);
    }
  }

  private showBanner(text: string): void {
    this.bannerText = text;
    this.bannerTimer = 1.9;
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 4.5,
    size = 1.0,
    upBias = 2.5,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.maxParticles && spawned < count; i++) {
      const slot = this.particles[i];
      if (!slot.active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (0.35 + Math.random() * 0.65) * speed;
        slot.active = true;
        slot.x = x + (Math.random() - 0.5) * 0.3;
        slot.y = y + Math.random() * 0.25;
        slot.z = z + (Math.random() - 0.5) * 0.3;
        slot.vx = Math.cos(ang) * spd;
        slot.vy = upBias + Math.random() * speed * 0.7;
        slot.vz = Math.sin(ang) * spd;
        slot.maxLife = 0.35 + Math.random() * 0.3;
        slot.life = slot.maxLife;
        slot.size = size * (0.7 + Math.random() * 0.6);
        slot.colorHex = colorHex;
        this.particleMesh.setColorAt(i, _pColor.setHex(colorHex));
        this.particleColorsDirty = true;
        spawned++;
      }
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      if (this.introPlaying || (typeof document !== 'undefined' && document.hidden)) {
        this.lastTimeMs = performance.now();
        if (this.isSoftwareGl) {
          this.frameId = window.setTimeout(tick, 120);
        } else {
          this.frameId = requestAnimationFrame(tick);
        }
        return;
      }

      const now = performance.now();
      const rawMs = now - this.lastTimeMs;
      const rawDt = rawMs / 1000;
      this.lastTimeMs = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.04);

      // Automatically lower DPR to 1.0 once on struggling devices for smoother FPS
      if (
        !this.isSoftwareGl &&
        !this.autoLowDpr &&
        this.phase === 'playing' &&
        rawMs > 0 &&
        rawMs < 150
      ) {
        this.slowFrameMsAccum += rawMs;
        this.slowFrameCount += 1;
        if (this.slowFrameCount >= 75) {
          const avgMs = this.slowFrameMsAccum / this.slowFrameCount;
          this.slowFrameMsAccum = 0;
          this.slowFrameCount = 0;
          if (avgMs > 27 && this.renderer.getPixelRatio() > 1.02) {
            this.autoLowDpr = true;
            this.applyQualitySettings();
          }
        }
      }

      this.step(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private step(dt: number): void {
    if (this.phase === 'paused') return;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    this.elapsed += dt;

    // Music beat & 3-band spectrum analyzer -> synchronized neon phonk pulses + smooth sky visualizer
    const beat = this.sound.getBeatIntensity(this.elapsed);
    const spec = this.sound.getMusicSpectrum(this.elapsed);
    this.beatPulse = beat;

    const targetSkyMix = spec.active ? 1 : 0;
    const mixLambda = spec.active ? 2.1 : 1.25;
    this.musicSkyMix = THREE.MathUtils.damp(this.musicSkyMix, targetSkyMix, mixLambda, dt);
    if (this.musicSkyMix < 0.002 && !spec.active) this.musicSkyMix = 0;

    this.musicBassSmooth = THREE.MathUtils.damp(this.musicBassSmooth, spec.bass, 10, dt);
    this.musicMidSmooth = THREE.MathUtils.damp(this.musicMidSmooth, spec.mid, 8, dt);
    this.musicHighSmooth = THREE.MathUtils.damp(this.musicHighSmooth, spec.high, 9, dt);

    // Water scroll + sky clouds drift + beat glow + music sky visualizer uniforms
    this.textures.water.offset.y = -(this.elapsed * 0.25) % 1;
    const skyShader = this.skyDome.material as THREE.ShaderMaterial;
    skyShader.uniforms.uTime.value = this.elapsed;
    skyShader.uniforms.uBeat.value = beat;
    skyShader.uniforms.uMusicMix.value = this.musicSkyMix;
    skyShader.uniforms.uMusicBass.value = this.musicBassSmooth;
    skyShader.uniforms.uMusicMid.value = this.musicMidSmooth;
    skyShader.uniforms.uMusicHigh.value = this.musicHighSmooth;

    this.materials.laneLine.opacity = 0.62 + beat * 0.34;
    this.materials.trackCurb.emissiveIntensity = 0.68 + beat * 0.95;
    this.materials.signboardTrimMat.emissiveIntensity = 0.95 + beat * 1.1;
    this.materials.metroWindow.emissiveIntensity = 0.9 + beat * 0.85;
    if (this.phase === 'title') {
      this.fillLight.intensity = 0.82 + beat * 0.45 + this.musicSkyMix * this.musicBassSmooth * 0.35;
    }

    // Spin collectibles only within visible nearby range for smooth FPS
    const animMaxZ = this.phase === 'title' ? 8 : this.pz + 8;
    const animMinZ = this.phase === 'title' ? -60 : this.pz - 78;
    for (const chunk of this.chunks) {
      if (chunk.zEnd > animMaxZ || chunk.zStart < animMinZ) continue;
      for (const c of chunk.collectibles) {
        if (c.collected) continue;
        c.mesh.rotation.y = this.elapsed * 3.0 + c.z * 0.3;
        c.mesh.position.y = c.y + Math.sin(this.elapsed * 3.5 + c.z) * 0.1;
      }
    }

    if (this.phase === 'title') {
      this.speedTrailMesh.visible = false;
      if (this.lobbyReturnTimer > 0) {
        this.lobbyReturnTimer = Math.max(0, this.lobbyReturnTimer - dt);
        const t = 1 - this.lobbyReturnTimer / this.LOBBY_RETURN_DUR;
        const easeOut = 1 - Math.pow(1 - t, 3);
        const dropY = Math.max(0, (1 - Math.min(1, t * 1.65)) * 0.42);
        const spinY = Math.PI * 1.2 * (1 - easeOut) + Math.sin(this.elapsed * 0.9) * 0.25 * easeOut;
        this.mango.root.position.set(0, dropY, 0);
        this.mango.root.rotation.set(0, spinY, 0);
        if (!this.lobbyReturnSparked && t >= 0.56) {
          this.lobbyReturnSparked = true;
          this.mango.triggerSquash(0.76);
          this.spawnParticles(0, 0.14, 0, 14, 0xe879f9, 3.6, 0.8, 1.3);
          this.spawnParticles(0, 0.14, 0, 10, 0x22d3ee, 3.2, 0.72, 1.1);
        }
      } else {
        this.mango.root.position.set(0, 0, 0);
        this.mango.root.rotation.set(0, Math.sin(this.elapsed * 0.9) * 0.25, 0);
      }
      this.mango.update(dt, this.elapsed, {
        speedRatio: 0,
        grounded: this.lobbyReturnTimer <= 0.35,
        vy: 0,
        sliding: false,
        doubleJumping: false,
        laneBank: 0,
        hurtTimer: 0,
        hasHoverboard: false,
        hasJetpack: false,
        hasSneakers: false,
        hasMagnet: false,
        isTitleIdle: true,
      });
    } else if (this.phase === 'playing') {
      this.stepRunner(dt);
      this.updateWeather(dt);
      if (!this.isSoftwareGl && this.graphicsQuality === 'high' && this.rainBlend < 0.25 && Math.random() < dt * 5.2) {
        const mz = this.pz - 8 - Math.random() * 24;
        const mx = getRoadCenterX(mz) + (Math.random() - 0.5) * 9;
        const moteCol = Math.random() > 0.45 ? 0xe879f9 : 0x38bdf8;
        this.spawnParticles(mx, 1.0 + Math.random() * 2.8, mz, 1, moteCol, 0.85, 0.52, 0.48);
      }

      // Update neon flanking speed trail tunnel
      const activeTrails =
        this.isSoftwareGl || this.graphicsQuality === 'fast'
          ? 24
          : this.maxSpeedTrails;
      const boostFactor =
        (this.jetpackTimer > 0 ? 1.6 : this.hoverboardTimer > 0 ? 1.3 : 1.0) +
        beat * 0.35;
      const streakSpeed = (this.forwardSpeed * 1.45 + 10) * boostFactor;
      this.speedTrailMesh.count = activeTrails;
      this.speedTrailMesh.visible = true;
      this.speedTrailMat.opacity = Math.min(0.75, 0.22 + beat * 0.26 + Math.max(0, this.forwardSpeed - 13.6) * 0.012);
      for (let i = 0; i < activeTrails; i++) {
        const tr = this.speedTrails[i];
        tr.z += tr.speed * streakSpeed * dt;
        if (tr.z > 8) {
          const side = i % 2 === 0 ? -1 : 1;
          tr.z = -46 - Math.random() * 24;
          tr.x = side * (4.4 + Math.random() * 9.0);
          tr.y = 0.6 + Math.random() * 7.8;
        }
        const wz = this.pz + tr.z;
        const wx = getRoadCenterX(wz) + tr.x;
        _dummy.position.set(wx, tr.y, wz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, 1, tr.len * (0.85 + beat * 0.55) * boostFactor);
        _dummy.updateMatrix();
        this.speedTrailMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.speedTrailMesh.instanceMatrix.needsUpdate = true;
    } else if (this.phase === 'gameOver' && this.runFinishTimer > 0) {
      // Dramatic slow-motion finishing animation (knockback hop, tumble, embers & chaser catch-up)
      this.runFinishTimer = Math.max(0, this.runFinishTimer - dt);
      const p = 1 - this.runFinishTimer / this.RUN_FINISH_DUR;
      const easeOut = 1 - Math.pow(1 - p, 3);
      const hopY = Math.max(0, Math.sin(Math.min(1, p * 1.55) * Math.PI) * 1.15);
      const recoilZ = this.finishOriginZ + easeOut * 2.2;
      const wx = this.worldX(this.finishOriginX, recoilZ);
      this.mango.root.position.set(wx, this.finishOriginY * (1 - easeOut) + hopY, recoilZ);
      this.mango.root.rotation.set(
        Math.min(Math.PI * 0.44, easeOut * Math.PI * 0.56),
        Math.PI + getRoadYaw(recoilZ) + Math.sin(p * Math.PI) * 0.35,
        Math.sin(p * Math.PI * 0.85) * 0.22,
      );
      this.mango.update(dt * 0.35, this.elapsed, {
        speedRatio: 0,
        grounded: hopY <= 0.02,
        vy: 0,
        sliding: false,
        doubleJumping: false,
        laneBank: 0,
        hurtTimer: 1.0,
        hasHoverboard: false,
        hasJetpack: false,
        hasSneakers: false,
        hasMagnet: false,
        isTitleIdle: false,
      });

      // Chaser rushes close and poses in victory beside the fallen runner
      const chaseZ = this.finishOriginZ + THREE.MathUtils.lerp(4.2, 1.35, easeOut);
      this.chaser.root.visible = true;
      this.chaser.root.position.set(
        this.worldX(this.finishOriginX - 0.85, chaseZ),
        0,
        chaseZ,
      );
      this.chaser.root.rotation.y = Math.PI + getRoadYaw(chaseZ) + 0.35 * easeOut;
      this.chaser.update(this.elapsed * 0.65);

      // Slow-mo trailing crash embers
      this.speedTrailMesh.visible = false;
      if (Math.random() < dt * 16) {
        const col = Math.random() > 0.5 ? 0xf43f97 : Math.random() > 0.5 ? 0x22d3ee : 0xffaa00;
        this.spawnParticles(wx, 0.55 + hopY, recoilZ, 1, col, 2.6, 0.72, 2.0);
      }

      if (this.runFinishTimer <= 0 && this.pendingGameOver) {
        const summary = this.pendingGameOver;
        this.pendingGameOver = null;
        this.callbacks.onGameOver(summary);
      }
    }

    this.updateContactShadow();
    this.updateParticles(dt);
    this.updateCamera(dt);

    // Keep skyDome centered and snap sunLight shadow frustum to texels (only update matrix when moved)
    const lightX = this.phase === 'title' ? 0 : this.worldX(this.px, this.pz);
    const lightZ = this.phase === 'title' ? 0 : this.pz;
    this.skyDome.position.set(lightX, 0, lightZ);
    const texelWorld = this.shadowTexelWorld;
    const snapX = Math.round(lightX / texelWorld) * texelWorld;
    const snapZ = Math.round((lightZ - 12) / texelWorld) * texelWorld;
    if (snapX !== this.lastShadowSnapX || snapZ !== this.lastShadowSnapZ) {
      this.lastShadowSnapX = snapX;
      this.lastShadowSnapZ = snapZ;
      this.sunLight.position.set(snapX + 14, 28, snapZ + 18);
      this.fillLight.position.set(snapX - 14, 14, snapZ - 14);
      this.sunLight.target.position.set(snapX, 0, snapZ);
      this.sunLight.target.updateMatrixWorld();
    }

    if (this.phase === 'playing') {
      this.hudSyncTimer += dt;
      if (this.hudSyncTimer >= 0.1) {
        this.hudSyncTimer = 0;
        this.emitHud();
      }
    }
  }

  private spawnSkateTrailCoin(localX: number, y: number, z: number): void {
    const targetChunk =
      this.chunks.find((ch) => z <= ch.zStart && z >= ch.zEnd) ??
      this.chunks[this.chunks.length - 1];
    if (!targetChunk) return;
    const coinMesh = this.assetLib.cloneAsset('coin');
    coinMesh.position.set(this.worldX(localX, z), y, z);
    coinMesh.scale.setScalar(0.92);
    targetChunk.group.add(coinMesh);
    targetChunk.collectibles.push({
      kind: 'coin',
      mesh: coinMesh,
      x: localX,
      y,
      z,
      collected: false,
    });
  }

  private stepRunner(dt: number): void {
    // Timers
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.coinComboTimer > 0) {
      this.coinComboTimer -= dt;
      if (this.coinComboTimer <= 0) this.coinCombo = 0;
    }
    if (this.slideTimer > 0) this.slideTimer = Math.max(0, this.slideTimer - dt);
    if (this.hurtTimer > 0) this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    if (this.hoverboardTimer > 0)
      this.hoverboardTimer = Math.max(0, this.hoverboardTimer - dt);
    if (this.magnetTimer > 0)
      this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.sneakersTimer > 0)
      this.sneakersTimer = Math.max(0, this.sneakersTimer - dt);
    if (this.jetpackTimer > 0)
      this.jetpackTimer = Math.max(0, this.jetpackTimer - dt);
    if (this.multiplierTimer > 0)
      this.multiplierTimer = Math.max(0, this.multiplierTimer - dt);
    if (this.chaserCloseTimer > 0)
      this.chaserCloseTimer = Math.max(0, this.chaserCloseTimer - dt);

    // Run Starting Animation: brief hero ready-turn (0..0.48), then explosive launch ramp (0.48..1.0)
    let isPreLaunch = false;
    let startTurnProgress = 1;
    let launchSpeedFactor = 1;
    if (this.runStartTimer > 0) {
      this.runStartTimer = Math.max(0, this.runStartTimer - dt);
      const t = 1 - this.runStartTimer / this.RUN_START_DUR;
      if (t < 0.48) {
        isPreLaunch = true;
        launchSpeedFactor = 0;
        startTurnProgress = THREE.MathUtils.clamp((t - 0.2) / 0.28, 0, 1);
        if (Math.random() < dt * 22) {
          const sparkCol = Math.random() > 0.5 ? 0xe879f9 : 0x22d3ee;
          this.spawnParticles(
            this.worldX(this.px, this.pz) + (Math.random() - 0.5) * 1.1,
            0.15 + Math.random() * 0.4,
            this.pz + (Math.random() - 0.5) * 0.8,
            1,
            sparkCol,
            1.8,
            0.55,
            0.8,
          );
        }
      } else {
        if (!this.runStartLaunched) {
          this.runStartLaunched = true;
          this.mango.triggerSquash(1.38);
          this.shakeIntensity = 0.28;
          this.sound.playDash();
          this.showBanner('GO! RUN!');
          const lx = this.worldX(this.px, this.pz);
          this.spawnParticles(lx, 0.45, this.pz, 18, 0xe879f9, 5.8, 1.0, 2.2);
          this.spawnParticles(lx, 0.45, this.pz, 16, 0x22d3ee, 5.4, 0.95, 2.0);
        }
        const lp = THREE.MathUtils.clamp((t - 0.48) / 0.52, 0, 1);
        const smoothLaunch = lp * lp * (3 - 2 * lp);
        launchSpeedFactor = 0.08 + 0.92 * smoothLaunch;
      }
    }

    // Smooth, gradual speed progression (damped so launch & jetpack transitions feel fluid)
    const baseSpeed = this.getBaseSpeed();
    const targetSpeed =
      (this.jetpackTimer > 0 ? Math.max(baseSpeed * 1.22, 22.0) : baseSpeed) *
      launchSpeedFactor;
    if (isPreLaunch) {
      this.forwardSpeed = 0;
    } else {
      const accelLambda = targetSpeed > this.forwardSpeed ? 2.4 : 3.2;
      this.forwardSpeed = THREE.MathUtils.damp(this.forwardSpeed, targetSpeed, accelLambda, dt);
    }

    // Advance forward (-Z)
    const dz = this.forwardSpeed * dt;
    this.pz -= dz;
    this.distance += dz;

    const mult = this.getMultiplier();
    this.score += dz * 2.5 * mult;
    if (this.score > this.highScore) {
      this.highScore = Math.floor(this.score);
    }

    // Stream new chunks ahead (180m = 7+ active chunks) and remove passed chunks behind
    while (this.pz - 180 < -this.nextChunkIndex * CHUNK_LEN) {
      this.spawnNextChunk();
    }
    while (this.chunks.length > 0 && this.chunks[0].zEnd > this.pz + 22) {
      const old = this.chunks.shift()!;
      this.trackRoot.remove(old.group);
      disposeChunk(old);
    }

    // Silent smooth 3 <-> 5 transition gate detection & lane remapping
    for (let i = 0; i < this.chunks.length; i++) {
      const chunk = this.chunks[i];
      if (this.pz <= chunk.zStart && this.pz >= chunk.zEnd) {
        if (chunk.laneCount !== this.activeLaneCount) {
          const prevCount = this.activeLaneCount;
          const newCount = chunk.laneCount;
          this.activeLaneCount = newCount;
          if (prevCount === 3 && newCount === 5) {
            this.targetLane = this.targetLane + 1;
            this.prevLane = this.prevLane + 1;
            this.sound.playCheckpoint();
          } else if (prevCount === 5 && newCount === 3) {
            this.targetLane = THREE.MathUtils.clamp(this.targetLane - 1, 0, 2);
            this.prevLane = THREE.MathUtils.clamp(this.prevLane - 1, 0, 2);
            this.sound.playCheckpoint();
          }
        }
        // Pre-gate smooth inward nudge just before entering a 5 -> 3 narrowing gate
        const nextChunk = this.chunks[i + 1];
        if (
          this.activeLaneCount === 5 &&
          nextChunk &&
          nextChunk.laneCount === 3 &&
          this.pz - nextChunk.zStart < 3.6
        ) {
          if (this.targetLane === 0) this.targetLane = 1;
          else if (this.targetLane === 4) this.targetLane = 3;
        }
        break;
      }
    }

    // Update rolling obstacles inside active chunks (clamped safely inside chunk)
    for (const chunk of this.chunks) {
      for (const obs of chunk.obstacles) {
        if (obs.rollingSpeed && obs.zStart < chunk.zStart - 3.2) {
          const shift = obs.rollingSpeed * dt;
          obs.zStart += shift;
          obs.zEnd += shift;
          obs.mesh.position.z += shift;
          obs.mesh.position.x =
            getRoadCenterX(obs.mesh.position.z) + getLaneX(obs.lane, chunk.laneCount);
          obs.mesh.rotation.y = getRoadYaw(obs.mesh.position.z);
          if (obs.rollMesh) {
            obs.rollMesh.rotation.x += shift * 1.35;
          }
        }
      }
    }

    // Lane lateral glide (track-local X)
    const desiredX = getLaneX(this.targetLane, this.activeLaneCount);
    const prevX = this.px;
    this.px = THREE.MathUtils.damp(this.px, desiredX, 18, dt);
    const laneBank = THREE.MathUtils.clamp((this.px - prevX) / (dt * 12), -1, 1);

    // Skateboard Special Coin Power: spawn golden coin trail ahead while riding
    if (this.hoverboardTimer > 0) {
      this.skateCoinDist += dz;
      if (this.skateCoinDist >= 7.0) {
        this.skateCoinDist -= 7.0;
        const trailZ = this.pz - 7.5;
        const trailY = Math.max(0.75, this.py + 0.65);
        this.spawnSkateTrailCoin(desiredX, trailY, trailZ);
      }
    }

    // Vertical physics (Jetpack flight vs normal gravity)
    let floorY = 0;
    if (this.jetpackTimer > 0) {
      this.py = THREE.MathUtils.damp(this.py, 5.8, 7, dt);
      this.vy = 0;
      this.grounded = false;
      if (Math.random() < 0.7) {
        this.spawnParticles(this.worldX(this.px, this.pz), this.py + 0.2, this.pz + 0.4, 1, 0xffae33, 2.2, 0.7, -1.5);
      }
    } else {
      floorY = this.computeFloorHeightUnderPlayer();
      const wasGrounded = this.grounded;
      this.vy -= 36.0 * dt;
      this.py += this.vy * dt;

      if (this.py <= floorY) {
        const impact = Math.abs(this.vy);
        this.py = floorY;
        this.vy = 0;
        this.grounded = true;
        this.jumpsUsed = 0;
        this.doubleJumping = false;
        if (!wasGrounded && impact > 5) {
          this.mango.triggerSquash(0.74);
          this.sound.playLand();
          this.spawnParticles(this.worldX(this.px, this.pz), this.py + 0.08, this.pz, 5, 0xfff0c2, 2.5, 0.65, 0.9);
        }
      } else {
        this.grounded = false;
      }
    }

    // Running dust / Hoverboard sparks
    if (this.grounded && Math.random() < dt * 14) {
      const dustZ = this.pz + 0.35;
      this.spawnParticles(
        this.worldX(this.px, dustZ),
        this.py + 0.08,
        dustZ,
        1,
        this.hoverboardTimer > 0 ? 0x45f5ff : 0xf7d699,
        1.5,
        0.5,
        0.7,
      );
    }

    // Obstacle Collisions (skip while invulnerable or flying high with Jetpack)
    if (this.hurtTimer <= 0 && this.jetpackTimer <= 0) {
      this.checkObstacles();
    }

    // Collectibles
    this.checkCollectibles(dt);

    // Chaser pursuit position along curved road
    const targetChaserDist = this.chaserCloseTimer > 0 ? 2.5 : 8.5;
    this.chaserDist = THREE.MathUtils.damp(this.chaserDist, targetChaserDist, 4, dt);
    this.chaserLocalX = THREE.MathUtils.damp(this.chaserLocalX, this.px, 7, dt);
    const chaserZ = this.pz + this.chaserDist;
    this.chaser.root.visible = this.chaserDist < 7.8;
    this.chaser.root.position.set(this.worldX(this.chaserLocalX, chaserZ), 0, chaserZ);
    this.chaser.root.rotation.y = Math.PI + getRoadYaw(chaserZ);
    this.chaser.update(this.elapsed);

    // Sync Mango mesh to curved centerline (smooth 180° turn during run start)
    this.mango.root.position.set(this.worldX(this.px, this.pz), this.py, this.pz);
    const smoothTurn = startTurnProgress * startTurnProgress * (3 - 2 * startTurnProgress);
    const targetRotY = (Math.PI + getRoadYaw(this.pz)) * smoothTurn;
    this.mango.root.rotation.set(0, targetRotY, 0);
    this.mango.update(dt, this.elapsed, {
      speedRatio: isPreLaunch ? 0 : this.forwardSpeed / 14.0,
      grounded: this.grounded,
      vy: this.vy,
      sliding: this.slideTimer > 0,
      doubleJumping: this.doubleJumping,
      laneBank,
      hurtTimer: this.hurtTimer,
      hasHoverboard: this.hoverboardTimer > 0,
      hasJetpack: this.jetpackTimer > 0,
      hasSneakers: this.sneakersTimer > 0,
      hasMagnet: this.magnetTimer > 0,
      isTitleIdle: isPreLaunch,
    });
  }

  private computeFloorHeightUnderPlayer(): number {
    let bestY = 0;
    for (const chunk of this.chunks) {
      if (this.pz > chunk.zStart + 5 || this.pz < chunk.zEnd - 5) continue;
      for (const obs of chunk.obstacles) {
        const obsX = getLaneX(obs.lane, chunk.laneCount);
        if (Math.abs(this.px - obsX) > 1.24) continue;

        if (obs.kind === 'pillar' || obs.kind === 'train' || obs.kind === 'container') {
          if (this.pz > obs.zStart + 0.45 || this.pz < obs.zEnd - 0.35) continue;
          if (this.py >= obs.height - 0.85) {
            bestY = Math.max(bestY, obs.height);
          }
        } else if (obs.kind === 'ramp') {
          if (this.pz > obs.zStart + 0.55 || this.pz < obs.zEnd - 0.45) continue;
          const t = THREE.MathUtils.clamp(
            (obs.zStart - this.pz) / (obs.zStart - obs.zEnd),
            0,
            1,
          );
          const rampY = t > 0.90 ? obs.height : t * obs.height;
          if (this.py >= rampY - 0.95) {
            bestY = Math.max(bestY, rampY);
          }
        }
      }
    }
    return bestY;
  }

  private checkObstacles(): void {
    const playerBottom = this.py;
    const playerTop = this.py + (this.slideTimer > 0 ? 0.8 : 1.52);

    for (const chunk of this.chunks) {
      if (this.pz > chunk.zStart + 5 || this.pz < chunk.zEnd - 5) continue;
      for (const obs of chunk.obstacles) {
        const laneX = getLaneX(obs.lane, chunk.laneCount);
        const dx = Math.abs(this.px - laneX);
        if (dx > 0.98) continue;

        if (obs.kind === 'ramp') {
          if (this.pz > obs.zStart + 0.15 || this.pz < obs.zEnd + 0.25) continue;
          const t = THREE.MathUtils.clamp(
            (obs.zStart - this.pz) / (obs.zStart - obs.zEnd),
            0,
            1,
          );
          const rampY = t * obs.height;
          // Player is cleanly above or stepping up the stairs
          if (playerBottom >= rampY - 0.95) {
            this.py = Math.max(this.py, rampY);
            this.vy = Math.max(0, this.vy);
            this.grounded = true;
            continue;
          }
          // Player switched sideways into the solid side/wall of the stairs
          if (dx > 0.52) {
            this.targetLane = this.prevLane;
            this.triggerStumble();
            return;
          }
          if (this.hoverboardTimer > 0) {
            this.triggerHoverboardSave();
            return;
          }
          this.triggerCrash();
          return;
        }

        const isTallBlock =
          obs.kind === 'pillar' || obs.kind === 'train' || obs.kind === 'container';
        const zFrontPad = isTallBlock ? 0.08 : 0.22;
        const zBackPad = 0.22;
        if (this.pz > obs.zStart + zFrontPad || this.pz < obs.zEnd - zBackPad) continue;

        // Smooth step-up guard when cresting stairs onto a container/bus/pillar roof
        if (isTallBlock && playerBottom >= obs.height - 0.85 && this.pz >= obs.zStart - 0.85) {
          this.py = Math.max(this.py, obs.height);
          this.vy = Math.max(0, this.vy);
          this.grounded = true;
          continue;
        }

        // Y overlap check
        if (playerBottom >= obs.height - 0.18 || playerTop <= obs.bottomY + 0.1) {
          continue;
        }

        // Sideways graze into tall block -> side stumble
        const isSideGraze = isTallBlock && dx > 0.55 && this.pz < obs.zStart - 0.65;
        if (isSideGraze) {
          this.targetLane = this.prevLane;
          this.triggerStumble();
          return;
        }

        // Hard collision! Check Skateboard shield first
        if (this.hoverboardTimer > 0) {
          this.triggerHoverboardSave();
          return;
        }

        this.triggerCrash();
        return;
      }
    }
  }

  private triggerStumble(): void {
    this.hurtTimer = 0.85;
    this.shakeIntensity = 0.35;
    this.sound.playHit();

    if (this.chaserCloseTimer > 0) {
      this.triggerCrash();
      return;
    }
    this.chaserCloseTimer = 6.5;
    this.showBanner('Careful! Ranger Close!');
    this.spawnParticles(this.worldX(this.px, this.pz), this.py + 0.6, this.pz, 10, 0xffaa44, 4.5, 0.85, 2.0);
  }

  private triggerHoverboardSave(): void {
    this.hoverboardTimer = 0;
    this.hurtTimer = 1.6;
    this.hitstopTimer = 0.055;
    this.shakeIntensity = 0.55;
    this.sound.playShieldPop();
    this.showBanner('Skateboard Saved You!');

    for (const chunk of this.chunks) {
      for (const obs of chunk.obstacles) {
        if (obs.zStart <= this.pz + 2 && obs.zEnd >= this.pz - 16) {
          obs.mesh.visible = false;
          obs.zStart = 9999;
          obs.zEnd = 9999;
        }
      }
    }
    const wx = this.worldX(this.px, this.pz);
    this.spawnParticles(wx, this.py + 0.6, this.pz, 22, 0x45f5ff, 6.5, 1.1, 3.2);
    this.spawnParticles(wx, this.py + 0.6, this.pz, 16, 0xff52b8, 6.0, 1.0, 2.8);
    this.emitHud();
  }

  private triggerCrash(): void {
    this.hitstopTimer = 0.08;
    this.shakeIntensity = 0.72;
    this.sound.playHit();
    this.sound.stopMusic();
    this.sound.setRainSound(false);
    this.phase = 'gameOver';
    this.runStartTimer = 0;
    this.runFinishTimer = this.RUN_FINISH_DUR;
    this.finishOriginX = this.px;
    this.finishOriginY = this.py;
    this.finishOriginZ = this.pz;
    this.pendingGameOver = {
      score: Math.floor(this.score),
      coins: this.coins,
      distance: Math.floor(this.distance),
      hoverboardsUsed: this.hoverboardsUsed,
      remainingMagnets: this.magnetCharges,
      remainingShoes: this.shoeCharges,
    };
    const wx = this.worldX(this.px, this.pz);
    this.spawnParticles(wx, this.py + 0.7, this.pz, 22, 0xff4f4f, 6.6, 1.05, 3.0);
    this.spawnParticles(wx, this.py + 0.7, this.pz, 14, 0xf43f97, 5.8, 0.95, 2.6);
    this.emitHud();
  }

  private checkCollectibles(dt: number): void {
    const magnetRange = this.magnetTimer > 0 ? 13.5 : 1.45;
    const chunkPad = this.magnetTimer > 0 ? 15 : 3;
    const playerWX = this.worldX(this.px, this.pz);
    for (const chunk of this.chunks) {
      if (this.pz > chunk.zStart + chunkPad || this.pz < chunk.zEnd - chunkPad) continue;
      for (const c of chunk.collectibles) {
        if (c.collected) continue;
        const dz = this.pz - c.mesh.position.z;
        if (Math.abs(dz) > magnetRange) continue;
        const dx = playerWX - c.mesh.position.x;
        const dy = this.py + 0.65 - c.mesh.position.y;
        const dist = Math.hypot(dx, dy, dz);

        if (c.kind === 'coin' && this.magnetTimer > 0 && dist < magnetRange && dist > 0.1) {
          const pull = Math.min(1, dt * 16);
          c.mesh.position.x += dx * pull;
          c.mesh.position.y += dy * pull;
          c.mesh.position.z += dz * pull;
          c.z = c.mesh.position.z;
          c.y = c.mesh.position.y;
          c.x = c.mesh.position.x - getRoadCenterX(c.z);
        }

        if (dist < 1.25) {
          c.collected = true;
          c.mesh.visible = false;
          if (c.kind === 'coin') {
            const heroBonusPct = getHeroConfig(this.heroId).coinBonusPct;
            let coinGain =
              this.magnetTimer > 0 && this.hoverboardTimer > 0
                ? 3
                : this.magnetTimer > 0 || this.hoverboardTimer > 0
                  ? 2
                  : 1;
            if (heroBonusPct > 0) {
              this.heroCoinFrac += (coinGain * heroBonusPct) / 100;
              const bonusCoins = Math.floor(this.heroCoinFrac);
              if (bonusCoins > 0) {
                this.heroCoinFrac -= bonusCoins;
                coinGain += bonusCoins;
              }
            }
            this.coins += coinGain;
            this.coinCombo += 1;
            this.coinComboTimer = 1.4;
            this.score += 10 * coinGain * this.getMultiplier();
            this.sound.playCoin(this.coinCombo);
            this.spawnParticles(
              c.mesh.position.x,
              c.mesh.position.y,
              c.mesh.position.z,
              coinGain > 1 ? 9 : 6,
              coinGain > 1 ? 0xffe45c : 0xffd93b,
              4.2,
              0.82,
              2.3,
            );
          } else if (c.kind === 'giftbox') {
            this.score += 250 * this.getMultiplier();
            const roll = Math.random();
            if (roll < 0.34) {
              this.magnetCharges += 1;
            } else if (roll < 0.67) {
              this.shoeCharges += 1;
            } else {
              this.coins += 20;
            }
            this.sound.playPowerUp();
            this.spawnParticles(
              c.mesh.position.x,
              c.mesh.position.y + 0.4,
              c.mesh.position.z,
              18,
              0xff52b8,
              6.0,
              1.05,
              3.4,
            );
          } else if (c.kind === 'music') {
            this.score += 150 * this.getMultiplier();
            this.sound.playPowerUp();
            this.sound.playRandomPhonkTrack();
            this.spawnParticles(
              c.mesh.position.x,
              c.mesh.position.y + 0.15,
              c.mesh.position.z,
              16,
              0xe879f9,
              5.6,
              1.05,
              3.1,
            );
            this.spawnParticles(
              c.mesh.position.x,
              c.mesh.position.y + 0.15,
              c.mesh.position.z,
              10,
              0xfacc15,
              4.8,
              0.85,
              2.6,
            );
          } else {
            this.activatePowerUp(c.kind);
            this.score += 150 * this.getMultiplier();
            this.sound.playPowerUp();
            this.spawnParticles(
              c.mesh.position.x,
              c.mesh.position.y,
              c.mesh.position.z,
              14,
              0x5ef7ff,
              5.4,
              1.0,
              3.0,
            );
          }
        }
      }
    }
  }

  private liftCoinsForJetpack(minZ: number): void {
    const skyY = 6.25;
    for (const chunk of this.chunks) {
      if (chunk.zEnd > this.pz || chunk.zStart < minZ) continue;
      for (const c of chunk.collectibles) {
        if (c.collected || c.kind !== 'coin') continue;
        if (c.z <= this.pz - 1.0 && c.z >= minZ && c.y < 5.9) {
          c.y = skyY;
          c.mesh.position.y = skyY;
        }
      }
    }
  }

  private activatePowerUp(kind: PowerUpType): void {
    const dur = getPowerUpDuration(kind, this.upgrades[kind]);
    if (kind === 'magnet') {
      this.magnetTimer = dur;
    } else if (kind === 'sneakers') {
      this.sneakersTimer = dur;
    } else if (kind === 'jetpack') {
      this.jetpackTimer = dur;
      if (this.hoverboardTimer > 0) {
        this.hoverboardTimer = 0;
        this.skateCoinDist = 0;
      }
      const baseSpeed = this.getBaseSpeed();
      const flightSpeed = Math.max(baseSpeed * 1.22, 22.0);
      this.jetpackLiftEndZ = this.pz - flightSpeed * dur;
      this.liftCoinsForJetpack(this.jetpackLiftEndZ);
      this.emitHud();
    } else if (kind === 'multiplier') {
      this.multiplierTimer = dur;
    }
  }

  private getBaseSpeed(): number {
    // Gentle, fair ramp from 13.6 m/s up to 24.5 m/s over ~3.9 km
    return Math.min(13.6 + this.distance * 0.0028, 24.5);
  }

  private getMultiplier(): number {
    const levelBonus = getLevelInfo(this.lifetimeCoins + this.coins).scoreMultBonus;
    const heroBonus = getHeroConfig(this.heroId).scoreBonus;
    const base = 1 + levelBonus + heroBonus + Math.min(3, Math.floor(this.distance / 250));
    return this.multiplierTimer > 0 ? base * 2 : base;
  }

  private updateContactShadow(): void {
    if (this.phase === 'title') {
      if (!this.titleShadowSet) {
        this.titleShadowSet = true;
        this.contactShadowMesh.position.set(0, 0.065, 0);
        this.contactShadowMesh.scale.setScalar(1.0);
        (this.contactShadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.5;
      }
      return;
    }
    this.titleShadowSet = false;
    if (this.phase === 'gameOver') return;
    const floorY = this.computeFloorHeightUnderPlayer();
    const hDiff = Math.max(0, this.py - floorY);
    this.contactShadowMesh.position.set(
      this.worldX(this.px, this.pz),
      floorY + 0.03,
      this.pz,
    );
    this.contactShadowMesh.scale.setScalar(Math.max(0.35, 1.0 - hDiff * 0.12));
    (this.contactShadowMesh.material as THREE.MeshBasicMaterial).opacity =
      Math.max(0.14, 0.56 - hDiff * 0.08);
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const s = this.particles[i];
      if (!s.active) continue;
      dirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.vy -= 14 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const ratio = s.life / s.maxLife;
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(s.life * 6, s.life * 4, 0);
      _dummy.scale.setScalar(s.size * ratio);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.particleColorsDirty && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
      this.particleColorsDirty = false;
    }
  }

  private triggerLightningBolt(): void {
    const boltZ = this.pz - 68;
    const baseWX = this.worldX(0, boltZ) + (Math.random() - 0.5) * 44;
    const pos = this.lightningGeo.attributes.position as THREE.BufferAttribute;
    let curX = baseWX;
    for (let i = 0; i < 9; i++) {
      const y = 38 - i * 4.5;
      curX += i === 0 ? 0 : (Math.random() - 0.5) * 5.2;
      pos.setXYZ(i, curX, y, boltZ + (Math.random() - 0.5) * 2.5);
    }
    pos.needsUpdate = true;
    this.lightningLine.visible = true;
    this.lightningFlash = 0.38;
    this.sound.playThunder();
  }

  private updateWeather(dt: number): void {
    if (this.rainRemaining > 0) {
      this.rainRemaining = Math.max(0, this.rainRemaining - dt);
      if (this.rainRemaining <= 0) {
        this.sound.setRainSound(false);
        this.rainScheduleTimer = 150 + Math.random() * 105; // Next 45s storm within every 5 mins (300s)
      }
    } else {
      this.rainScheduleTimer -= dt;
      if (this.rainScheduleTimer <= 0) {
        this.rainRemaining = 45.0; // Exact 45-second storm!
        this.lightningCooldown = 1.6;
        this.sound.setRainSound(true);
      }
    }

    const targetBlend = this.rainRemaining > 0 ? 1 : 0;
    this.rainBlend = THREE.MathUtils.damp(this.rainBlend, targetBlend, 1.4, dt);

    if (this.rainRemaining > 0) {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.triggerLightningBolt();
        this.lightningCooldown = 5.5 + Math.random() * 7.5;
      }
    }

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt);
    }

    // Update sky, fog & sunlight mood for storm + lightning flashes
    const flashBoost =
      this.lightningFlash > 0
        ? Math.sin((this.lightningFlash / 0.38) * Math.PI * 3) * 0.5 + 0.5
        : 0;
    const flashAmt = this.lightningFlash > 0 ? Math.min(1, flashBoost * (this.lightningFlash / 0.38) * 1.4) : 0;

    this.lightningLine.visible = this.lightningFlash > 0.12;
    this.lightningMat.opacity = Math.min(1, flashAmt * 1.2);

    const skyShader = this.skyDome.material as THREE.ShaderMaterial;
    skyShader.uniforms.uStorm.value = this.rainBlend;
    this.tmpColorA.copy(this.baseSkyTop).lerp(this.stormSkyTop, this.rainBlend * 0.78);
    if (flashAmt > 0) this.tmpColorA.lerp(this.flashColor, flashAmt * 0.65);
    skyShader.uniforms.uTopColor.value.copy(this.tmpColorA);

    this.tmpColorA.copy(this.baseSkyHorizon).lerp(this.stormSkyHorizon, this.rainBlend * 0.78);
    if (flashAmt > 0) this.tmpColorA.lerp(this.flashColor, flashAmt * 0.75);
    skyShader.uniforms.uHorizonColor.value.copy(this.tmpColorA);
    (this.scene.background as THREE.Color).copy(this.tmpColorA);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.baseFogColor).lerp(this.stormFogColor, this.rainBlend * 0.75);
      if (flashAmt > 0) this.scene.fog.color.lerp(this.flashColor, flashAmt * 0.65);
      this.scene.fog.density = this.baseFogDensity * (1 + 0.36 * this.rainBlend);
    }

    this.sunLight.intensity =
      this.baseSunIntensity * (1 - 0.38 * this.rainBlend) + flashAmt * 2.4;
    this.fillLight.intensity =
      (0.78 + this.beatPulse * 0.55 + this.musicSkyMix * this.musicBassSmooth * 0.4) *
        (1 - 0.22 * this.rainBlend) +
      flashAmt * 1.1;
    this.sunLight.color.copy(this.baseSunColor);
    if (flashAmt > 0) this.sunLight.color.lerp(this.flashColor, flashAmt * 0.85);

    // Update 3D falling rain streaks around Mango (adaptive count on fast quality)
    if (this.rainBlend > 0.04) {
      const fast = this.isSoftwareGl || this.graphicsQuality === 'fast' || this.isMobile;
      const activeDrops = fast ? 110 : 190;
      this.rainMesh.count = activeDrops;
      this.rainMesh.visible = true;
      this.rainMat.opacity = 0.56 * this.rainBlend;
      const centerWX = this.worldX(this.px, this.pz);
      for (let i = 0; i < activeDrops; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * dt;
        drop.x -= 2.4 * dt;
        if (drop.y < 0) {
          drop.y = 14 + Math.random() * 6;
          drop.x = (Math.random() - 0.5) * 26;
          drop.z = 5 - Math.random() * 34;
        }
        _dummy.position.set(centerWX + drop.x, drop.y, this.pz + drop.z);
        _dummy.rotation.set(0.14, 0, 0.08);
        _dummy.scale.set(1, 0.85 + 0.25 * this.rainBlend, 1);
        _dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;

      // Ground raindrop splash sparkles along road ahead
      this.rainSplashAccum += dt * (fast ? 14 : 28) * this.rainBlend;
      while (this.rainSplashAccum >= 1) {
        this.rainSplashAccum -= 1;
        const sz = this.pz - 1 - Math.random() * 18;
        const sx = getRoadCenterX(sz) + (Math.random() - 0.5) * 7.5;
        this.spawnParticles(sx, 0.05, sz, 1, 0xa5f3fc, 1.4, 0.42, 1.4);
      }
    } else {
      this.rainMesh.visible = false;
    }
  }

  private updateCamera(dt: number): void {
    if (this.phase === 'title') {
      const ang = Math.sin(this.elapsed * 0.35) * 0.24;
      const idleX = Math.sin(ang) * 1.25;
      const idleY = 1.42 + Math.sin(this.elapsed * 0.7) * 0.06;
      const idleZ = 4.25;

      if (this.lobbyReturnTimer > 0) {
        const t = 1 - this.lobbyReturnTimer / this.LOBBY_RETURN_DUR;
        const easeOut = 1 - Math.pow(1 - t, 3);
        const orbitAng = THREE.MathUtils.lerp(-0.82, Math.atan2(idleX, idleZ), easeOut);
        const orbitDist = THREE.MathUtils.lerp(6.2, Math.hypot(idleX, idleZ), easeOut);
        const camY = THREE.MathUtils.lerp(3.05, idleY, easeOut);
        this.camera.position.set(
          Math.sin(orbitAng) * orbitDist,
          camY,
          Math.cos(orbitAng) * orbitDist,
        );
        _camLookTarget.set(
          0,
          THREE.MathUtils.lerp(0.45, 0.22, easeOut),
          THREE.MathUtils.lerp(-0.35, -0.4, easeOut),
        );
        this.camera.lookAt(_camLookTarget);
        const targetFov = THREE.MathUtils.lerp(62, 54, easeOut);
        if (Math.abs(this.camera.fov - targetFov) > 0.08) {
          this.camera.fov = targetFov;
          this.camera.updateProjectionMatrix();
        }
        return;
      }

      _camTargetPos.set(idleX, idleY, idleZ);
      _camLookTarget.set(0, 0.22, -0.4);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 4, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 4, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 4, dt);
      this.camera.lookAt(_camLookTarget);
      if (Math.abs(this.camera.fov - 54) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 54, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Cinematic Start Swoop Camera (front hero angle arcing smoothly behind runner)
    if (this.phase === 'playing' && this.runStartTimer > 0) {
      const t = 1 - this.runStartTimer / this.RUN_START_DUR;
      const arc = t * t * (3 - 2 * t);
      const ang = THREE.MathUtils.lerp(0.55, Math.PI, arc);
      const dist = THREE.MathUtils.lerp(4.4, 6.9, arc);
      const camH = THREE.MathUtils.lerp(1.85, 4.35, arc);
      const heroWX = this.worldX(this.px, this.pz);
      _camTargetPos.set(
        heroWX + Math.sin(ang) * dist,
        camH + this.py * 0.5,
        this.pz - Math.cos(ang) * dist,
      );
      if (this.shakeIntensity > 0.005) {
        _camTargetPos.x += (Math.random() - 0.5) * this.shakeIntensity;
        _camTargetPos.y += (Math.random() - 0.5) * this.shakeIntensity;
        this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
      }
      this.camera.position.lerp(_camTargetPos, Math.min(1, dt * 10));
      _camLookTarget.set(
        this.worldX(this.px * 0.5, this.pz - THREE.MathUtils.lerp(0.0, 11.5, arc)),
        THREE.MathUtils.lerp(1.05, 1.35, arc) + this.py * 0.5,
        this.pz - THREE.MathUtils.lerp(0.0, 11.5, arc),
      );
      this.camera.lookAt(_camLookTarget);
      const startFov = t < 0.48 ? 50 : THREE.MathUtils.lerp(66, 58, (t - 0.48) / 0.52);
      if (Math.abs(this.camera.fov - startFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, startFov, 10, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Cinematic Finishing Orbit Camera (slow-motion dramatic pull-back around fallen hero)
    if (this.phase === 'gameOver') {
      const p =
        this.runFinishTimer > 0
          ? 1 - this.runFinishTimer / this.RUN_FINISH_DUR
          : 1;
      const easeOut = 1 - Math.pow(1 - p, 2.5);
      const ang = 0.25 + easeOut * 1.1;
      const dist = THREE.MathUtils.lerp(5.2, 6.6, easeOut);
      const focusZ = this.finishOriginZ + easeOut * 1.6;
      const focusWX = this.worldX(this.finishOriginX, focusZ);
      _camTargetPos.set(
        focusWX + Math.sin(ang) * dist,
        THREE.MathUtils.lerp(2.6, 3.6, easeOut),
        focusZ + Math.cos(ang) * dist,
      );
      if (this.shakeIntensity > 0.005) {
        _camTargetPos.x += (Math.random() - 0.5) * this.shakeIntensity;
        _camTargetPos.y += (Math.random() - 0.5) * this.shakeIntensity;
        this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 10, dt);
      }
      this.camera.position.lerp(_camTargetPos, Math.min(1, dt * 6));
      _camLookTarget.set(focusWX, 0.75, focusZ);
      this.camera.lookAt(_camLookTarget);
      const endFov = THREE.MathUtils.lerp(58, 48, easeOut);
      if (Math.abs(this.camera.fov - endFov) > 0.1) {
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, endFov, 6, dt);
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Active runner chase camera follows curved track centerline smoothly
    const wideExtra = Math.max(0, this.activeLaneCount - 3);
    const camZ = this.pz + 6.9 + wideExtra * 0.85;
    const lookZ = this.pz - 11.5;
    _camTargetPos.set(
      this.worldX(this.px * 0.68, camZ),
      Math.max(this.py * 0.72 + 4.35 + wideExtra * 0.45, 4.0),
      camZ,
    );

    if (this.shakeIntensity > 0.005) {
      _camTargetPos.x += (Math.random() - 0.5) * this.shakeIntensity;
      _camTargetPos.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 9, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 7, dt);
    this.camera.position.z = _camTargetPos.z;

    _camLookTarget.set(
      this.worldX(this.px * 0.48, lookZ),
      this.py * 0.65 + 1.35,
      lookZ,
    );
    this.camera.lookAt(_camLookTarget);

    const targetFov =
      (this.jetpackTimer > 0 ? 66 : this.hoverboardTimer > 0 ? 62 : 58) +
      wideExtra * 2.5 +
      (this.phase === 'playing' ? this.beatPulse * 2.2 : 0);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHud(): void {
    const totalEarned = this.lifetimeCoins + this.coins;
    this.callbacks.onHudUpdate({
      phase: this.phase,
      worldId: this.worldId,
      heroId: this.heroId,
      laneCount: this.activeLaneCount,
      score: Math.floor(this.score),
      highScore: Math.max(this.highScore, Math.floor(this.score)),
      coins: this.coins,
      distance: Math.floor(this.distance),
      multiplier: this.getMultiplier(),
      hoverboards: this.hoverboards,
      hoverboardTimer: this.hoverboardTimer,
      magnetCharges: this.magnetCharges,
      shoeCharges: this.shoeCharges,
      playerLevel: getLevelInfo(this.lifetimeCoins).level,
      lifetimeCoins: totalEarned,
      powerUps: {
        magnet: this.magnetTimer,
        sneakers: this.sneakersTimer,
        jetpack: this.jetpackTimer,
        multiplier: this.multiplierTimer,
      },
      chaserClose: this.chaserCloseTimer > 0,
      isRaining: this.rainRemaining > 0,
      bannerText: this.bannerText,
      canContinue: this.pausedRunActive,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.clearChunks();
    this.titlePedestal.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.lightningGeo.dispose();
    this.lightningMat.dispose();
    this.speedTrailGeo.dispose();
    this.speedTrailMat.dispose();
    this.geoPool.dispose();
    this.assetLib.dispose();
    this.mango.dispose();
    this.chaser.dispose();
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.contactShadowMesh.geometry.dispose();
    (this.contactShadowMesh.material as THREE.Material).dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.materials.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
