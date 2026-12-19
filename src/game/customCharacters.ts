import * as THREE from 'three';

export type CharacterId = 'sm' | 'motu' | 'tung' | 'sheru' | 'hamza' | 'messia';
export type AnimMode = 'idle' | 'run' | 'apose' | 'jump' | 'crouch';

export interface CharacterRig {
  id: CharacterId;
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  forearmL: THREE.Group;
  armR: THREE.Group;
  forearmR: THREE.Group;
  thighL: THREE.Group;
  kneeL: THREE.Group;
  ankleL: THREE.Group;
  thighR: THREE.Group;
  kneeR: THREE.Group;
  ankleR: THREE.Group;
  basePelvisY: number;
  spineBendScale: number;
  armOutOffset: number;
  armAPoseAngle: number;
  strideScale: number;
  lockHead: boolean;
  scaleFactor: number;
  jetpackOffset: [number, number, number];
  magnetRadius: number;
  dispose: () => void;
}

interface ResourceTracker {
  geos: Set<THREE.BufferGeometry>;
  mats: Set<THREE.Material>;
  texs: Set<THREE.Texture>;
}

function createTracker(): ResourceTracker {
  return { geos: new Set(), mats: new Set(), texs: new Set() };
}

function addMesh(
  tracker: ResourceTracker,
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: [number, number, number] = [0, 0, 0],
  rot: [number, number, number] = [0, 0, 0],
  scale: [number, number, number] = [1, 1, 1],
): THREE.Mesh {
  tracker.geos.add(geo);
  tracker.mats.add(mat);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function createWoodTexture(tracker: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#a86428';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 80; i++) {
    const x = (i / 80) * 256;
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(90, 44, 12, 0.5)' : 'rgba(196, 128, 60, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(
      x + Math.sin(i) * 4,
      85,
      x - Math.cos(i) * 4,
      170,
      x,
      256,
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tracker.texs.add(tex);
  return tex;
}

function createEmptyRig(
  tracker: ResourceTracker,
  id: CharacterId,
  basePelvisY: number,
  spineBendScale: number,
  armOutOffset: number,
  armAPoseAngle: number,
  strideScale: number,
  scaleFactor: number,
  jetpackOffset: [number, number, number],
  magnetRadius: number,
  lockHead = false,
): CharacterRig {
  const root = new THREE.Group();
  const pelvis = new THREE.Group();
  pelvis.position.y = basePelvisY;
  root.add(pelvis);

  const spine = new THREE.Group();
  pelvis.add(spine);

  const chest = new THREE.Group();
  spine.add(chest);

  const head = new THREE.Group();
  chest.add(head);

  const armL = new THREE.Group();
  const forearmL = new THREE.Group();
  armL.add(forearmL);
  chest.add(armL);

  const armR = new THREE.Group();
  const forearmR = new THREE.Group();
  armR.add(forearmR);
  chest.add(armR);

  const thighL = new THREE.Group();
  const kneeL = new THREE.Group();
  const ankleL = new THREE.Group();
  thighL.add(kneeL);
  kneeL.add(ankleL);
  pelvis.add(thighL);

  const thighR = new THREE.Group();
  const kneeR = new THREE.Group();
  const ankleR = new THREE.Group();
  thighR.add(kneeR);
  kneeR.add(ankleR);
  pelvis.add(thighR);

  return {
    id,
    root,
    pelvis,
    spine,
    chest,
    head,
    armL,
    forearmL,
    armR,
    forearmR,
    thighL,
    kneeL,
    ankleL,
    thighR,
    kneeR,
    ankleR,
    basePelvisY,
    spineBendScale,
    armOutOffset,
    armAPoseAngle,
    strideScale,
    lockHead,
    scaleFactor,
    jetpackOffset,
    magnetRadius,
    dispose: () => {
      tracker.geos.forEach((g) => g.dispose());
      tracker.mats.forEach((m) => m.dispose());
      tracker.texs.forEach((t) => t.dispose());
    },
  };
}

function addEyes(
  tracker: ResourceTracker,
  head: THREE.Object3D,
  y: number,
  z: number,
  spread: number,
  size: number,
  browMat: THREE.Material,
): void {
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x1e130c,
    roughness: 0.2,
  });
  const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  for (const side of [1, -1] as const) {
    const eg = new THREE.Group();
    eg.position.set(side * spread, y, z);
    eg.rotation.y = side * 0.16;
    head.add(eg);

    addMesh(
      tracker,
      eg,
      new THREE.SphereGeometry(size, 14, 12),
      scleraMat,
      [0, 0, 0],
      [0, 0, 0],
      [1, 0.88, 0.55],
    );
    addMesh(
      tracker,
      eg,
      new THREE.SphereGeometry(size * 0.55, 12, 10),
      irisMat,
      [0, 0, size * 0.42],
      [0, 0, 0],
      [1, 1, 0.45],
    );
    addMesh(
      tracker,
      eg,
      new THREE.SphereGeometry(size * 0.16, 8, 8),
      whiteMat,
      [size * 0.2, size * 0.2, size * 0.58],
    );
    addMesh(
      tracker,
      eg,
      new THREE.CapsuleGeometry(size * 0.24, size * 1.1, 4, 8),
      browMat,
      [0, size * 1.15, size * 0.2],
      [0, 0, Math.PI / 2 + side * -0.1],
    );
  }
}

// =====================================================================
// CHARACTER 1: SM
// =====================================================================
function buildSM(): CharacterRig {
  const tr = createTracker();
  const r = createEmptyRig(tr, 'sm', 0.93, 1.0, 0.0, 0.62, 1.0, 0.87, [0, 0.12, -0.21], 0.44);

  const skin = new THREE.MeshStandardMaterial({ color: 0xd39069, roughness: 0.55 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x161923, roughness: 0.45 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x2d66ca, roughness: 0.6 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe7edf6, roughness: 0.55 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe2ad2f, roughness: 0.3, metalness: 0.72 });
  const tee = new THREE.MeshStandardMaterial({ color: 0x191c24, roughness: 0.85 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x252a36, roughness: 0.74 });
  const harness = new THREE.MeshStandardMaterial({ color: 0x202531, roughness: 0.65 });
  const silver = new THREE.MeshStandardMaterial({ color: 0x9aa4b8, roughness: 0.26, metalness: 0.85 });
  const cyan = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: new THREE.Color(0x22d3ee),
    emissiveIntensity: 1.9,
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xdce2ec, roughness: 0.68 });

  // Pelvis & Belt
  addMesh(tr, r.pelvis, new THREE.CylinderGeometry(0.155, 0.14, 0.19, 18), pants, [0, 0, 0], [0, 0, 0], [1.08, 1, 0.78]);
  addMesh(tr, r.pelvis, new THREE.CylinderGeometry(0.165, 0.165, 0.05, 18), harness, [0, 0.065, 0], [0, 0, 0], [1.08, 1, 0.8]);
  addMesh(tr, r.pelvis, new THREE.BoxGeometry(0.06, 0.042, 0.02), silver, [0, 0.065, 0.132]);
  addMesh(tr, r.pelvis, new THREE.CylinderGeometry(0.026, 0.026, 0.015, 6), cyan, [0.145, 0.055, 0.09], [Math.PI / 2, 0, -0.7]);

  // Spine & Chest (Bomber Hoodie + Harness)
  r.spine.position.y = 0.08;
  addMesh(tr, r.spine, new THREE.CylinderGeometry(0.15, 0.14, 0.16, 18), tee, [0, 0.07, 0], [0, 0, 0], [1.08, 1, 0.75]);

  r.chest.position.y = 0.16;
  addMesh(tr, r.chest, new THREE.CylinderGeometry(0.18, 0.15, 0.28, 18), tee, [0, 0.13, 0], [0, 0, 0], [1.1, 1, 0.76]);

  for (const s of [1, -1] as const) {
    const tStart = s === 1 ? 0.3 : Math.PI - 0.06;
    const tLen = Math.PI - 0.24;
    addMesh(tr, r.chest, new THREE.CylinderGeometry(0.186, 0.164, 0.23, 20, 1, false, tStart, tLen), blue, [0, 0.04, 0], [0, 0, 0], [1.1, 1, 0.79]);
    addMesh(tr, r.chest, new THREE.CylinderGeometry(0.184, 0.19, 0.11, 20, 1, false, tStart, tLen), white, [0, 0.2, 0], [0, 0, 0], [1.11, 1, 0.8]);
    addMesh(tr, r.chest, new THREE.BoxGeometry(0.012, 0.32, 0.014), gold, [s * 0.055, 0.06, 0.136]);
    addMesh(tr, r.chest, new THREE.BoxGeometry(0.032, 0.28, 0.24), harness, [s * 0.09, 0.14, 0.01]);
  }
  addMesh(tr, r.chest, new THREE.BoxGeometry(0.18, 0.024, 0.02), harness, [0, 0.15, 0.142]);
  addMesh(tr, r.chest, new THREE.BoxGeometry(0.18, 0.024, 0.02), harness, [0, 0.08, 0.142]);
  addMesh(tr, r.chest, new THREE.BoxGeometry(0.045, 0.032, 0.02), silver, [0, 0.15, 0.15]);
  addMesh(tr, r.chest, new THREE.BoxGeometry(0.045, 0.032, 0.02), silver, [0, 0.08, 0.15]);
  addMesh(tr, r.chest, new THREE.BoxGeometry(0.058, 0.075, 0.026), harness, [-0.09, 0.11, 0.148]);
  addMesh(tr, r.chest, new THREE.ConeGeometry(0.018, 0.028, 3), gold, [-0.09, 0.115, 0.163]);
  addMesh(tr, r.chest, new THREE.CylinderGeometry(0.024, 0.024, 0.01, 6), cyan, [0.09, 0.15, 0.155], [Math.PI / 2, 0, 0]);
  // Hood collar
  addMesh(tr, r.chest, new THREE.TorusGeometry(0.105, 0.036, 10, 20, Math.PI * 1.25), blue, [0, 0.27, -0.02], [Math.PI / 2 - 0.2, 0, -Math.PI * 0.12]);

  // Head & Wavy Hair
  r.head.position.set(0, 0.36, 0.01);
  addMesh(tr, r.head, new THREE.CylinderGeometry(0.056, 0.068, 0.11, 14), skin, [0, -0.04, 0]);
  addMesh(tr, r.head, new THREE.SphereGeometry(0.118, 22, 18), skin, [0, 0.095, 0], [0, 0, 0], [0.95, 1.15, 1]);
  addMesh(tr, r.head, new THREE.SphereGeometry(0.126, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), hair, [0, 0.115, -0.01], [-0.25, 0, 0], [1.03, 1.06, 1.08]);
  for (let i = -2; i <= 2; i++) {
    addMesh(tr, r.head, new THREE.SphereGeometry(0.038, 10, 10), hair, [i * 0.035, 0.215, 0.03 + (i % 2) * 0.03], [0, 0, 0], [1.1, 0.85, 1.3]);
  }
  addMesh(tr, r.head, new THREE.CapsuleGeometry(0.011, 0.026, 4, 8), skin, [0, 0.085, 0.114], [-0.2, 0, 0]);
  addEyes(tr, r.head, 0.105, 0.102, 0.042, 0.016, hair);

  // Arms
  const buildArm = (arm: THREE.Group, forearm: THREE.Group, side: 1 | -1) => {
    arm.position.set(side * 0.205, 0.21, 0);
    addMesh(tr, arm, new THREE.SphereGeometry(0.066, 14, 12), white);
    addMesh(tr, arm, new THREE.CylinderGeometry(0.062, 0.056, 0.11, 14), white, [0, -0.06, 0]);
    addMesh(tr, arm, new THREE.CylinderGeometry(0.058, 0.048, 0.11, 14), blue, [0, -0.17, 0]);
    forearm.position.set(0, -0.26, 0);
    addMesh(tr, forearm, new THREE.CylinderGeometry(0.042, 0.029, 0.23, 14), skin, [0, -0.115, 0]);
    if (side === 1) {
      addMesh(tr, forearm, new THREE.BoxGeometry(0.05, 0.13, 0.056), harness, [0.02, -0.11, 0]);
      addMesh(tr, forearm, new THREE.BoxGeometry(0.01, 0.09, 0.024), cyan, [0.046, -0.11, 0]);
    } else {
      addMesh(tr, forearm, new THREE.CylinderGeometry(0.046, 0.046, 0.03, 14), harness, [0, -0.06, 0]);
    }
    addMesh(tr, forearm, new THREE.BoxGeometry(0.036, 0.06, 0.05), harness, [0, -0.255, 0]);
    addMesh(tr, forearm, new THREE.CapsuleGeometry(0.014, 0.035, 4, 8), skin, [0, -0.295, 0]);
  };
  buildArm(r.armL, r.forearmL, 1);
  buildArm(r.armR, r.forearmR, -1);

  // Legs
  const buildLeg = (thigh: THREE.Group, knee: THREE.Group, ankle: THREE.Group, side: 1 | -1) => {
    thigh.position.set(side * 0.105, -0.04, 0);
    addMesh(tr, thigh, new THREE.CylinderGeometry(0.088, 0.068, 0.4, 14), pants, [0, -0.2, 0]);
    addMesh(tr, thigh, new THREE.BoxGeometry(0.055, 0.12, 0.07), harness, [side * 0.082, -0.18, 0]);
    knee.position.set(0, -0.4, 0);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.048, 0.048, 0.025, 6), silver, [0, 0, 0.066], [Math.PI / 2, 0, 0]);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.068, 0.054, 0.24, 14), pants, [0, -0.12, 0]);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.06, 0.056, 0.15, 14), harness, [0, -0.31, 0]);
    ankle.position.set(0, -0.38, 0);
    addMesh(tr, ankle, new THREE.CapsuleGeometry(0.05, 0.09, 6, 12), harness, [0, -0.045, 0.045], [Math.PI / 2, 0, 0], [1, 1, 0.78]);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.098, 0.036, 0.23), soleMat, [0, -0.092, 0.04]);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.104, 0.014, 0.07), cyan, [0, -0.085, 0.01]);
  };
  buildLeg(r.thighL, r.kneeL, r.ankleL, 1);
  buildLeg(r.thighR, r.kneeR, r.ankleR, -1);

  return r;
}

// =====================================================================
// CHARACTER 2: MOTU
// =====================================================================
function buildMotu(): CharacterRig {
  const tr = createTracker();
  const r = createEmptyRig(tr, 'motu', 0.62, 0.72, 0.24, 0.78, 0.92, 0.94, [0, 0.1, -0.34], 0.56);

  const skin = new THREE.MeshStandardMaterial({ color: 0xe39e7e, roughness: 0.5 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc91418, roughness: 0.72 });
  const navy = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38, metalness: 0.1 });
  const mustard = new THREE.MeshStandardMaterial({ color: 0xb48c18, roughness: 0.78 });
  const brown = new THREE.MeshStandardMaterial({ color: 0x422522, roughness: 0.5 });
  const black = new THREE.MeshStandardMaterial({ color: 0x111217, roughness: 0.6 });
  const teeth = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });

  // Pelvis & Big Round Red Kurta Belly
  addMesh(tr, r.pelvis, new THREE.CylinderGeometry(0.3, 0.24, 0.16, 22), red, [0, 0.01, 0], [0, 0, 0], [1, 1, 0.92]);
  r.spine.position.y = 0.07;
  addMesh(tr, r.spine, new THREE.SphereGeometry(0.315, 24, 18), red, [0, 0.12, 0], [0, 0, 0], [1, 0.85, 0.94]);

  r.chest.position.y = 0.22;
  addMesh(tr, r.chest, new THREE.CylinderGeometry(0.19, 0.28, 0.26, 22), red, [0, 0.12, 0], [0, 0, 0], [1.04, 1, 0.9]);
  for (const s of [1, -1] as const) {
    const tStart = s === 1 ? 0.34 : Math.PI - 0.08;
    const tLen = Math.PI - 0.26;
    addMesh(tr, r.chest, new THREE.CylinderGeometry(0.24, 0.31, 0.33, 20, 1, false, tStart, tLen), navy, [0, 0.07, 0], [0, 0, 0], [1.05, 1, 0.94]);
    addMesh(tr, r.chest, new THREE.CylinderGeometry(0.238, 0.306, 0.33, 14, 1, false, Math.PI * 0.78, Math.PI * 0.44), navy, [0, 0.07, 0], [0, 0, 0], [1.05, 1, 0.94]);
  }

  // Cartoon Bald Head + Side Hair Tufts + Handlebar Mustache
  r.head.position.set(0, 0.29, 0.015);
  addMesh(tr, r.head, new THREE.CylinderGeometry(0.115, 0.135, 0.09, 16), skin, [0, 0, 0]);
  addMesh(tr, r.head, new THREE.SphereGeometry(0.175, 24, 20), skin, [0, 0.18, 0], [0, 0, 0], [0.95, 1.24, 0.96]);
  addMesh(tr, r.head, new THREE.SphereGeometry(0.038, 14, 12), skin, [0, 0.18, 0.178], [0, 0, 0], [1.12, 0.92, 1.08]);
  addEyes(tr, r.head, 0.23, 0.148, 0.056, 0.032, black);

  for (const s of [1, -1] as const) {
    addMesh(tr, r.head, new THREE.SphereGeometry(0.03, 10, 10), skin, [s * 0.165, 0.21, 0], [0, 0, 0], [0.55, 1, 0.7]);
    for (let k = 0; k < 4; k++) {
      addMesh(tr, r.head, new THREE.ConeGeometry(0.02, 0.09, 8), black, [s * 0.17, 0.19 - k * 0.022, -0.03], [0, 0, s * -(Math.PI * 0.48 + k * 0.2)]);
    }
    const stache = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.148, 0.172),
      new THREE.Vector3(s * 0.045, 0.132, 0.168),
      new THREE.Vector3(s * 0.092, 0.138, 0.145),
      new THREE.Vector3(s * 0.096, 0.168, 0.128),
    ]);
    addMesh(tr, r.head, new THREE.TubeGeometry(stache, 14, 0.015, 8, false), black);
  }
  addMesh(tr, r.head, new THREE.SphereGeometry(0.034, 12, 10), black, [0, 0.105, 0.158], [0, 0, 0], [1.35, 0.55, 0.45]);
  addMesh(tr, r.head, new THREE.BoxGeometry(0.06, 0.012, 0.016), teeth, [0, 0.114, 0.165]);

  // Arms
  const buildArm = (arm: THREE.Group, forearm: THREE.Group, side: 1 | -1) => {
    arm.position.set(side * 0.275, 0.185, 0);
    addMesh(tr, arm, new THREE.SphereGeometry(0.074, 12, 10), red);
    addMesh(tr, arm, new THREE.CylinderGeometry(0.074, 0.06, 0.22, 14), red, [0, -0.11, 0]);
    forearm.position.set(0, -0.22, 0);
    addMesh(tr, forearm, new THREE.CylinderGeometry(0.06, 0.046, 0.19, 14), red, [0, -0.095, 0]);
    addMesh(tr, forearm, new THREE.SphereGeometry(0.042, 12, 10), skin, [0, -0.22, 0], [0, 0, 0], [0.85, 1.15, 0.95]);
  };
  buildArm(r.armL, r.forearmL, 1);
  buildArm(r.armR, r.forearmR, -1);

  // Legs
  const buildLeg = (thigh: THREE.Group, knee: THREE.Group, ankle: THREE.Group, side: 1 | -1) => {
    thigh.position.set(side * 0.135, -0.04, 0);
    addMesh(tr, thigh, new THREE.CylinderGeometry(0.102, 0.072, 0.26, 14), mustard, [0, -0.13, 0]);
    knee.position.set(0, -0.26, 0);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.072, 0.048, 0.24, 14), mustard, [0, -0.12, 0]);
    ankle.position.set(0, -0.24, 0);
    addMesh(tr, ankle, new THREE.CapsuleGeometry(0.055, 0.095, 6, 12), brown, [0, -0.038, 0.045], [Math.PI / 2, 0, 0], [1.12, 1, 0.72]);
  };
  buildLeg(r.thighL, r.kneeL, r.ankleL, 1);
  buildLeg(r.thighR, r.kneeR, r.ankleR, -1);

  return r;
}

// =====================================================================
// CHARACTER 3: TUNG TUNG SAHUR
// =====================================================================
function buildTungTungSahur(): CharacterRig {
  const tr = createTracker();
  const r = createEmptyRig(tr, 'tung', 0.72, 0.32, 0.14, 0.68, 1.0, 0.85, [0, 0.18, -0.24], 0.44, true);

  const woodTex = createWoodTexture(tr);
  const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.62, metalness: 0.04 });
  const groove = new THREE.MeshStandardMaterial({ color: 0x5c3010, roughness: 0.75 });
  const batMat = new THREE.MeshStandardMaterial({ color: 0xb87638, map: woodTex, roughness: 0.5 });

  r.spine.position.y = 0.06;
  r.chest.position.y = 0.14;

  // Continuous Cylindrical Carved Wooden Log Body + Head
  addMesh(tr, r.chest, new THREE.CylinderGeometry(0.176, 0.17, 1.06, 26), wood, [0, 0.31, 0]);
  addMesh(tr, r.chest, new THREE.SphereGeometry(0.175, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), wood, [0, 0.84, 0], [0, 0, 0], [1, 0.35, 1]);

  r.head.position.set(0, 0.6, 0);
  addEyes(tr, r.head, 0.075, 0.158, 0.072, 0.038, groove);
  addMesh(tr, r.head, new THREE.CapsuleGeometry(0.022, 0.072, 6, 10), wood, [0, 0.048, 0.184], [-0.22, 0, 0]);
  const smile = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.085, -0.02, 0.155),
    new THREE.Vector3(0, -0.056, 0.184),
    new THREE.Vector3(0.085, -0.02, 0.155),
  ]);
  addMesh(tr, r.head, new THREE.TubeGeometry(smile, 14, 0.007, 6, false), groove);

  // Slim Wooden Arms + Baseball Bat in Right Hand (-X)
  const buildArm = (arm: THREE.Group, forearm: THREE.Group, side: 1 | -1) => {
    arm.position.set(side * 0.175, 0.24, 0);
    addMesh(tr, arm, new THREE.SphereGeometry(0.038, 10, 10), wood);
    addMesh(tr, arm, new THREE.CylinderGeometry(0.036, 0.033, 0.23, 12), wood, [0, -0.115, 0]);
    forearm.position.set(0, -0.23, 0);
    addMesh(tr, forearm, new THREE.CylinderGeometry(0.033, 0.026, 0.21, 12), wood, [0, -0.105, 0]);
    addMesh(tr, forearm, new THREE.SphereGeometry(0.03, 10, 10), wood, [0, -0.23, 0], [0, 0, 0], [0.85, 1.15, 0.95]);

    if (side === -1) {
      const bat = new THREE.Group();
      bat.position.set(-0.015, -0.24, 0.015);
      bat.rotation.set(0.28, 0, 0.65);
      forearm.add(bat);
      addMesh(tr, bat, new THREE.CylinderGeometry(0.038, 0.015, 0.62, 16), batMat, [0, 0.28, 0]);
      addMesh(tr, bat, new THREE.SphereGeometry(0.038, 12, 10), batMat, [0, 0.59, 0], [0, 0, 0], [1, 0.5, 1]);
    }
  };
  buildArm(r.armL, r.forearmL, 1);
  buildArm(r.armR, r.forearmR, -1);

  // Slim Wooden Legs + Carved Feet
  const buildLeg = (thigh: THREE.Group, knee: THREE.Group, ankle: THREE.Group, side: 1 | -1) => {
    thigh.position.set(side * 0.09, -0.02, 0);
    addMesh(tr, thigh, new THREE.CylinderGeometry(0.05, 0.04, 0.31, 12), wood, [0, -0.155, 0]);
    knee.position.set(0, -0.31, 0);
    addMesh(tr, knee, new THREE.SphereGeometry(0.044, 10, 10), wood);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.042, 0.036, 0.31, 12), wood, [0, -0.155, 0]);
    ankle.position.set(0, -0.31, 0);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.08, 0.052, 0.175), wood, [0, -0.054, 0.04]);
  };
  buildLeg(r.thighL, r.kneeL, r.ankleL, 1);
  buildLeg(r.thighR, r.kneeR, r.ankleR, -1);

  return r;
}

// =====================================================================
// CHARACTER 4: SHERU VAI (White Lion Gentleman)
// =====================================================================
function createSheruWeaveTexture(
  tr: ResourceTracker,
  baseHex: string,
  lineHex: string,
  scale = 8,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.25;
  for (let i = 0; i < 128; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(scale, scale);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function createSheruFurBumpTexture(tr: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.strokeStyle = Math.random() > 0.5 ? '#c8c8c8' : '#404040';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y + 6 + Math.random() * 6);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tr.texs.add(tex);
  return tex;
}

function createSheruWatchDialTexture(tr: ResourceTracker): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#121316';
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46);
    ctx.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56);
    ctx.stroke();
  }
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  ctx.lineTo(64, 28);
  ctx.moveTo(64, 64);
  ctx.lineTo(90, 64);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function buildSheruVai(): CharacterRig {
  const tr = createTracker();
  const r = createEmptyRig(tr, 'sheru', 0.975, 1.0, 0.04, 0.54, 1.04, 0.83, [0, 0.08, -0.2], 0.48);

  const furBump = createSheruFurBumpTexture(tr);
  const suitTex = createSheruWeaveTexture(tr, '#f2ede2', '#ded6c6', 10);
  const vestTex = createSheruWeaveTexture(tr, '#ece6d8', '#d5ccb9', 12);
  const watchDialTex = createSheruWatchDialTexture(tr);

  const furMat = new THREE.MeshStandardMaterial({
    color: 0xefe9dd,
    bumpMap: furBump,
    bumpScale: 0.006,
    roughness: 0.85,
    metalness: 0.02,
  });
  const maneMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc8,
    bumpMap: furBump,
    bumpScale: 0.01,
    roughness: 0.88,
    metalness: 0.02,
  });
  const maneTipMat = new THREE.MeshStandardMaterial({
    color: 0xd9cbb0,
    bumpMap: furBump,
    bumpScale: 0.01,
    roughness: 0.9,
  });
  const suitMat = new THREE.MeshStandardMaterial({
    map: suitTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    map: vestTex,
    roughness: 0.7,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xfaf8f2,
    roughness: 0.65,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.92,
    roughness: 0.18,
  });
  const darkClawMat = new THREE.MeshStandardMaterial({
    color: 0x1a1615,
    roughness: 0.35,
    metalness: 0.15,
  });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b0d10,
    metalness: 0.2,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const watchDialMat = new THREE.MeshStandardMaterial({
    map: watchDialTex,
    roughness: 0.2,
  });

  // 1. Skeleton offsets matching White Lion proportions
  r.spine.position.y = 0.06;
  r.chest.position.y = 0.22;
  r.head.position.set(0, 0.38, 0);

  // 2. Pelvis, Tailored Trousers & Cream/Gold Dress Loafers
  addMesh(tr, r.pelvis, new THREE.CylinderGeometry(0.16, 0.155, 0.16, 20), suitMat, [0, 0, 0], [0, 0, 0], [1.12, 1, 0.78]);

  const buildLeg = (thigh: THREE.Group, knee: THREE.Group, ankle: THREE.Group, side: 1 | -1) => {
    thigh.position.set(side * 0.095, -0.04, 0);
    addMesh(tr, thigh, new THREE.CylinderGeometry(0.082, 0.066, 0.44, 18), suitMat, [0, -0.22, 0]);
    knee.position.set(0, -0.44, 0);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.064, 0.05, 0.43, 18), suitMat, [0, -0.21, 0]);
    ankle.position.set(0, -0.43, 0);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.095, 0.065, 0.22), suitMat, [0, -0.025, 0.045]);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.098, 0.015, 0.225), darkClawMat, [0, -0.058, 0.045]);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.045, 0.01, 0.018), goldMat, [0, 0.01, 0.06]);
  };
  buildLeg(r.thighL, r.kneeL, r.ankleL, 1);
  buildLeg(r.thighR, r.kneeR, r.ankleR, -1);

  // 3. 3-Piece Suit (Waistcoat, Flaps, Buttons, Shirt V, Cuban Chain, Blazer, Lapels, Pocket Square)
  addMesh(tr, r.spine, new THREE.CylinderGeometry(0.19, 0.155, 0.46, 24), vestMat, [0, 0.21, 0], [0, 0, 0], [1.15, 1, 0.72]);

  for (const side of [-1, 1] as const) {
    const flapShape = new THREE.Shape();
    flapShape.moveTo(0, 0);
    flapShape.lineTo(side * 0.1, 0.04);
    flapShape.lineTo(side * 0.1, 0.1);
    flapShape.lineTo(0, 0.1);
    flapShape.closePath();
    addMesh(
      tr,
      r.spine,
      new THREE.ExtrudeGeometry(flapShape, { depth: 0.015, bevelEnabled: false }),
      vestMat,
      [0, -0.07, 0.115],
    );
  }

  for (let b = 0; b < 4; b++) {
    addMesh(
      tr,
      r.spine,
      new THREE.CylinderGeometry(0.008, 0.008, 0.01, 12),
      goldMat,
      [0, 0.03 + b * 0.055, 0.135],
      [Math.PI / 2, 0, 0],
    );
  }

  // Open-Collar Ivory Shirt V-Insert + Collar Flaps
  addMesh(
    tr,
    r.chest,
    new THREE.CylinderGeometry(0.08, 0.02, 0.22, 12),
    shirtMat,
    [0, 0.12, 0.105],
    [0, 0, 0],
    [1.1, 1, 0.35],
  );
  for (const side of [-1, 1] as const) {
    addMesh(
      tr,
      r.chest,
      new THREE.BoxGeometry(0.07, 0.08, 0.015),
      shirtMat,
      [side * 0.055, 0.24, 0.09],
      [0.25, side * -0.45, side * -0.2],
    );
  }

  // Furry Neck + 18-Link Gold Cuban Chain
  addMesh(tr, r.chest, new THREE.CylinderGeometry(0.068, 0.078, 0.16, 16), furMat, [0, 0.28, 0]);
  const chainGroup = new THREE.Group();
  chainGroup.position.set(0, 0.21, 0.05);
  r.chest.add(chainGroup);
  for (let i = 0; i < 18; i++) {
    const a = -Math.PI * 0.42 + (i / 17) * Math.PI * 0.84;
    addMesh(
      tr,
      chainGroup,
      new THREE.TorusGeometry(0.012, 0.0045, 8, 12),
      goldMat,
      [Math.sin(a) * 0.068, -Math.cos(a) * 0.035, Math.cos(a) * 0.068],
      [0.6, a + (i % 2 === 0 ? 0.5 : -0.5), 0],
    );
  }

  // Open Tailored Suit Jacket Back, Front Panels, Peaked Lapels & Shoulder Pads
  addMesh(
    tr,
    r.spine,
    new THREE.CylinderGeometry(0.21, 0.2, 0.64, 24, 1, false, Math.PI * 0.6, Math.PI * 0.8),
    suitMat,
    [0, 0.16, 0],
    [0, 0, 0],
    [1.22, 1, 0.78],
  );
  for (const side of [-1, 1] as const) {
    addMesh(
      tr,
      r.spine,
      new THREE.BoxGeometry(0.14, 0.62, 0.024),
      suitMat,
      [side * 0.145, 0.15, 0.12],
      [0, side * 0.22, 0],
    );
    const lapelShape = new THREE.Shape();
    lapelShape.moveTo(0, 0);
    lapelShape.lineTo(side * 0.065, 0.16);
    lapelShape.lineTo(side * 0.02, 0.32);
    lapelShape.lineTo(0, 0.32);
    lapelShape.closePath();
    addMesh(
      tr,
      r.spine,
      new THREE.ExtrudeGeometry(lapelShape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.003,
      }),
      suitMat,
      [side * 0.075, 0.16, 0.132],
      [0, side * 0.22, 0],
    );
    addMesh(
      tr,
      r.chest,
      new THREE.SphereGeometry(0.085, 16, 16),
      suitMat,
      [side * 0.23, 0.19, 0],
      [0, 0, 0],
      [1.1, 0.75, 0.95],
    );
  }

  // Left Breast Pocket + Cream Pocket Square
  addMesh(tr, r.chest, new THREE.BoxGeometry(0.08, 0.018, 0.012), suitMat, [0.145, 0.09, 0.14], [0, 0.22, 0]);
  addMesh(tr, r.chest, new THREE.ConeGeometry(0.03, 0.045, 4), shirtMat, [0.145, 0.115, 0.138], [0, 0, -0.2]);

  // 4. Arms, French Cuffs, Gold Watch & Furry Paws with Dark Claws
  const buildArm = (arm: THREE.Group, forearm: THREE.Group, side: 1 | -1) => {
    arm.position.set(side * 0.245, 0.18, 0);
    addMesh(tr, arm, new THREE.CylinderGeometry(0.068, 0.058, 0.3, 18), suitMat, [0, -0.15, 0]);
    forearm.position.set(0, -0.3, 0);
    addMesh(tr, forearm, new THREE.CylinderGeometry(0.056, 0.046, 0.26, 18), suitMat, [0, -0.13, 0]);
    addMesh(tr, forearm, new THREE.CylinderGeometry(0.044, 0.044, 0.03, 16), shirtMat, [0, -0.265, 0]);

    if (side === 1) {
      const watchGroup = new THREE.Group();
      watchGroup.position.y = -0.255;
      forearm.add(watchGroup);
      addMesh(tr, watchGroup, new THREE.TorusGeometry(0.047, 0.008, 8, 24), goldMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
      addMesh(tr, watchGroup, new THREE.CylinderGeometry(0.025, 0.025, 0.014, 24), goldMat, [0.046, 0, 0.01], [0, 0, Math.PI / 2]);
      addMesh(tr, watchGroup, new THREE.CircleGeometry(0.02, 24), watchDialMat, [0.054, 0, 0.01], [0, Math.PI / 2, 0]);
    }

    const hand = new THREE.Group();
    hand.position.y = -0.28;
    forearm.add(hand);
    addMesh(tr, hand, new THREE.BoxGeometry(0.065, 0.085, 0.04), furMat, [0, -0.045, 0]);
    for (let f = 0; f < 4; f++) {
      addMesh(tr, hand, new THREE.CapsuleGeometry(0.009, 0.035, 4, 8), furMat, [0, -0.105, -0.016 + f * 0.012]);
      addMesh(tr, hand, new THREE.ConeGeometry(0.005, 0.014, 8), darkClawMat, [0, -0.132, -0.016 + f * 0.012], [Math.PI, 0, 0]);
    }
    addMesh(tr, hand, new THREE.CapsuleGeometry(0.01, 0.032, 4, 8), furMat, [side * -0.015, -0.05, 0.03], [0.5, 0, 0]);
  };
  buildArm(r.armL, r.forearmL, 1);
  buildArm(r.armR, r.forearmR, -1);

  // 5. White Lion Head, Muzzle, 62+ Shaggy Mane Locks & Gold-Framed Aviator Sunglasses
  addMesh(tr, r.head, new THREE.SphereGeometry(0.118, 24, 24), furMat, [0, 0, 0], [0, 0, 0], [0.95, 1.05, 1.05]);
  addMesh(tr, r.head, new THREE.BoxGeometry(0.085, 0.075, 0.1), furMat, [0, -0.025, 0.095]);

  for (const side of [-1, 1] as const) {
    addMesh(tr, r.head, new THREE.SphereGeometry(0.038, 16, 16), furMat, [side * 0.026, -0.042, 0.13], [0, 0, 0], [1.0, 0.85, 1.1]);
    addMesh(tr, r.head, new THREE.SphereGeometry(0.035, 14, 14), furMat, [side * 0.115, 0.11, -0.01], [0, 0, 0], [1.0, 1.0, 0.45]);
  }
  addMesh(tr, r.head, new THREE.ConeGeometry(0.024, 0.025, 3), darkClawMat, [0, -0.015, 0.155], [Math.PI / 2, 0, Math.PI]);
  addMesh(tr, r.head, new THREE.SphereGeometry(0.042, 16, 16), furMat, [0, -0.085, 0.11]);

  const maneGroup = new THREE.Group();
  r.head.add(maneGroup);
  const rings = [
    { count: 18, radius: 0.135, z: 0.02, len: 0.16, tilt: -0.35, mat: maneMat },
    { count: 24, radius: 0.16, z: -0.03, len: 0.21, tilt: -0.55, mat: maneTipMat },
    { count: 20, radius: 0.145, z: -0.08, len: 0.24, tilt: -0.75, mat: maneMat },
  ];
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2;
      addMesh(
        tr,
        maneGroup,
        new THREE.ConeGeometry(0.048, ring.len, 7),
        ring.mat,
        [Math.cos(a) * ring.radius, Math.sin(a) * ring.radius * 1.15 - 0.02, ring.z],
        [ring.tilt, 0, a - Math.PI / 2],
      );
    }
  }
  for (let i = 0; i < 8; i++) {
    addMesh(
      tr,
      maneGroup,
      new THREE.ConeGeometry(0.042, 0.14, 7),
      maneMat,
      [(i - 3.5) * 0.032, 0.155, 0.03],
      [-0.7, 0, 0],
    );
  }
  addMesh(tr, maneGroup, new THREE.ConeGeometry(0.11, 0.2, 10), maneTipMat, [0, -0.14, 0.075], [Math.PI, 0, 0]);

  const glasses = new THREE.Group();
  glasses.position.set(0, 0.03, 0.125);
  r.head.add(glasses);
  addMesh(tr, glasses, new THREE.CylinderGeometry(0.0025, 0.0025, 0.06, 8), goldMat, [0, 0.022, 0.015], [0, 0, Math.PI / 2]);

  for (const side of [-1, 1] as const) {
    const lensShape = new THREE.Shape();
    lensShape.moveTo(0, 0.022);
    lensShape.bezierCurveTo(side * 0.045, 0.024, side * 0.052, -0.005, side * 0.032, -0.026);
    lensShape.bezierCurveTo(side * 0.01, -0.036, 0, -0.015, 0, 0.022);
    addMesh(
      tr,
      glasses,
      new THREE.ExtrudeGeometry(lensShape, { depth: 0.004, bevelEnabled: false }),
      lensMat,
      [side * 0.012, 0, 0.012],
      [0, side * 0.14, 0],
    );
    addMesh(
      tr,
      glasses,
      new THREE.TorusGeometry(0.027, 0.0022, 6, 20),
      goldMat,
      [side * 0.037, 0.001, 0.013],
      [0, side * 0.14, 0],
      [1.1, 0.9, 1],
    );
    addMesh(
      tr,
      glasses,
      new THREE.CylinderGeometry(0.002, 0.002, 0.13, 6),
      goldMat,
      [side * 0.066, 0.012, -0.05],
      [Math.PI / 2, 0, 0],
    );
  }

  return r;
}

// =====================================================================
// CHARACTER 5: HAMZA (#8 BANGLADESH FOOTBALLER)
// =====================================================================
function createHamzaJerseyTexture(tr: ResourceTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f3f5f6';
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.fillStyle = 'rgba(0,0,0,0.025)';
  for (let y = 0; y < 1024; y += 6) {
    for (let x = y % 12 === 0 ? 0 : 3; x < 1024; x += 6) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  ctx.fillStyle = '#005e45';
  ctx.fillRect(0, 0, 46, 1024);
  ctx.fillRect(1024 - 46, 0, 46, 1024);
  ctx.fillRect(512 - 46, 0, 92, 1024);

  ctx.fillStyle = '#005e45';
  ctx.fillRect(0, 0, 1024, 34);
  ctx.fillStyle = '#c8102e';
  ctx.fillRect(0, 34, 1024, 18);

  const cx = 768;

  ctx.save();
  ctx.translate(cx - 88, 225);
  ctx.strokeStyle = '#151515';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-24, 6);
  ctx.quadraticCurveTo(0, -10, 26, -2);
  ctx.moveTo(-14, 14);
  ctx.quadraticCurveTo(6, 2, 22, 10);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#006a4e';
  ctx.fillRect(cx + 68, 155, 48, 28);
  ctx.fillStyle = '#f42a41';
  ctx.beginPath();
  ctx.arc(cx + 89, 169, 9.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx + 92, 232);
  ctx.fillStyle = '#75b8e8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-22, -26);
  ctx.lineTo(22, -26);
  ctx.lineTo(22, 6);
  ctx.quadraticCurveTo(0, 34, 0, 34);
  ctx.quadraticCurveTo(0, 34, -22, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -4, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f4f73';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  const drawAthleticEight = (x: number, y: number, fontSize: number) => {
    ctx.save();
    ctx.font = `900 ${fontSize}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#005b43';
    ctx.fillText('8', x, y);
    ctx.lineWidth = Math.max(2, fontSize * 0.028);
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText('8', x, y);
    ctx.restore();
  };

  drawAthleticEight(cx, 445, 225);

  ctx.fillStyle = '#005b43';
  ctx.font = '800 58px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HAMZA', 256, 200);
  drawAthleticEight(256, 470, 360);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function createHamzaSleeveTexture(tr: ResourceTracker, hasPatch = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f3f5f6';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#171918';
  for (let y = 10; y < 415; y += 22) {
    for (let x = 0; x < 512; x += 24) {
      const ox = (y / 22) % 2 === 0 ? 0 : 12;
      ctx.beginPath();
      ctx.moveTo(x + ox, y);
      ctx.lineTo(x + ox + 10, y + 10);
      ctx.lineTo(x + ox, y + 20);
      ctx.lineTo(x + ox - 10, y + 10);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f3f5f6';
      ctx.fillRect(x + ox - 3, y + 7, 6, 6);
      ctx.fillStyle = '#171918';
    }
  }

  ctx.fillStyle = '#c8102e';
  ctx.fillRect(0, 420, 512, 26);
  ctx.fillStyle = '#005e45';
  ctx.fillRect(0, 446, 512, 66);

  if (hasPatch) {
    ctx.fillStyle = '#006a4e';
    ctx.fillRect(190, 220, 95, 125);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(190, 220, 95, 125);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function createHamzaShortsTexture(tr: ResourceTracker, withNumber = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f2f4f5';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#005e45';
  ctx.fillRect(0, 0, 38, 512);
  ctx.fillRect(474, 0, 38, 512);
  ctx.fillRect(0, 488, 512, 24);

  if (withNumber) {
    ctx.font = '900 138px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#005b43';
    ctx.fillText('8', 256, 330);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function createHamzaSockTexture(tr: ResourceTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2f4f5';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#005e45';
  ctx.fillRect(0, 24, 256, 32);
  ctx.fillStyle = '#f2f4f5';
  ctx.fillRect(0, 56, 256, 18);
  ctx.fillStyle = '#005e45';
  ctx.fillRect(0, 74, 256, 22);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function createHamzaFaceTexture(tr: ResourceTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#8e5838';
  ctx.fillRect(0, 0, 512, 512);

  const grad = ctx.createRadialGradient(256, 230, 30, 256, 256, 200);
  grad.addColorStop(0, '#9f6542');
  grad.addColorStop(1, '#7a492c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const fx = 256;
  ctx.strokeStyle = '#191514';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fx - 54, 198);
  ctx.quadraticCurveTo(fx - 34, 186, fx - 14, 196);
  ctx.moveTo(fx + 14, 196);
  ctx.quadraticCurveTo(fx + 34, 186, fx + 54, 198);
  ctx.stroke();

  for (const ex of [fx - 34, fx + 34]) {
    ctx.fillStyle = '#f8f8f8';
    ctx.beginPath();
    ctx.ellipse(ex, 222, 14, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e140e';
    ctx.beginPath();
    ctx.arc(ex, 222, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 2, 220, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#401815';
  ctx.beginPath();
  ctx.ellipse(fx, 302, 28, 12, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#f4f4f2';
  ctx.beginPath();
  ctx.ellipse(fx, 304, 24, 6.5, 0, 0, Math.PI);
  ctx.fill();

  ctx.fillStyle = '#171413';
  ctx.beginPath();
  ctx.moveTo(fx - 32, 294);
  ctx.quadraticCurveTo(fx, 282, fx + 32, 294);
  ctx.quadraticCurveTo(fx, 296, fx - 32, 294);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(fx, 344, 34, 28, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function buildHamza(): CharacterRig {
  const tr = createTracker();
  const r = createEmptyRig(tr, 'hamza', 0.95, 1.0, 0.04, 0.56, 1.04, 0.85, [0, 0.3, -0.18], 0.46);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0x8e5838, roughness: 0.65, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x161414, roughness: 0.92, metalness: 0.02 });
  const pelvisShortsMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f5, roughness: 0.76 });
  const jerseyMat = new THREE.MeshStandardMaterial({ map: createHamzaJerseyTexture(tr), roughness: 0.78 });
  const sleeveMatR = new THREE.MeshStandardMaterial({ map: createHamzaSleeveTexture(tr, true), roughness: 0.78 });
  const sleeveMatL = new THREE.MeshStandardMaterial({ map: createHamzaSleeveTexture(tr, false), roughness: 0.78 });
  const shortsMatR = new THREE.MeshStandardMaterial({ map: createHamzaShortsTexture(tr, false), roughness: 0.76 });
  const shortsMatL = new THREE.MeshStandardMaterial({ map: createHamzaShortsTexture(tr, true), roughness: 0.76 });
  const sockMat = new THREE.MeshStandardMaterial({ map: createHamzaSockTexture(tr), roughness: 0.85 });
  const faceMat = new THREE.MeshStandardMaterial({ map: createHamzaFaceTexture(tr), roughness: 0.62 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x181c1a, roughness: 0.35, metalness: 0.2 });
  const bootAccentMat = new THREE.MeshStandardMaterial({ color: 0xd4ff33, roughness: 0.3, emissive: 0x1a2600 });

  // Pelvis & Torso
  addMesh(tr, r.pelvis, new THREE.CylinderGeometry(0.165, 0.175, 0.18, 24), pelvisShortsMat, [0, 0.02, 0], [0, 0, 0], [1.06, 1, 0.82]);
  r.spine.position.y = 0.04;
  r.chest.position.y = 0.06;

  addMesh(
    tr,
    r.chest,
    new THREE.CylinderGeometry(0.205, 0.165, 0.48, 36, 1, false, Math.PI / 2, Math.PI * 2),
    jerseyMat,
    [0, 0.24, 0],
    [0, 0, 0],
    [1.08, 1, 0.78],
  );

  // Neck, Face & Curly Afro Hair
  addMesh(tr, r.chest, new THREE.CylinderGeometry(0.058, 0.068, 0.11, 16), skinMat, [0, 0.53, 0]);
  r.head.position.set(0, 0.66, 0);

  addMesh(
    tr,
    r.head,
    new THREE.SphereGeometry(0.125, 28, 24, -Math.PI / 2, Math.PI * 2),
    faceMat,
    [0, 0, 0],
    [0, 0, 0],
    [0.92, 1.12, 0.96],
  );
  addMesh(tr, r.head, new THREE.ConeGeometry(0.018, 0.045, 8), skinMat, [0, -0.005, 0.124], [Math.PI * 0.42, 0, 0]);
  addMesh(tr, r.head, new THREE.SphereGeometry(0.042, 12, 10), hairMat, [0, -0.095, 0.092], [0, 0, 0], [1.05, 0.95, 0.75]);

  const curlGeo = new THREE.IcosahedronGeometry(0.042, 1);
  const curlCount = 240;
  const afroMesh = new THREE.InstancedMesh(curlGeo, hairMat, curlCount);
  afroMesh.castShadow = true;
  afroMesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < curlCount; i++) {
    const goldenAngle = i * 2.39996323;
    const yNorm = 1 - (i / curlCount) * 1.45;
    const rSlice = Math.sqrt(Math.max(0.01, 1 - yNorm * yNorm));
    const x = Math.cos(goldenAngle) * rSlice;
    const z = Math.sin(goldenAngle) * rSlice;

    if (z > 0.42 && yNorm < 0.48) {
      dummy.position.set(0, 0.09, -0.08);
      dummy.scale.setScalar(0.9);
    } else {
      const radius = 0.155 + ((i * 37) % 10) * 0.0045;
      dummy.position.set(x * radius * 1.22, yNorm * radius * 0.95 + 0.065, z * radius * 1.08 - 0.015);
      const s = 0.75 + ((i * 19) % 10) * 0.06;
      dummy.scale.set(s, s * 0.95, s);
    }
    dummy.rotation.set(i * 0.5, i * 0.8, 0);
    dummy.updateMatrix();
    afroMesh.setMatrixAt(i, dummy.matrix);
  }
  afroMesh.instanceMatrix.needsUpdate = true;
  tr.geos.add(curlGeo);
  tr.mats.add(hairMat);
  r.head.add(afroMesh);

  // Arms
  const buildArm = (arm: THREE.Group, forearm: THREE.Group, side: 1 | -1) => {
    arm.position.set(side * 0.24, 0.43, 0);
    addMesh(
      tr,
      arm,
      new THREE.CylinderGeometry(0.068, 0.056, 0.19, 20, 1, false, Math.PI / 2),
      side === 1 ? sleeveMatL : sleeveMatR,
      [0, -0.08, 0],
    );
    addMesh(tr, arm, new THREE.CylinderGeometry(0.049, 0.043, 0.14, 16), skinMat, [0, -0.21, 0]);
    forearm.position.set(0, -0.28, 0);
    addMesh(tr, forearm, new THREE.CylinderGeometry(0.042, 0.032, 0.25, 16), skinMat, [0, -0.125, 0]);
    addMesh(tr, forearm, new THREE.SphereGeometry(0.038, 12, 10), skinMat, [0, -0.27, 0], [0, 0, 0], [0.75, 1.25, 0.95]);
  };
  buildArm(r.armL, r.forearmL, 1);
  buildArm(r.armR, r.forearmR, -1);

  // Legs & Football Cleats
  const buildLeg = (thigh: THREE.Group, knee: THREE.Group, ankle: THREE.Group, side: 1 | -1) => {
    thigh.position.set(side * 0.098, -0.04, 0);
    addMesh(
      tr,
      thigh,
      new THREE.CylinderGeometry(0.092, 0.086, 0.24, 24, 1, false, side === 1 ? Math.PI * 0.5 : -Math.PI * 0.5),
      side === 1 ? shortsMatL : shortsMatR,
      [0, -0.11, 0],
    );
    addMesh(tr, thigh, new THREE.CylinderGeometry(0.072, 0.056, 0.24, 18), skinMat, [0, -0.3, 0]);
    knee.position.set(0, -0.43, 0);
    addMesh(tr, knee, new THREE.SphereGeometry(0.054, 14, 12), skinMat);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.052, 0.054, 0.1, 16), skinMat, [0, -0.05, 0]);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.055, 0.041, 0.34, 20), sockMat, [0, -0.25, 0]);
    ankle.position.set(0, -0.43, 0);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.092, 0.072, 0.23), bootMat, [0, -0.014, 0.05]);
    addMesh(tr, ankle, new THREE.SphereGeometry(0.046, 12, 10), bootMat, [0, -0.02, 0.15], [0, 0, 0], [1.0, 0.72, 1.35]);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.096, 0.018, 0.17), bootAccentMat, [0, -0.01, 0.06]);
  };
  buildLeg(r.thighL, r.kneeL, r.ankleL, 1);
  buildLeg(r.thighR, r.kneeR, r.ankleR, -1);

  return r;
}

// =====================================================================
// 6. MESSIA (#10 GOAT Footballer - Sky-Blue & White Striped Kit)
// =====================================================================
function createMessiaJerseyTexture(tr: ResourceTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f7fbff';
  ctx.fillRect(0, 0, 1024, 1024);

  // Classic sky-blue & white vertical stripes
  const stripeW = 64;
  for (let x = 0; x < 1024; x += stripeW * 2) {
    ctx.fillStyle = '#5db7f2';
    ctx.fillRect(x, 0, stripeW, 1024);
    ctx.fillStyle = '#3e9fe0';
    ctx.fillRect(x + stripeW - 6, 0, 6, 1024);
  }

  // Gold collar & shoulder trim
  ctx.fillStyle = '#0f1c38';
  ctx.fillRect(0, 0, 1024, 48);
  ctx.fillStyle = '#f5c443';
  ctx.fillRect(0, 44, 1024, 12);
  ctx.fillStyle = '#0f1c38';
  ctx.fillRect(0, 984, 1024, 40);

  const cx = 768; // Front chest center (+Z)

  // Gold GOAT crest + stars on chest left
  ctx.save();
  ctx.translate(cx + 96, 205);
  ctx.fillStyle = '#0f1c38';
  ctx.strokeStyle = '#f5c443';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-26, -30);
  ctx.lineTo(26, -30);
  ctx.lineTo(24, 12);
  ctx.quadraticCurveTo(0, 40, 0, 40);
  ctx.quadraticCurveTo(0, 40, -24, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f5c443';
  for (const sx of [-14, 0, 14]) {
    ctx.beginPath();
    ctx.arc(sx, -42, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = '900 22px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('10', 0, 4);
  ctx.restore();

  // Golden champion badge on chest center-right
  ctx.save();
  ctx.translate(cx - 88, 205);
  ctx.fillStyle = '#f5c443';
  ctx.strokeStyle = '#0f1c38';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0f1c38';
  ctx.font = '900 18px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★', 0, 1);
  ctx.restore();

  const drawTen = (x: number, y: number, fontSize: number) => {
    ctx.save();
    ctx.font = `900 ${fontSize}px Impact, "Arial Black", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, fontSize * 0.065);
    ctx.strokeStyle = '#0f1c38';
    ctx.strokeText('10', x, y);
    ctx.fillStyle = '#f5c443';
    ctx.fillText('10', x, y);
    ctx.lineWidth = Math.max(1.5, fontSize * 0.018);
    ctx.strokeStyle = '#fff5cc';
    ctx.strokeText('10', x, y);
    ctx.restore();
  };

  drawTen(cx, 445, 220);

  // Back plate so "MESSIA" + #10 read cleanly (-Z at x = 256)
  ctx.fillStyle = '#5db7f2';
  ctx.fillRect(108, 128, 296, 540);
  ctx.strokeStyle = '#f5c443';
  ctx.lineWidth = 5;
  ctx.strokeRect(108, 128, 296, 540);

  ctx.save();
  ctx.font = '900 62px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#0f1c38';
  ctx.strokeText('MESSIA', 256, 204);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('MESSIA', 256, 204);
  ctx.restore();

  drawTen(256, 465, 320);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function createMessiaSleeveTexture(tr: ResourceTracker, isCaptain = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#f7fbff';
  ctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 128) {
    ctx.fillStyle = '#5db7f2';
    ctx.fillRect(x, 0, 64, 512);
  }

  // Gold & navy sleeve cuff
  ctx.fillStyle = '#f5c443';
  ctx.fillRect(0, 424, 512, 22);
  ctx.fillStyle = '#0f1c38';
  ctx.fillRect(0, 446, 512, 66);

  if (isCaptain) {
    // Captain armband with golden C
    ctx.fillStyle = '#0f1c38';
    ctx.fillRect(0, 228, 512, 92);
    ctx.fillStyle = '#f5c443';
    ctx.fillRect(0, 228, 512, 12);
    ctx.fillRect(0, 308, 512, 12);
    ctx.font = '900 58px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('C', 256, 274);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function createMessiaShortsTexture(tr: ResourceTracker, withNumber = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0f1c38';
  ctx.fillRect(0, 0, 512, 512);

  // Sky-blue & gold side stripes
  ctx.fillStyle = '#5db7f2';
  ctx.fillRect(0, 0, 34, 512);
  ctx.fillRect(478, 0, 34, 512);
  ctx.fillStyle = '#f5c443';
  ctx.fillRect(34, 0, 8, 512);
  ctx.fillRect(470, 0, 8, 512);
  ctx.fillRect(0, 490, 512, 22);

  if (withNumber) {
    ctx.font = '900 132px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f5c443';
    ctx.fillText('10', 256, 330);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function createMessiaSockTexture(tr: ResourceTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f7fbff';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#5db7f2';
  ctx.fillRect(0, 20, 256, 38);
  ctx.fillStyle = '#f5c443';
  ctx.fillRect(0, 58, 256, 14);
  ctx.fillStyle = '#0f1c38';
  ctx.fillRect(0, 72, 256, 20);
  ctx.fillStyle = '#5db7f2';
  ctx.fillRect(0, 140, 256, 24);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function createMessiaFaceTexture(tr: ResourceTracker): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#d49d76';
  ctx.fillRect(0, 0, 512, 512);

  const grad = ctx.createRadialGradient(256, 224, 30, 256, 256, 205);
  grad.addColorStop(0, '#e3b08a');
  grad.addColorStop(1, '#ba815b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const fx = 256;
  // Confident brows
  ctx.strokeStyle = '#332016';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fx - 54, 196);
  ctx.quadraticCurveTo(fx - 34, 184, fx - 14, 194);
  ctx.moveTo(fx + 14, 194);
  ctx.quadraticCurveTo(fx + 34, 184, fx + 54, 196);
  ctx.stroke();

  // Expressive hazel/brown eyes
  for (const ex of [fx - 34, fx + 34]) {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, 220, 14, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#472a18';
    ctx.beginPath();
    ctx.arc(ex, 220, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 2, 218, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sculpted beard & mustache contour
  ctx.fillStyle = '#3f281c';
  ctx.beginPath();
  ctx.ellipse(fx, 326, 48, 42, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#d49d76';
  ctx.beginPath();
  ctx.ellipse(fx, 304, 34, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Confident smirk
  ctx.strokeStyle = '#73372c';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(fx - 22, 302);
  ctx.quadraticCurveTo(fx + 2, 314, fx + 24, 298);
  ctx.stroke();

  // Mustache
  ctx.fillStyle = '#362116';
  ctx.beginPath();
  ctx.moveTo(fx - 30, 293);
  ctx.quadraticCurveTo(fx, 281, fx + 30, 293);
  ctx.quadraticCurveTo(fx, 295, fx - 30, 293);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tr.texs.add(tex);
  return tex;
}

function buildMessia(): CharacterRig {
  const tr = createTracker();
  const r = createEmptyRig(tr, 'messia', 0.94, 1.0, 0.04, 0.56, 1.06, 0.84, [0, 0.3, -0.18], 0.46);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd49d76, roughness: 0.62, metalness: 0.04 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x3b2417, roughness: 0.82, metalness: 0.04 });
  const beardMat = new THREE.MeshStandardMaterial({ color: 0x331f14, roughness: 0.88 });
  const pelvisShortsMat = new THREE.MeshStandardMaterial({ color: 0x0f1c38, roughness: 0.74 });
  const jerseyMat = new THREE.MeshStandardMaterial({ map: createMessiaJerseyTexture(tr), roughness: 0.74 });
  const sleeveMatL = new THREE.MeshStandardMaterial({ map: createMessiaSleeveTexture(tr, true), roughness: 0.74 });
  const sleeveMatR = new THREE.MeshStandardMaterial({ map: createMessiaSleeveTexture(tr, false), roughness: 0.74 });
  const shortsMatL = new THREE.MeshStandardMaterial({ map: createMessiaShortsTexture(tr, true), roughness: 0.74 });
  const shortsMatR = new THREE.MeshStandardMaterial({ map: createMessiaShortsTexture(tr, false), roughness: 0.74 });
  const sockMat = new THREE.MeshStandardMaterial({ map: createMessiaSockTexture(tr), roughness: 0.84 });
  const faceMat = new THREE.MeshStandardMaterial({ map: createMessiaFaceTexture(tr), roughness: 0.58 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.28, metalness: 0.16 });
  const bootGoldMat = new THREE.MeshStandardMaterial({ color: 0xf5c443, roughness: 0.25, metalness: 0.55, emissive: 0x241700 });

  // Pelvis & Athletic Torso
  addMesh(tr, r.pelvis, new THREE.CylinderGeometry(0.16, 0.17, 0.18, 24), pelvisShortsMat, [0, 0.02, 0], [0, 0, 0], [1.04, 1, 0.82]);
  r.spine.position.y = 0.04;
  r.chest.position.y = 0.06;

  addMesh(
    tr,
    r.chest,
    new THREE.CylinderGeometry(0.202, 0.16, 0.48, 36, 1, false, Math.PI / 2, Math.PI * 2),
    jerseyMat,
    [0, 0.24, 0],
    [0, 0, 0],
    [1.06, 1, 0.78],
  );

  // Neck, Face, Sculpted Hair & Beard
  addMesh(tr, r.chest, new THREE.CylinderGeometry(0.056, 0.066, 0.11, 16), skinMat, [0, 0.53, 0]);
  r.head.position.set(0, 0.66, 0);

  addMesh(
    tr,
    r.head,
    new THREE.SphereGeometry(0.122, 28, 24, -Math.PI / 2, Math.PI * 2),
    faceMat,
    [0, 0, 0],
    [0, 0, 0],
    [0.92, 1.12, 0.96],
  );
  addMesh(tr, r.head, new THREE.ConeGeometry(0.017, 0.044, 8), skinMat, [0, -0.005, 0.122], [Math.PI * 0.42, 0, 0]);

  // Sculpted 3D beard chin guard
  addMesh(tr, r.head, new THREE.SphereGeometry(0.052, 14, 12), beardMat, [0, -0.095, 0.072], [0, 0, 0], [1.18, 0.86, 0.84]);
  addMesh(tr, r.head, new THREE.BoxGeometry(0.15, 0.04, 0.11), beardMat, [0, -0.088, 0.035], [0.15, 0, 0]);

  // Swept champion hair cap + styled quiff layers
  addMesh(tr, r.head, new THREE.SphereGeometry(0.127, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, [0, 0.025, -0.014], [-0.24, 0, 0], [0.97, 1.06, 1.04]);
  addMesh(tr, r.head, new THREE.BoxGeometry(0.17, 0.07, 0.16), hairMat, [-0.01, 0.115, 0.02], [-0.18, 0.1, -0.14], [1.0, 1.0, 1.0]);
  addMesh(tr, r.head, new THREE.ConeGeometry(0.058, 0.11, 10), hairMat, [0.02, 0.145, 0.055], [-0.85, 0.18, -0.25]);
  addMesh(tr, r.head, new THREE.ConeGeometry(0.048, 0.095, 10), hairMat, [-0.035, 0.135, 0.045], [-0.75, -0.15, 0.2]);

  // Arms (left arm wears gold Captain armband)
  const buildArm = (arm: THREE.Group, forearm: THREE.Group, side: 1 | -1) => {
    arm.position.set(side * 0.235, 0.43, 0);
    addMesh(
      tr,
      arm,
      new THREE.CylinderGeometry(0.066, 0.055, 0.19, 20, 1, false, Math.PI / 2),
      side === 1 ? sleeveMatL : sleeveMatR,
      [0, -0.08, 0],
    );
    addMesh(tr, arm, new THREE.CylinderGeometry(0.048, 0.042, 0.14, 16), skinMat, [0, -0.21, 0]);
    forearm.position.set(0, -0.28, 0);
    addMesh(tr, forearm, new THREE.CylinderGeometry(0.041, 0.031, 0.25, 16), skinMat, [0, -0.125, 0]);
    addMesh(tr, forearm, new THREE.SphereGeometry(0.037, 12, 10), skinMat, [0, -0.27, 0], [0, 0, 0], [0.75, 1.25, 0.95]);
  };
  buildArm(r.armL, r.forearmL, 1);
  buildArm(r.armR, r.forearmR, -1);

  // Legs & White/Gold Champion Boots (grounded accurately at y = 0 for basePelvisY = 0.94)
  const buildLeg = (thigh: THREE.Group, knee: THREE.Group, ankle: THREE.Group, side: 1 | -1) => {
    thigh.position.set(side * 0.095, -0.035, 0);
    addMesh(
      tr,
      thigh,
      new THREE.CylinderGeometry(0.09, 0.084, 0.24, 24, 1, false, side === 1 ? Math.PI * 0.5 : -Math.PI * 0.5),
      side === 1 ? shortsMatL : shortsMatR,
      [0, -0.11, 0],
    );
    addMesh(tr, thigh, new THREE.CylinderGeometry(0.07, 0.055, 0.24, 18), skinMat, [0, -0.3, 0]);
    knee.position.set(0, -0.425, 0);
    addMesh(tr, knee, new THREE.SphereGeometry(0.053, 14, 12), skinMat);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.051, 0.053, 0.1, 16), skinMat, [0, -0.05, 0]);
    addMesh(tr, knee, new THREE.CylinderGeometry(0.054, 0.04, 0.34, 20), sockMat, [0, -0.25, 0]);
    ankle.position.set(0, -0.43, 0);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.092, 0.072, 0.23), bootMat, [0, -0.014, 0.05]);
    addMesh(tr, ankle, new THREE.SphereGeometry(0.046, 12, 10), bootMat, [0, -0.02, 0.15], [0, 0, 0], [1.0, 0.72, 1.35]);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.098, 0.02, 0.18), bootGoldMat, [0, -0.012, 0.06]);
    addMesh(tr, ankle, new THREE.BoxGeometry(0.096, 0.012, 0.21), bootGoldMat, [0, -0.044, 0.05]);
  };
  buildLeg(r.thighL, r.kneeL, r.ankleL, 1);
  buildLeg(r.thighR, r.kneeR, r.ankleR, -1);

  return r;
}

export function createCharacter(id: CharacterId): CharacterRig {
  switch (id) {
    case 'sm':
      return buildSM();
    case 'motu':
      return buildMotu();
    case 'tung':
      return buildTungTungSahur();
    case 'sheru':
      return buildSheruVai();
    case 'hamza':
      return buildHamza();
    case 'messia':
      return buildMessia();
  }
}

// =====================================================================
// RUNNING, JUMP, CROUCH & SURF ANIMATION CONTROLLER
// =====================================================================
export class CharacterAnimator {
  public rig: CharacterRig;
  private mode: AnimMode = 'idle';
  private speed = 1.0;
  private elapsed = 0;
  private runPhase = 0;
  private airVy = 0;
  private laneBank = 0;
  private hasHoverboard = false;
  private hasJetpack = false;

  private cur = {
    pelvisY: 0,
    pelvisRotY: 0,
    pelvisRotZ: 0,
    spineX: 0,
    chestY: 0,
    headX: 0,
    armLX: 0,
    armLZ: 0.16,
    forearmLX: -0.3,
    armRX: 0,
    armRZ: -0.16,
    forearmRX: -0.3,
    thighLX: 0,
    kneeLX: 0.04,
    ankleLX: 0,
    thighRX: 0,
    kneeRX: 0.04,
    ankleRX: 0,
  };

  constructor(rig: CharacterRig) {
    this.rig = rig;
    this.cur.pelvisY = rig.basePelvisY;
  }

  public setMode(mode: AnimMode): void {
    this.mode = mode;
  }

  public setSpeed(speed: number): void {
    this.speed = THREE.MathUtils.clamp(speed, 0.5, 2.0);
  }

  public setRunnerContext(ctx: {
    vy: number;
    laneBank: number;
    hasHoverboard: boolean;
    hasJetpack: boolean;
  }): void {
    this.airVy = ctx.vy;
    this.laneBank = ctx.laneBank;
    this.hasHoverboard = ctx.hasHoverboard;
    this.hasJetpack = ctx.hasJetpack;
  }

  public update(dt: number): void {
    const safeDt = Math.min(dt, 0.05);
    this.elapsed += safeDt;
    const r = this.rig;

    let tPelvisY = r.basePelvisY;
    let tPelvisRotY = 0;
    const tPelvisRotZ = THREE.MathUtils.clamp(-this.laneBank * 0.25, -0.36, 0.36);
    let tSpineX = 0;
    let tChestY = 0;
    let tHeadX = 0;
    let tArmLX = 0;
    let tArmLZ = 0.16 + r.armOutOffset;
    let tForearmLX = -0.3;
    let tArmRX = 0;
    let tArmRZ = -0.16 - r.armOutOffset;
    let tForearmRX = -0.3;
    let tThighLX = 0;
    let tKneeLX = 0.04;
    let tAnkleLX = 0;
    let tThighRX = 0;
    let tKneeRX = 0.04;
    let tAnkleRX = 0;

    if (this.mode === 'apose') {
      tArmLZ = r.armAPoseAngle;
      tArmRZ = -r.armAPoseAngle;
      tForearmLX = -0.12;
      tForearmRX = -0.12;
    } else if (this.mode === 'crouch') {
      tPelvisY = r.basePelvisY * 0.49;
      tSpineX = 0.66 * r.spineBendScale;
      tHeadX = r.lockHead ? -0.18 : -0.42;
      tThighLX = -1.25;
      tKneeLX = 1.68;
      tAnkleLX = -0.25;
      tThighRX = -0.68;
      tKneeRX = 1.82;
      tAnkleRX = 0.32;
      tArmLX = 0.62;
      tArmLZ = 0.34 + r.armOutOffset;
      tForearmLX = -0.68;
      tArmRX = 0.62;
      tArmRZ = -0.34 - r.armOutOffset;
      tForearmRX = -0.68;
    } else if (this.mode === 'jump') {
      if (this.hasJetpack) {
        tSpineX = 0.34 * r.spineBendScale;
        tHeadX = r.lockHead ? -0.08 : -0.26;
        tThighLX = 0.28;
        tKneeLX = 0.34;
        tThighRX = 0.44;
        tKneeRX = 0.48;
        tArmLX = 0.48;
        tArmLZ = 0.56 + r.armOutOffset;
        tForearmLX = -0.45;
        tArmRX = 0.48;
        tArmRZ = -0.56 - r.armOutOffset;
        tForearmRX = -0.45;
      } else {
        const up = this.airVy > 0;
        tSpineX = 0.18 * r.spineBendScale;
        tHeadX = r.lockHead ? 0 : -0.14;
        tThighLX = up ? -0.98 : -0.25;
        tKneeLX = up ? 1.38 : 0.42;
        tAnkleLX = up ? 0.25 : 0.15;
        tThighRX = up ? 0.34 : -0.62;
        tKneeRX = up ? 0.48 : 0.92;
        tAnkleRX = 0.22;
        tArmLX = up ? -1.38 : -0.42;
        tArmRX = up ? -1.05 : -0.42;
        tArmLZ = 0.42 + r.armOutOffset;
        tArmRZ = -0.42 - r.armOutOffset;
        tForearmLX = tForearmRX = -0.95;
      }
    } else if (this.mode === 'run') {
      this.runPhase += safeDt * 9.8 * this.speed;
      const pL = this.runPhase;
      const pR = this.runPhase + Math.PI;
      const s = r.strideScale;

      tPelvisY = r.basePelvisY - 0.04 + Math.sin(pL * 2 - 0.65) * 0.052;
      tPelvisRotY = Math.sin(pL) * 0.15;
      tSpineX = (0.22 + this.speed * 0.05) * r.spineBendScale;
      tChestY = -Math.sin(pL) * 0.18 * r.spineBendScale;
      tHeadX = r.lockHead ? 0 : -0.14;

      tArmLX = (Math.sin(pL) * 0.88 - 0.08) * s;
      tArmRX = (Math.sin(pR) * 0.88 - 0.08) * s;
      tForearmLX = -1.48 - Math.max(0, -Math.sin(pL)) * 0.28;
      tForearmRX = -1.48 - Math.max(0, -Math.sin(pR)) * 0.28;

      const swingL = 0.5 + 0.5 * Math.cos(pL);
      const swingR = 0.5 + 0.5 * Math.cos(pR);
      tThighLX = (-0.88 * Math.sin(pL) - 0.14 * Math.sin(2 * pL)) * s;
      tKneeLX = 0.14 + swingL * 1.28;
      tAnkleLX = -0.22 * Math.sin(pL) - 0.15 * swingL + 0.12;

      tThighRX = (-0.88 * Math.sin(pR) - 0.14 * Math.sin(2 * pR)) * s;
      tKneeRX = 0.14 + swingR * 1.28;
      tAnkleRX = -0.22 * Math.sin(pR) - 0.15 * swingR + 0.12;
    } else if (this.hasHoverboard) {
      tPelvisY = r.basePelvisY - 0.06;
      tSpineX = 0.14 * r.spineBendScale;
      tThighLX = -0.32;
      tKneeLX = 0.45;
      tThighRX = 0.18;
      tKneeRX = 0.35;
      tArmLX = -0.15;
      tArmLZ = 0.78 + r.armOutOffset;
      tForearmLX = -0.35;
      tArmRX = -0.15;
      tArmRZ = -0.78 - r.armOutOffset;
      tForearmRX = -0.35;
    } else if (r.id === 'sheru') {
      // Iconic luxury watch swagger idle pose
      const breath = Math.sin(this.elapsed * 2.0);
      tPelvisY = r.basePelvisY + breath * 0.008;
      tHeadX = -0.04 + breath * 0.012;
      tChestY = -0.08;
      tArmLX = -0.55;
      tArmLZ = 0.32 + r.armOutOffset;
      tForearmLX = -1.32;
      tArmRX = 0.08;
      tArmRZ = -0.14 - r.armOutOffset;
      tForearmRX = -0.22;
      tThighLX = -0.04;
      tKneeLX = 0.05;
      tThighRX = 0.03;
      tKneeRX = 0.02;
    } else {
      const breath = Math.sin(this.elapsed * 2.2);
      tPelvisY = r.basePelvisY + breath * 0.006;
      tSpineX = 0.02 * r.spineBendScale;
      tArmLX = 0.05 + Math.sin(this.elapsed * 1.1) * 0.03;
      tArmRX = 0.05 - Math.sin(this.elapsed * 1.1) * 0.03;
    }

    const k = this.mode === 'jump' || this.mode === 'crouch' ? 18 : 14;
    this.cur.pelvisY = THREE.MathUtils.damp(this.cur.pelvisY, tPelvisY, k, safeDt);
    this.cur.pelvisRotY = THREE.MathUtils.damp(this.cur.pelvisRotY, tPelvisRotY, k, safeDt);
    this.cur.pelvisRotZ = THREE.MathUtils.damp(this.cur.pelvisRotZ, tPelvisRotZ, k, safeDt);
    this.cur.spineX = THREE.MathUtils.damp(this.cur.spineX, tSpineX, k, safeDt);
    this.cur.chestY = THREE.MathUtils.damp(this.cur.chestY, tChestY, k, safeDt);
    this.cur.headX = THREE.MathUtils.damp(this.cur.headX, tHeadX, k, safeDt);
    this.cur.armLX = THREE.MathUtils.damp(this.cur.armLX, tArmLX, k, safeDt);
    this.cur.armLZ = THREE.MathUtils.damp(this.cur.armLZ, tArmLZ, k, safeDt);
    this.cur.forearmLX = THREE.MathUtils.damp(this.cur.forearmLX, tForearmLX, k, safeDt);
    this.cur.armRX = THREE.MathUtils.damp(this.cur.armRX, tArmRX, k, safeDt);
    this.cur.armRZ = THREE.MathUtils.damp(this.cur.armRZ, tArmRZ, k, safeDt);
    this.cur.forearmRX = THREE.MathUtils.damp(this.cur.forearmRX, tForearmRX, k, safeDt);
    this.cur.thighLX = THREE.MathUtils.damp(this.cur.thighLX, tThighLX, k, safeDt);
    this.cur.kneeLX = THREE.MathUtils.damp(this.cur.kneeLX, tKneeLX, k, safeDt);
    this.cur.ankleLX = THREE.MathUtils.damp(this.cur.ankleLX, tAnkleLX, k, safeDt);
    this.cur.thighRX = THREE.MathUtils.damp(this.cur.thighRX, tThighRX, k, safeDt);
    this.cur.kneeRX = THREE.MathUtils.damp(this.cur.kneeRX, tKneeRX, k, safeDt);
    this.cur.ankleRX = THREE.MathUtils.damp(this.cur.ankleRX, tAnkleRX, k, safeDt);

    r.pelvis.position.y = this.cur.pelvisY;
    r.pelvis.rotation.set(0, this.cur.pelvisRotY, this.cur.pelvisRotZ);
    r.spine.rotation.x = this.cur.spineX;
    r.chest.rotation.y = this.cur.chestY;
    r.head.rotation.x = this.cur.headX;

    r.armL.rotation.set(this.cur.armLX, 0, this.cur.armLZ);
    r.forearmL.rotation.x = this.cur.forearmLX;
    r.armR.rotation.set(this.cur.armRX, 0, this.cur.armRZ);
    r.forearmR.rotation.x = this.cur.forearmRX;

    r.thighL.rotation.x = this.cur.thighLX;
    r.kneeL.rotation.x = this.cur.kneeLX;
    r.ankleL.rotation.x = this.cur.ankleLX;
    r.thighR.rotation.x = this.cur.thighRX;
    r.kneeR.rotation.x = this.cur.kneeRX;
    r.ankleR.rotation.x = this.cur.ankleRX;
  }
}
