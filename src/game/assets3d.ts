import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createJetpackModel, disposeObjectTree } from './gearModels';

export type StudioAssetId =
  | 'tree_pine_tall'
  | 'tree_pine_snow'
  | 'tree_oak_spring'
  | 'tree_oak_autumn'
  | 'tree_sakura'
  | 'tree_palm'
  | 'tree_acacia'
  | 'tree_bush_berry'
  | 'grass_tuft'
  | 'grass_flowers'
  | 'grass_tall_reeds'
  | 'hut_village'
  | 'tea_stall'
  | 'building_shop'
  | 'building_city'
  | 'building_tower'
  | 'rock_boulder'
  | 'rock_cliff'
  | 'fence_wood'
  | 'fence_metal_city'
  | 'trap_barrier_jump'
  | 'trap_barrier_slide'
  | 'trap_train_car'
  | 'coin'
  | 'power_magnet'
  | 'power_jetpack'
  | 'power_sneakers'
  | 'power_multiplier_2x'
  | 'music_token'
  | 'stairs_container'
  | 'stairs_bus'
  | 'stairs_pillar'
  | 'giftbox'
  | 'container';

export class StudioAssetLibrary {
  private readonly templates = new Map<StudioAssetId, THREE.Group>();
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly matCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly customTemplates: THREE.Group[] = [];

  constructor() {
    this.buildAll();
  }

  private flatGeom(geom: THREE.BufferGeometry): THREE.BufferGeometry {
    const g = geom.index ? geom.toNonIndexed() : geom;
    if (g !== geom) geom.dispose();
    g.computeVertexNormals();
    this.geometries.push(g);
    return g;
  }

  private mat(
    color: number,
    roughness = 0.78,
    metalness = 0.05,
    emissive = 0x000000,
    emissiveIntensity = 0,
    opacity = 1,
  ): THREE.MeshStandardMaterial {
    const key = `${color}_${roughness}_${metalness}_${emissive}_${emissiveIntensity}_${opacity}`;
    const existing = this.matCache.get(key);
    if (existing) return existing;

    const m = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      emissive,
      emissiveIntensity,
      flatShading: true,
    });
    if (opacity < 1) {
      m.transparent = true;
      m.opacity = opacity;
    }
    this.matCache.set(key, m);
    this.materials.push(m);
    return m;
  }

  private addPart(
    parent: THREE.Object3D,
    geom: THREE.BufferGeometry,
    material: THREE.Material,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
    castShadow = true,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.flatGeom(geom), material);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.rotation.set(rot[0], rot[1], rot[2]);
    mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private createTriPrism(
    width: number,
    height: number,
    depth: number,
  ): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    shape.lineTo(width / 2, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const geom = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
    geom.translate(0, 0, -depth / 2);
    return geom;
  }

  private displaceRock(
    geom: THREE.BufferGeometry,
    amount = 0.28,
    seed = 1,
  ): THREE.BufferGeometry {
    const pos = geom.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const kx = Math.round(v.x * 1000) / 1000;
      const ky = Math.round(v.y * 1000) / 1000;
      const kz = Math.round(v.z * 1000) / 1000;
      const n =
        Math.sin(kx * 3.7 + ky * 5.3 + kz * 7.1 + seed * 11.3) * 0.5 +
        Math.cos(kx * 6.1 - ky * 4.2 + kz * 2.9 + seed) * 0.5;
      v.multiplyScalar(1 + n * amount);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geom.computeVertexNormals();
    return geom;
  }

  private addGrassBlade(
    parent: THREE.Object3D,
    material: THREE.Material,
    x: number,
    z: number,
    height: number,
    tiltX: number,
    tiltZ: number,
    rotY: number,
  ): void {
    const blade = new THREE.Group();
    blade.position.set(x, 0, z);
    blade.rotation.set(tiltX, rotY, tiltZ);
    this.addPart(
      blade,
      new THREE.ConeGeometry(0.065, height, 4),
      material,
      [0, height / 2, 0],
      [0, 0, 0],
      [1, 1, 0.25],
      false,
    );
    parent.add(blade);
  }

  private optimizeTemplate(
    raw: THREE.Group,
    castShadow: boolean,
    receiveShadow: boolean,
  ): THREE.Group {
    raw.updateMatrixWorld(true);
    const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();

    raw.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat) return;
      const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
      g.applyMatrix4(obj.matrixWorld);
      if (g.hasAttribute('uv')) g.deleteAttribute('uv');
      if (!g.hasAttribute('normal')) g.computeVertexNormals();
      const list = byMaterial.get(mat);
      if (list) list.push(g);
      else byMaterial.set(mat, [g]);
    });

    const out = new THREE.Group();
    out.name = raw.name;
    byMaterial.forEach((parts, mat) => {
      const merged = mergeGeometries(parts, false);
      parts.forEach((p) => p.dispose());
      if (merged) {
        this.geometries.push(merged);
        const m = new THREE.Mesh(merged, mat);
        m.castShadow = castShadow;
        m.receiveShadow = receiveShadow;
        out.add(m);
      }
    });
    return out;
  }

  private buildAll(): void {
    const rawItems: Array<[StudioAssetId, THREE.Group, boolean, boolean]> = [
      ['tree_pine_tall', this.buildPineTall(), false, false],
      ['tree_pine_snow', this.buildPineSnow(), false, false],
      [
        'tree_oak_spring',
        this.buildOakTree('Tree_Oak_Spring', 0x6b3e26, 0x16a34a, 0x22c55e, 0x4ade80, 1.0),
        false,
        false,
      ],
      [
        'tree_oak_autumn',
        this.buildOakTree('Tree_Oak_Autumn', 0x5c3a21, 0xea580c, 0xf59e0b, 0xdc2626, 0.92),
        false,
        false,
      ],
      ['tree_sakura', this.buildSakuraTree(), false, false],
      ['tree_palm', this.buildPalmTree(), false, false],
      ['tree_acacia', this.buildAcaciaTree(), false, false],
      ['tree_bush_berry', this.buildBerryBush(), false, false],

      ['grass_tuft', this.buildGrassTuft(), false, false],
      ['grass_flowers', this.buildGrassFlowers(), false, false],
      ['grass_tall_reeds', this.buildTallReeds(), false, false],

      ['hut_village', this.buildVillageHut(), false, false],
      ['tea_stall', this.buildTeaStall(), false, false],
      ['building_shop', this.buildShopBuilding(), false, false],
      ['building_city', this.buildCityBuilding(), false, false],
      ['building_tower', this.buildTowerBuilding(), false, false],

      ['rock_boulder', this.buildRock(), false, false],
      ['rock_cliff', this.buildCliffRock(), false, false],
      ['fence_wood', this.buildFence(), false, false],
      ['fence_metal_city', this.buildMetalFence(), false, false],

      ['trap_barrier_jump', this.buildJumpBarrier(), true, false],
      ['trap_barrier_slide', this.buildSlideBarrier(), true, false],
      ['trap_train_car', this.buildTrainCar(), true, true],

      ['coin', this.buildCoin(), false, false],
      ['power_magnet', this.buildMagnet(), false, false],
      ['power_sneakers', this.buildSneakers(), false, false],
      ['power_multiplier_2x', this.buildMultiplier2X(), false, false],
      ['music_token', this.buildMusicToken(), false, false],
      ['stairs_container', this.buildStairRamp(2.50, 5.2, 0xd9483b, 0x94a3b8), true, true],
      ['stairs_bus', this.buildStairRamp(2.65, 5.4, 0x2563eb, 0x94a3b8), true, true],
      ['stairs_pillar', this.buildStairRamp(2.85, 5.6, 0x785233, 0xa8a29e), true, true],
      ['giftbox', this.buildGiftbox(), false, false],
      ['container', this.buildContainer(), true, true],
    ];

    // Replace legacy primitive jetpack pickup with the new Industrial Jetpack model
    const pickupJetpack = createJetpackModel('industrial');
    pickupJetpack.scale.setScalar(1.42);
    pickupJetpack.userData.update?.(0, { thrust: 0.75 });
    this.customTemplates.push(pickupJetpack);
    this.templates.set('power_jetpack', pickupJetpack);

    // Clear raw unmerged geometries accumulated during builder calls, keep only merged ones
    const unmerged = [...this.geometries];
    this.geometries.length = 0;

    for (const [id, rawGroup, castS, recvS] of rawItems) {
      this.templates.set(id, this.optimizeTemplate(rawGroup, castS, recvS));
    }

    unmerged.forEach((g) => g.dispose());
  }

  public cloneAsset(id: StudioAssetId): THREE.Group {
    const tpl = this.templates.get(id)!;
    return tpl.clone(true);
  }

  // ==========================
  // 1. TREES
  // ==========================
  private buildPineTall(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Tree_Pine_Tall';
    const bark = this.mat(0x6b3e26, 0.92);
    const l1 = this.mat(0x166534, 0.85);
    const l2 = this.mat(0x15803d, 0.85);
    const l3 = this.mat(0x22c55e, 0.82);
    this.addPart(g, new THREE.CylinderGeometry(0.14, 0.34, 1.8, 7), bark, [0, 0.9, 0]);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.3;
      this.addPart(
        g,
        new THREE.ConeGeometry(0.16, 0.5, 5),
        bark,
        [Math.cos(a) * 0.28, 0.14, Math.sin(a) * 0.28],
        [0, -a, -0.5],
      );
    }
    this.addPart(g, new THREE.ConeGeometry(1.35, 1.65, 8), l1, [0, 2.1, 0], [0, 0.1, 0]);
    this.addPart(g, new THREE.ConeGeometry(1.1, 1.45, 8), l2, [0, 2.95, 0], [0, 0.5, 0]);
    this.addPart(g, new THREE.ConeGeometry(0.84, 1.25, 7), l1, [0, 3.7, 0], [0, 0.9, 0]);
    this.addPart(g, new THREE.ConeGeometry(0.55, 1.05, 7), l3, [0, 4.35, 0], [0, 1.3, 0]);
    return g;
  }

  private buildPineSnow(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Tree_Pine_Snow';
    const bark = this.mat(0x5c3a21, 0.9);
    const pine = this.mat(0x1e5653, 0.85);
    const snow = this.mat(0xf1f5f9, 0.65);
    this.addPart(g, new THREE.CylinderGeometry(0.12, 0.22, 1.0, 7), bark, [0, 0.5, 0]);
    const tiers = [
      { r: 0.95, h: 1.15, y: 1.35, rot: 0.1 },
      { r: 0.72, h: 1.0, y: 2.0, rot: 0.6 },
      { r: 0.48, h: 0.85, y: 2.55, rot: 1.1 },
    ];
    tiers.forEach((t) => {
      this.addPart(g, new THREE.ConeGeometry(t.r, t.h, 7), pine, [0, t.y, 0], [0, t.rot, 0]);
      this.addPart(
        g,
        new THREE.ConeGeometry(t.r * 0.78, t.h * 0.55, 7),
        snow,
        [0, t.y + t.h * 0.26, 0],
        [0, t.rot, 0],
      );
    });
    return g;
  }

  private buildOakTree(
    name: string,
    barkCol: number,
    colA: number,
    colB: number,
    colC: number,
    scale = 1.0,
  ): THREE.Group {
    const g = new THREE.Group();
    g.name = name;
    const bark = this.mat(barkCol, 0.9);
    const leafA = this.mat(colA, 0.85);
    const leafB = this.mat(colB, 0.85);
    const leafC = this.mat(colC, 0.85);
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.2 * scale, 0.36 * scale, 1.8 * scale, 7),
      bark,
      [0, 0.9 * scale, 0],
    );
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.09 * scale, 0.14 * scale, 1.0 * scale, 6),
      bark,
      [0.38 * scale, 1.7 * scale, 0.12 * scale],
      [0.1, 0, -0.7],
    );
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.08 * scale, 0.13 * scale, 0.9 * scale, 6),
      bark,
      [-0.36 * scale, 1.65 * scale, -0.15 * scale],
      [-0.15, 0, 0.65],
    );
    this.addPart(
      g,
      new THREE.IcosahedronGeometry(1.0 * scale, 1),
      leafA,
      [0, 2.55 * scale, 0],
      [0.2, 0.4, 0],
      [1.15, 0.9, 1.1],
    );
    this.addPart(
      g,
      new THREE.IcosahedronGeometry(0.72 * scale, 1),
      leafB,
      [0.72 * scale, 2.25 * scale, 0.28 * scale],
    );
    this.addPart(
      g,
      new THREE.IcosahedronGeometry(0.68 * scale, 1),
      leafC,
      [-0.68 * scale, 2.2 * scale, -0.25 * scale],
    );
    this.addPart(
      g,
      new THREE.IcosahedronGeometry(0.62 * scale, 1),
      leafB,
      [0.1 * scale, 3.0 * scale, -0.42 * scale],
    );
    this.addPart(
      g,
      new THREE.IcosahedronGeometry(0.55 * scale, 1),
      leafC,
      [-0.15 * scale, 2.4 * scale, 0.62 * scale],
    );
    return g;
  }

  private buildSakuraTree(): THREE.Group {
    const g = this.buildOakTree(
      'Tree_Sakura',
      0x4a2c2a,
      0xf472b6,
      0xf9a8d4,
      0xfbcfe8,
      0.95,
    );
    const petal = this.mat(0xf472b6, 0.7);
    for (let i = 0; i < 8; i++) {
      const a = i * 0.8 + 0.2;
      const dist = 0.55 + (i % 3) * 0.35;
      this.addPart(
        g,
        new THREE.BoxGeometry(0.14, 0.03, 0.1),
        petal,
        [Math.cos(a) * dist, 0.015, Math.sin(a) * dist],
        [0, a, 0],
        [1, 1, 1],
        false,
      );
    }
    return g;
  }

  private buildPalmTree(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Tree_Palm';
    const trunk = this.mat(0x8c5a32, 0.9);
    const frondA = this.mat(0x22c55e, 0.8);
    const frondB = this.mat(0x16a34a, 0.8);
    const coconut = this.mat(0x5c3317, 0.85);

    let cx = 0;
    let cy = 0;
    let tilt = 0;
    for (let i = 0; i < 7; i++) {
      const rBot = 0.24 - i * 0.02;
      const rTop = 0.22 - i * 0.02;
      const h = 0.55;
      tilt += 0.055;
      const nx = cx + Math.sin(tilt) * (h * 0.5);
      const ny = cy + Math.cos(tilt) * (h * 0.5);
      this.addPart(
        g,
        new THREE.CylinderGeometry(rTop, rBot, h + 0.04, 7),
        trunk,
        [nx, ny, 0],
        [0, 0, -tilt],
      );
      cx += Math.sin(tilt) * h;
      cy += Math.cos(tilt) * h;
    }

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      this.addPart(g, new THREE.IcosahedronGeometry(0.16, 0), coconut, [
        cx + Math.cos(a) * 0.18,
        cy - 0.12,
        Math.sin(a) * 0.18,
      ]);
    }

    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI * 2) / 6;
      const pivot = new THREE.Group();
      pivot.position.set(cx, cy, 0);
      pivot.rotation.y = angle;
      const fMat = i % 2 === 0 ? frondA : frondB;
      this.addPart(pivot, new THREE.BoxGeometry(0.38, 0.06, 0.85), fMat, [0, 0.14, 0.45], [-0.25, 0, 0]);
      this.addPart(pivot, new THREE.BoxGeometry(0.46, 0.05, 0.85), fMat, [0, 0.12, 1.15], [0.22, 0, 0]);
      this.addPart(
        pivot,
        new THREE.ConeGeometry(0.22, 0.75, 4),
        fMat,
        [0, -0.22, 1.72],
        [2.1, 0, 0],
        [1.0, 1.0, 0.25],
      );
      g.add(pivot);
    }
    return g;
  }

  private buildAcaciaTree(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Tree_Acacia';
    const bark = this.mat(0x785233, 0.92);
    const leaf1 = this.mat(0x4d7c0f, 0.85);
    const leaf2 = this.mat(0x65a30d, 0.85);
    this.addPart(g, new THREE.CylinderGeometry(0.2, 0.34, 1.9, 7), bark, [0, 0.95, 0]);
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.08, 0.13, 1.3, 6),
      bark,
      [0.55, 2.0, 0.2],
      [0.15, 0, -0.85],
    );
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.08, 0.13, 1.2, 6),
      bark,
      [-0.52, 1.95, -0.25],
      [-0.2, 0, 0.85],
    );
    this.addPart(g, new THREE.CylinderGeometry(0.07, 0.11, 1.0, 6), bark, [0, 2.05, 0.45], [0.75, 0, 0]);
    this.addPart(g, new THREE.CylinderGeometry(1.5, 1.75, 0.48, 9), leaf1, [0.1, 2.65, 0]);
    this.addPart(g, new THREE.CylinderGeometry(1.0, 1.25, 0.4, 8), leaf2, [-0.85, 2.45, -0.3]);
    this.addPart(g, new THREE.CylinderGeometry(0.9, 1.15, 0.38, 8), leaf2, [0.95, 2.5, 0.35]);
    return g;
  }

  private buildBerryBush(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Tree_Bush_Berry';
    const bush1 = this.mat(0x16a34a, 0.85);
    const bush2 = this.mat(0x22c55e, 0.85);
    const berry = this.mat(0xef4444, 0.4, 0.1);
    this.addPart(
      g,
      new THREE.IcosahedronGeometry(0.55, 1),
      bush1,
      [0, 0.42, 0],
      [0.2, 0.1, 0],
      [1.15, 0.85, 1.15],
    );
    this.addPart(g, new THREE.IcosahedronGeometry(0.42, 1), bush2, [0.42, 0.34, 0.2]);
    this.addPart(g, new THREE.IcosahedronGeometry(0.38, 1), bush2, [-0.38, 0.3, -0.22]);
    this.addPart(g, new THREE.IcosahedronGeometry(0.34, 1), bush1, [-0.15, 0.62, 0.18]);
    const pts: Array<[number, number, number]> = [
      [0.35, 0.58, 0.42],
      [-0.28, 0.65, 0.32],
      [0.12, 0.82, -0.15],
      [0.58, 0.4, -0.15],
      [-0.48, 0.38, 0.12],
    ];
    pts.forEach((p) => this.addPart(g, new THREE.IcosahedronGeometry(0.075, 0), berry, p));
    return g;
  }

  // ==========================
  // 2. GRASS & FOLIAGE
  // ==========================
  private buildGrassTuft(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Grass_Tuft';
    const g1 = this.mat(0x22c55e, 0.82);
    const g2 = this.mat(0x4ade80, 0.82);
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI * 2) / 14 + (i % 2) * 0.15;
      const r = 0.05 + (i % 3) * 0.1;
      const h = 0.32 + (i % 4) * 0.12;
      this.addGrassBlade(
        g,
        i % 2 === 0 ? g1 : g2,
        Math.cos(a) * r,
        Math.sin(a) * r,
        h,
        0.22 + (i % 3) * 0.12,
        0,
        a,
      );
    }
    return g;
  }

  private buildGrassFlowers(): THREE.Group {
    const g = this.buildGrassTuft();
    g.name = 'Grass_Flowers';
    const stemMat = this.mat(0x16a34a, 0.85);
    const flowerColors = [0xfacc15, 0xf472b6, 0xf8fafc, 0xfb923c];
    const spots: Array<[number, number, number]> = [
      [-0.2, 0.15, 0.45],
      [0.22, -0.1, 0.52],
      [0.05, 0.25, 0.4],
      [-0.15, -0.22, 0.48],
      [0.18, 0.18, 0.38],
    ];
    spots.forEach(([x, z, h], idx) => {
      this.addPart(
        g,
        new THREE.CylinderGeometry(0.015, 0.02, h, 5),
        stemMat,
        [x, h / 2, z],
        [0, 0, 0],
        [1, 1, 1],
        false,
      );
      const petalMat = this.mat(flowerColors[idx % flowerColors.length], 0.55);
      this.addPart(
        g,
        new THREE.IcosahedronGeometry(0.075, 0),
        petalMat,
        [x, h + 0.03, z],
        [0, idx, 0],
        [1.2, 0.65, 1.2],
        false,
      );
    });
    return g;
  }

  private buildTallReeds(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Grass_Tall_Reeds';
    const green = this.mat(0x4d7c0f, 0.85);
    const dry = this.mat(0xa3e635, 0.82);
    const cattail = this.mat(0x713f12, 0.9);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const r = 0.08 + (i % 3) * 0.12;
      const h = 0.85 + (i % 4) * 0.25;
      this.addGrassBlade(
        g,
        i % 2 === 0 ? green : dry,
        Math.cos(a) * r,
        Math.sin(a) * r,
        h,
        0.15,
        0,
        a,
      );
    }
    const stalks: Array<[number, number, number]> = [
      [0.08, 0.05, 1.35],
      [-0.12, -0.06, 1.2],
      [0.02, -0.14, 1.45],
    ];
    for (const [x, z, h] of stalks) {
      this.addPart(
        g,
        new THREE.CylinderGeometry(0.02, 0.025, h, 5),
        green,
        [x, h / 2, z],
        [0, 0, 0],
        [1, 1, 1],
        false,
      );
      this.addPart(
        g,
        new THREE.CylinderGeometry(0.045, 0.045, 0.26, 6),
        cattail,
        [x, h - 0.18, z],
        [0, 0, 0],
        [1, 1, 1],
        false,
      );
    }
    return g;
  }

  // ==========================
  // 3. HUTS, TEA STALL & BUILDINGS
  // ==========================
  private buildVillageHut(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Hut_Village';
    const plinth = this.mat(0x9a6b4c, 0.92);
    const mudWall = this.mat(0xe6ccb2, 0.9);
    const bamboo = this.mat(0x8b5e34, 0.88);
    const thatch = this.mat(0xd4a338, 0.92);
    const thatchDark = this.mat(0xb88628, 0.92);
    const woodDoor = this.mat(0x5c3a21, 0.88);
    const clayPot = this.mat(0xc2410c, 0.78);

    this.addPart(g, new THREE.BoxGeometry(3.3, 0.28, 3.1), plinth, [0, 0.14, 0]);
    this.addPart(g, new THREE.BoxGeometry(1.1, 0.14, 0.45), plinth, [0, 0.07, 1.72]);
    this.addPart(g, new THREE.BoxGeometry(2.7, 1.65, 2.5), mudWall, [0, 1.1, 0]);
    for (const x of [-1.36, 1.36]) {
      for (const z of [-1.26, 1.26]) {
        this.addPart(g, new THREE.CylinderGeometry(0.07, 0.07, 1.75, 6), bamboo, [x, 1.12, z]);
      }
    }
    this.addPart(g, new THREE.BoxGeometry(0.75, 1.25, 0.1), woodDoor, [0, 0.9, 1.27]);
    this.addPart(g, new THREE.BoxGeometry(0.86, 0.08, 0.14), bamboo, [0, 1.55, 1.28]);
    this.addPart(g, new THREE.BoxGeometry(0.1, 0.65, 0.65), woodDoor, [1.37, 1.2, 0]);
    this.addPart(g, new THREE.BoxGeometry(0.1, 0.65, 0.65), woodDoor, [-1.37, 1.2, 0]);

    this.addPart(g, this.createTriPrism(2.7, 1.15, 2.5), mudWall, [0, 1.925, 0]);
    this.addPart(
      g,
      new THREE.BoxGeometry(2.05, 0.16, 3.25),
      thatch,
      [-0.84, 2.42, 0],
      [0, 0, 0.7],
    );
    this.addPart(
      g,
      new THREE.BoxGeometry(2.05, 0.16, 3.25),
      thatch,
      [0.84, 2.42, 0],
      [0, 0, -0.7],
    );
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.12, 0.12, 3.35, 6),
      thatchDark,
      [0, 3.12, 0],
      [Math.PI / 2, 0, 0],
    );

    this.addPart(g, new THREE.CylinderGeometry(0.05, 0.06, 1.85, 6), bamboo, [-1.35, 1.05, 1.48]);
    this.addPart(g, new THREE.CylinderGeometry(0.05, 0.06, 1.85, 6), bamboo, [1.35, 1.05, 1.48]);
    this.addPart(
      g,
      new THREE.IcosahedronGeometry(0.22, 1),
      clayPot,
      [0.85, 0.48, 1.42],
      [0, 0, 0],
      [1, 1.1, 1],
    );
    this.addPart(g, new THREE.CylinderGeometry(0.12, 0.15, 0.1, 7), clayPot, [0.85, 0.7, 1.42]);
    this.addPart(g, new THREE.BoxGeometry(0.45, 0.06, 0.35), woodDoor, [-0.85, 0.52, 1.42]);
    for (const lx of [-0.16, 0.16]) {
      this.addPart(
        g,
        new THREE.CylinderGeometry(0.03, 0.03, 0.24, 5),
        bamboo,
        [-0.85 + lx, 0.38, 1.42],
      );
    }
    return g;
  }

  private buildTeaStall(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Tea_Stall';
    const wood = this.mat(0x925e36, 0.88);
    const tealWall = this.mat(0x0f766e, 0.82);
    const tinRoof = this.mat(0x94a3b8, 0.48, 0.55);
    const tinRust = this.mat(0xb45309, 0.75, 0.3);
    const clothRed = this.mat(0xdc2626, 0.85);
    const silver = this.mat(0xe2e8f0, 0.25, 0.85);
    const glass = this.mat(0xbae6fd, 0.15, 0.1, 0x000000, 0, 0.65);
    const ember = this.mat(0xf97316, 0.4, 0, 0xea580c, 1.2);
    const yellow = this.mat(0xfacc15, 0.6);
    const green = this.mat(0x22c55e, 0.6);

    this.addPart(g, new THREE.BoxGeometry(3.0, 0.18, 2.2), wood, [0, 0.09, 0]);
    this.addPart(g, new THREE.BoxGeometry(2.9, 2.05, 0.1), tealWall, [0, 1.2, -1.02]);
    this.addPart(g, new THREE.BoxGeometry(0.1, 1.9, 1.6), tealWall, [-1.42, 1.12, -0.25]);
    this.addPart(g, new THREE.BoxGeometry(0.1, 1.9, 1.6), tealWall, [1.42, 1.12, -0.25]);
    for (const x of [-1.4, 1.4]) {
      for (const z of [-1.0, 0.98]) {
        this.addPart(g, new THREE.BoxGeometry(0.1, 2.35, 0.1), wood, [x, 1.32, z]);
      }
    }

    this.addPart(g, new THREE.BoxGeometry(3.3, 0.08, 2.6), tinRoof, [0, 2.42, 0], [0.16, 0, 0]);
    for (let x = -1.45; x <= 1.46; x += 0.36) {
      this.addPart(
        g,
        new THREE.BoxGeometry(0.08, 0.11, 2.62),
        tinRust,
        [x, 2.43, 0],
        [0.16, 0, 0],
      );
    }

    this.addPart(g, new THREE.BoxGeometry(2.7, 0.1, 0.58), wood, [0, 1.0, 0.72]);
    this.addPart(g, new THREE.BoxGeometry(2.65, 0.82, 0.48), wood, [0, 0.55, 0.72]);
    this.addPart(g, new THREE.BoxGeometry(2.68, 0.25, 0.05), clothRed, [0, 0.82, 0.98]);

    this.addPart(g, new THREE.CylinderGeometry(0.24, 0.28, 0.26, 8), tinRust, [-0.75, 1.18, 0.72]);
    this.addPart(g, new THREE.CylinderGeometry(0.15, 0.15, 0.06, 7), ember, [-0.75, 1.31, 0.72]);
    this.addPart(g, new THREE.CylinderGeometry(0.18, 0.22, 0.26, 9), silver, [-0.75, 1.46, 0.72]);
    this.addPart(g, new THREE.ConeGeometry(0.07, 0.16, 6), silver, [-0.75, 1.66, 0.72]);
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.03, 0.05, 0.24, 6),
      silver,
      [-0.55, 1.5, 0.72],
      [0, 0, -0.75],
    );

    this.addPart(g, new THREE.CylinderGeometry(0.16, 0.16, 0.34, 8), glass, [0.1, 1.22, 0.75]);
    this.addPart(g, new THREE.CylinderGeometry(0.13, 0.13, 0.22, 7), yellow, [0.1, 1.18, 0.75]);
    this.addPart(g, new THREE.CylinderGeometry(0.17, 0.17, 0.06, 8), clothRed, [0.1, 1.41, 0.75]);
    for (const cx of [0.55, 0.75, 0.95]) {
      this.addPart(g, new THREE.CylinderGeometry(0.06, 0.045, 0.11, 7), silver, [cx, 1.11, 0.78]);
    }

    for (let i = 0; i < 4; i++) {
      const px = -0.95 + i * 0.28;
      const pMat = [clothRed, yellow, green, clothRed][i];
      this.addPart(
        g,
        new THREE.BoxGeometry(0.18, 0.24, 0.06),
        pMat,
        [px, 2.02, 0.98],
        [0, 0, i % 2 ? 0.06 : -0.06],
      );
    }
    for (let b = 0; b < 3; b++) {
      this.addPart(
        g,
        new THREE.CylinderGeometry(0.04, 0.05, 0.28, 6),
        yellow,
        [0.85 + b * 0.09, 2.05, 0.98],
        [0.25, 0, 0.2],
      );
    }

    this.addPart(g, new THREE.BoxGeometry(2.2, 0.08, 0.45), wood, [0, 0.46, 1.58]);
    for (const bx of [-0.9, 0.9]) {
      this.addPart(g, new THREE.BoxGeometry(0.09, 0.44, 0.4), wood, [bx, 0.22, 1.58]);
    }
    return g;
  }

  private buildShopBuilding(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Building_Shop';
    const brick = this.mat(0xfb7185, 0.85);
    const trim = this.mat(0xf8fafc, 0.8);
    const glass = this.mat(0x38bdf8, 0.2, 0.5);
    const wood = this.mat(0x78350f, 0.85);
    const red = this.mat(0xef4444, 0.65);
    const sign = this.mat(0xfacc15, 0.5, 0, 0xf59e0b, 0.3);

    this.addPart(g, new THREE.BoxGeometry(3.6, 3.3, 3.2), brick, [0, 1.65, 0]);
    this.addPart(g, new THREE.BoxGeometry(3.85, 0.25, 3.45), trim, [0, 3.35, 0]);
    this.addPart(g, new THREE.BoxGeometry(1.75, 1.5, 0.12), glass, [-0.55, 1.15, 1.6]);
    this.addPart(g, new THREE.BoxGeometry(0.85, 1.95, 0.12), wood, [1.05, 0.98, 1.6]);
    for (let i = 0; i < 6; i++) {
      const w = 3.2 / 6;
      this.addPart(
        g,
        new THREE.BoxGeometry(w, 0.14, 0.95),
        i % 2 === 0 ? red : trim,
        [-1.6 + w * 0.5 + i * w, 2.2, 1.98],
        [0.35, 0, 0],
      );
    }
    this.addPart(g, new THREE.BoxGeometry(2.4, 0.68, 0.18), sign, [0, 3.85, 1.35]);
    return g;
  }

  private buildCityBuilding(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Building_City';
    const wall = this.mat(0xe2e8f0, 0.85);
    const trim = this.mat(0x64748b, 0.8);
    const door = this.mat(0x7c2d12, 0.75);
    const awning = this.mat(0x0284c7, 0.7);
    const winLit = this.mat(0xfef08a, 0.3, 0, 0xfde047, 0.35);
    const winDark = this.mat(0x38bdf8, 0.25, 0.4);

    this.addPart(g, new THREE.BoxGeometry(3.8, 7.2, 3.8), wall, [0, 3.6, 0]);
    this.addPart(g, new THREE.BoxGeometry(4.05, 0.35, 4.05), trim, [0, 7.25, 0]);
    this.addPart(g, new THREE.BoxGeometry(4.0, 0.3, 4.0), trim, [0, 0.15, 0]);
    this.addPart(g, new THREE.BoxGeometry(0.95, 1.5, 0.12), door, [0, 0.9, 1.92]);
    this.addPart(g, new THREE.BoxGeometry(1.4, 0.18, 0.7), awning, [0, 1.75, 2.15], [0.2, 0, 0]);
    for (let floor = 0; floor < 3; floor++) {
      const y = 2.6 + floor * 1.65;
      for (const x of [-1.05, 0, 1.05]) {
        const wMat = (floor + Math.abs(Math.round(x))) % 2 === 0 ? winLit : winDark;
        this.addPart(g, new THREE.BoxGeometry(0.65, 0.95, 0.1), wMat, [x, y, 1.92]);
        this.addPart(g, new THREE.BoxGeometry(0.75, 0.1, 0.18), trim, [x, y - 0.5, 1.94]);
        this.addPart(g, new THREE.BoxGeometry(0.65, 0.95, 0.1), wMat, [x, y, -1.92]);
      }
      for (const z of [-1.0, 1.0]) {
        this.addPart(g, new THREE.BoxGeometry(0.1, 0.95, 0.75), winDark, [1.92, y, z]);
        this.addPart(g, new THREE.BoxGeometry(0.1, 0.95, 0.75), winLit, [-1.92, y, z]);
      }
    }
    this.addPart(g, new THREE.BoxGeometry(1.1, 0.75, 1.1), trim, [-0.8, 7.75, -0.7]);
    this.addPart(g, new THREE.CylinderGeometry(0.05, 0.08, 1.4, 6), trim, [1.1, 8.0, 1.0]);
    return g;
  }

  private buildTowerBuilding(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Building_Tower';
    const concrete = this.mat(0x475569, 0.8);
    const glass = this.mat(0x0ea5e9, 0.2, 0.65);
    const glow = this.mat(0xe0f2fe, 0.25, 0.2, 0x38bdf8, 0.35);
    this.addPart(g, new THREE.BoxGeometry(4.2, 3.0, 4.2), concrete, [0, 1.5, 0]);
    this.addPart(g, new THREE.BoxGeometry(3.6, 5.5, 3.6), glass, [0, 5.75, 0]);
    this.addPart(g, new THREE.BoxGeometry(2.6, 2.5, 2.6), concrete, [0, 9.75, 0]);
    for (let y = 3.5; y <= 8.0; y += 0.9) {
      this.addPart(g, new THREE.BoxGeometry(3.7, 0.18, 3.7), concrete, [0, y, 0]);
    }
    this.addPart(g, new THREE.BoxGeometry(2.2, 0.4, 2.2), glow, [0, 10.2, 0]);
    this.addPart(g, new THREE.CylinderGeometry(0.06, 0.14, 2.4, 6), concrete, [0, 12.2, 0]);
    return g;
  }

  // ==========================
  // 4. ROCKS & FENCES
  // ==========================
  private buildRock(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Rock_Boulder';
    const rock1 = this.mat(0x7d8597, 0.92);
    const rock2 = this.mat(0x646c7a, 0.92);
    const moss = this.mat(0x4d7c0f, 0.9);
    this.addPart(
      g,
      this.displaceRock(new THREE.IcosahedronGeometry(0.9, 1), 0.26, 2),
      rock1,
      [0, 0.62, 0],
      [0.2, 0.5, 0],
      [1.2, 0.82, 1.0],
    );
    this.addPart(
      g,
      this.displaceRock(new THREE.IcosahedronGeometry(0.42, 1), 0.2, 4),
      moss,
      [0.1, 1.12, 0.05],
      [0, 0, 0],
      [1.1, 0.35, 0.9],
    );
    this.addPart(
      g,
      this.displaceRock(new THREE.IcosahedronGeometry(0.48, 1), 0.25, 5),
      rock2,
      [0.85, 0.3, 0.35],
      [0.4, 1.0, 0],
      [1.1, 0.75, 0.9],
    );
    this.addPart(
      g,
      this.displaceRock(new THREE.IcosahedronGeometry(0.32, 0), 0.2, 9),
      rock1,
      [-0.75, 0.2, -0.3],
    );
    return g;
  }

  private buildCliffRock(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Rock_Cliff';
    const slate = this.mat(0x475569, 0.92);
    const lightSlate = this.mat(0x64748b, 0.9);
    this.addPart(
      g,
      this.displaceRock(new THREE.CylinderGeometry(0.45, 1.1, 2.8, 7), 0.2, 3),
      slate,
      [0, 1.4, 0],
    );
    this.addPart(
      g,
      this.displaceRock(new THREE.CylinderGeometry(0.25, 0.75, 1.8, 6), 0.22, 7),
      lightSlate,
      [0.75, 0.9, 0.35],
      [0.1, 0.3, -0.15],
    );
    this.addPart(
      g,
      this.displaceRock(new THREE.CylinderGeometry(0.2, 0.6, 1.3, 6), 0.2, 11),
      slate,
      [-0.65, 0.65, -0.3],
      [-0.1, 0.5, 0.12],
    );
    return g;
  }

  private buildFence(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Fence_Wood';
    const wood1 = this.mat(0xa47148, 0.88);
    const wood2 = this.mat(0x8b5e34, 0.88);
    for (const x of [-0.95, 0.95]) {
      this.addPart(g, new THREE.BoxGeometry(0.16, 1.15, 0.16), wood2, [x, 0.575, 0]);
      this.addPart(
        g,
        new THREE.ConeGeometry(0.12, 0.18, 4),
        wood2,
        [x, 1.24, 0],
        [0, Math.PI / 4, 0],
      );
    }
    this.addPart(g, new THREE.BoxGeometry(2.05, 0.1, 0.07), wood1, [0, 0.85, 0.06]);
    this.addPart(g, new THREE.BoxGeometry(2.05, 0.1, 0.07), wood1, [0, 0.38, 0.06]);
    for (const x of [-0.55, -0.18, 0.18, 0.55]) {
      this.addPart(g, new THREE.BoxGeometry(0.14, 0.95, 0.05), wood1, [x, 0.55, 0.12]);
      this.addPart(
        g,
        new THREE.ConeGeometry(0.08, 0.14, 4),
        wood1,
        [x, 1.09, 0.12],
        [0, Math.PI / 4, 0],
      );
    }
    return g;
  }

  private buildMetalFence(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Fence_Metal_City';
    const iron = this.mat(0x1e293b, 0.5, 0.75);
    const stone = this.mat(0x94a3b8, 0.85);
    for (const x of [-1.0, 1.0]) {
      this.addPart(g, new THREE.BoxGeometry(0.28, 1.2, 0.28), stone, [x, 0.6, 0]);
      this.addPart(g, new THREE.BoxGeometry(0.34, 0.1, 0.34), stone, [x, 1.24, 0]);
    }
    this.addPart(g, new THREE.BoxGeometry(1.9, 0.07, 0.07), iron, [0, 0.98, 0]);
    this.addPart(g, new THREE.BoxGeometry(1.9, 0.07, 0.07), iron, [0, 0.25, 0]);
    for (let x = -0.7; x <= 0.71; x += 0.28) {
      this.addPart(g, new THREE.CylinderGeometry(0.025, 0.025, 0.95, 6), iron, [x, 0.62, 0]);
      this.addPart(g, new THREE.ConeGeometry(0.045, 0.12, 4), iron, [x, 1.14, 0]);
    }
    return g;
  }

  // ==========================
  // 5. SUBWAY TRAPS
  // ==========================
  private buildJumpBarrier(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Trap_Barrier_Jump';
    const metal = this.mat(0x334155, 0.5, 0.6);
    const red = this.mat(0xef4444, 0.6);
    const white = this.mat(0xf8fafc, 0.6);
    const yellow = this.mat(0xfacc15, 0.5);
    const amber = this.mat(0xf59e0b, 0.3, 0, 0xf97316, 1.1);
    for (const x of [-0.95, 0.95]) {
      this.addPart(g, new THREE.BoxGeometry(0.14, 0.08, 0.68), yellow, [x, 0.04, 0]);
      this.addPart(g, new THREE.BoxGeometry(0.09, 1.02, 0.09), metal, [x, 0.52, -0.12], [0.22, 0, 0]);
      this.addPart(g, new THREE.BoxGeometry(0.09, 1.02, 0.09), metal, [x, 0.52, 0.12], [-0.22, 0, 0]);
      this.addPart(g, new THREE.CylinderGeometry(0.08, 0.09, 0.14, 8), amber, [x, 1.15, 0]);
    }
    const stripeCount = 6;
    const w = 2.2 / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      this.addPart(
        g,
        new THREE.BoxGeometry(w, 0.38, 0.1),
        i % 2 === 0 ? red : white,
        [-1.1 + w * 0.5 + i * w, 0.84, 0],
      );
    }
    this.addPart(g, new THREE.BoxGeometry(2.26, 0.07, 0.12), yellow, [0, 1.05, 0]);
    return g;
  }

  private buildSlideBarrier(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Trap_Barrier_Slide';
    const poleMat = this.mat(0x475569, 0.5, 0.6);
    const baseMat = this.mat(0xf59e0b, 0.7);
    const red = this.mat(0xdc2626, 0.6);
    const white = this.mat(0xf8fafc, 0.6);
    for (const x of [-1.05, 1.05]) {
      this.addPart(g, new THREE.CylinderGeometry(0.2, 0.25, 0.22, 8), baseMat, [x, 0.11, 0]);
      this.addPart(g, new THREE.CylinderGeometry(0.06, 0.06, 2.35, 8), poleMat, [x, 1.25, 0]);
    }
    for (let i = 0; i < 6; i++) {
      const w = 2.3 / 6;
      this.addPart(
        g,
        new THREE.BoxGeometry(w, 0.55, 0.12),
        i % 2 === 0 ? red : white,
        [-1.15 + w * 0.5 + i * w, 1.85, 0],
      );
    }
    this.addPart(g, new THREE.BoxGeometry(2.4, 0.1, 0.16), baseMat, [0, 2.18, 0]);
    this.addPart(g, new THREE.BoxGeometry(2.4, 0.1, 0.16), baseMat, [0, 1.52, 0]);
    return g;
  }

  private buildTrainCar(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Trap_Bus_Car';
    const bodyBlue = this.mat(0x2563eb, 0.48, 0.16);
    const roofWhite = this.mat(0xdce6f2, 0.55, 0.18);
    const roofPanel = this.mat(0x94a3b8, 0.6, 0.25);
    const stripeYellow = this.mat(0xfacc15, 0.45);
    const darkMetal = this.mat(0x1e293b, 0.72, 0.5);
    const glass = this.mat(0x0f172a, 0.18, 0.65);
    const headLight = this.mat(0xfef08a, 0.3, 0, 0xfacc15, 1.2);
    const tailLight = this.mat(0xef4444, 0.3, 0, 0xdc2626, 0.9);
    const led = this.mat(0xf97316, 0.3, 0, 0xf97316, 0.95);

    // Lower chassis & 4 wheel pairs
    this.addPart(g, new THREE.BoxGeometry(2.12, 0.34, 6.2), darkMetal, [0, 0.4, 0]);
    for (const z of [-2.15, -1.25, 1.25, 2.15]) {
      for (const x of [-0.94, 0.94]) {
        this.addPart(
          g,
          new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12),
          darkMetal,
          [x, 0.28, z],
          [0, 0, Math.PI / 2],
        );
      }
    }

    // Main bus body + bold yellow waist stripe + flat walkable roof (exact top y = 2.65)
    this.addPart(g, new THREE.BoxGeometry(2.32, 2.04, 6.4), bodyBlue, [0, 1.54, 0]);
    this.addPart(g, new THREE.BoxGeometry(2.36, 0.2, 6.42), stripeYellow, [0, 1.22, 0]);
    this.addPart(g, new THREE.BoxGeometry(2.26, 0.1, 6.32), roofWhite, [0, 2.6, 0]);
    this.addPart(g, new THREE.BoxGeometry(1.5, 0.03, 1.4), roofPanel, [0, 2.64, -1.4]);
    this.addPart(g, new THREE.BoxGeometry(1.5, 0.03, 1.4), roofPanel, [0, 2.64, 1.4]);

    // Front (+3.21) & Back (-3.21) windows, bumper, LED sign & lights
    for (const z of [3.21, -3.21]) {
      this.addPart(g, new THREE.BoxGeometry(1.86, 0.72, 0.06), glass, [0, 1.98, z]);
      this.addPart(g, new THREE.BoxGeometry(1.05, 0.16, 0.07), led, [0, 2.46, z]);
      this.addPart(g, new THREE.BoxGeometry(2.34, 0.24, 0.1), darkMetal, [0, 0.62, z]);
      const lampMat = z > 0 ? headLight : tailLight;
      this.addPart(
        g,
        new THREE.CylinderGeometry(0.13, 0.13, 0.08, 8),
        lampMat,
        [-0.72, 0.92, z],
        [Math.PI / 2, 0, 0],
      );
      this.addPart(
        g,
        new THREE.CylinderGeometry(0.13, 0.13, 0.08, 8),
        lampMat,
        [0.72, 0.92, z],
        [Math.PI / 2, 0, 0],
      );
    }

    // Side passenger windows
    for (const x of [-1.17, 1.17]) {
      for (const z of [-2.1, -0.7, 0.7, 2.1]) {
        this.addPart(g, new THREE.BoxGeometry(0.05, 0.66, 1.02), glass, [x, 1.94, z]);
      }
    }
    return g;
  }

  // ==========================
  // 6. COINS, POWER-UPS, GIFTBOX & CONTAINER
  // ==========================
  private buildCoin(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Coin';
    const gold = this.mat(0xfbbf24, 0.25, 0.85, 0x92400e, 0.15);
    const goldInner = this.mat(0xf59e0b, 0.3, 0.8);
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.46, 0.46, 0.1, 14),
      gold,
      [0, 0, 0],
      [Math.PI / 2, 0, 0],
      [1, 1, 1],
      false,
    );
    this.addPart(
      g,
      new THREE.TorusGeometry(0.42, 0.06, 6, 14),
      gold,
      [0, 0, 0],
      [0, 0, 0],
      [1, 1, 1],
      false,
    );
    this.addPart(
      g,
      new THREE.BoxGeometry(0.24, 0.24, 0.15),
      goldInner,
      [0, 0, 0],
      [0, 0, Math.PI / 4],
      [1, 1, 1],
      false,
    );
    return g;
  }

  private buildMagnet(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Power_Magnet';
    const red = this.mat(0xef4444, 0.45, 0.2);
    const silver = this.mat(0xe2e8f0, 0.25, 0.85);
    const blue = this.mat(0x38bdf8, 0.3, 0.4, 0x0284c7, 0.5);
    this.addPart(g, new THREE.TorusGeometry(0.32, 0.11, 8, 12, Math.PI), red, [0, 0.08, 0]);
    this.addPart(g, new THREE.CylinderGeometry(0.11, 0.11, 0.36, 8), red, [-0.32, -0.1, 0]);
    this.addPart(g, new THREE.CylinderGeometry(0.11, 0.11, 0.36, 8), red, [0.32, -0.1, 0]);
    this.addPart(g, new THREE.CylinderGeometry(0.12, 0.12, 0.05, 8), blue, [-0.32, -0.26, 0]);
    this.addPart(g, new THREE.CylinderGeometry(0.12, 0.12, 0.05, 8), blue, [0.32, -0.26, 0]);
    this.addPart(g, new THREE.CylinderGeometry(0.115, 0.115, 0.16, 8), silver, [-0.32, -0.36, 0]);
    this.addPart(g, new THREE.CylinderGeometry(0.115, 0.115, 0.16, 8), silver, [0.32, -0.36, 0]);
    return g;
  }

  private buildSneakers(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Power_Sneakers';
    const green = this.mat(0x22c55e, 0.55);
    const white = this.mat(0xf8fafc, 0.6);
    const wing = this.mat(0xfacc15, 0.35, 0.3);
    this.addPart(g, new THREE.BoxGeometry(0.42, 0.14, 0.85), white, [0, -0.22, 0]);
    this.addPart(g, new THREE.BoxGeometry(0.38, 0.32, 0.52), green, [0, 0.0, -0.12]);
    this.addPart(g, new THREE.BoxGeometry(0.36, 0.2, 0.32), green, [0, -0.05, 0.26]);
    this.addPart(g, new THREE.BoxGeometry(0.3, 0.18, 0.12), white, [0, 0.2, 0.08], [-0.35, 0, 0]);
    this.addPart(
      g,
      new THREE.BoxGeometry(0.05, 0.18, 0.35),
      wing,
      [-0.23, 0.12, -0.2],
      [0.3, -0.2, 0],
    );
    this.addPart(
      g,
      new THREE.BoxGeometry(0.05, 0.18, 0.35),
      wing,
      [0.23, 0.12, -0.2],
      [0.3, 0.2, 0],
    );
    return g;
  }

  private buildMultiplier2X(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Power_Multiplier_2X';
    const gold = this.mat(0xf59e0b, 0.3, 0.75);
    const blue = this.mat(0x38bdf8, 0.3, 0.2, 0x0284c7, 0.5);
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.55, 0.55, 0.14, 8),
      gold,
      [0, 0, 0],
      [Math.PI / 2, Math.PI / 8, 0],
    );
    this.addPart(g, new THREE.BoxGeometry(0.24, 0.07, 0.22), blue, [-0.18, 0.18, 0]);
    this.addPart(g, new THREE.BoxGeometry(0.07, 0.18, 0.22), blue, [-0.1, 0.1, 0]);
    this.addPart(g, new THREE.BoxGeometry(0.24, 0.07, 0.22), blue, [-0.18, 0.02, 0]);
    this.addPart(g, new THREE.BoxGeometry(0.07, 0.18, 0.22), blue, [-0.26, -0.06, 0]);
    this.addPart(g, new THREE.BoxGeometry(0.24, 0.07, 0.22), blue, [-0.18, -0.14, 0]);
    this.addPart(g, new THREE.BoxGeometry(0.08, 0.42, 0.22), blue, [0.2, 0.02, 0], [0, 0, 0.65]);
    this.addPart(g, new THREE.BoxGeometry(0.08, 0.42, 0.22), blue, [0.2, 0.02, 0], [0, 0, -0.65]);
    return g;
  }

  private buildMusicToken(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Music_Token';
    const vinyl = this.mat(0x181825, 0.32, 0.72);
    const neonRim = this.mat(0xe879f9, 0.25, 0.35, 0xc026d3, 0.95);
    const cyanRing = this.mat(0x38bdf8, 0.25, 0.4, 0x0284c7, 0.65);
    const noteGold = this.mat(0xfacc15, 0.25, 0.65, 0xea580c, 0.45);

    // Sleek dark vinyl disc with glowing neon magenta outer rim & cyan inner ring
    this.addPart(
      g,
      new THREE.CylinderGeometry(0.56, 0.56, 0.09, 16),
      vinyl,
      [0, 0, 0],
      [Math.PI / 2, 0, 0],
      [1, 1, 1],
      false,
    );
    this.addPart(
      g,
      new THREE.TorusGeometry(0.56, 0.065, 8, 18),
      neonRim,
      [0, 0, 0],
      [0, 0, 0],
      [1, 1, 1],
      false,
    );
    this.addPart(
      g,
      new THREE.TorusGeometry(0.37, 0.03, 6, 16),
      cyanRing,
      [0, 0, 0.05],
      [0, 0, 0],
      [1, 1, 1],
      false,
    );
    this.addPart(
      g,
      new THREE.TorusGeometry(0.37, 0.03, 6, 16),
      cyanRing,
      [0, 0, -0.05],
      [0, 0, 0],
      [1, 1, 1],
      false,
    );

    // 3D beamed double eighth-note emblem centered on the token
    this.addPart(
      g,
      new THREE.IcosahedronGeometry(0.105, 1),
      noteGold,
      [-0.14, -0.15, 0],
      [0, 0, 0],
      [1.15, 0.9, 1.5],
      false,
    );
    this.addPart(
      g,
      new THREE.IcosahedronGeometry(0.105, 1),
      noteGold,
      [0.14, -0.1, 0],
      [0, 0, 0],
      [1.15, 0.9, 1.5],
      false,
    );
    this.addPart(
      g,
      new THREE.BoxGeometry(0.055, 0.4, 0.16),
      noteGold,
      [-0.07, 0.05, 0],
      [0, 0, 0],
      [1, 1, 1],
      false,
    );
    this.addPart(
      g,
      new THREE.BoxGeometry(0.055, 0.4, 0.16),
      noteGold,
      [0.21, 0.1, 0],
      [0, 0, 0],
      [1, 1, 1],
      false,
    );
    this.addPart(
      g,
      new THREE.BoxGeometry(0.34, 0.08, 0.17),
      noteGold,
      [0.07, 0.25, 0],
      [0, 0, 0.17],
      [1, 1, 1],
      false,
    );
    return g;
  }

  private buildStairRamp(
    height: number,
    length: number,
    accentHex: number,
    railHex: number,
  ): THREE.Group {
    const g = new THREE.Group();
    g.name = `Stairs_${height.toFixed(2)}`;
    const baseMat = this.mat(0x334155, 0.78, 0.22);
    const treadMat = this.mat(0x475569, 0.72, 0.25);
    const accentMat = this.mat(accentHex, 0.62, 0.22);
    const nosingMat = this.mat(0xfacc15, 0.45, 0.2);
    const railMat = this.mat(railHex, 0.45, 0.55);

    const halfL = length * 0.5;
    // Solid right-triangle wedge profile extruded across width, rotated so -Z is HIGH (roofHeight) and +Z is LOW (0)
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-halfL, 0);
    wedgeShape.lineTo(halfL, 0);
    wedgeShape.lineTo(halfL, height * 0.94);
    wedgeShape.closePath();
    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 2.08, bevelEnabled: false });
    wedgeGeo.translate(0, 0, -1.04);
    wedgeGeo.rotateY(Math.PI / 2);
    this.addPart(g, wedgeGeo, baseMat, [0, 0, 0]);

    // 10 solid stair steps with bright yellow anti-slip edge nosing
    const steps = 10;
    const stepD = length / steps;
    const stepH = height / steps;
    for (let i = 0; i < steps; i++) {
      const zCenter = halfL - (i + 0.5) * stepD;
      const topY = (i + 1) * stepH;
      const blockH = Math.max(stepH * 1.35, 0.24);
      this.addPart(
        g,
        new THREE.BoxGeometry(2.14, blockH, stepD + 0.04),
        i % 2 === 0 ? treadMat : accentMat,
        [0, topY - blockH * 0.5, zCenter],
      );
      this.addPart(
        g,
        new THREE.BoxGeometry(2.16, 0.045, 0.1),
        nosingMat,
        [0, topY - 0.02, zCenter + stepD * 0.44],
      );
    }

    // Sloped side guardrails flush from ground (+halfL) to roof height (-halfL)
    const slopeAngle = Math.atan2(height, length);
    const diagLen = Math.hypot(height, length);
    for (const side of [-1, 1]) {
      const sx = side * 1.07;
      this.addPart(
        g,
        new THREE.BoxGeometry(0.11, 0.22, diagLen),
        railMat,
        [sx, height * 0.5 + 0.18, 0],
        [slopeAngle, 0, 0],
      );
      // Support stanchions along each side rail
      this.addPart(g, new THREE.BoxGeometry(0.1, 0.44, 0.12), railMat, [sx, 0.22, halfL - 0.22]);
      this.addPart(
        g,
        new THREE.BoxGeometry(0.1, 0.46, 0.12),
        railMat,
        [sx, height * 0.5 + 0.02, 0],
      );
      this.addPart(
        g,
        new THREE.BoxGeometry(0.1, 0.46, 0.12),
        railMat,
        [sx, height + 0.02, -halfL + 0.18],
      );
    }

    return g;
  }

  private buildGiftbox(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Giftbox';
    const boxRed = this.mat(0xe11d48, 0.55);
    const ribbonGold = this.mat(0xfacc15, 0.3, 0.6);
    this.addPart(g, new THREE.BoxGeometry(1.0, 0.85, 1.0), boxRed, [0, 0.425, 0]);
    this.addPart(g, new THREE.BoxGeometry(1.12, 0.22, 1.12), boxRed, [0, 0.92, 0]);
    this.addPart(g, new THREE.BoxGeometry(1.15, 1.05, 0.18), ribbonGold, [0, 0.53, 0]);
    this.addPart(g, new THREE.BoxGeometry(0.18, 1.05, 1.15), ribbonGold, [0, 0.53, 0]);
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      this.addPart(
        g,
        new THREE.TorusGeometry(0.16, 0.055, 6, 10),
        ribbonGold,
        [Math.cos(a) * 0.16, 1.14, Math.sin(a) * 0.16],
        [0, -a, 0],
      );
    }
    return g;
  }

  private buildContainer(): THREE.Group {
    const g = new THREE.Group();
    g.name = 'Container';
    const coral = this.mat(0xd9483b, 0.68, 0.22);
    const frame = this.mat(0x9e2a20, 0.68, 0.3);
    const roofPlate = this.mat(0xe2e8f0, 0.55, 0.32);
    const trimYellow = this.mat(0xfacc15, 0.45, 0.2);
    const lockSteel = this.mat(0xcbd5e1, 0.35, 0.8);

    // Hull (0..2.40) + clean flat walkable steel deck (exact top y = 2.50)
    this.addPart(g, new THREE.BoxGeometry(2.26, 2.38, 5.5), coral, [0, 1.19, 0]);
    this.addPart(g, new THREE.BoxGeometry(2.34, 0.12, 5.6), roofPlate, [0, 2.44, 0]);
    for (const x of [-1.14, 1.14]) {
      for (const z of [-2.76, 2.76]) {
        this.addPart(g, new THREE.BoxGeometry(0.16, 2.5, 0.16), frame, [x, 1.25, z]);
      }
      this.addPart(g, new THREE.BoxGeometry(0.08, 0.1, 5.6), trimYellow, [x, 2.34, 0]);
    }
    for (let z = -2.3; z <= 2.31; z += 0.46) {
      this.addPart(g, new THREE.BoxGeometry(2.34, 2.1, 0.14), frame, [0, 1.18, z]);
    }
    for (const z of [2.78, -2.78]) {
      for (const x of [-0.45, -0.15, 0.15, 0.45]) {
        this.addPart(g, new THREE.CylinderGeometry(0.03, 0.03, 2.15, 6), lockSteel, [x, 1.16, z]);
      }
    }
    return g;
  }

  public dispose(): void {
    this.customTemplates.forEach((tpl) => disposeObjectTree(tpl));
    this.customTemplates.length = 0;
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.templates.clear();
    this.matCache.clear();
  }
}
