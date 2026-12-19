import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { StudioAssetId, StudioAssetLibrary } from './assets3d';
import type { GameMaterials } from './materials';
import type {
  ObstacleKind,
  PowerUpType,
  WorldId,
  WorldThemeConfig,
} from './types';

export type LaneCount = 3 | 5;

export const LANE_SPACING = 2.5;
export const CHUNK_LEN = 26;
export const TRANSITION_LEN = 6.2;

export function getLaneX(lane: number, laneCount: LaneCount): number {
  return (lane - (laneCount - 1) / 2) * LANE_SPACING;
}

export function getTrackWidth(laneCount: LaneCount): number {
  return laneCount * LANE_SPACING + 0.65;
}

// Huge-distance 3 <-> 5 path transitions (~260m on 3 paths, ~208m on 5 paths)
const LANE_SEQUENCE: readonly LaneCount[] = [
  3, 3, 3, 3, 3, 3, 3, 3, 3, 3,
  5, 5, 5, 5, 5, 5, 5, 5,
];

export function getLaneCountForChunk(index: number, worldId: WorldId): LaneCount {
  if (index <= 4) return 3;
  const offset = worldId === 'coral' ? 2 : worldId === 'metro' ? 4 : 0;
  return LANE_SEQUENCE[(index - 5 + offset) % LANE_SEQUENCE.length];
}

// =========================================================================
// Smooth Wide Left/Right Road Curves (90m straight stretches, 110m–130m wide bends)
// =========================================================================
const ROAD_PERIOD = 615;

function smooth5(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * c * (c * (c * 6 - 15) + 10);
}

function smooth5Deriv(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  const u = 1 - t;
  return 30 * t * t * u * u;
}

export function getRoadCenterX(z: number): number {
  if (z >= 0) return 0;
  const u = (-z) % ROAD_PERIOD;
  if (u < 75) return 0;
  if (u < 185) return 18.5 * smooth5((u - 75) / 110);
  if (u < 275) return 18.5;
  if (u < 405) return 18.5 - 38.0 * smooth5((u - 275) / 130);
  if (u < 495) return -19.5;
  return -19.5 * (1 - smooth5((u - 495) / 120));
}

// Returns dx / dz along the centerline
export function getRoadSlopeX(z: number): number {
  if (z >= 0) return 0;
  const u = (-z) % ROAD_PERIOD;
  let dxDd = 0;
  if (u >= 75 && u < 185) {
    dxDd = (18.5 / 110) * smooth5Deriv((u - 75) / 110);
  } else if (u >= 275 && u < 405) {
    dxDd = (-38.0 / 130) * smooth5Deriv((u - 275) / 130);
  } else if (u >= 495) {
    dxDd = (19.5 / 120) * smooth5Deriv((u - 495) / 120);
  }
  // d = -z => dx/dz = -dx/dd
  return -dxDd;
}

export function getRoadYaw(z: number): number {
  return Math.atan(getRoadSlopeX(z));
}

function isChunkCurved(zStart: number, zEnd: number): boolean {
  const x0 = getRoadCenterX(zStart);
  const x1 = getRoadCenterX((zStart + zEnd) * 0.5);
  const x2 = getRoadCenterX(zEnd);
  return (
    Math.abs(x0 - x1) > 0.002 ||
    Math.abs(x1 - x2) > 0.002 ||
    Math.abs(x0 - x2) > 0.002
  );
}

export const WORLD_THEMES: Record<WorldId, WorldThemeConfig> = {
  jungle: {
    id: 'jungle',
    name: 'Mossy Jungle Ruins',
    subtitle: 'Violet sky ruins, cyber palms & midnight rain highways',
    badgeColor: '#8b5cf6',
    skyTop: 0x240b54,
    skyHorizon: 0x8b5cf6,
    skyBandA: 0x7c3aed,
    skyBandB: 0x38bdf8,
    skyCloud: 0x321469,
    skyCloudRim: 0xa78bfa,
    skySunLow: 0x7c3aed,
    skySunHigh: 0xe0d4ff,
    skyHalo: 0x8b5cf6,
    fogColor: 0x3b1a7a,
    fogDensity: 0.0086,
    sunColor: 0xc4b5fd,
    sunIntensity: 1.65,
    hemiSky: 0xa78bfa,
    hemiGround: 0x160a30,
    groundColor: 0x1c1230,
    sideColor: 0x2c1147,
    accentColor: 0x00f5d4,
  },
  coral: {
    id: 'coral',
    name: 'Coral Canyon Arch',
    subtitle: 'Neon pink sky cliffs, sakura & glowing cargo ramps',
    badgeColor: '#f43f97',
    skyTop: 0x3d0936,
    skyHorizon: 0xf43f97,
    skyBandA: 0xf43f97,
    skyBandB: 0xffb3d9,
    skyCloud: 0x521244,
    skyCloudRim: 0xff66b5,
    skySunLow: 0xf43f97,
    skySunHigh: 0xffe099,
    skyHalo: 0xff4da6,
    fogColor: 0x6b144f,
    fogDensity: 0.0084,
    sunColor: 0xff80c8,
    sunIntensity: 1.7,
    hemiSky: 0xf472b6,
    hemiGround: 0x240924,
    groundColor: 0x2a1030,
    sideColor: 0x4e1440,
    accentColor: 0xffaa00,
  },
  metro: {
    id: 'metro',
    name: 'Sunny Metro Park',
    subtitle: 'Royal purple sky towers, neon rails & city lights',
    badgeColor: '#a855f7',
    skyTop: 0x1b053a,
    skyHorizon: 0xb026e8,
    skyBandA: 0xa855f7,
    skyBandB: 0xe879f9,
    skyCloud: 0x330a5e,
    skyCloudRim: 0xd946ef,
    skySunLow: 0x9333ea,
    skySunHigh: 0xf5d0fe,
    skyHalo: 0xc026d3,
    fogColor: 0x450d6e,
    fogDensity: 0.0082,
    sunColor: 0xe879f9,
    sunIntensity: 1.68,
    hemiSky: 0xd946ef,
    hemiGround: 0x140826,
    groundColor: 0x1a1030,
    sideColor: 0x28104a,
    accentColor: 0x22d3ee,
  },
};

export interface ChunkObstacle {
  kind: ObstacleKind;
  lane: number;
  zStart: number;
  zEnd: number;
  height: number;
  bottomY: number;
  mesh: THREE.Group;
  rollingSpeed?: number;
  rollMesh?: THREE.Object3D;
}

export interface ChunkCollectible {
  kind: 'coin' | 'giftbox' | 'music' | PowerUpType;
  mesh: THREE.Group;
  x: number; // Track-local X (relative to road centerline)
  y: number;
  z: number;
  collected: boolean;
}

export interface TrackChunk {
  index: number;
  laneCount: LaneCount;
  zStart: number;
  zEnd: number;
  group: THREE.Group;
  obstacles: ChunkObstacle[];
  collectibles: ChunkCollectible[];
  disposables: THREE.BufferGeometry[];
}

export interface WorldGeoPool {
  trackPlanes: Record<LaneCount, THREE.PlaneGeometry>;
  trackPreTrans: Record<LaneCount, THREE.PlaneGeometry>;
  trackPostTrans: Record<LaneCount, THREE.PlaneGeometry>;
  flareExpandRight: THREE.BufferGeometry;
  flareExpandLeft: THREE.BufferGeometry;
  flareShrinkRight: THREE.BufferGeometry;
  flareShrinkLeft: THREE.BufferGeometry;
  laneLineGeo: THREE.PlaneGeometry;
  laneLinePostGeo: THREE.PlaneGeometry;
  curbGeo: THREE.BoxGeometry;
  curbPostGeo: THREE.BoxGeometry;
  flareCurbGeo: RoundedBoxGeometry;
  gatePillarGeo: RoundedBoxGeometry;
  gateBeamGeo: RoundedBoxGeometry;
  gateChevronGeo: THREE.ConeGeometry;
  sideBank: THREE.BoxGeometry;
  coralStepStone: RoundedBoxGeometry;
  riverPlane: THREE.PlaneGeometry;
  pillarBody: RoundedBoxGeometry;
  pillarCap: RoundedBoxGeometry;
  rampBox: RoundedBoxGeometry;
  rampRail: RoundedBoxGeometry;
  barrelBody: THREE.LatheGeometry;
  mushroomStem: THREE.LatheGeometry;
  mushroomCap: THREE.LatheGeometry;
  mushroomSpot: THREE.SphereGeometry;
  cliffWall: THREE.LatheGeometry;
  cloudPuff: THREE.SphereGeometry;
  lampPole: THREE.CylinderGeometry;
  lampBulb: THREE.SphereGeometry;
  archTorus: THREE.TorusGeometry;
  sunbeamPlane: THREE.PlaneGeometry;
  signboardScreen: THREE.PlaneGeometry;
  signboardBack: THREE.BoxGeometry;
  signboardTrim: THREE.BoxGeometry;
  signboardPost: THREE.CylinderGeometry;
  signboardFoot: THREE.BoxGeometry;
  dispose: () => void;
}

function buildSegmentedFlareGeo(
  innerX: number,
  outerX: number,
  isExpand: boolean,
  isRight: boolean,
  segments = 6,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const vScale = TRANSITION_LEN / CHUNK_LEN;
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const z0 = -t0 * TRANSITION_LEN;
    const z1 = -t1 * TRANSITION_LEN;
    const v0 = t0 * vScale;
    const v1 = t1 * vScale;
    const w0 = isExpand ? t0 : 1 - t0;
    const w1 = isExpand ? t1 : 1 - t1;
    const s = isRight ? 1 : -1;
    const xInner = s * innerX;
    const xOuter0 = s * (innerX + (outerX - innerX) * w0);
    const xOuter1 = s * (innerX + (outerX - innerX) * w1);

    if (isRight) {
      // Triangle 1: (xInner, z0), (xOuter0, z0), (xOuter1, z1)
      positions.push(xInner, 0, z0, xOuter0, 0, z0, xOuter1, 0, z1);
      uvs.push(0, v0, w0, v0, w1, v1);
      // Triangle 2: (xInner, z0), (xOuter1, z1), (xInner, z1)
      positions.push(xInner, 0, z0, xOuter1, 0, z1, xInner, 0, z1);
      uvs.push(0, v0, w1, v1, 0, v1);
    } else {
      positions.push(xOuter0, 0, z0, xInner, 0, z0, xInner, 0, z1);
      uvs.push(1 - w0, v0, 1, v0, 1, v1);
      positions.push(xOuter0, 0, z0, xInner, 0, z1, xOuter1, 0, z1);
      uvs.push(1 - w0, v0, 1, v1, 1 - w1, v1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeVertexNormals();
  return g;
}

export function createWorldGeoPool(): WorldGeoPool {
  const makeTrackPlane = (lc: LaneCount, len = CHUNK_LEN, segs = 14): THREE.PlaneGeometry => {
    const g = new THREE.PlaneGeometry(getTrackWidth(lc), len, 1, segs);
    g.rotateX(-Math.PI / 2);
    if (len !== CHUNK_LEN) {
      const uv = g.attributes.uv;
      const ratio = len / CHUNK_LEN;
      for (let i = 0; i < uv.count; i++) {
        uv.setY(i, uv.getY(i) * ratio);
      }
      uv.needsUpdate = true;
    }
    return g;
  };
  const postLen = CHUNK_LEN - TRANSITION_LEN;
  const trackPlanes: Record<LaneCount, THREE.PlaneGeometry> = {
    3: makeTrackPlane(3),
    5: makeTrackPlane(5),
  };
  const trackPreTrans: Record<LaneCount, THREE.PlaneGeometry> = {
    3: makeTrackPlane(3, TRANSITION_LEN, 6),
    5: makeTrackPlane(5, TRANSITION_LEN, 6),
  };
  const trackPostTrans: Record<LaneCount, THREE.PlaneGeometry> = {
    3: makeTrackPlane(3, postLen, 10),
    5: makeTrackPlane(5, postLen, 10),
  };

  const hw3 = getTrackWidth(3) * 0.5;
  const hw5 = getTrackWidth(5) * 0.5;
  const flareExpandRight = buildSegmentedFlareGeo(hw3, hw5, true, true);
  const flareExpandLeft = buildSegmentedFlareGeo(hw3, hw5, true, false);
  const flareShrinkRight = buildSegmentedFlareGeo(hw3, hw5, false, true);
  const flareShrinkLeft = buildSegmentedFlareGeo(hw3, hw5, false, false);

  const laneLineGeo = new THREE.PlaneGeometry(0.11, CHUNK_LEN, 1, 14);
  laneLineGeo.rotateX(-Math.PI / 2);
  const laneLinePostGeo = new THREE.PlaneGeometry(0.11, postLen, 1, 10);
  laneLinePostGeo.rotateX(-Math.PI / 2);

  const curbGeo = new THREE.BoxGeometry(0.32, 0.24, CHUNK_LEN, 1, 1, 14);
  const curbPostGeo = new THREE.BoxGeometry(0.32, 0.24, postLen, 1, 1, 10);
  const flareHypLen = Math.hypot(hw5 - hw3, TRANSITION_LEN) + 0.14;
  const flareCurbGeo = new RoundedBoxGeometry(0.34, 0.28, flareHypLen, 2, 0.08);
  const gatePillarGeo = new RoundedBoxGeometry(0.75, 4.2, 0.75, 2, 0.12);
  const gateBeamGeo = new RoundedBoxGeometry(10.6, 0.72, 0.85, 2, 0.14);
  const gateChevronGeo = new THREE.ConeGeometry(0.34, 0.72, 4);
  gateChevronGeo.rotateZ(-Math.PI / 2);

  const sideBank = new THREE.BoxGeometry(14.0, 1.8, CHUNK_LEN, 1, 1, 14);
  const coralStepStone = new RoundedBoxGeometry(1.75, 0.24, 2.25, 3, 0.1);
  const riverPlane = new THREE.PlaneGeometry(8.6, CHUNK_LEN, 1, 14);
  riverPlane.rotateX(-Math.PI / 2);

  const pillarBody = new RoundedBoxGeometry(2.1, 2.55, 8.2, 3, 0.16);
  const pillarCap = new RoundedBoxGeometry(2.34, 0.42, 8.45, 4, 0.18);
  const rampBox = new RoundedBoxGeometry(2.15, 0.28, 4.9, 3, 0.1);
  const rampRail = new RoundedBoxGeometry(0.14, 0.34, 4.9, 2, 0.05);

  const barrelPts = [
    new THREE.Vector2(0, -0.72),
    new THREE.Vector2(0.56, -0.72),
    new THREE.Vector2(0.76, -0.32),
    new THREE.Vector2(0.8, 0),
    new THREE.Vector2(0.76, 0.32),
    new THREE.Vector2(0.56, 0.72),
    new THREE.Vector2(0, 0.72),
  ];
  const barrelBody = new THREE.LatheGeometry(barrelPts, 16);
  barrelBody.rotateZ(Math.PI / 2);

  const stemPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.22, 0),
    new THREE.Vector2(0.15, 0.25),
    new THREE.Vector2(0.13, 0.55),
    new THREE.Vector2(0, 0.55),
  ];
  const mushroomStem = new THREE.LatheGeometry(stemPts, 12);

  const capPts = [
    new THREE.Vector2(0.02, 0.36),
    new THREE.Vector2(0.24, 0.32),
    new THREE.Vector2(0.45, 0.14),
    new THREE.Vector2(0.48, 0.02),
    new THREE.Vector2(0, 0.02),
  ];
  const mushroomCap = new THREE.LatheGeometry(capPts, 14);
  const mushroomSpot = new THREE.SphereGeometry(0.068, 8, 8);

  const cliffPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(4.1, 0),
    new THREE.Vector2(3.7, 2.8),
    new THREE.Vector2(3.2, 5.6),
    new THREE.Vector2(3.45, 8.2),
    new THREE.Vector2(2.7, 10.6),
    new THREE.Vector2(1.4, 11.4),
    new THREE.Vector2(0, 11.5),
  ];
  const cliffWall = new THREE.LatheGeometry(cliffPts, 12);

  const cloudPuff = new THREE.SphereGeometry(1.8, 14, 10);
  const lampPole = new THREE.CylinderGeometry(0.08, 0.11, 3.8, 10);
  const lampBulb = new THREE.SphereGeometry(0.25, 12, 10);
  const archTorus = new THREE.TorusGeometry(4.5, 0.62, 12, 24, Math.PI);
  const sunbeamPlane = new THREE.PlaneGeometry(4.5, 16);
  const signboardScreen = new THREE.PlaneGeometry(8.0, 4.5);
  const signboardBack = new THREE.BoxGeometry(8.36, 4.86, 0.28);
  const signboardTrim = new THREE.BoxGeometry(8.46, 0.14, 0.34);
  const signboardPost = new THREE.CylinderGeometry(0.18, 0.22, 4.9, 8);
  const signboardFoot = new THREE.BoxGeometry(0.75, 0.26, 0.75);

  const all: THREE.BufferGeometry[] = [
    trackPlanes[3],
    trackPlanes[5],
    trackPreTrans[3],
    trackPreTrans[5],
    trackPostTrans[3],
    trackPostTrans[5],
    flareExpandRight,
    flareExpandLeft,
    flareShrinkRight,
    flareShrinkLeft,
    laneLineGeo,
    laneLinePostGeo,
    curbGeo,
    curbPostGeo,
    flareCurbGeo,
    gatePillarGeo,
    gateBeamGeo,
    gateChevronGeo,
    sideBank,
    coralStepStone,
    riverPlane,
    pillarBody,
    pillarCap,
    rampBox,
    rampRail,
    barrelBody,
    mushroomStem,
    mushroomCap,
    mushroomSpot,
    cliffWall,
    cloudPuff,
    lampPole,
    lampBulb,
    archTorus,
    sunbeamPlane,
    signboardScreen,
    signboardBack,
    signboardTrim,
    signboardPost,
    signboardFoot,
  ];

  return {
    trackPlanes,
    trackPreTrans,
    trackPostTrans,
    flareExpandRight,
    flareExpandLeft,
    flareShrinkRight,
    flareShrinkLeft,
    laneLineGeo,
    laneLinePostGeo,
    curbGeo,
    curbPostGeo,
    flareCurbGeo,
    gatePillarGeo,
    gateBeamGeo,
    gateChevronGeo,
    sideBank,
    coralStepStone,
    riverPlane,
    pillarBody,
    pillarCap,
    rampBox,
    rampRail,
    barrelBody,
    mushroomStem,
    mushroomCap,
    mushroomSpot,
    cliffWall,
    cloudPuff,
    lampPole,
    lampBulb,
    archTorus,
    sunbeamPlane,
    signboardScreen,
    signboardBack,
    signboardTrim,
    signboardPost,
    signboardFoot,
    dispose: () => {
      all.forEach((g) => g.dispose());
    },
  };
}

export function disposeChunk(chunk: TrackChunk): void {
  for (const g of chunk.disposables) {
    g.dispose();
  }
  chunk.disposables.length = 0;
}

function addLongCurvedMesh(
  chunk: TrackChunk,
  baseGeo: THREE.BufferGeometry,
  mat: THREE.Material,
  localX: number,
  y: number,
  meshZ: number,
  curved: boolean,
  receiveShadow: boolean,
): THREE.Mesh {
  if (!curved) {
    const m = new THREE.Mesh(baseGeo, mat);
    m.position.set(getRoadCenterX(meshZ) + localX, y, meshZ);
    m.receiveShadow = receiveShadow;
    chunk.group.add(m);
    return m;
  }
  const geo = baseGeo.clone();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const wz = meshZ + pos.getZ(i);
    pos.setX(i, pos.getX(i) + getRoadCenterX(wz));
  }
  pos.needsUpdate = true;
  chunk.disposables.push(geo);

  const m = new THREE.Mesh(geo, mat);
  m.position.set(localX, y, meshZ);
  m.receiveShadow = receiveShadow;
  chunk.group.add(m);
  return m;
}

function buildCoinMesh(
  assets: StudioAssetLibrary,
  localX: number,
  y: number,
  z: number,
): ChunkCollectible {
  const g = assets.cloneAsset('coin');
  g.position.set(getRoadCenterX(z) + localX, y, z);
  g.scale.setScalar(0.92);
  return { kind: 'coin', mesh: g, x: localX, y, z, collected: false };
}

function buildGiftboxMesh(
  assets: StudioAssetLibrary,
  localX: number,
  y: number,
  z: number,
): ChunkCollectible {
  const g = assets.cloneAsset('giftbox');
  g.position.set(getRoadCenterX(z) + localX, y, z);
  g.scale.setScalar(0.88);
  return { kind: 'giftbox', mesh: g, x: localX, y, z, collected: false };
}

function buildMusicTokenMesh(
  assets: StudioAssetLibrary,
  localX: number,
  y: number,
  z: number,
): ChunkCollectible {
  const g = assets.cloneAsset('music_token');
  g.position.set(getRoadCenterX(z) + localX, y, z);
  g.scale.setScalar(1.06);
  return { kind: 'music', mesh: g, x: localX, y, z, collected: false };
}

function buildPowerUpMesh(
  kind: PowerUpType,
  assets: StudioAssetLibrary,
  localX: number,
  y: number,
  z: number,
): ChunkCollectible {
  const assetId: StudioAssetId =
    kind === 'magnet'
      ? 'power_magnet'
      : kind === 'sneakers'
        ? 'power_sneakers'
        : kind === 'jetpack'
          ? 'power_jetpack'
          : 'power_multiplier_2x';
  const g = assets.cloneAsset(assetId);
  g.position.set(getRoadCenterX(z) + localX, y, z);
  g.scale.setScalar(1.18);
  return { kind, mesh: g, x: localX, y, z, collected: false };
}

function attachSolidStairs(
  parentGroup: THREE.Group,
  chunk: TrackChunk,
  lane: number,
  zCenter: number,
  frontFaceLocalZ: number,
  stairLength: number,
  targetHeight: number,
  assetId: 'stairs_container' | 'stairs_bus' | 'stairs_pillar',
  assets: StudioAssetLibrary,
): void {
  const x = getLaneX(lane, chunk.laneCount);
  const overlapIntoBlock = 0.08;
  const stairLocalZ = frontFaceLocalZ + stairLength * 0.5 - overlapIntoBlock;

  const stairsMesh = assets.cloneAsset(assetId);
  stairsMesh.position.set(0, 0, stairLocalZ);
  parentGroup.add(stairsMesh);

  const zStartWorld = zCenter + frontFaceLocalZ + stairLength - overlapIntoBlock;
  const zEndWorld = zCenter + frontFaceLocalZ - 0.35;

  chunk.obstacles.push({
    kind: 'ramp',
    lane,
    zStart: zStartWorld,
    zEnd: zEndWorld,
    height: targetHeight,
    bottomY: 0,
    mesh: stairsMesh,
  });

  // Guide coins climbing up the stairs toward the roof
  for (const t of [0.34, 0.72]) {
    const cz = zStartWorld - t * (zStartWorld - (zCenter + frontFaceLocalZ));
    const cy = t * targetHeight + 0.72;
    const c = buildCoinMesh(assets, x, cy, cz);
    chunk.group.add(c.mesh);
    chunk.collectibles.push(c);
  }
}

function addPillarAndOptionalRamp(
  chunk: TrackChunk,
  lane: number,
  zCenter: number,
  withRamp: boolean,
  worldId: WorldId,
  assets: StudioAssetLibrary,
  geo: WorldGeoPool,
  mats: GameMaterials,
): void {
  const x = getLaneX(lane, chunk.laneCount);
  const pGroup = new THREE.Group();
  pGroup.position.set(getRoadCenterX(zCenter) + x, 0, zCenter);
  pGroup.rotation.y = getRoadYaw(zCenter);

  const bodyMat =
    worldId === 'coral'
      ? mats.coralStone
      : worldId === 'metro'
        ? mats.metroBuildingB
        : mats.templePillar;
  const capMat = worldId === 'metro' ? mats.metroSidewalk : mats.grassTop;

  const body = new THREE.Mesh(geo.pillarBody, bodyMat);
  body.position.y = 1.275;
  body.castShadow = true;
  body.receiveShadow = true;

  const cap = new THREE.Mesh(geo.pillarCap, capMat);
  cap.position.y = 2.64;
  cap.castShadow = true;
  cap.receiveShadow = true;
  pGroup.add(body, cap);

  const roofH = 2.85;
  if (withRamp) {
    attachSolidStairs(pGroup, chunk, lane, zCenter, 4.1, 5.6, roofH, 'stairs_pillar', assets);
  }
  chunk.group.add(pGroup);

  chunk.obstacles.push({
    kind: 'pillar',
    lane,
    zStart: zCenter + 4.1,
    zEnd: zCenter - 4.1,
    height: roofH,
    bottomY: 0,
    mesh: pGroup,
  });

  for (const offset of [-1.8, 1.8]) {
    const cz = zCenter + offset;
    const c = buildCoinMesh(assets, x, roofH + 0.72, cz);
    chunk.group.add(c.mesh);
    chunk.collectibles.push(c);
  }
}

function addStudioTrainCar(
  chunk: TrackChunk,
  lane: number,
  zCenter: number,
  withRamp: boolean,
  assets: StudioAssetLibrary,
): void {
  const x = getLaneX(lane, chunk.laneCount);
  const rootGroup = new THREE.Group();
  rootGroup.position.set(getRoadCenterX(zCenter) + x, 0, zCenter);
  rootGroup.rotation.y = getRoadYaw(zCenter);

  const bus = assets.cloneAsset('trap_train_car');
  rootGroup.add(bus);

  const roofH = 2.65;
  if (withRamp) {
    attachSolidStairs(rootGroup, chunk, lane, zCenter, 3.2, 5.4, roofH, 'stairs_bus', assets);
  }
  chunk.group.add(rootGroup);

  chunk.obstacles.push({
    kind: 'train',
    lane,
    zStart: zCenter + 3.2,
    zEnd: zCenter - 3.2,
    height: roofH,
    bottomY: 0,
    mesh: rootGroup,
  });

  for (const offset of [-1.6, 1.6]) {
    const cz = zCenter + offset;
    const c = buildCoinMesh(assets, x, roofH + 0.72, cz);
    chunk.group.add(c.mesh);
    chunk.collectibles.push(c);
  }
}

function addStudioContainer(
  chunk: TrackChunk,
  lane: number,
  zCenter: number,
  withRamp: boolean,
  assets: StudioAssetLibrary,
): void {
  const x = getLaneX(lane, chunk.laneCount);
  const rootGroup = new THREE.Group();
  rootGroup.position.set(getRoadCenterX(zCenter) + x, 0, zCenter);
  rootGroup.rotation.y = getRoadYaw(zCenter);

  const cont = assets.cloneAsset('container');
  rootGroup.add(cont);

  const roofH = 2.50;
  if (withRamp) {
    attachSolidStairs(rootGroup, chunk, lane, zCenter, 2.8, 5.2, roofH, 'stairs_container', assets);
  }
  chunk.group.add(rootGroup);

  chunk.obstacles.push({
    kind: 'container',
    lane,
    zStart: zCenter + 2.8,
    zEnd: zCenter - 2.8,
    height: roofH,
    bottomY: 0,
    mesh: rootGroup,
  });

  for (const offset of [-1.45, 1.45]) {
    const cz = zCenter + offset;
    const c = buildCoinMesh(assets, x, roofH + 0.72, cz);
    chunk.group.add(c.mesh);
    chunk.collectibles.push(c);
  }
}

function addLowBarrier(
  chunk: TrackChunk,
  lane: number,
  zPos: number,
  assets: StudioAssetLibrary,
): void {
  const x = getLaneX(lane, chunk.laneCount);
  const g = assets.cloneAsset('trap_barrier_jump');
  g.position.set(getRoadCenterX(zPos) + x, 0, zPos);
  g.rotation.y = getRoadYaw(zPos);
  chunk.group.add(g);

  chunk.obstacles.push({
    kind: 'lowBarrier',
    lane,
    zStart: zPos + 0.35,
    zEnd: zPos - 0.35,
    height: 1.15,
    bottomY: 0,
    mesh: g,
  });

  for (const offset of [-0.95, 0.95]) {
    const cz = zPos + offset;
    const c = buildCoinMesh(assets, x, 1.98, cz);
    chunk.group.add(c.mesh);
    chunk.collectibles.push(c);
  }
}

function addHighGate(
  chunk: TrackChunk,
  lane: number,
  zPos: number,
  assets: StudioAssetLibrary,
): void {
  const x = getLaneX(lane, chunk.laneCount);
  const g = assets.cloneAsset('trap_barrier_slide');
  g.position.set(getRoadCenterX(zPos) + x, 0, zPos);
  g.rotation.y = getRoadYaw(zPos);
  chunk.group.add(g);

  chunk.obstacles.push({
    kind: 'highGate',
    lane,
    zStart: zPos + 0.35,
    zEnd: zPos - 0.35,
    height: 2.35,
    bottomY: 1.42,
    mesh: g,
  });

  const c = buildCoinMesh(assets, x, 0.58, zPos);
  chunk.group.add(c.mesh);
  chunk.collectibles.push(c);
}

function addRollingObstacle(
  chunk: TrackChunk,
  lane: number,
  zPos: number,
  kind: 'barrel' | 'boulder',
  assets: StudioAssetLibrary,
  geo: WorldGeoPool,
  mats: GameMaterials,
): void {
  const x = getLaneX(lane, chunk.laneCount);
  if (kind === 'barrel') {
    const g = new THREE.Group();
    g.position.set(getRoadCenterX(zPos) + x, 0.82, zPos);
    g.rotation.y = getRoadYaw(zPos);
    const mesh = new THREE.Mesh(geo.barrelBody, mats.wood);
    mesh.castShadow = true;
    g.add(mesh);
    chunk.group.add(g);
    chunk.obstacles.push({
      kind,
      lane,
      zStart: zPos + 0.8,
      zEnd: zPos - 0.8,
      height: 1.65,
      bottomY: 0,
      mesh: g,
      rollMesh: mesh,
      rollingSpeed: 3.4,
    });
  } else {
    // Center rotation pivot at y = 0.65 so boulder rolls smoothly above ground without sinking!
    const outer = new THREE.Group();
    outer.position.set(getRoadCenterX(zPos) + x, 0, zPos);
    outer.rotation.y = getRoadYaw(zPos);

    const pivot = new THREE.Group();
    pivot.position.set(0, 0.65, 0);

    const rock = assets.cloneAsset('rock_boulder');
    rock.position.set(0, -0.65, 0);
    rock.scale.setScalar(1.05);

    pivot.add(rock);
    outer.add(pivot);
    chunk.group.add(outer);

    chunk.obstacles.push({
      kind,
      lane,
      zStart: zPos + 0.85,
      zEnd: zPos - 0.85,
      height: 1.35,
      bottomY: 0,
      mesh: outer,
      rollMesh: pivot,
      rollingSpeed: 3.2,
    });
  }
}

function buildGlowingMushroom(
  x: number,
  y: number,
  z: number,
  isCyan: boolean,
  geo: WorldGeoPool,
  mats: GameMaterials,
): THREE.Group {
  const m = new THREE.Group();
  m.position.set(x, y, z);
  const stem = new THREE.Mesh(geo.mushroomStem, mats.barrierWhite);
  const cap = new THREE.Mesh(
    geo.mushroomCap,
    isCyan ? mats.mushroomCyan : mats.mushroomOrange,
  );
  cap.position.y = 0.45;
  m.add(stem, cap);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const spot = new THREE.Mesh(geo.mushroomSpot, mats.mushroomSpots);
    spot.position.set(Math.cos(a) * 0.25, 0.68, Math.sin(a) * 0.25);
    m.add(spot);
  }
  return m;
}

function addRoadsideSignboard(
  chunk: TrackChunk,
  side: -1 | 1,
  zPos: number,
  edgeHalfW: number,
  geo: WorldGeoPool,
  mats: GameMaterials,
): void {
  const boardGroup = new THREE.Group();
  boardGroup.position.set(getRoadCenterX(zPos) + side * (edgeHalfW + 5.2), 0.35, zPos);
  boardGroup.rotation.y = getRoadYaw(zPos) + (side > 0 ? -0.32 : 0.32);

  for (const px of [-2.45, 2.45]) {
    const post = new THREE.Mesh(geo.signboardPost, mats.signboardFrameMat);
    post.position.set(px, 2.45, 0);
    post.castShadow = true;

    const foot = new THREE.Mesh(geo.signboardFoot, mats.signboardFrameMat);
    foot.position.set(px, 0.13, 0);
    foot.receiveShadow = true;

    boardGroup.add(post, foot);
  }

  const backFrame = new THREE.Mesh(geo.signboardBack, mats.signboardFrameMat);
  backFrame.position.set(0, 5.0, 0);
  backFrame.castShadow = true;

  const topTrim = new THREE.Mesh(geo.signboardTrim, mats.signboardTrimMat);
  topTrim.position.set(0, 7.46, 0.02);

  const bottomTrim = new THREE.Mesh(geo.signboardTrim, mats.signboardTrimMat);
  bottomTrim.position.set(0, 2.54, 0.02);

  const screen = new THREE.Mesh(geo.signboardScreen, mats.spdBannerMat);
  screen.position.set(0, 5.0, 0.155);

  boardGroup.add(backFrame, topTrim, bottomTrim, screen);
  chunk.group.add(boardGroup);
}

function addTransitionGate(
  chunk: TrackChunk,
  prevLaneCount: LaneCount,
  worldId: WorldId,
  geo: WorldGeoPool,
  mats: GameMaterials,
): void {
  const expanding = prevLaneCount === 3 && chunk.laneCount === 5;
  const gateWidth = expanding ? getTrackWidth(3) : getTrackWidth(5);
  const pillarX = gateWidth * 0.5 + 0.35;
  const pillarMat =
    worldId === 'coral'
      ? mats.coralStone
      : worldId === 'metro'
        ? mats.metroBuildingB
        : mats.templePillar;
  const accentMat = expanding ? mats.thrusterGlow : mats.coralStepC;

  const gateZ = chunk.zStart - 0.35;
  const gateGroup = new THREE.Group();
  gateGroup.position.set(getRoadCenterX(gateZ), 0, gateZ);
  gateGroup.rotation.y = getRoadYaw(gateZ);

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(geo.gatePillarGeo, pillarMat);
    pillar.position.set(side * pillarX, 2.1, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    gateGroup.add(pillar);

    const chev = new THREE.Mesh(geo.gateChevronGeo, accentMat);
    chev.position.set(side * (pillarX - 0.55), 3.3, 0.45);
    const pointOutward = expanding ? side > 0 : side < 0;
    chev.rotation.z = pointOutward ? 0 : Math.PI;
    gateGroup.add(chev);
  }

  const beam = new THREE.Mesh(geo.gateBeamGeo, pillarMat);
  beam.position.set(0, 4.35, 0);
  beam.scale.x = (gateWidth + 1.4) / 10.6;
  beam.castShadow = true;
  gateGroup.add(beam);

  const trim = new THREE.Mesh(geo.gateBeamGeo, accentMat);
  trim.position.set(0, 4.02, 0.42);
  trim.scale.set((gateWidth + 0.6) / 10.6, 0.32, 0.25);
  gateGroup.add(trim);

  chunk.group.add(gateGroup);
}

function decorateChunkScenery(
  chunk: TrackChunk,
  prevLaneCount: LaneCount,
  worldId: WorldId,
  assets: StudioAssetLibrary,
  geo: WorldGeoPool,
  mats: GameMaterials,
): void {
  const zMid = (chunk.zStart + chunk.zEnd) / 2;
  const curved = isChunkCurved(chunk.zStart, chunk.zEnd);
  const lc = chunk.laneCount;
  const isTrans = lc !== prevLaneCount;
  const expanding = prevLaneCount === 3 && lc === 5;
  const trackWidth = getTrackWidth(lc);
  const halfW = trackWidth * 0.5;
  const hw3 = getTrackWidth(3) * 0.5;
  const hw5 = getTrackWidth(5) * 0.5;

  const trackMat =
    worldId === 'coral'
      ? mats.coralTrack
      : worldId === 'metro'
        ? mats.metroTrack
        : mats.jungleTrack;
  const curbMat = worldId === 'metro' ? mats.metroSidewalk : mats.trackCurb;

  if (!isTrans) {
    addLongCurvedMesh(chunk, geo.trackPlanes[lc], trackMat, 0, 0, zMid, curved, true);

    for (let i = 0; i < lc - 1; i++) {
      const dividerX = (i - (lc - 2) / 2) * LANE_SPACING;
      addLongCurvedMesh(chunk, geo.laneLineGeo, mats.laneLine, dividerX, 0.028, zMid, curved, false);
    }

    for (const side of [-1, 1]) {
      addLongCurvedMesh(
        chunk,
        geo.curbGeo,
        curbMat,
        side * (halfW + 0.14),
        0.12,
        zMid,
        curved,
        true,
      );
    }
  } else {
    const postLen = CHUNK_LEN - TRANSITION_LEN;
    const zTransMid = chunk.zStart - TRANSITION_LEN * 0.5;
    const zPostMid = chunk.zStart - TRANSITION_LEN - postLen * 0.5;

    addLongCurvedMesh(chunk, geo.trackPreTrans[3], trackMat, 0, 0, zTransMid, curved, true);
    addLongCurvedMesh(
      chunk,
      expanding ? geo.flareExpandRight : geo.flareShrinkRight,
      trackMat,
      0,
      0,
      chunk.zStart,
      curved,
      true,
    );
    addLongCurvedMesh(
      chunk,
      expanding ? geo.flareExpandLeft : geo.flareShrinkLeft,
      trackMat,
      0,
      0,
      chunk.zStart,
      curved,
      true,
    );
    addLongCurvedMesh(chunk, geo.trackPostTrans[lc], trackMat, 0, 0, zPostMid, curved, true);

    for (let i = 0; i < 2; i++) {
      const dividerX = (i - 0.5) * LANE_SPACING;
      addLongCurvedMesh(chunk, geo.laneLineGeo, mats.laneLine, dividerX, 0.028, zMid, curved, false);
    }
    if (lc === 5) {
      for (const dividerX of [-1.5 * LANE_SPACING, 1.5 * LANE_SPACING]) {
        addLongCurvedMesh(
          chunk,
          geo.laneLinePostGeo,
          mats.laneLine,
          dividerX,
          0.028,
          zPostMid,
          curved,
          false,
        );
      }
    }

    const flareAngle = Math.atan2(hw5 - hw3, TRANSITION_LEN);
    const flareMidX = (hw3 + hw5) * 0.5 + 0.14;
    const transYaw = getRoadYaw(zTransMid);
    for (const side of [-1, 1]) {
      const flareCurb = new THREE.Mesh(geo.flareCurbGeo, curbMat);
      flareCurb.position.set(getRoadCenterX(zTransMid) + side * flareMidX, 0.14, zTransMid);
      flareCurb.rotation.y =
        transYaw +
        (expanding
          ? (side > 0 ? -flareAngle : flareAngle)
          : (side > 0 ? flareAngle : -flareAngle));
      flareCurb.receiveShadow = true;
      chunk.group.add(flareCurb);

      addLongCurvedMesh(
        chunk,
        geo.curbPostGeo,
        curbMat,
        side * (halfW + 0.14),
        0.12,
        zPostMid,
        curved,
        true,
      );
    }

    addTransitionGate(chunk, prevLaneCount, worldId, geo, mats);
  }

  // Coral Canyon stepping stones
  if (worldId === 'coral') {
    const stepMats = [mats.coralStepA, mats.coralStepB, mats.coralStepC];
    for (let lane = 0; lane < lc; lane++) {
      const lx = getLaneX(lane, lc);
      for (let row = 0; row < 3; row++) {
        const sz = chunk.zStart - 3.6 - row * 8.4 - (lane % 2) * 1.1;
        if (isTrans && (lane === 0 || lane === lc - 1) && row === 0) continue;
        const stone = new THREE.Mesh(
          geo.coralStepStone,
          stepMats[(row + lane + chunk.index) % stepMats.length],
        );
        stone.position.set(
          getRoadCenterX(sz) + lx + (((row + lane) % 3) - 1) * 0.08,
          -0.06,
          sz,
        );
        stone.rotation.y = getRoadYaw(sz) + (((row * 7 + lane) % 5) - 2) * 0.04;
        chunk.group.add(stone);
      }
    }
  }

  // Side terrain banks
  const sideClearanceW = isTrans ? hw5 : halfW;
  const sideMat = worldId === 'metro' ? mats.metroSidewalk : mats.grassTop;
  for (const side of [-1, 1]) {
    addLongCurvedMesh(
      chunk,
      geo.sideBank,
      sideMat,
      side * (sideClearanceW + 7.25),
      -0.46,
      zMid,
      curved,
      true,
    );
  }

  if (chunk.index % 3 === 1) {
    const beam = new THREE.Mesh(geo.sunbeamPlane, mats.sunbeamMat);
    beam.position.set(getRoadCenterX(zMid) - 2.5, 9.2, zMid);
    beam.rotation.z = -0.35;
    beam.rotation.y = 0.2 + getRoadYaw(zMid);
    chunk.group.add(beam);
  }

  const fenceId: StudioAssetId =
    worldId === 'metro' ? 'fence_metal_city' : 'fence_wood';
  for (const side of [-1, 1]) {
    const fz = zMid + (side > 0 ? 4.5 : -4.5);
    const fence = assets.cloneAsset(fenceId);
    fence.position.set(getRoadCenterX(fz) + side * (halfW + 0.55), 0.42, fz);
    fence.rotation.y = getRoadYaw(fz) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    fence.scale.set(1.25, 1.05, 1.05);
    chunk.group.add(fence);
  }

  // SPD Store roadside signboard within every 2 minutes of distance (~1,768m max; first at chunk 3)
  const hasSignboard = chunk.index >= 3 && (chunk.index - 3) % 68 === 0;
  const signSide: -1 | 1 = Math.floor((chunk.index - 3) / 68) % 2 === 0 ? 1 : -1;
  if (hasSignboard) {
    addRoadsideSignboard(chunk, signSide, zMid, sideClearanceW, geo, mats);
  }

  if (worldId === 'jungle') {
    addLongCurvedMesh(
      chunk,
      geo.riverPlane,
      mats.water,
      halfW + 14.5,
      -0.95,
      zMid,
      curved,
      false,
    );

    const jungleTrees: StudioAssetId[] = [
      'tree_palm',
      'tree_oak_spring',
      'tree_acacia',
      'tree_bush_berry',
    ];
    for (const side of [-1, 1]) {
      const tz = chunk.zStart - (side < 0 ? 6.5 : 18.5);
      if (!hasSignboard || side !== signSide) {
        const treeId = jungleTrees[(chunk.index + (side > 0 ? 2 : 0)) % jungleTrees.length];
        const tree = assets.cloneAsset(treeId);
        tree.position.set(getRoadCenterX(tz) + side * (halfW + 2.8), 0.42, tz);
        tree.rotation.y = ((chunk.index + (side > 0 ? 1 : 0)) * 1.1) % (Math.PI * 2);
        tree.scale.setScalar(treeId === 'tree_bush_berry' ? 1.35 : 1.08);
        chunk.group.add(tree);
      }

      const fz = tz + (side > 0 ? 5.0 : -5.0);
      const foliageId: StudioAssetId =
        (chunk.index + (side > 0 ? 1 : 0)) % 3 === 0
          ? 'grass_flowers'
          : (chunk.index + (side > 0 ? 1 : 0)) % 3 === 1
            ? 'grass_tuft'
            : 'grass_tall_reeds';
      const foliage = assets.cloneAsset(foliageId);
      foliage.position.set(getRoadCenterX(fz) + side * (halfW + 1.35), 0.42, fz);
      foliage.scale.setScalar(1.25);
      chunk.group.add(foliage);
    }

    const structSide: -1 | 1 = hasSignboard
      ? (-signSide as -1 | 1)
      : chunk.index % 2 === 0
        ? -1
        : 1;
    const structId: StudioAssetId = chunk.index % 3 === 0 ? 'hut_village' : 'tea_stall';
    const hut = assets.cloneAsset(structId);
    hut.position.set(getRoadCenterX(zMid) + structSide * (halfW + 6.5), 0.42, zMid);
    hut.rotation.y = getRoadYaw(zMid) + (structSide > 0 ? -Math.PI / 2 : Math.PI / 2);
    hut.scale.setScalar(1.15);
    chunk.group.add(hut);

    if (chunk.index % 2 === 0 && !hasSignboard) {
      const cliff = assets.cloneAsset('rock_cliff');
      cliff.position.set(getRoadCenterX(zMid) - structSide * (halfW + 7.2), 0.42, zMid);
      cliff.scale.setScalar(1.5);
      chunk.group.add(cliff);
    } else {
      const mush = buildGlowingMushroom(
        getRoadCenterX(zMid) - structSide * (halfW + 1.25),
        0.42,
        zMid,
        chunk.index % 4 === 1,
        geo,
        mats,
      );
      chunk.group.add(mush);
    }
  } else if (worldId === 'coral') {
    const coralTrees: StudioAssetId[] = [
      'tree_sakura',
      'tree_oak_autumn',
      'tree_acacia',
      'tree_bush_berry',
    ];
    for (const side of [-1, 1]) {
      const pz = chunk.zStart - (side < 0 ? 7.5 : 18.0);
      const cz = zMid + side * 3.5;
      if (!hasSignboard || side !== signSide) {
        const cliff = new THREE.Mesh(geo.cliffWall, mats.coralStone);
        cliff.position.set(getRoadCenterX(cz) + side * (halfW + 8.0), -0.5, cz);
        cliff.scale.set(1.05, 0.92 + (chunk.index % 2) * 0.2, 1.35);
        cliff.rotation.y = chunk.index * 0.7;
        chunk.group.add(cliff);

        const treeId = coralTrees[(chunk.index + (side > 0 ? 1 : 0)) % coralTrees.length];
        const tree = assets.cloneAsset(treeId);
        tree.position.set(getRoadCenterX(pz) + side * (halfW + 2.3), 0.42, pz);
        tree.rotation.y = chunk.index * 0.9;
        tree.scale.setScalar(treeId === 'tree_bush_berry' ? 1.25 : 0.98);
        chunk.group.add(tree);
      }

      const fz = pz - 4.2;
      const flowers = assets.cloneAsset(side > 0 ? 'grass_flowers' : 'grass_tuft');
      flowers.position.set(getRoadCenterX(fz) + side * (halfW + 1.25), 0.42, fz);
      flowers.scale.setScalar(1.2);
      chunk.group.add(flowers);
    }

    if (chunk.index % 2 === 0) {
      const arch = new THREE.Mesh(geo.archTorus, mats.coralStone);
      arch.position.set(getRoadCenterX(zMid), 4.4, zMid);
      arch.rotation.y = getRoadYaw(zMid);
      arch.scale.set(trackWidth / 8.15, 1.0, 1.0);
      chunk.group.add(arch);

      const cl = new THREE.Group();
      cl.position.set(
        getRoadCenterX(zMid) + (chunk.index % 4 === 0 ? -1 : 1) * (halfW + 1.5),
        10.2,
        zMid,
      );
      const p1 = new THREE.Mesh(geo.cloudPuff, mats.cloud);
      const p2 = new THREE.Mesh(geo.cloudPuff, mats.cloud);
      p2.position.set(-1.5, -0.35, 0.2);
      p2.scale.setScalar(0.75);
      cl.add(p1, p2);
      chunk.group.add(cl);
    } else {
      const sSide: -1 | 1 = hasSignboard
        ? (-signSide as -1 | 1)
        : chunk.index % 4 === 1
          ? 1
          : -1;
      const propId: StudioAssetId = chunk.index % 3 === 1 ? 'tea_stall' : 'rock_cliff';
      const prop = assets.cloneAsset(propId);
      prop.position.set(getRoadCenterX(zMid) + sSide * (halfW + 5.1), 0.42, zMid);
      prop.rotation.y = getRoadYaw(zMid) + (sSide > 0 ? -Math.PI / 2 : Math.PI / 2);
      prop.scale.setScalar(propId === 'rock_cliff' ? 1.35 : 1.12);
      chunk.group.add(prop);
    }
  } else {
    const metroTrees: StudioAssetId[] = [
      'tree_pine_tall',
      'tree_pine_snow',
      'tree_oak_spring',
      'tree_sakura',
    ];
    const bChoices: StudioAssetId[] = ['building_shop', 'building_city', 'building_tower'];
    for (const side of [-1, 1]) {
      const pz = chunk.zStart - (side < 0 ? 7.0 : 18.0);
      if (!hasSignboard || side !== signSide) {
        const treeId = metroTrees[(chunk.index + (side > 0 ? 2 : 0)) % metroTrees.length];
        const tree = assets.cloneAsset(treeId);
        tree.position.set(getRoadCenterX(pz) + side * (halfW + 2.0), 0.42, pz);
        tree.scale.setScalar(0.95);
        chunk.group.add(tree);
      }

      const sz = pz - 4.5;
      const shrub = assets.cloneAsset(side > 0 ? 'grass_flowers' : 'tree_bush_berry');
      shrub.position.set(getRoadCenterX(sz) + side * (halfW + 1.2), 0.42, sz);
      shrub.scale.setScalar(0.95);
      chunk.group.add(shrub);

      const lz = zMid + side * 3.0;
      const lx = getRoadCenterX(lz) + side * (halfW + 0.7);
      const pole = new THREE.Mesh(geo.lampPole, mats.boulder);
      pole.position.set(lx, 2.2, lz);
      const bulb = new THREE.Mesh(geo.lampBulb, mats.coinGold);
      bulb.position.set(lx, 4.15, lz);
      chunk.group.add(pole, bulb);
    }

    const bSide: -1 | 1 = hasSignboard
      ? (-signSide as -1 | 1)
      : chunk.index % 2 === 0
        ? -1
        : 1;
    const bId = bChoices[chunk.index % bChoices.length];
    const bldg = assets.cloneAsset(bId);
    bldg.position.set(getRoadCenterX(zMid) + bSide * (halfW + 6.4), 0.42, zMid);
    bldg.rotation.y = getRoadYaw(zMid) + (bSide > 0 ? -Math.PI / 2 : Math.PI / 2);
    bldg.scale.setScalar(1.08);
    chunk.group.add(bldg);
  }
}

function pickUniqueLanes(lc: LaneCount, seed: number, count: number): number[] {
  const lanes: number[] = [];
  for (let i = 0; i < lc; i++) lanes.push(i);
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = Math.abs((seed * 17 + i * 31) % (i + 1));
    const tmp = lanes[i];
    lanes[i] = lanes[j];
    lanes[j] = tmp;
  }
  return lanes.slice(0, Math.min(count, lc));
}

export function buildTrackChunk(
  index: number,
  worldId: WorldId,
  assets: StudioAssetLibrary,
  geo: WorldGeoPool,
  mats: GameMaterials,
): TrackChunk {
  const laneCount = getLaneCountForChunk(index, worldId);
  const prevLaneCount = index > 0 ? getLaneCountForChunk(index - 1, worldId) : laneCount;
  const isLaneTransition = laneCount !== prevLaneCount;

  const zStart = -index * CHUNK_LEN;
  const zEnd = zStart - CHUNK_LEN;
  const chunk: TrackChunk = {
    index,
    laneCount,
    zStart,
    zEnd,
    group: new THREE.Group(),
    obstacles: [],
    collectibles: [],
    disposables: [],
  };

  decorateChunkScenery(chunk, prevLaneCount, worldId, assets, geo, mats);

  if (index === 0) {
    for (let i = 0; i < 4; i++) {
      const c = buildCoinMesh(assets, 0, 0.72, -6 - i * 4.5);
      chunk.group.add(c.mesh);
      chunk.collectibles.push(c);
    }
    return chunk;
  }

  // Keep front 6.8m clear on lane-count transition gates so hero glides smoothly through
  const frontShift = isLaneTransition ? 6.8 : 0;

  const lanes = pickUniqueLanes(
    laneCount,
    index * 13 + (worldId === 'coral' ? 5 : worldId === 'metro' ? 9 : 1),
    laneCount,
  );
  const safeLane = lanes[0];
  const obsLanes = lanes.slice(1);

  const pattern =
    (index * 7 + (worldId === 'coral' ? 2 : worldId === 'metro' ? 4 : 0)) % 6;

  // Coin line along safe lane (reduced density for cleaner pacing)
  const safeX = getLaneX(safeLane, laneCount);
  for (let i = 0; i < 3; i++) {
    const cz = zStart - 5 - frontShift - i * 5.6;
    const c = buildCoinMesh(assets, safeX, 0.72, cz);
    chunk.group.add(c.mesh);
    chunk.collectibles.push(c);
  }

  // Place studio obstacles in non-safe lanes (cleanly spaced from chunk borders & transition gates)
  obsLanes.forEach((lane, idx) => {
    const roll = (pattern + idx + index) % 6;
    if (roll === 0) {
      if (worldId === 'metro') {
        addStudioTrainCar(chunk, lane, zStart - 17.8, idx % 2 === 0, assets);
      } else if (worldId === 'coral') {
        addStudioContainer(chunk, lane, zStart - 17.6, idx % 2 === 0, assets);
      } else {
        addPillarAndOptionalRamp(
          chunk,
          lane,
          zStart - 18.2,
          idx % 2 === 0,
          worldId,
          assets,
          geo,
          mats,
        );
      }
    } else if (roll === 1) {
      addLowBarrier(chunk, lane, zStart - 11.2 - frontShift, assets);
    } else if (roll === 2) {
      addHighGate(chunk, lane, zStart - 14.5 - frontShift, assets);
    } else if (roll === 3) {
      addHighGate(chunk, lane, zStart - 9.2 - frontShift, assets);
      addLowBarrier(chunk, lane, zStart - 19.2, assets);
    } else if (roll === 4) {
      if (idx === 0) {
        addStudioContainer(chunk, lane, zStart - 17.6, true, assets);
      } else {
        addStudioTrainCar(chunk, lane, zStart - 17.8, false, assets);
      }
    } else if (!isLaneTransition) {
      addRollingObstacle(
        chunk,
        lane,
        zStart - 21.5,
        worldId === 'coral' ? 'boulder' : 'barrel',
        assets,
        geo,
        mats,
      );
    } else {
      addHighGate(chunk, lane, zStart - 14.5 - frontShift, assets);
    }
  });

  if (!isLaneTransition && index > 1 && laneCount >= 3 && index % 3 === 2) {
    addHighGate(chunk, safeLane, zStart - 14.5, assets);
  } else if (!isLaneTransition && index > 1 && index % 4 === 1) {
    addLowBarrier(chunk, safeLane, zStart - 13.0, assets);
  }

  // Wide-spaced Special Powers (~234m apart), Phonk Music Tokens (~364m apart) & Giftboxes (~286m apart)
  const hasMusicToken = index >= 3 && (index - 3) % 14 === 0;
  const hasPowerUp = !hasMusicToken && index >= 6 && (index - 6) % 9 === 0;
  const hasGiftbox = !hasMusicToken && !hasPowerUp && index >= 10 && (index - 10) % 11 === 0;

  if (hasMusicToken) {
    const mt = buildMusicTokenMesh(assets, safeX, 1.05, zStart - 5.8 - frontShift);
    chunk.group.add(mt.mesh);
    chunk.collectibles.push(mt);
  } else if (hasPowerUp) {
    const puTypes: PowerUpType[] = ['magnet', 'sneakers', 'jetpack', 'multiplier'];
    const puIndex = Math.floor((index - 6) / 9);
    const pu = buildPowerUpMesh(
      puTypes[puIndex % puTypes.length],
      assets,
      safeX,
      1.02,
      zStart - 9.0 - frontShift,
    );
    chunk.group.add(pu.mesh);
    chunk.collectibles.push(pu);
  } else if (hasGiftbox) {
    const gb = buildGiftboxMesh(assets, safeX, 0.25, zStart - 10.5 - frontShift);
    chunk.group.add(gb.mesh);
    chunk.collectibles.push(gb);
  }

  // High sky coins for Jetpack flights
  if (hasPowerUp || (index > 6 && (index - 7) % 9 === 0)) {
    const skyLane = (safeLane + 1) % laneCount;
    const skyX = getLaneX(skyLane, laneCount);
    for (let i = 0; i < 3; i++) {
      const sc = buildCoinMesh(assets, skyX, 6.25, zStart - 5 - i * 6.5);
      chunk.group.add(sc.mesh);
      chunk.collectibles.push(sc);
    }
  }

  // Optimization: compute static transforms once and freeze matrixAutoUpdate on static geometry
  const dynamicRoots = new Set<THREE.Object3D>();
  for (const c of chunk.collectibles) dynamicRoots.add(c.mesh);
  for (const obs of chunk.obstacles) {
    if (obs.rollingSpeed) {
      dynamicRoots.add(obs.mesh);
      if (obs.rollMesh) dynamicRoots.add(obs.rollMesh);
    }
  }

  chunk.group.updateMatrixWorld(true);
  chunk.group.matrixAutoUpdate = false;
  const freezeStatic = (obj: THREE.Object3D) => {
    if (dynamicRoots.has(obj)) return;
    if (obj !== chunk.group) {
      obj.matrixAutoUpdate = false;
    }
    for (let i = 0; i < obj.children.length; i++) {
      freezeStatic(obj.children[i]);
    }
  };
  freezeStatic(chunk.group);

  return chunk;
}
