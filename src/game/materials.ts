import * as THREE from 'three';
import type { ProceduralTextures } from './textures';

/**
 * Adds a warm stylized Fresnel rim-light boost to MeshStandardMaterial / MeshPhysicalMaterial
 * so clay/toybox 3D silhouettes pop like high-end mobile cartoon renderers.
 */
export function applyToyboxRimShader(
  mat: THREE.MeshStandardMaterial,
  rimColorHex: number,
  strength = 0.28,
): void {
  const rimCol = new THREE.Color(rimColorHex);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: rimCol };
    shader.uniforms.uRimStrength = { value: strength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        uniform float uRimStrength;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `float rimTerm = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
        gl_FragColor.rgb += uRimColor * rimTerm * uRimStrength;
        #include <dithering_fragment>`,
      );
  };
}

export interface GameMaterials {
  jungleTrack: THREE.MeshStandardMaterial;
  coralTrack: THREE.MeshStandardMaterial;
  metroTrack: THREE.MeshStandardMaterial;
  grassTop: THREE.MeshStandardMaterial;
  templePillar: THREE.MeshStandardMaterial;
  coralStone: THREE.MeshStandardMaterial;
  coralStepA: THREE.MeshStandardMaterial;
  coralStepB: THREE.MeshStandardMaterial;
  coralStepC: THREE.MeshStandardMaterial;
  metroBuildingA: THREE.MeshStandardMaterial;
  metroBuildingB: THREE.MeshStandardMaterial;
  metroRoof: THREE.MeshStandardMaterial;
  metroWindow: THREE.MeshStandardMaterial;
  metroSidewalk: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  barrierRed: THREE.MeshStandardMaterial;
  barrierWhite: THREE.MeshStandardMaterial;
  signBlue: THREE.MeshPhysicalMaterial;
  boulder: THREE.MeshStandardMaterial;
  coinGold: THREE.MeshPhysicalMaterial;
  treeBark: THREE.MeshStandardMaterial;
  canopyGreen: THREE.MeshPhysicalMaterial;
  canopyLime: THREE.MeshPhysicalMaterial;
  pineGreen: THREE.MeshPhysicalMaterial;
  appleRed: THREE.MeshPhysicalMaterial;
  mushroomCyan: THREE.MeshPhysicalMaterial;
  mushroomOrange: THREE.MeshPhysicalMaterial;
  mushroomSpots: THREE.MeshStandardMaterial;
  cloud: THREE.MeshPhysicalMaterial;
  water: THREE.MeshPhysicalMaterial;
  hoverboardDeck: THREE.MeshStandardMaterial;
  thrusterGlow: THREE.MeshPhysicalMaterial;
  powerMagnet: THREE.MeshPhysicalMaterial;
  powerSneakers: THREE.MeshPhysicalMaterial;
  powerJetpack: THREE.MeshPhysicalMaterial;
  powerMultiplier: THREE.MeshPhysicalMaterial;
  sunbeamMat: THREE.MeshBasicMaterial;
  laneLine: THREE.MeshBasicMaterial;
  trackCurb: THREE.MeshStandardMaterial;
  spdBannerMat: THREE.MeshStandardMaterial;
  signboardFrameMat: THREE.MeshStandardMaterial;
  signboardTrimMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createGameMaterials(tex: ProceduralTextures): GameMaterials {
  const jungleTrack = new THREE.MeshStandardMaterial({
    map: tex.jungleTrack,
    color: 0x6f4ea8,
    roughness: 0.44,
    metalness: 0.24,
    envMapIntensity: 0.65,
  });

  const coralTrack = new THREE.MeshStandardMaterial({
    map: tex.coralTrack,
    color: 0x7c4899,
    roughness: 0.42,
    metalness: 0.26,
    envMapIntensity: 0.7,
  });

  const metroTrack = new THREE.MeshStandardMaterial({
    map: tex.metroTrack,
    color: 0x6852a8,
    roughness: 0.36,
    metalness: 0.34,
    envMapIntensity: 0.85,
  });

  const grassTop = new THREE.MeshStandardMaterial({
    map: tex.grassFlowers,
    color: 0x4d2a7a,
    emissive: 0x16062c,
    emissiveIntensity: 0.45,
    roughness: 0.76,
    metalness: 0.08,
    envMapIntensity: 0.35,
  });

  const templePillar = new THREE.MeshStandardMaterial({
    map: tex.templePillar,
    bumpMap: tex.templePillarBump,
    bumpScale: 0.09,
    color: 0x6a558f,
    emissive: 0x1d0936,
    emissiveIntensity: 0.35,
    roughness: 0.48,
    metalness: 0.25,
  });
  applyToyboxRimShader(templePillar, 0xc084fc, 0.42);

  const coralStone = new THREE.MeshStandardMaterial({
    map: tex.coralStone,
    color: 0x7e4280,
    emissive: 0x24082c,
    emissiveIntensity: 0.38,
    roughness: 0.46,
    metalness: 0.22,
  });
  applyToyboxRimShader(coralStone, 0xf472b6, 0.46);

  const coralStepA = new THREE.MeshStandardMaterial({
    color: 0xff2e88,
    emissive: 0xd10063,
    emissiveIntensity: 0.55,
    roughness: 0.34,
    metalness: 0.28,
  });
  applyToyboxRimShader(coralStepA, 0xff9bd2, 0.42);

  const coralStepB = new THREE.MeshStandardMaterial({
    color: 0x5c36b5,
    emissive: 0x2b106e,
    emissiveIntensity: 0.48,
    roughness: 0.38,
    metalness: 0.32,
  });
  applyToyboxRimShader(coralStepB, 0xa78bfa, 0.4);

  const coralStepC = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x007b99,
    emissiveIntensity: 0.52,
    roughness: 0.28,
    metalness: 0.38,
  });
  applyToyboxRimShader(coralStepC, 0x99f6ff, 0.42);

  const metroBuildingA = new THREE.MeshStandardMaterial({
    color: 0x261447,
    emissive: 0x100524,
    emissiveIntensity: 0.4,
    roughness: 0.45,
    metalness: 0.38,
  });
  applyToyboxRimShader(metroBuildingA, 0xc084fc, 0.3);
  const metroBuildingB = new THREE.MeshStandardMaterial({
    color: 0x181c45,
    emissive: 0x070a26,
    emissiveIntensity: 0.4,
    roughness: 0.42,
    metalness: 0.42,
  });
  applyToyboxRimShader(metroBuildingB, 0x38bdf8, 0.3);
  const metroRoof = new THREE.MeshStandardMaterial({
    color: 0x6b21a8,
    emissive: 0x3b0764,
    emissiveIntensity: 0.45,
    roughness: 0.4,
    metalness: 0.32,
  });
  const metroWindow = new THREE.MeshStandardMaterial({
    color: 0xf0abfc,
    emissive: 0xd946ef,
    emissiveIntensity: 1.25,
    roughness: 0.14,
    metalness: 0.25,
  });
  const metroSidewalk = new THREE.MeshStandardMaterial({
    color: 0x2b1a4a,
    roughness: 0.56,
    metalness: 0.22,
  });

  const wood = new THREE.MeshStandardMaterial({
    map: tex.wood,
    bumpMap: tex.woodBump,
    bumpScale: 0.06,
    color: 0x704d8c,
    roughness: 0.62,
    metalness: 0.12,
  });

  const barrierRed = new THREE.MeshStandardMaterial({
    color: 0xff2266,
    emissive: 0xe6004c,
    emissiveIntensity: 0.72,
    roughness: 0.24,
    metalness: 0.32,
  });
  applyToyboxRimShader(barrierRed, 0xff99bb, 0.55);

  const barrierWhite = new THREE.MeshStandardMaterial({
    color: 0xf3e8ff,
    emissive: 0xa855f7,
    emissiveIntensity: 0.32,
    roughness: 0.22,
    metalness: 0.18,
  });

  const signBlue = new THREE.MeshPhysicalMaterial({
    color: 0x00e5ff,
    emissive: 0x0099cc,
    emissiveIntensity: 0.88,
    roughness: 0.18,
    metalness: 0.28,
    clearcoat: 0.9,
  });

  const boulder = new THREE.MeshStandardMaterial({
    color: 0x453263,
    emissive: 0x1a0930,
    emissiveIntensity: 0.28,
    roughness: 0.58,
    metalness: 0.22,
  });
  applyToyboxRimShader(boulder, 0xa855f7, 0.38);

  const coinGold = new THREE.MeshPhysicalMaterial({
    color: 0xffe042,
    emissive: 0xc27b00,
    emissiveIntensity: 0.75,
    roughness: 0.1,
    metalness: 0.95,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.35,
  });

  const treeBark = new THREE.MeshStandardMaterial({
    color: 0x855233,
    bumpMap: tex.woodBump,
    bumpScale: 0.04,
    roughness: 0.88,
    metalness: 0.02,
  });

  const canopyGreen = new THREE.MeshPhysicalMaterial({
    color: 0x5c229e,
    emissive: 0x230847,
    emissiveIntensity: 0.42,
    roughness: 0.48,
    metalness: 0.08,
    sheen: 0.55,
    sheenColor: new THREE.Color(0xc084fc),
  });
  applyToyboxRimShader(canopyGreen, 0xc084fc, 0.4);

  const canopyLime = new THREE.MeshPhysicalMaterial({
    color: 0x8b2fc9,
    emissive: 0x3b0a66,
    emissiveIntensity: 0.46,
    roughness: 0.46,
    metalness: 0.1,
    sheen: 0.55,
    sheenColor: new THREE.Color(0xf0abfc),
  });
  applyToyboxRimShader(canopyLime, 0xf0abfc, 0.42);

  const pineGreen = new THREE.MeshPhysicalMaterial({
    color: 0x2d1a69,
    emissive: 0x110638,
    emissiveIntensity: 0.36,
    roughness: 0.52,
    metalness: 0.12,
    sheen: 0.45,
    sheenColor: new THREE.Color(0x38bdf8),
  });
  applyToyboxRimShader(pineGreen, 0x38bdf8, 0.38);

  const appleRed = new THREE.MeshPhysicalMaterial({
    color: 0xff2a85,
    emissive: 0x990047,
    emissiveIntensity: 0.55,
    roughness: 0.2,
    metalness: 0.1,
    clearcoat: 0.9,
  });

  const mushroomCyan = new THREE.MeshPhysicalMaterial({
    color: 0x00f5ff,
    emissive: 0x0099bb,
    emissiveIntensity: 0.9,
    roughness: 0.18,
    metalness: 0.12,
    clearcoat: 0.9,
  });

  const mushroomOrange = new THREE.MeshPhysicalMaterial({
    color: 0xd946ef,
    emissive: 0x9333ea,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.1,
    clearcoat: 0.85,
  });

  const mushroomSpots = new THREE.MeshStandardMaterial({
    color: 0xfff0ff,
    emissive: 0xe879f9,
    emissiveIntensity: 0.65,
    roughness: 0.32,
  });

  const cloud = new THREE.MeshPhysicalMaterial({
    color: 0x3b1866,
    emissive: 0x220842,
    emissiveIntensity: 0.35,
    roughness: 0.84,
    metalness: 0.0,
    sheen: 0.65,
    sheenColor: new THREE.Color(0xd946ef),
  });
  applyToyboxRimShader(cloud, 0xe879f9, 0.42);

  const water = new THREE.MeshPhysicalMaterial({
    map: tex.water,
    color: 0x4c1d95,
    emissive: 0x2e1065,
    emissiveIntensity: 0.55,
    roughness: 0.06,
    metalness: 0.38,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.25,
  });

  const hoverboardDeck = new THREE.MeshStandardMaterial({
    map: tex.hoverboard,
    roughness: 0.3,
    metalness: 0.28,
  });

  const thrusterGlow = new THREE.MeshPhysicalMaterial({
    color: 0x4ff5ff,
    emissive: 0x1ac8ff,
    emissiveIntensity: 1.15,
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 1.0,
  });

  const makePowerMat = (hex: number) =>
    new THREE.MeshPhysicalMaterial({
      color: hex,
      emissive: hex,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.38,
      clearcoat: 0.9,
    });
  const powerMagnet = makePowerMat(0xff3b7f);
  const powerSneakers = makePowerMat(0x2ec7ff);
  const powerJetpack = makePowerMat(0xff9429);
  const powerMultiplier = makePowerMat(0xffe033);

  const sunbeamMat = new THREE.MeshBasicMaterial({
    map: tex.sunbeam,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const laneLine = new THREE.MeshBasicMaterial({
    color: 0xe879f9,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const trackCurb = new THREE.MeshStandardMaterial({
    color: 0xc084fc,
    emissive: 0x9333ea,
    emissiveIntensity: 0.85,
    roughness: 0.28,
    metalness: 0.42,
    envMapIntensity: 0.6,
  });

  const spdBannerMat = new THREE.MeshStandardMaterial({
    map: tex.spdBanner,
    emissiveMap: tex.spdBanner,
    emissive: 0xffffff,
    emissiveIntensity: 0.95,
    roughness: 0.3,
    metalness: 0.08,
  });

  const signboardFrameMat = new THREE.MeshStandardMaterial({
    color: 0x160b29,
    roughness: 0.32,
    metalness: 0.78,
  });

  const signboardTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe879f9,
    emissive: 0xc026d3,
    emissiveIntensity: 1.25,
    roughness: 0.2,
    metalness: 0.35,
  });

  const all: THREE.Material[] = [
    jungleTrack,
    coralTrack,
    metroTrack,
    grassTop,
    templePillar,
    coralStone,
    coralStepA,
    coralStepB,
    coralStepC,
    metroBuildingA,
    metroBuildingB,
    metroRoof,
    metroWindow,
    metroSidewalk,
    wood,
    barrierRed,
    barrierWhite,
    signBlue,
    boulder,
    coinGold,
    treeBark,
    canopyGreen,
    canopyLime,
    pineGreen,
    appleRed,
    mushroomCyan,
    mushroomOrange,
    mushroomSpots,
    cloud,
    water,
    hoverboardDeck,
    thrusterGlow,
    powerMagnet,
    powerSneakers,
    powerJetpack,
    powerMultiplier,
    sunbeamMat,
    laneLine,
    trackCurb,
    spdBannerMat,
    signboardFrameMat,
    signboardTrimMat,
  ];

  return {
    jungleTrack,
    coralTrack,
    metroTrack,
    grassTop,
    templePillar,
    coralStone,
    coralStepA,
    coralStepB,
    coralStepC,
    metroBuildingA,
    metroBuildingB,
    metroRoof,
    metroWindow,
    metroSidewalk,
    wood,
    barrierRed,
    barrierWhite,
    signBlue,
    boulder,
    coinGold,
    treeBark,
    canopyGreen,
    canopyLime,
    pineGreen,
    appleRed,
    mushroomCyan,
    mushroomOrange,
    mushroomSpots,
    cloud,
    water,
    hoverboardDeck,
    thrusterGlow,
    powerMagnet,
    powerSneakers,
    powerJetpack,
    powerMultiplier,
    sunbeamMat,
    laneLine,
    trackCurb,
    spdBannerMat,
    signboardFrameMat,
    signboardTrimMat,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
