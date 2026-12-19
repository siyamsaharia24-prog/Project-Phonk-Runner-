import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { StudioAssetLibrary } from './assets3d';
import {
  CharacterAnimator,
  type CharacterId,
  type CharacterRig,
  createCharacter,
} from './customCharacters';
import { applyToyboxRimShader, type GameMaterials } from './materials';
import {
  createJetpackModel,
  createSkateboardModel,
  disposeObjectTree,
} from './gearModels';
import {
  getHeroConfig,
  getJetpackConfig,
  getSkateboardConfig,
} from './storage';
import type { HeroId, JetpackId, SkateboardId } from './types';

interface CustomHeroSlot {
  rig: CharacterRig;
  animator: CharacterAnimator;
  pivot: THREE.Group;
  jetpackGroup: THREE.Group;
  jetpackModel: THREE.Group | null;
  magnetRing: THREE.Mesh;
  sneakerRings: THREE.Mesh[];
}

function isCustomCharacterId(id: HeroId): id is CharacterId {
  return id === 'sm' || id === 'motu' || id === 'tung' || id === 'sheru' || id === 'hamza' || id === 'messia';
}

export interface MangoAnimState {
  speedRatio: number;
  grounded: boolean;
  vy: number;
  sliding: boolean;
  doubleJumping: boolean;
  laneBank: number; // -1..1 tilt when switching lanes
  hurtTimer: number;
  hasHoverboard: boolean;
  hasJetpack: boolean;
  hasSneakers: boolean;
  hasMagnet: boolean;
  isTitleIdle: boolean;
}

/**
 * Cute, plump orange hero ("Mango") with expressive emerald eyes, sneakers,
 * slide/roll tuck, hoverboard surfing, jetpack flight, and power-up visuals.
 */
export class MangoCharacter {
  public readonly root = new THREE.Group();
  private readonly bodyPivot = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly tuftGroup = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly leftEyelid: THREE.Mesh;
  private readonly rightEyelid: THREE.Mesh;
  private readonly smileMouth: THREE.Mesh;
  private readonly openMouth: THREE.Mesh;

  private readonly hoverboardGroup = new THREE.Group();
  private readonly jetpackGroup = new THREE.Group();
  private boardModel: THREE.Group | null = null;
  private mangoJetModel: THREE.Group | null = null;
  private readonly isSoftwareGl: boolean;
  private activeSkateboard: SkateboardId = 'circuit';
  private activeJetpack: JetpackId = 'industrial';
  private readonly magnetRing: THREE.Mesh;
  private readonly sneakerRings: THREE.Mesh[] = [];

  private readonly bodyMat: THREE.MeshPhysicalMaterial;
  private readonly bellyMat: THREE.MeshStandardMaterial;
  private readonly irisMat: THREE.MeshStandardMaterial;
  private readonly sneakerMat: THREE.MeshStandardMaterial;

  private readonly berryEarsGroup = new THREE.Group();
  private readonly cocoHatGroup = new THREE.Group();
  private readonly kiwiBandGroup = new THREE.Group();

  private activeHero: HeroId = 'mango';
  private readonly customSlots = new Map<CharacterId, CustomHeroSlot>();

  private runPhase = 0;
  private blinkTimer = 2.2;
  private squashY = 1;
  private squashVel = 0;
  private flipAngle = 0;
  private wasDoubleJumping = false;

  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor(
    _mats: GameMaterials,
    _assets: StudioAssetLibrary,
    initialHero: HeroId = 'mango',
    initialSkateboard: SkateboardId = 'circuit',
    initialJetpack: JetpackId = 'industrial',
    isSoftwareGl = false,
  ) {
    this.isSoftwareGl = isSoftwareGl;
    this.activeSkateboard = initialSkateboard;
    this.activeJetpack = initialJetpack;
    this.root.add(this.bodyPivot);

    const orangeMat = new THREE.MeshPhysicalMaterial({
      color: 0xff7b1c,
      roughness: 0.36,
      metalness: 0.02,
      clearcoat: 0.32,
      clearcoatRoughness: 0.38,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xffcf87),
    });
    applyToyboxRimShader(orangeMat, 0xffd28a, 0.32);
    this.bodyMat = orangeMat;

    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xffa64d,
      roughness: 0.52,
      metalness: 0.0,
    });
    this.bellyMat = bellyMat;
    const scleraMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.0,
      clearcoat: 1.0,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      roughness: 0.22,
      metalness: 0.05,
    });
    this.irisMat = irisMat;
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x101820 });
    const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const cheekMat = new THREE.MeshStandardMaterial({
      color: 0xff5a6e,
      roughness: 0.7,
    });
    const mouthMat = new THREE.MeshStandardMaterial({
      color: 0x701a1a,
      roughness: 0.5,
    });
    const sneakerBlueMat = new THREE.MeshStandardMaterial({
      color: 0x2589ff,
      roughness: 0.32,
      metalness: 0.08,
    });
    this.sneakerMat = sneakerBlueMat;
    const sneakerWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf7faff,
      roughness: 0.26,
      metalness: 0.05,
    });
    const jetMat = new THREE.MeshStandardMaterial({
      color: 0xff4961,
      roughness: 0.28,
      metalness: 0.5,
    });
    const magnetMat = new THREE.MeshStandardMaterial({
      color: 0xff3b7f,
      emissive: 0xff1c60,
      emissiveIntensity: 0.8,
      roughness: 0.22,
      metalness: 0.6,
    });
    const sneakerGlowMat = new THREE.MeshBasicMaterial({ color: 0x45f5ff });

    this.disposables.push(
      orangeMat,
      bellyMat,
      scleraMat,
      irisMat,
      pupilMat,
      catchlightMat,
      cheekMat,
      mouthMat,
      sneakerBlueMat,
      sneakerWhiteMat,
      jetMat,
      magnetMat,
      sneakerGlowMat,
    );

    // Body
    const bodyGeo = new THREE.SphereGeometry(0.46, 26, 22);
    bodyGeo.scale(1.06, 1.0, 0.96);
    const bodyMesh = new THREE.Mesh(bodyGeo, orangeMat);
    bodyMesh.position.y = 0.64;
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    this.headGroup.add(bodyMesh);
    this.bodyPivot.add(this.headGroup);
    this.disposables.push(bodyGeo);

    const bellyGeo = new THREE.SphereGeometry(0.32, 18, 14);
    bellyGeo.scale(0.95, 0.85, 0.5);
    const bellyMesh = new THREE.Mesh(bellyGeo, bellyMat);
    bellyMesh.position.set(0, 0.56, 0.31);
    this.headGroup.add(bellyMesh);
    this.disposables.push(bellyGeo);

    // Hair tuft (Mango)
    this.tuftGroup.position.set(0, 1.09, 0.03);
    const tuftMainGeo = new THREE.ConeGeometry(0.08, 0.22, 10);
    const tuftSideGeo = new THREE.ConeGeometry(0.055, 0.16, 10);
    const tuft1 = new THREE.Mesh(tuftMainGeo, orangeMat);
    tuft1.position.set(0, 0.08, 0);
    tuft1.rotation.x = -0.18;
    const tuft2 = new THREE.Mesh(tuftSideGeo, orangeMat);
    tuft2.position.set(-0.07, 0.04, -0.02);
    tuft2.rotation.z = 0.45;
    const tuft3 = new THREE.Mesh(tuftSideGeo, orangeMat);
    tuft3.position.set(0.07, 0.04, -0.02);
    tuft3.rotation.z = -0.45;
    this.tuftGroup.add(tuft1, tuft2, tuft3);
    this.headGroup.add(this.tuftGroup);
    this.disposables.push(tuftMainGeo, tuftSideGeo);

    // Berry ears & crown
    const earGeo = new THREE.CapsuleGeometry(0.08, 0.22, 5, 10);
    const earL = new THREE.Mesh(earGeo, orangeMat);
    earL.position.set(-0.22, 1.14, 0);
    earL.rotation.z = 0.32;
    const earR = new THREE.Mesh(earGeo, orangeMat);
    earR.position.set(0.22, 1.14, 0);
    earR.rotation.z = -0.32;
    this.berryEarsGroup.add(earL, earR);
    this.berryEarsGroup.visible = false;
    this.headGroup.add(this.berryEarsGroup);
    this.disposables.push(earGeo);

    // Coco explorer cap & goggles
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55 });
    const goggleMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.6 });
    const capDomeGeo = new THREE.SphereGeometry(0.41, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const capBrimGeo = new THREE.CylinderGeometry(0.48, 0.5, 0.05, 16);
    const goggleGeo = new THREE.BoxGeometry(0.14, 0.1, 0.08);
    const capDome = new THREE.Mesh(capDomeGeo, hatMat);
    capDome.position.set(0, 0.85, -0.01);
    const capBrim = new THREE.Mesh(capBrimGeo, hatMat);
    capBrim.position.set(0, 0.9, 0.06);
    capBrim.rotation.x = 0.1;
    const gL = new THREE.Mesh(goggleGeo, goggleMat);
    gL.position.set(-0.12, 0.96, 0.38);
    const gR = new THREE.Mesh(goggleGeo, goggleMat);
    gR.position.set(0.12, 0.96, 0.38);
    this.cocoHatGroup.add(capDome, capBrim, gL, gR);
    this.cocoHatGroup.visible = false;
    this.headGroup.add(this.cocoHatGroup);
    this.disposables.push(hatMat, goggleMat, capDomeGeo, capBrimGeo, goggleGeo);

    // Kiwi ninja headband
    const bandMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const bandRingGeo = new THREE.TorusGeometry(0.43, 0.055, 8, 22);
    bandRingGeo.rotateX(Math.PI / 2);
    const tailGeo = new THREE.BoxGeometry(0.08, 0.04, 0.32);
    const bandRing = new THREE.Mesh(bandRingGeo, bandMat);
    bandRing.position.set(0, 0.92, 0);
    const tailL = new THREE.Mesh(tailGeo, bandMat);
    tailL.position.set(-0.08, 0.9, -0.52);
    tailL.rotation.set(-0.25, 0.28, 0);
    const tailR = new THREE.Mesh(tailGeo, bandMat);
    tailR.position.set(0.08, 0.9, -0.52);
    tailR.rotation.set(-0.15, -0.28, 0);
    this.kiwiBandGroup.add(bandRing, tailL, tailR);
    this.kiwiBandGroup.visible = false;
    this.headGroup.add(this.kiwiBandGroup);
    this.disposables.push(bandMat, bandRingGeo, tailGeo);

    // Eyes
    const scleraGeo = new THREE.SphereGeometry(0.135, 18, 14);
    scleraGeo.scale(0.92, 1.12, 0.58);
    const irisGeo = new THREE.SphereGeometry(0.088, 16, 12);
    irisGeo.scale(0.9, 1.08, 0.55);
    const pupilGeo = new THREE.SphereGeometry(0.052, 12, 10);
    pupilGeo.scale(0.9, 1.05, 0.5);
    const catchGeo = new THREE.SphereGeometry(0.023, 8, 8);
    const lidGeo = new THREE.SphereGeometry(
      0.142,
      16,
      10,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.55,
    );
    lidGeo.scale(0.95, 1.12, 0.62);
    this.disposables.push(scleraGeo, irisGeo, pupilGeo, catchGeo, lidGeo);

    const buildEye = (side: -1 | 1): THREE.Mesh => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.175, 0.72, 0.37);
      eyeGroup.rotation.y = side * 0.22;
      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.position.z = 0.045;
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.position.z = 0.072;
      const catch1 = new THREE.Mesh(catchGeo, catchlightMat);
      catch1.position.set(-0.028, 0.036, 0.085);
      const catch2 = new THREE.Mesh(catchGeo, catchlightMat);
      catch2.scale.setScalar(0.55);
      catch2.position.set(0.025, -0.025, 0.085);
      const lid = new THREE.Mesh(lidGeo, orangeMat);
      lid.rotation.x = -Math.PI * 0.48;
      eyeGroup.add(sclera, iris, pupil, catch1, catch2, lid);
      this.headGroup.add(eyeGroup);
      return lid;
    };
    this.leftEyelid = buildEye(-1);
    this.rightEyelid = buildEye(1);

    // Eyebrows & cheeks & mouth
    const browGeo = new THREE.CapsuleGeometry(0.022, 0.08, 4, 8);
    browGeo.rotateZ(Math.PI / 2);
    const lBrow = new THREE.Mesh(browGeo, orangeMat);
    lBrow.position.set(-0.17, 0.89, 0.38);
    lBrow.rotation.z = 0.18;
    const rBrow = new THREE.Mesh(browGeo, orangeMat);
    rBrow.position.set(0.17, 0.89, 0.38);
    rBrow.rotation.z = -0.18;
    this.headGroup.add(lBrow, rBrow);

    const cheekGeo = new THREE.SphereGeometry(0.055, 10, 8);
    cheekGeo.scale(1.2, 0.8, 0.4);
    const lCheek = new THREE.Mesh(cheekGeo, cheekMat);
    lCheek.position.set(-0.27, 0.6, 0.36);
    lCheek.rotation.y = -0.4;
    const rCheek = new THREE.Mesh(cheekGeo, cheekMat);
    rCheek.position.set(0.27, 0.6, 0.36);
    rCheek.rotation.y = 0.4;
    this.headGroup.add(lCheek, rCheek);

    const smileGeo = new THREE.TorusGeometry(0.095, 0.022, 8, 16, Math.PI * 0.85);
    smileGeo.rotateZ(Math.PI * 1.075);
    this.smileMouth = new THREE.Mesh(smileGeo, mouthMat);
    this.smileMouth.position.set(0, 0.59, 0.43);

    const openGeo = new THREE.SphereGeometry(0.068, 12, 10);
    openGeo.scale(1.0, 1.15, 0.45);
    this.openMouth = new THREE.Mesh(openGeo, mouthMat);
    this.openMouth.position.set(0, 0.56, 0.43);
    this.openMouth.visible = false;
    this.headGroup.add(this.smileMouth, this.openMouth);
    this.disposables.push(browGeo, cheekGeo, smileGeo, openGeo);

    // Arms
    const armGeo = new THREE.CapsuleGeometry(0.078, 0.19, 6, 10);
    const handGeo = new THREE.SphereGeometry(0.092, 12, 10);
    this.disposables.push(armGeo, handGeo);
    const buildArm = (side: -1 | 1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.45, 0.62, 0.02);
      const arm = new THREE.Mesh(armGeo, orangeMat);
      arm.position.set(side * 0.06, -0.1, 0);
      arm.rotation.z = side * 0.42;
      arm.castShadow = true;
      const hand = new THREE.Mesh(handGeo, orangeMat);
      hand.position.set(side * 0.13, -0.21, 0.03);
      hand.castShadow = true;
      pivot.add(arm, hand);
      this.headGroup.add(pivot);
    };
    buildArm(-1, this.leftArmPivot);
    buildArm(1, this.rightArmPivot);

    // Legs & blue-white sneakers + super-sneaker glow ring
    const legGeo = new THREE.CylinderGeometry(0.072, 0.068, 0.18, 12);
    const shoeUpperGeo = new THREE.CapsuleGeometry(0.095, 0.12, 6, 12);
    shoeUpperGeo.rotateX(Math.PI / 2);
    const shoeSoleGeo = new RoundedBoxGeometry(0.19, 0.062, 0.32, 2, 0.022);
    const shoeStripeGeo = new RoundedBoxGeometry(0.2, 0.026, 0.12, 2, 0.01);
    const shoeToeGeo = new THREE.SphereGeometry(0.088, 12, 10);
    shoeToeGeo.scale(1.0, 0.72, 0.85);
    const sRingGeo = new THREE.TorusGeometry(0.16, 0.025, 6, 14);
    sRingGeo.rotateX(Math.PI / 2);
    this.disposables.push(
      legGeo,
      shoeUpperGeo,
      shoeSoleGeo,
      shoeStripeGeo,
      shoeToeGeo,
      sRingGeo,
    );

    const buildLeg = (side: -1 | 1, pivot: THREE.Group) => {
      pivot.position.set(side * 0.17, 0.27, 0);
      const leg = new THREE.Mesh(legGeo, orangeMat);
      leg.position.y = -0.07;
      leg.castShadow = true;

      const shoeGroup = new THREE.Group();
      shoeGroup.position.set(0, -0.19, 0.05);
      const upper = new THREE.Mesh(shoeUpperGeo, sneakerBlueMat);
      upper.position.y = 0.025;
      upper.castShadow = true;
      const sole = new THREE.Mesh(shoeSoleGeo, sneakerWhiteMat);
      sole.position.set(0, -0.05, 0.01);
      sole.castShadow = true;
      const stripe = new THREE.Mesh(shoeStripeGeo, sneakerWhiteMat);
      stripe.position.set(0, 0.03, -0.02);
      const toe = new THREE.Mesh(shoeToeGeo, sneakerWhiteMat);
      toe.position.set(0, -0.005, 0.125);

      const sRing = new THREE.Mesh(sRingGeo, sneakerGlowMat);
      sRing.position.set(0, -0.07, 0.02);
      sRing.visible = false;
      this.sneakerRings.push(sRing);

      shoeGroup.add(upper, sole, stripe, toe, sRing);
      pivot.add(leg, shoeGroup);
      this.bodyPivot.add(pivot);
    };
    buildLeg(-1, this.leftLegPivot);
    buildLeg(1, this.rightLegPivot);

    // Hoverboard / Skateboard Container (populated with selected model from Store)
    this.hoverboardGroup.position.set(0, 0.04, 0);
    this.hoverboardGroup.visible = false;
    this.root.add(this.hoverboardGroup);

    // Jetpack Container (populated with selected model from Store)
    this.jetpackGroup.position.set(0, 0.68, -0.34);
    this.jetpackGroup.visible = false;
    this.headGroup.add(this.jetpackGroup);

    // Magnet Aura Ring
    const magnetGeo = new THREE.TorusGeometry(0.66, 0.036, 8, 24);
    magnetGeo.rotateX(Math.PI / 2);
    this.magnetRing = new THREE.Mesh(magnetGeo, magnetMat);
    this.magnetRing.position.y = 0.5;
    this.magnetRing.visible = false;
    this.bodyPivot.add(this.magnetRing);
    this.disposables.push(magnetGeo);

    // Custom Rigged Characters: Sheru Vai, Messia, Hamza, SM, Motu, Tung Tung Sahur
    const customIds: CharacterId[] = ['sheru', 'messia', 'hamza', 'sm', 'motu', 'tung'];
    for (const cid of customIds) {
      const rig = createCharacter(cid);
      const animator = new CharacterAnimator(rig);
      const pivot = new THREE.Group();
      pivot.scale.setScalar(rig.scaleFactor);
      pivot.add(rig.root);
      pivot.visible = false;
      this.root.add(pivot);

      const cJetGroup = new THREE.Group();
      cJetGroup.position.set(...rig.jetpackOffset);
      cJetGroup.visible = false;
      rig.chest.add(cJetGroup);

      const cMagGeo = new THREE.TorusGeometry(rig.magnetRadius, 0.028, 8, 24);
      cMagGeo.rotateX(Math.PI / 2);
      const cMagRing = new THREE.Mesh(cMagGeo, magnetMat);
      cMagRing.position.set(0, 0.08, 0);
      cMagRing.visible = false;
      rig.pelvis.add(cMagRing);
      this.disposables.push(cMagGeo);

      const cShoeRingGeo = new THREE.TorusGeometry(0.13, 0.02, 6, 14);
      cShoeRingGeo.rotateX(Math.PI / 2);
      const cShoeRings: THREE.Mesh[] = [];
      for (const ankle of [rig.ankleL, rig.ankleR]) {
        const ring = new THREE.Mesh(cShoeRingGeo, sneakerGlowMat);
        ring.position.set(0, -0.075, 0.045);
        ring.visible = false;
        ankle.add(ring);
        cShoeRings.push(ring);
      }
      this.disposables.push(cShoeRingGeo);

      this.customSlots.set(cid, {
        rig,
        animator,
        pivot,
        jetpackGroup: cJetGroup,
        jetpackModel: null,
        magnetRing: cMagRing,
        sneakerRings: cShoeRings,
      });
    }

    this.setSkateboard(initialSkateboard);
    this.setJetpack(initialJetpack);
    this.setHero(initialHero);
  }

  public setSkateboard(id: SkateboardId): void {
    this.activeSkateboard = id;
    if (this.boardModel) {
      this.hoverboardGroup.remove(this.boardModel);
      disposeObjectTree(this.boardModel);
      this.boardModel = null;
    }
    const cfg = getSkateboardConfig(id);
    const model = createSkateboardModel(id, { isSoftwareGl: this.isSoftwareGl });
    model.scale.setScalar(cfg.scale);
    if (cfg.flipY) model.rotation.y = Math.PI;
    this.boardModel = model;
    this.hoverboardGroup.add(model);
  }

  public setJetpack(id: JetpackId): void {
    this.activeJetpack = id;
    const cfg = getJetpackConfig(id);

    if (this.mangoJetModel) {
      this.jetpackGroup.remove(this.mangoJetModel);
      disposeObjectTree(this.mangoJetModel);
      this.mangoJetModel = null;
    }
    const mangoJet = createJetpackModel(id);
    mangoJet.scale.setScalar(cfg.scale * 1.15);
    mangoJet.rotation.y = Math.PI;
    this.mangoJetModel = mangoJet;
    this.jetpackGroup.add(mangoJet);

    for (const slot of this.customSlots.values()) {
      if (slot.jetpackModel) {
        slot.jetpackGroup.remove(slot.jetpackModel);
        disposeObjectTree(slot.jetpackModel);
        slot.jetpackModel = null;
      }
      const cJet = createJetpackModel(id);
      cJet.scale.setScalar(cfg.scale * 0.9);
      cJet.rotation.y = Math.PI;
      slot.jetpackModel = cJet;
      slot.jetpackGroup.add(cJet);
    }
  }

  public setHero(heroId: HeroId): void {
    this.activeHero = heroId;
    const isCustom = isCustomCharacterId(heroId);
    this.bodyPivot.visible = !isCustom;
    for (const [cid, slot] of this.customSlots) {
      slot.pivot.visible = isCustom && cid === heroId;
    }
    if (isCustom) return;

    const cfg = getHeroConfig(heroId);
    this.bodyMat.color.setHex(cfg.bodyHex);
    this.bodyMat.sheenColor.setHex(cfg.rimHex);
    this.bellyMat.color.setHex(cfg.bellyHex);
    this.irisMat.color.setHex(cfg.irisHex);
    this.sneakerMat.color.setHex(cfg.sneakerHex);

    this.tuftGroup.visible = heroId === 'mango' || heroId === 'kiwi';
    this.berryEarsGroup.visible = heroId === 'berry';
    this.cocoHatGroup.visible = heroId === 'coco';
    this.kiwiBandGroup.visible = heroId === 'kiwi';
  }

  public triggerSquash(targetY: number): void {
    this.squashY = targetY;
  }

  public update(dt: number, elapsed: number, anim: MangoAnimState): void {
    // Squash & stretch spring
    const force = (1 - this.squashY) * 145 - this.squashVel * 14;
    this.squashVel += force * dt;
    this.squashY += this.squashVel * dt;
    const clampedSy = THREE.MathUtils.clamp(this.squashY, 0.66, 1.38);
    const invXz = 1 / Math.sqrt(clampedSy);

    // Shared Skateboard / Hoverboard placement & live model animation
    const boardCfg = getSkateboardConfig(this.activeSkateboard);
    const boardBob =
      boardCfg.id === 'plasma' || boardCfg.id === 'energy' || boardCfg.id === 'rotor'
        ? Math.sin(elapsed * 8) * 0.03
        : 0;
    this.hoverboardGroup.visible = anim.hasHoverboard;
    if (anim.hasHoverboard) {
      this.hoverboardGroup.position.y = 0.03 + boardBob;
      this.hoverboardGroup.rotation.z = -anim.laneBank * 0.32;
      this.boardModel?.userData.update?.(dt, {
        throttle: THREE.MathUtils.clamp(anim.speedRatio * 0.85, 0.25, 1.3),
        steer: anim.laneBank,
      });
    }

    // Custom Rigged Character Update Branch (SM, Motu, Tung Tung Sahur, Sheru Vai, Hamza, Messia)
    if (isCustomCharacterId(this.activeHero)) {
      const slot = this.customSlots.get(this.activeHero);
      if (!slot) return;

      const s = slot.rig.scaleFactor;
      slot.pivot.scale.set(s * invXz, s * clampedSy, s * invXz);

      slot.animator.setSpeed(anim.speedRatio);
      slot.animator.setRunnerContext({
        vy: anim.vy,
        laneBank: anim.laneBank,
        hasHoverboard: anim.hasHoverboard,
        hasJetpack: anim.hasJetpack,
      });

      if (anim.hasHoverboard) {
        slot.animator.setMode(anim.sliding ? 'crouch' : 'idle');
        slot.pivot.position.y = boardCfg.deckHeight + boardBob;
        slot.pivot.rotation.y = THREE.MathUtils.damp(
          slot.pivot.rotation.y,
          this.activeSkateboard === 'rotor' ? 0 : 0.55,
          12,
          dt,
        );
      } else {
        slot.pivot.rotation.y = THREE.MathUtils.damp(
          slot.pivot.rotation.y,
          0,
          14,
          dt,
        );
        slot.pivot.position.y = anim.hasJetpack
          ? Math.sin(elapsed * 10) * 0.05
          : 0;

        if (anim.isTitleIdle) {
          slot.animator.setMode('idle');
        } else if (anim.sliding) {
          slot.animator.setMode('crouch');
        } else if (anim.hasJetpack || !anim.grounded) {
          slot.animator.setMode('jump');
        } else {
          slot.animator.setMode('run');
        }
      }

      slot.animator.update(dt);

      // Double-jump 360 somersault around waist
      if (anim.doubleJumping && !anim.hasHoverboard) {
        if (!this.wasDoubleJumping) {
          this.flipAngle = Math.PI * 2;
        }
        if (this.flipAngle > 0.01) {
          const step = Math.min(this.flipAngle, dt * 16);
          this.flipAngle -= step;
          slot.rig.pelvis.rotation.x = -this.flipAngle;
        } else {
          slot.rig.pelvis.rotation.x = 0;
        }
      } else {
        this.flipAngle = 0;
        slot.rig.pelvis.rotation.x = 0;
      }
      this.wasDoubleJumping = anim.doubleJumping;

      slot.pivot.visible =
        anim.hurtTimer > 0 ? Math.floor(elapsed * 22) % 2 === 0 : true;

      slot.jetpackGroup.visible = anim.hasJetpack;
      if (anim.hasJetpack) {
        slot.jetpackModel?.userData.update?.(dt, {
          thrust: 0.9,
        });
      }

      slot.magnetRing.visible = anim.hasMagnet;
      if (anim.hasMagnet) {
        slot.magnetRing.rotation.z = elapsed * 4.5;
      }

      for (const r of slot.sneakerRings) {
        r.visible = anim.hasSneakers;
      }
      return;
    }

    this.bodyPivot.scale.set(invXz, clampedSy, invXz);

    // Blink
    this.blinkTimer -= dt;
    let blinkAmt = 0;
    if (this.blinkTimer <= 0) {
      if (this.blinkTimer > -0.14) {
        blinkAmt = Math.sin(((this.blinkTimer + 0.14) / 0.14) * Math.PI);
      } else {
        this.blinkTimer = 2.0 + Math.random() * 2.5;
      }
    }
    const lidRot = THREE.MathUtils.lerp(-Math.PI * 0.48, 0.05, blinkAmt);
    this.leftEyelid.rotation.x = lidRot;
    this.rightEyelid.rotation.x = lidRot;

    const surprised = !anim.grounded && (anim.vy > 2 || anim.hasJetpack);
    this.smileMouth.visible = !surprised;
    this.openMouth.visible = surprised;

    // Hoverboard surfing vs normal run
    this.hoverboardGroup.visible = anim.hasHoverboard;
    if (anim.hasHoverboard) {
      this.bodyPivot.position.y = boardCfg.deckHeight + 0.04 + boardBob;
      this.bodyPivot.rotation.y = THREE.MathUtils.damp(
        this.bodyPivot.rotation.y,
        this.activeSkateboard === 'rotor' ? 0 : 0.55,
        12,
        dt,
      );
      this.leftLegPivot.rotation.x = 0.12;
      this.rightLegPivot.rotation.x = -0.12;
      this.leftArmPivot.rotation.z = -0.85;
      this.rightArmPivot.rotation.z = 0.85;
    } else {
      this.bodyPivot.rotation.y = THREE.MathUtils.damp(
        this.bodyPivot.rotation.y,
        0,
        14,
        dt,
      );
    }

    // Slide / Roll animation
    if (anim.sliding && !anim.hasHoverboard) {
      this.bodyPivot.position.y = 0.42;
      this.bodyPivot.rotation.x += dt * 16;
      this.bodyPivot.scale.set(1.12, 0.72, 1.12);
    } else if (anim.doubleJumping) {
      if (!this.wasDoubleJumping) {
        this.flipAngle = Math.PI * 2;
      }
      if (this.flipAngle > 0.01) {
        const step = Math.min(this.flipAngle, dt * 16);
        this.flipAngle -= step;
        this.bodyPivot.rotation.x = -this.flipAngle;
      } else {
        this.bodyPivot.rotation.x = 0;
      }
    } else {
      this.flipAngle = 0;
      const targetLean = anim.hasJetpack ? 0.35 : anim.isTitleIdle ? 0 : 0.16;
      this.bodyPivot.rotation.x = THREE.MathUtils.damp(
        this.bodyPivot.rotation.x,
        targetLean,
        14,
        dt,
      );
    }
    this.wasDoubleJumping = anim.doubleJumping;

    // Bank tilt when switching lanes
    this.bodyPivot.rotation.z = THREE.MathUtils.damp(
      this.bodyPivot.rotation.z,
      -anim.laneBank * 0.34,
      14,
      dt,
    );

    // Run cycle (when not sliding or hoverboarding)
    if (!anim.sliding && !anim.hasHoverboard) {
      if (anim.hasJetpack) {
        this.bodyPivot.position.y = Math.sin(elapsed * 10) * 0.05;
        this.leftArmPivot.rotation.z = -1.25;
        this.rightArmPivot.rotation.z = 1.25;
        this.leftLegPivot.rotation.x = -0.35;
        this.rightLegPivot.rotation.x = -0.25;
      } else if (anim.isTitleIdle) {
        this.bodyPivot.position.y = Math.sin(elapsed * 3.4) * 0.035;
        this.leftLegPivot.rotation.x = 0;
        this.rightLegPivot.rotation.x = 0;
        this.leftArmPivot.rotation.x = 0;
        this.rightArmPivot.rotation.x = 0;
        this.leftArmPivot.rotation.z = Math.sin(elapsed * 3) * 0.08;
        this.rightArmPivot.rotation.z = -Math.sin(elapsed * 3) * 0.08;
      } else if (anim.grounded) {
        this.runPhase += dt * (12 + anim.speedRatio * 6.5);
        const swing = Math.sin(this.runPhase);
        this.leftLegPivot.rotation.x = swing * 0.92;
        this.rightLegPivot.rotation.x = -swing * 0.92;
        this.leftArmPivot.rotation.x = -swing * 0.85;
        this.rightArmPivot.rotation.x = swing * 0.85;
        this.leftArmPivot.rotation.z = 0;
        this.rightArmPivot.rotation.z = 0;
        this.bodyPivot.position.y = Math.abs(Math.sin(this.runPhase)) * 0.09;
        this.tuftGroup.rotation.x = -0.28 - Math.abs(Math.sin(this.runPhase)) * 0.22;
      } else {
        this.bodyPivot.position.y = 0;
        this.leftArmPivot.rotation.z = THREE.MathUtils.damp(
          this.leftArmPivot.rotation.z,
          -1.05,
          10,
          dt,
        );
        this.rightArmPivot.rotation.z = THREE.MathUtils.damp(
          this.rightArmPivot.rotation.z,
          1.05,
          10,
          dt,
        );
        this.leftLegPivot.rotation.x = anim.vy > 0 ? 0.38 : -0.28;
        this.rightLegPivot.rotation.x = anim.vy > 0 ? -0.28 : 0.34;
      }
    }

    // Hurt blink
    this.bodyPivot.visible =
      anim.hurtTimer > 0 ? Math.floor(elapsed * 22) % 2 === 0 : true;

    // Power-ups
    this.jetpackGroup.visible = anim.hasJetpack;
    if (anim.hasJetpack) {
      this.mangoJetModel?.userData.update?.(dt, {
        thrust: 0.9,
      });
    }

    this.magnetRing.visible = anim.hasMagnet;
    if (anim.hasMagnet) {
      this.magnetRing.rotation.z = elapsed * 4.5;
    }

    this.sneakerRings.forEach((r) => {
      r.visible = anim.hasSneakers;
    });
  }

  public dispose(): void {
    if (this.boardModel) {
      disposeObjectTree(this.boardModel);
      this.boardModel = null;
    }
    if (this.mangoJetModel) {
      disposeObjectTree(this.mangoJetModel);
      this.mangoJetModel = null;
    }
    for (const slot of this.customSlots.values()) {
      if (slot.jetpackModel) {
        disposeObjectTree(slot.jetpackModel);
        slot.jetpackModel = null;
      }
      slot.rig.dispose();
    }
    this.customSlots.clear();
    this.disposables.forEach((d) => d.dispose());
  }
}

/**
 * Comical Jungle Ranger Chaser (like the Inspector/Guard in Subway Princess Runner!)
 */
export class ChaserCharacter {
  public readonly root = new THREE.Group();
  private readonly lLeg = new THREE.Group();
  private readonly rLeg = new THREE.Group();
  private readonly lArm = new THREE.Group();
  private readonly rArm = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly disposables: Array<{ dispose: () => void }> = [];

  constructor() {
    const coatMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d9b,
      roughness: 0.65,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xffc699,
      roughness: 0.6,
    });
    const hatMat = new THREE.MeshStandardMaterial({
      color: 0x2a356e,
      roughness: 0.5,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x222633,
      roughness: 0.6,
    });
    this.disposables.push(coatMat, skinMat, hatMat, darkMat);

    const torsoGeo = new THREE.CapsuleGeometry(0.36, 0.45, 6, 12);
    const torso = new THREE.Mesh(torsoGeo, coatMat);
    torso.position.y = 0.85;
    torso.castShadow = true;

    const headGeo = new THREE.SphereGeometry(0.28, 14, 12);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.48;
    head.castShadow = true;

    const hatCrownGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.18, 12);
    const hatCrown = new THREE.Mesh(hatCrownGeo, hatMat);
    hatCrown.position.y = 1.74;
    const hatBrimGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.04, 14);
    const hatBrim = new THREE.Mesh(hatBrimGeo, hatMat);
    hatBrim.position.set(0, 1.66, 0.06);

    this.bodyGroup.add(torso, head, hatCrown, hatBrim);
    this.root.add(this.bodyGroup);

    const limbGeo = new THREE.CapsuleGeometry(0.1, 0.3, 4, 8);
    const buildLimb = (
      pivot: THREE.Group,
      x: number,
      y: number,
      mat: THREE.Material,
    ) => {
      pivot.position.set(x, y, 0);
      const m = new THREE.Mesh(limbGeo, mat);
      m.position.y = -0.18;
      m.castShadow = true;
      pivot.add(m);
      this.bodyGroup.add(pivot);
    };
    buildLimb(this.lArm, -0.44, 1.08, coatMat);
    buildLimb(this.rArm, 0.44, 1.08, coatMat);
    buildLimb(this.lLeg, -0.18, 0.48, darkMat);
    buildLimb(this.rLeg, 0.18, 0.48, darkMat);

    this.disposables.push(torsoGeo, headGeo, hatCrownGeo, hatBrimGeo, limbGeo);
  }

  public update(elapsed: number): void {
    const ph = elapsed * 14;
    const s = Math.sin(ph);
    this.lLeg.rotation.x = s * 0.85;
    this.rLeg.rotation.x = -s * 0.85;
    this.lArm.rotation.x = -s * 0.95;
    this.rArm.rotation.x = s * 0.95;
    this.bodyGroup.position.y = Math.abs(Math.sin(ph)) * 0.08;
  }

  public dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
