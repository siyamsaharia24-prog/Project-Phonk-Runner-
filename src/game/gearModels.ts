import * as THREE from 'three';
import type { JetpackId, SkateboardId } from './types';

export interface GearUpdateState {
  throttle?: number;
  steer?: number;
  thrust?: number;
}

export interface GearModelOptions {
  isSoftwareGl?: boolean;
  withPlumes?: boolean;
}

export function createCircuitTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#031208';
  ctx.fillRect(0, 0, 512, 512);

  // Draw glowing PCB traces
  ctx.strokeStyle = '#00ff66';
  ctx.fillStyle = '#00ff66';
  for (let i = 0; i < 90; i++) {
    ctx.lineWidth = Math.random() > 0.7 ? 3 : 1.5;
    ctx.globalAlpha = 0.45 + Math.random() * 0.55;
    let x = Math.floor(Math.random() * 32) * 16;
    let y = Math.floor(Math.random() * 32) * 16;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      const dir = Math.floor(Math.random() * 4);
      const len = (1 + Math.floor(Math.random() * 4)) * 20;
      if (dir === 0) x += len;
      else if (dir === 1) x -= len;
      else if (dir === 2) y += len;
      else y -= len;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // IC Chip pads
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < 12; i++) {
    const cx = 60 + Math.random() * 390;
    const cy = 60 + Math.random() * 390;
    ctx.fillStyle = '#082414';
    ctx.fillRect(cx, cy, 24, 24);
    ctx.strokeRect(cx, cy, 24, 24);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCarbonTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#141619';
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = '#22262b';
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      if ((x + y) % 16 === 0) ctx.fillRect(x, y, 7, 4);
      else ctx.fillRect(x, y, 4, 7);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createHazardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d99b16';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#26282a';
  for (let i = -64; i < 320; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i - 16, 64);
    ctx.lineTo(i - 32, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createExhaustPlume(
  colorHex = 0x00e5ff,
  radius = 0.05,
  length = 0.35,
): THREE.Group {
  const group = new THREE.Group();

  const outerGeo = new THREE.ConeGeometry(radius, length, 16, 1, true);
  outerGeo.translate(0, -length / 2, 0);
  outerGeo.rotateX(Math.PI); // Point cone tip downward
  const outerMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const innerGeo = new THREE.ConeGeometry(radius * 0.45, length * 0.7, 12, 1, true);
  innerGeo.translate(0, -(length * 0.7) / 2, 0);
  innerGeo.rotateX(Math.PI);
  const innerMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  group.add(new THREE.Mesh(outerGeo, outerMat));
  group.add(new THREE.Mesh(innerGeo, innerMat));
  return group;
}

// Helper to create rounded deck Shape
function createDeckShape(
  length: number,
  width: number,
  waistPinch = 0,
  cutoutEnds = false,
): THREE.Shape {
  const hw = width / 2;
  const hl = length / 2;
  const s = new THREE.Shape();

  if (cutoutEnds) {
    // Drop-through longboard cutout silhouette
    s.moveTo(-hw * 0.55, -hl);
    s.lineTo(hw * 0.55, -hl);
    s.quadraticCurveTo(hw * 0.75, -hl * 0.82, hw * 0.5, -hl * 0.72);
    s.quadraticCurveTo(hw, -hl * 0.55, hw, 0);
    s.quadraticCurveTo(hw, hl * 0.55, hw * 0.5, hl * 0.72);
    s.quadraticCurveTo(hw * 0.75, hl * 0.82, hw * 0.55, hl);
    s.lineTo(-hw * 0.55, hl);
    s.quadraticCurveTo(-hw * 0.75, hl * 0.82, -hw * 0.5, hl * 0.72);
    s.quadraticCurveTo(-hw, hl * 0.55, -hw, 0);
    s.quadraticCurveTo(-hw, -hl * 0.55, -hw * 0.5, -hl * 0.72);
    s.quadraticCurveTo(-hw * 0.75, -hl * 0.82, -hw * 0.55, -hl);
  } else {
    s.moveTo(0, -hl);
    s.bezierCurveTo(hw, -hl, hw, -hl * 0.5, hw - waistPinch, 0);
    s.bezierCurveTo(hw, hl * 0.5, hw, hl, 0, hl);
    s.bezierCurveTo(-hw, hl, -hw, hl * 0.5, -hw + waistPinch, 0);
    s.bezierCurveTo(-hw, -hl * 0.5, -hw, -hl, 0, -hl);
  }
  return s;
}

// ==========================================
// 1. CYBER CIRCUIT LONGBOARD (Green)
// ==========================================
export function createCircuitLongboard(opts: GearModelOptions = {}): THREE.Group {
  const root = new THREE.Group();
  const deckGroup = new THREE.Group();
  root.add(deckGroup);

  const carbonTex = createCarbonTexture();
  const circuitTex = createCircuitTexture();

  const deckShape = createDeckShape(0.98, 0.26, 0, true);
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.006,
    bevelSegments: 3,
  });
  deckGeo.rotateX(-Math.PI / 2);

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d20,
    map: carbonTex,
    roughness: 0.4,
    metalness: 0.5,
  });
  const deck = new THREE.Mesh(deckGeo, carbonMat);
  deck.position.y = 0.095;
  deck.castShadow = true;
  deckGroup.add(deck);

  // Glowing PCB Top Insert
  const pcbGeo = new THREE.PlaneGeometry(0.18, 0.62);
  pcbGeo.rotateX(-Math.PI / 2);
  const pcbMat = new THREE.MeshStandardMaterial({
    map: circuitTex,
    emissiveMap: circuitTex,
    emissive: 0x00ff66,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.3,
  });
  const pcbTop = new THREE.Mesh(pcbGeo, pcbMat);
  pcbTop.position.y = 0.117;
  deckGroup.add(pcbTop);

  // Green Neon Perimeter Rim
  const pts = deckShape.getPoints(48).map((p) => new THREE.Vector3(p.x, 0.105, -p.y));
  const rimCurve = new THREE.CatmullRomCurve3(pts, true);
  const rimGeo = new THREE.TubeGeometry(rimCurve, 96, 0.0035, 6, true);
  const neonMat = new THREE.MeshStandardMaterial({
    color: 0x00ff66,
    emissive: 0x00ff66,
    emissiveIntensity: 3.0,
  });
  deckGroup.add(new THREE.Mesh(rimGeo, neonMat));

  // Drop-through Trucks & Translucent Glowing Wheels
  const wheels: THREE.Group[] = [];
  const wheelMat = new THREE.MeshPhysicalMaterial({
    color: 0x22ff88,
    transmission: opts.isSoftwareGl ? 0 : 0.82,
    transparent: Boolean(opts.isSoftwareGl),
    opacity: opts.isSoftwareGl ? 0.72 : 1,
    roughness: 0.15,
    ior: 1.48,
    thickness: 0.04,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x00ff66,
    emissive: 0x00ff66,
    emissiveIntensity: 3.5,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x111111,
    metalness: 0.85,
    roughness: 0.3,
  });

  [-0.39, 0.39].forEach((zPos) => {
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.09), metalMat);
    mount.position.set(0, 0.112, zPos);
    deckGroup.add(mount);

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.27, 12), metalMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.045, zPos);
    deckGroup.add(axle);

    [-0.13, 0.13].forEach((xPos) => {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(xPos, 0.045, zPos);

      const tire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.052, 24),
        wheelMat,
      );
      tire.rotation.z = Math.PI / 2;
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.022, 0.022, 0.054, 16),
        coreMat,
      );
      core.rotation.z = Math.PI / 2;

      wheelGroup.add(tire, core);
      root.add(wheelGroup);
      wheels.push(wheelGroup);
    });
  });

  root.userData.update = (dt: number, { throttle = 0.5, steer = 0 }: GearUpdateState = {}) => {
    wheels.forEach((w) => {
      w.rotation.x -= (2 + throttle * 20) * dt;
    });
    deckGroup.rotation.z = THREE.MathUtils.lerp(deckGroup.rotation.z, -steer * 0.15, dt * 8);
  };
  return root;
}

// ==========================================
// 2. TRANSLUCENT PLASMA HOVERBOARD (Cyan)
// ==========================================
export function createPlasmaHoverboard(opts: GearModelOptions = {}): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaadfff,
    transmission: opts.isSoftwareGl ? 0 : 0.85,
    transparent: Boolean(opts.isSoftwareGl),
    opacity: opts.isSoftwareGl ? 0.52 : 1,
    roughness: 0.1,
    ior: 1.5,
    clearcoat: 1.0,
    thickness: 0.03,
  });
  const deckGeo = new THREE.BoxGeometry(0.22, 0.02, 0.58);
  const deck = new THREE.Mesh(deckGeo, glassMat);
  deck.position.y = 0.18;
  body.add(deck);

  [-1, 1].forEach((dir) => {
    const kick = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.018, 0.16), glassMat);
    kick.position.set(0, 0.21, dir * 0.35);
    kick.rotation.x = dir * -0.35;
    body.add(kick);
  });

  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00e5ff,
    emissiveIntensity: 3.2,
  });
  const coreTube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 12), cyanMat);
  coreTube.rotation.x = Math.PI / 2;
  coreTube.position.y = 0.18;
  body.add(coreTube);

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x222831,
    metalness: 0.85,
    roughness: 0.3,
  });
  const conduit = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.52, 16), cyanMat);
  conduit.rotation.x = Math.PI / 2;
  conduit.position.y = 0.11;
  body.add(conduit);

  const plumes: THREE.Group[] = [];
  [-0.25, 0.25].forEach((zPos) => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.11), gunmetal);
    pod.position.set(0, 0.11, zPos);
    body.add(pod);

    [-0.06, 0.06].forEach((xPos) => {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.03, 12), gunmetal);
      nozzle.position.set(xPos, 0.08, zPos);
      body.add(nozzle);

      const plume = createExhaustPlume(0x00e5ff, 0.028, 0.16);
      plume.position.set(xPos, 0.065, zPos);
      body.add(plume);
      plumes.push(plume);
    });
  });

  let t = 0;
  root.userData.update = (dt: number, { throttle = 0.5, steer = 0 }: GearUpdateState = {}) => {
    t += dt * 4;
    body.position.y = Math.sin(t) * 0.025;
    body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, -steer * 0.22, dt * 8);
    body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, -throttle * 0.12, dt * 6);
    plumes.forEach((p) => {
      p.scale.y = 0.7 + throttle * 0.8 + Math.random() * 0.2;
    });
  };
  return root;
}

// ==========================================
// 3. IRIDESCENT NEON CRUISER (Red/Cyan RGB)
// ==========================================
export function createNeonCruiser(): THREE.Group {
  const root = new THREE.Group();
  const deckGroup = new THREE.Group();
  root.add(deckGroup);

  const shape = createDeckShape(0.88, 0.23, 0.01, false);
  const deckGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 3,
  });
  deckGeo.rotateX(-Math.PI / 2);

  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: 0x8be9fd,
    metalness: 0.7,
    roughness: 0.2,
    iridescence: 0.9,
    iridescenceIOR: 1.4,
  });
  const deck = new THREE.Mesh(deckGeo, pearlMat);
  deck.position.y = 0.095;
  deck.castShadow = true;
  deckGroup.add(deck);

  // Raised Rear Kicktail + Black Grip Pad
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.014, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 }),
  );
  tail.position.set(0, 0.135, 0.37);
  tail.rotation.x = -0.38;
  deckGroup.add(tail);

  // Red-Orange Neon Rim Tube
  const pts = shape.getPoints(48).map((p) => new THREE.Vector3(p.x, 0.115, -p.y));
  const rimCurve = new THREE.CatmullRomCurve3(pts, true);
  const neonRim = new THREE.Mesh(
    new THREE.TubeGeometry(rimCurve, 80, 0.0045, 8, true),
    new THREE.MeshStandardMaterial({
      color: 0xff3b1f,
      emissive: 0xff3b1f,
      emissiveIntensity: 3.0,
    }),
  );
  deckGroup.add(neonRim);

  // Trucks + Iridescent Chrome Wheels
  const wheels: THREE.Mesh[] = [];
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x181818,
    metalness: 0.8,
    roughness: 0.3,
  });
  const wheelMat = new THREE.MeshPhysicalMaterial({
    color: 0xa0f0ff,
    metalness: 0.9,
    roughness: 0.15,
    iridescence: 1.0,
  });

  [-0.28, 0.28].forEach((zPos, idx) => {
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(idx === 1 ? 0.02 : 0.01, idx === 1 ? 0.02 : 0.01, 0.24, 16),
      metalMat,
    );
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.045, zPos);
    deckGroup.add(axle);

    [-0.125, 0.125].forEach((xPos) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.056, 24), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(xPos, 0.045, zPos);
      root.add(w);
      wheels.push(w);
    });
  });

  root.userData.update = (dt: number, { throttle = 0.5, steer = 0 }: GearUpdateState = {}) => {
    wheels.forEach((w) => {
      w.rotation.x -= (2 + throttle * 20) * dt;
    });
    deckGroup.rotation.z = THREE.MathUtils.lerp(deckGroup.rotation.z, -steer * 0.16, dt * 8);
  };
  return root;
}

// ==========================================
// 4. COMPACT ENERGY HOVERBOARD (Amber/Gold)
// ==========================================
export function createEnergyHoverboard(): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const shape = createDeckShape(0.76, 0.32, 0.055, false);
  const slabGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 5,
  });
  slabGeo.rotateX(-Math.PI / 2);

  const graphiteMat = new THREE.MeshStandardMaterial({
    color: 0x353940,
    metalness: 0.65,
    roughness: 0.35,
  });
  const slab = new THREE.Mesh(slabGeo, graphiteMat);
  slab.position.y = 0.14;
  slab.castShadow = true;
  body.add(slab);

  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xff8800,
    emissive: 0xff7700,
    emissiveIntensity: 3.5,
  });
  const coreBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.44), amberMat);
  coreBar.position.y = 0.198;
  body.add(coreBar);

  const pts = shape.getPoints(48).map((p) => new THREE.Vector3(p.x * 1.07, 0.162, -p.y * 1.04));
  const seam = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 80, 0.004, 6, true),
    amberMat,
  );
  body.add(seam);

  [
    [-0.14, -0.24],
    [0.14, -0.24],
    [-0.14, 0.24],
    [0.14, 0.24],
  ].forEach(([x, z]) => {
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 16), graphiteMat);
    pod.scale.set(1.1, 0.75, 1.3);
    pod.position.set(x, 0.165, z);
    body.add(pod);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.004, 8, 24), amberMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 0.165, z);
    body.add(ring);
  });

  let t = 0;
  root.userData.update = (dt: number, { throttle = 0.5, steer = 0 }: GearUpdateState = {}) => {
    t += dt * 3.5;
    body.position.y = Math.sin(t) * 0.03;
    body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, -steer * 0.2, dt * 8);
    amberMat.emissiveIntensity = 2.8 + Math.sin(t * 2) * 0.6 + throttle * 1.0;
  };
  return root;
}

// ==========================================
// 5. DUAL-DUCTED ROTOR HOVERCRAFT (Aero-X)
// ==========================================
export function createRotorHovercraft(): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const blackComposite = new THREE.MeshStandardMaterial({
    color: 0x16181a,
    roughness: 0.45,
    metalness: 0.4,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xa6733c,
    roughness: 0.35,
    metalness: 0.2,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x888d94,
    metalness: 0.85,
    roughness: 0.25,
  });

  const rotors: THREE.Group[] = [];
  [-0.74, 0.74].forEach((zPos) => {
    const shroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.44, 0.18, 36, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x181a1c, side: THREE.DoubleSide, roughness: 0.5 }),
    );
    shroud.position.set(0, 0.2, zPos);
    body.add(shroud);

    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 12, 36), blackComposite);
    lip.rotation.x = Math.PI / 2;
    lip.position.set(0, 0.29, zPos);
    body.add(lip);

    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.01, 0.012), blackComposite);
      bar.position.set(0, 0.28, zPos + i * 0.14);
      body.add(bar);
    }

    const rotor = new THREE.Group();
    rotor.position.set(0, 0.2, zPos);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.12, 16), metalMat);
    rotor.add(hub);

    [-1, 1].forEach((dir) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.012, 0.09), bladeMat);
      blade.position.x = dir * 0.21;
      blade.rotation.x = dir * 0.28;
      rotor.add(blade);
    });
    body.add(rotor);
    rotors.push(rotor);
  });

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.72), blackComposite);
  spine.position.set(0, 0.24, 0);
  spine.castShadow = true;
  body.add(spine);

  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 0.22, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x33373d, roughness: 0.8 }),
  );
  seat.position.set(0, 0.42, 0.18);
  seat.rotation.x = 0.35;
  body.add(seat);

  const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 12), metalMat);
  handlebar.rotation.z = Math.PI / 2;
  handlebar.position.set(0, 0.42, -0.22);
  body.add(handlebar);

  let t = 0;
  root.userData.update = (dt: number, { throttle = 0.5, steer = 0 }: GearUpdateState = {}) => {
    t += dt * 3;
    rotors[0].rotation.y += (14 + throttle * 30) * dt;
    rotors[1].rotation.y -= (14 + throttle * 30) * dt;
    body.position.y = Math.sin(t) * 0.025;
    body.rotation.z = THREE.MathUtils.lerp(body.rotation.z, -steer * 0.18, dt * 6);
    body.rotation.x = THREE.MathUtils.lerp(body.rotation.x, -throttle * 0.08, dt * 6);
  };
  return root;
}

// ==========================================
// 1. TACTICAL INDUSTRIAL PACK (Orange & Gunmetal)
// ==========================================
export function createIndustrialJetpack(): THREE.Group {
  const root = new THREE.Group();

  const orangeFabric = new THREE.MeshStandardMaterial({
    color: 0xc85d2b,
    roughness: 0.8,
    metalness: 0.1,
  });
  const charcoal = new THREE.MeshStandardMaterial({
    color: 0x26292e,
    roughness: 0.45,
    metalness: 0.7,
  });
  const orangeGlow = new THREE.MeshStandardMaterial({
    color: 0xff6a00,
    emissive: 0xff5500,
    emissiveIntensity: 3.0,
  });

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.16), orangeFabric);
  core.position.set(0, 0, 0.1);
  root.add(core);

  const armor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.05), charcoal);
  armor.position.set(0, 0.06, 0.18);
  root.add(armor);

  const cowlLED = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.02), orangeGlow);
  cowlLED.position.set(0, -0.22, 0.18);
  root.add(cowlLED);

  const plumes: THREE.Group[] = [];
  [-0.18, 0.18].forEach((x) => {
    const pod = new THREE.Group();
    pod.position.set(x, -0.02, 0.12);
    pod.rotation.z = x > 0 ? 0.12 : -0.12;

    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.078, 0.5, 20), charcoal);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.006, 8, 24), orangeGlow);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.08;

    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.06), orangeFabric);
    pad.position.set(x > 0 ? 0.055 : -0.055, -0.1, 0.02);

    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.06, 16), charcoal);
    nozzle.position.y = -0.27;

    const plume = createExhaustPlume(0xff6600, 0.045, 0.35);
    plume.position.y = -0.3;
    plumes.push(plume);

    pod.add(tank, ring, pad, nozzle, plume);
    root.add(pod);
  });

  const aux = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.42, 16), charcoal);
  aux.position.set(-0.27, -0.04, 0.08);
  root.add(aux);

  [-0.09, 0.09].forEach((x) => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.014, 10, 24), charcoal);
    loop.rotation.y = Math.PI / 2;
    loop.position.set(x, -0.34, 0.08);
    root.add(loop);

    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.007, 0.14, 8), charcoal);
    ant.position.set(x * 1.4, 0.32, 0.14);
    root.add(ant);
  });

  root.userData.update = (_dt: number, { thrust = 0.6 }: GearUpdateState = {}) => {
    plumes.forEach((p) => {
      p.visible = thrust > 0.05;
      p.scale.set(1, 0.5 + thrust * 1.2 + Math.random() * 0.2, 1);
    });
  };
  return root;
}

// ==========================================
// 2. STYLIZED RETRO-SCI-FI PACK (Red & Cyan)
// ==========================================
export function createRetroJetpack(): THREE.Group {
  const root = new THREE.Group();

  const gunmetal = new THREE.MeshStandardMaterial({
    color: 0x454a52,
    metalness: 0.75,
    roughness: 0.38,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: createHazardTexture(),
    roughness: 0.5,
    metalness: 0.4,
  });
  const redTankMat = new THREE.MeshStandardMaterial({
    color: 0xc92424,
    roughness: 0.35,
    metalness: 0.3,
  });
  const cyanMat = new THREE.MeshStandardMaterial({
    color: 0x00e5ff,
    emissive: 0x00e5ff,
    emissiveIntensity: 3.0,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xb87333,
    metalness: 0.85,
    roughness: 0.3,
  });

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 24), gunmetal);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(0, 0.02, 0.12);
  root.add(drum);

  for (let i = 0; i < 4; i++) {
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.11, 0.012, 8, 16, Math.PI * 0.35),
      cyanMat,
    );
    arc.position.set(0, 0.02, 0.182);
    arc.rotation.z = (i * Math.PI) / 2 + 0.2;
    root.add(arc);
  }

  const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.09, 16), copperMat);
  coil.rotation.z = Math.PI / 2;
  coil.position.set(0, -0.15, 0.12);
  root.add(coil);

  const plumes: THREE.Group[] = [];

  [-1, 1].forEach((dir) => {
    const tank = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 16), redTankMat);
    tank.scale.set(1.2, 0.95, 1);
    tank.position.set(dir * 0.1, 0.2, 0.1);
    root.add(tank);

    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dir * 0.16, 0.22, 0.1),
      new THREE.Vector3(dir * 0.26, 0.25, 0.1),
      new THREE.Vector3(dir * 0.23, 0.13, 0.11),
    ]);
    const hose = new THREE.Mesh(
      new THREE.TubeGeometry(hoseCurve, 16, 0.018, 10, false),
      new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.85 }),
    );
    root.add(hose);

    const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.22, 8, 20), gunmetal);
    pod.position.set(dir * 0.22, -0.05, 0.11);
    root.add(pod);

    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.087, 0.087, 0.06, 20), hazardMat);
    stripe.position.set(dir * 0.22, -0.08, 0.11);
    root.add(stripe);

    for (let s = 0; s < 6; s++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, 0.016, 0.015),
        s === 0
          ? new THREE.MeshStandardMaterial({
              color: 0xff3322,
              emissive: 0xff3322,
              emissiveIntensity: 2.5,
            })
          : cyanMat.clone(),
      );
      seg.position.set(dir * 0.22, -0.04 + s * 0.022, 0.192);
      root.add(seg);
    }

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.12), gunmetal);
    fin.position.set(dir * 0.27, -0.25, 0.11);
    fin.rotation.z = dir * -0.15;
    root.add(fin);

    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.08, 16), gunmetal);
    nozzle.rotation.x = Math.PI;
    nozzle.position.set(dir * 0.22, -0.26, 0.11);
    root.add(nozzle);

    const plume = createExhaustPlume(0x00e5ff, 0.045, 0.36);
    plume.position.set(dir * 0.22, -0.29, 0.11);
    root.add(plume);
    plumes.push(plume);
  });

  root.userData.update = (_dt: number, { thrust = 0.7 }: GearUpdateState = {}) => {
    plumes.forEach((p) => {
      p.visible = thrust > 0.05;
      p.scale.set(1, 0.5 + thrust * 1.2 + Math.random() * 0.2, 1);
    });
  };
  return root;
}

// ==========================================
// 3. HEAVY ARMORED MECH PLASMA PACK (Titanium)
// ==========================================
export function createMechJetpack(): THREE.Group {
  const root = new THREE.Group();

  const titanium = new THREE.MeshStandardMaterial({
    color: 0x525866,
    metalness: 0.85,
    roughness: 0.28,
  });
  const darkSlate = new THREE.MeshStandardMaterial({
    color: 0x20242c,
    metalness: 0.75,
    roughness: 0.4,
  });
  const plasmaMat = new THREE.MeshStandardMaterial({
    color: 0x44eeff,
    emissive: 0x00ccff,
    emissiveIntensity: 3.5,
  });

  const carapace = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.18), titanium);
  carapace.position.set(0, 0.04, 0.12);
  root.add(carapace);

  const spinePlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.22), darkSlate);
  spinePlate.position.set(0, 0.05, 0.12);
  root.add(spinePlate);

  const plumes: THREE.Group[] = [];
  [-1, 1].forEach((dir) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 12, 24), titanium);
    ring.position.set(dir * 0.1, -0.2, 0.16);
    ring.rotation.y = dir * 0.22;
    root.add(ring);

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.04, 20), plasmaMat);
    core.rotation.x = Math.PI / 2;
    core.position.set(dir * 0.1, -0.2, 0.14);
    root.add(core);

    const ventBlock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.22, 0.14), darkSlate);
    ventBlock.position.set(dir * 0.2, 0.12, 0.12);
    root.add(ventBlock);

    for (let g = 0; g < 4; g++) {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.02), plasmaMat);
      led.position.set(dir * 0.2, 0.05 + g * 0.04, 0.19);
      root.add(led);
    }

    [0.06, 0.16].forEach((zOff, idx) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.26, 16), titanium);
      pod.position.set(dir * (0.3 + idx * 0.04), 0.02, zOff);
      root.add(pod);

      const plume = createExhaustPlume(0x00d9ff, 0.035, 0.42);
      plume.position.set(dir * (0.3 + idx * 0.04), -0.11, zOff);
      root.add(plume);
      plumes.push(plume);
    });
  });

  root.userData.update = (_dt: number, { thrust = 0.8 }: GearUpdateState = {}) => {
    plumes.forEach((p) => {
      p.visible = thrust > 0.05;
      p.scale.set(1, 0.6 + thrust * 1.4 + Math.random() * 0.25, 1);
    });
  };
  return root;
}

// ==========================================
// 4. SLEEK WINGED ROCKET-PACK (Silver & Red)
// ==========================================
export function createWingedJetpack(): THREE.Group {
  const root = new THREE.Group();

  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4dc,
    metalness: 0.6,
    roughness: 0.3,
  });
  const charcoalMat = new THREE.MeshStandardMaterial({
    color: 0x2a2d34,
    metalness: 0.5,
    roughness: 0.45,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xc82222,
    metalness: 0.4,
    roughness: 0.35,
  });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.08), silverMat);
  plate.position.set(0, 0, 0.08);
  root.add(plate);

  const wings: Array<{ pivot: THREE.Group; dir: number }> = [];
  const plumes: THREE.Group[] = [];

  [-1, 1].forEach((dir) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.3, 20), charcoalMat);
    pod.position.set(dir * 0.14, 0, 0.1);
    root.add(pod);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.025, 20), redMat);
    collar.position.set(dir * 0.14, 0.1, 0.1);
    root.add(collar);

    const dorsal = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.07), charcoalMat);
    dorsal.position.set(dir * 0.14, 0, 0.15);
    root.add(dorsal);

    const plume = createExhaustPlume(0xff5500, 0.04, 0.32);
    plume.position.set(dir * 0.14, -0.16, 0.1);
    root.add(plume);
    plumes.push(plume);

    const wingPivot = new THREE.Group();
    wingPivot.position.set(dir * 0.18, 0.02, 0.1);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, 0.08);
    wingShape.lineTo(dir * 0.36, -0.04);
    wingShape.lineTo(dir * 0.36, -0.12);
    wingShape.lineTo(0, -0.12);
    wingShape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.014, bevelEnabled: false });
    const wingMesh = new THREE.Mesh(wingGeo, silverMat);
    wingPivot.add(wingMesh);

    const tipPod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.024, 0.12, 12),
      charcoalMat,
    );
    tipPod.position.set(dir * 0.37, -0.07, 0.007);
    const tipNose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.045, 12), redMat);
    tipNose.position.set(dir * 0.37, 0.01, 0.007);
    wingPivot.add(tipPod, tipNose);

    root.add(wingPivot);
    wings.push({ pivot: wingPivot, dir });
  });

  root.userData.update = (dt: number, { thrust = 0.6 }: GearUpdateState = {}) => {
    const targetSpread = thrust > 0.05 ? 0 : 0.45;
    wings.forEach(({ pivot, dir }) => {
      pivot.rotation.z = THREE.MathUtils.lerp(pivot.rotation.z, dir * targetSpread, dt * 6);
    });
    plumes.forEach((p) => {
      p.visible = thrust > 0.05;
      p.scale.set(1, 0.5 + thrust * 1.2 + Math.random() * 0.2, 1);
    });
  };
  return root;
}

export function createSkateboardModel(
  id: SkateboardId,
  opts: GearModelOptions = {},
): THREE.Group {
  switch (id) {
    case 'circuit':
      return createCircuitLongboard(opts);
    case 'plasma':
      return createPlasmaHoverboard(opts);
    case 'cruiser':
      return createNeonCruiser();
    case 'energy':
      return createEnergyHoverboard();
    case 'rotor':
      return createRotorHovercraft();
  }
}

export function createJetpackModel(id: JetpackId): THREE.Group {
  switch (id) {
    case 'industrial':
      return createIndustrialJetpack();
    case 'retro':
      return createRetroJetpack();
    case 'mech':
      return createMechJetpack();
    case 'winged':
      return createWingedJetpack();
  }
}

export function disposeObjectTree(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry) geos.add(obj.geometry);
    const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of matList) {
      if (!m) continue;
      mats.add(m);
      const sm = m as THREE.MeshStandardMaterial;
      if (sm.map) texs.add(sm.map);
      if (sm.emissiveMap) texs.add(sm.emissiveMap);
      if (sm.normalMap) texs.add(sm.normalMap);
      if (sm.roughnessMap) texs.add(sm.roughnessMap);
    }
  });

  texs.forEach((t) => t.dispose());
  mats.forEach((m) => m.dispose());
  geos.forEach((g) => g.dispose());
}
