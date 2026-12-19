import * as THREE from 'three';

export interface ProceduralTextures {
  jungleTrack: THREE.CanvasTexture;
  jungleTrackBump: THREE.CanvasTexture;
  coralTrack: THREE.CanvasTexture;
  metroTrack: THREE.CanvasTexture;
  grassFlowers: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  templePillar: THREE.CanvasTexture;
  templePillarBump: THREE.CanvasTexture;
  coralStone: THREE.CanvasTexture;
  wood: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  hoverboard: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  sunbeam: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sparkle: THREE.CanvasTexture;
  spdBanner: THREE.Texture;
  dispose: () => void;
}

function makeCanvas(
  w: number,
  h: number,
): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer,
): ProceduralTextures {
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

  // 1. Jungle Clay/Sandstone Track + Bump (clean seamless pavers across 3 & 5 lanes)
  const [jc, jCtx] = makeCanvas(512, 512);
  const [jbc, jbCtx] = makeCanvas(512, 512);
  const jGrad = jCtx.createLinearGradient(0, 0, 512, 0);
  jGrad.addColorStop(0, '#c9824f');
  jGrad.addColorStop(0.14, '#e39e68');
  jGrad.addColorStop(0.5, '#eab07b');
  jGrad.addColorStop(0.86, '#e39e68');
  jGrad.addColorStop(1, '#c9824f');
  jCtx.fillStyle = jGrad;
  jCtx.fillRect(0, 0, 512, 512);
  jbCtx.fillStyle = '#909090';
  jbCtx.fillRect(0, 0, 512, 512);

  // Subtle carved sandstone flagstones (low-contrast to prevent moiré)
  for (let row = 0; row < 4; row++) {
    const ry = row * 128;
    const offset = (row % 2) * 64;
    for (let col = -1; col < 4; col++) {
      const rx = col * 128 + offset;
      jCtx.fillStyle = (row + col) % 2 === 0 ? 'rgba(255,232,196,0.12)' : 'rgba(155,78,34,0.1)';
      jCtx.beginPath();
      jCtx.roundRect(rx + 6, ry + 6, 116, 116, 18);
      jCtx.fill();
    }
  }
  for (let i = 0; i < 65; i++) {
    const px = (i * 113) % 512;
    const py = (i * 197) % 512;
    const rx = 14 + (i % 5) * 5;
    const ry = 9 + (i % 3) * 5;
    jCtx.fillStyle = i % 2 === 0 ? 'rgba(255,226,192,0.16)' : 'rgba(155,78,34,0.12)';
    jCtx.beginPath();
    jCtx.ellipse(px, py, rx, ry, 0.2, 0, Math.PI * 2);
    jCtx.fill();

    jbCtx.fillStyle = i % 2 === 0 ? 'rgba(230,230,230,0.22)' : 'rgba(60,60,60,0.22)';
    jbCtx.beginPath();
    jbCtx.ellipse(px, py, rx, ry, 0.2, 0, Math.PI * 2);
    jbCtx.fill();
  }
  // Soft mossy shoulder edges
  for (let side = 0; side < 2; side++) {
    const sx = side === 0 ? 14 : 498;
    for (let m = 0; m < 10; m++) {
      jCtx.fillStyle = m % 2 === 0 ? 'rgba(104, 188, 62, 0.28)' : 'rgba(136, 214, 78, 0.22)';
      jCtx.beginPath();
      jCtx.arc(sx + (side === 0 ? 8 : -8), (m * 52) + 20, 18 + (m % 3) * 5, 0, Math.PI * 2);
      jCtx.fill();
    }
  }
  const jungleTrack = configureTex(jc, maxAniso, true, 1, 2);
  const jungleTrackBump = configureTex(jbc, maxAniso, false, 1, 2);

  // 2. Coral Canyon Lime-Moss Base Track
  const [cc, cCtx] = makeCanvas(512, 512);
  const cGrad = cCtx.createLinearGradient(0, 0, 512, 0);
  cGrad.addColorStop(0, '#8cc728');
  cGrad.addColorStop(0.5, '#aee642');
  cGrad.addColorStop(1, '#8cc728');
  cCtx.fillStyle = cGrad;
  cCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 95; i++) {
    cCtx.fillStyle =
      i % 4 === 0
        ? 'rgba(208,248,108,0.45)'
        : i % 4 === 1
          ? 'rgba(132,192,36,0.38)'
          : i % 4 === 2
            ? 'rgba(255,216,178,0.16)'
            : 'rgba(178,228,72,0.42)';
    cCtx.beginPath();
    cCtx.arc((i * 89) % 512, (i * 149) % 512, 13 + (i % 4) * 6, 0, Math.PI * 2);
    cCtx.fill();
  }
  const coralTrack = configureTex(cc, maxAniso, true, 1, 2);

  // 3. Metro Asphalt + Subtle Road Grain & Clean Shoulder Trim
  const [mc, mCtx] = makeCanvas(512, 512);
  const mGrad = mCtx.createLinearGradient(0, 0, 512, 0);
  mGrad.addColorStop(0, '#454e59');
  mGrad.addColorStop(0.15, '#545e6b');
  mGrad.addColorStop(0.5, '#5c6675');
  mGrad.addColorStop(0.85, '#545e6b');
  mGrad.addColorStop(1, '#454e59');
  mCtx.fillStyle = mGrad;
  mCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 95; i++) {
    mCtx.fillStyle = i % 2 === 0 ? 'rgba(104,116,132,0.28)' : 'rgba(58,64,74,0.28)';
    mCtx.beginPath();
    mCtx.arc((i * 83) % 512, (i * 131) % 512, 8 + (i % 4) * 4, 0, Math.PI * 2);
    mCtx.fill();
  }
  mCtx.fillStyle = 'rgba(255, 224, 112, 0.42)';
  mCtx.fillRect(10, 0, 8, 512);
  mCtx.fillRect(494, 0, 8, 512);
  const metroTrack = configureTex(mc, maxAniso, true, 1, 2);

  // 4. Lush Grass & Flowers + Bump
  const [gc, gCtx] = makeCanvas(256, 256);
  const [gbc, gbCtx] = makeCanvas(256, 256);
  gCtx.fillStyle = '#7ad435';
  gCtx.fillRect(0, 0, 256, 256);
  gbCtx.fillStyle = '#787878';
  gbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 54; i++) {
    const gx = (i * 67) % 256;
    const gy = (i * 109) % 256;
    const gr = 10 + (i % 4) * 5;
    gCtx.fillStyle = i % 3 === 0 ? '#9ef056' : i % 3 === 1 ? '#5cb522' : '#86df40';
    gCtx.beginPath();
    gCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    gCtx.fill();
    gbCtx.fillStyle = i % 2 === 0 ? '#b8b8b8' : '#525252';
    gbCtx.beginPath();
    gbCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    gbCtx.fill();
  }
  const flowerColors = ['#ffffff', '#ff85c0', '#ffe34d', '#82e6ff'];
  for (let f = 0; f < 16; f++) {
    const fx = ((f * 97) % 220) + 18;
    const fy = ((f * 151) % 220) + 18;
    gCtx.fillStyle = flowerColors[f % flowerColors.length];
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      gCtx.beginPath();
      gCtx.arc(fx + Math.cos(a) * 4.5, fy + Math.sin(a) * 4.5, 3.0, 0, Math.PI * 2);
      gCtx.fill();
    }
    gCtx.fillStyle = '#ffbe26';
    gCtx.beginPath();
    gCtx.arc(fx, fy, 2.4, 0, Math.PI * 2);
    gCtx.fill();
  }
  const grassFlowers = configureTex(gc, maxAniso, true, 1, 1);
  const grassBump = configureTex(gbc, maxAniso, false, 1, 1);

  // 5. Ornate Carved Temple Stone + Relief Bump
  const [tc, tCtx] = makeCanvas(256, 256);
  const [tbc, tbCtx] = makeCanvas(256, 256);
  tCtx.fillStyle = '#a3896e';
  tCtx.fillRect(0, 0, 256, 256);
  tbCtx.fillStyle = '#909090';
  tbCtx.fillRect(0, 0, 256, 256);

  const rings = [
    { inset: 18, color: '#efe6d2', bump: '#eaeaea' },
    { inset: 40, color: '#8d7258', bump: '#525252' },
    { inset: 66, color: '#efe6d2', bump: '#e2e2e2' },
    { inset: 96, color: '#6e5742', bump: '#353535' },
  ];
  rings.forEach((r) => {
    tCtx.fillStyle = r.color;
    tCtx.beginPath();
    tCtx.roundRect(r.inset, r.inset, 256 - r.inset * 2, 256 - r.inset * 2, 12);
    tCtx.fill();

    tbCtx.fillStyle = r.bump;
    tbCtx.beginPath();
    tbCtx.roundRect(r.inset, r.inset, 256 - r.inset * 2, 256 - r.inset * 2, 12);
    tbCtx.fill();
  });
  const templePillar = configureTex(tc, maxAniso, true, 1, 1);
  const templePillarBump = configureTex(tbc, maxAniso, false, 1, 1);

  // 6. Sculpted Coral Stone
  const [rc, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#eb6c4b';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 28; i++) {
    rCtx.fillStyle = i % 2 === 0 ? '#f78d6c' : '#d25134';
    rCtx.beginPath();
    rCtx.roundRect((i * 59) % 210, (i * 97) % 210, 48, 36, 12);
    rCtx.fill();
  }
  const coralStone = configureTex(rc, maxAniso, true, 1, 1);

  // 7. Wood Plank + Bump
  const [wc, wCtx] = makeCanvas(256, 256);
  const [wbc, wbCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#b06c38';
  wCtx.fillRect(0, 0, 256, 256);
  wbCtx.fillStyle = '#b0b0b0';
  wbCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 4; p++) {
    const y = p * 64;
    wCtx.fillStyle = p % 2 === 0 ? '#c27940' : '#9c5c2c';
    wCtx.fillRect(0, y + 3, 256, 58);
    wbCtx.fillStyle = '#242424';
    wbCtx.fillRect(0, y, 256, 4);
    wCtx.strokeStyle = '#703d18';
    wCtx.lineWidth = 3;
    wCtx.beginPath();
    wCtx.moveTo(0, y + 20);
    wCtx.bezierCurveTo(75, y + 12, 175, y + 28, 256, y + 18);
    wCtx.stroke();
  }
  const wood = configureTex(wc, maxAniso, true, 1, 1);
  const woodBump = configureTex(wbc, maxAniso, false, 1, 1);

  // 8. Hoverboard Deck
  const [hc, hCtx] = makeCanvas(256, 256);
  hCtx.fillStyle = '#f5ba58';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.strokeStyle = '#fff5d1';
  hCtx.lineWidth = 14;
  hCtx.beginPath();
  hCtx.roundRect(14, 14, 228, 228, 24);
  hCtx.stroke();
  hCtx.fillStyle = '#33d6ff';
  hCtx.fillRect(96, 28, 64, 200);
  const hoverboard = configureTex(hc, maxAniso, true, 1, 1);

  // 9. Sparkling Water
  const [waC, waCtx] = makeCanvas(256, 256);
  const waGrad = waCtx.createLinearGradient(0, 0, 256, 0);
  waGrad.addColorStop(0, '#14b2d4');
  waGrad.addColorStop(0.5, '#28d5ee');
  waGrad.addColorStop(1, '#14b2d4');
  waCtx.fillStyle = waGrad;
  waCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 48; i++) {
    waCtx.strokeStyle = i % 3 === 0 ? '#c8fcff' : i % 3 === 1 ? '#70ebfa' : '#40d6f0';
    waCtx.lineWidth = i % 3 === 0 ? 2.5 : 3.5;
    waCtx.globalAlpha = i % 3 === 0 ? 0.55 : 0.35;
    waCtx.beginPath();
    waCtx.ellipse((i * 59) % 256, (i * 97) % 256, 26, 10, (i % 2) * 0.25, 0, Math.PI * 2);
    waCtx.stroke();
  }
  waCtx.globalAlpha = 1;
  const water = configureTex(waC, maxAniso, true, 6, 16);

  // 10. Soft Sunbeam Gradient Texture
  const [sbc, sbCtx] = makeCanvas(128, 256);
  const sbGrad = sbCtx.createLinearGradient(0, 0, 0, 256);
  sbGrad.addColorStop(0, 'rgba(255, 248, 205, 0.36)');
  sbGrad.addColorStop(0.65, 'rgba(255, 245, 190, 0.14)');
  sbGrad.addColorStop(1, 'rgba(255, 245, 190, 0)');
  sbCtx.fillStyle = sbGrad;
  sbCtx.fillRect(0, 0, 128, 256);
  const sunbeam = new THREE.CanvasTexture(sbc);
  sunbeam.colorSpace = THREE.SRGBColorSpace;
  sunbeam.needsUpdate = true;

  // 11. Contact shadow
  const [sc, sCtx] = makeCanvas(128, 128);
  const sGrad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(15, 22, 18, 0.65)');
  sGrad.addColorStop(0.55, 'rgba(15, 22, 18, 0.28)');
  sGrad.addColorStop(1, 'rgba(15, 22, 18, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(sc);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 12. Sparkle
  const [spc, spCtx] = makeCanvas(64, 64);
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255,255,255,1)');
  spGrad.addColorStop(0.4, 'rgba(255,244,185,0.85)');
  spGrad.addColorStop(1, 'rgba(255,244,185,0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const sparkle = new THREE.CanvasTexture(spc);
  sparkle.colorSpace = THREE.SRGBColorSpace;
  sparkle.needsUpdate = true;

  // 13. SPD Store Signboard Banner
  const spdBanner = new THREE.TextureLoader().load('/assets/aistudio/1797536134376_bca9f12c.jpg');
  spdBanner.colorSpace = THREE.SRGBColorSpace;
  spdBanner.anisotropy = maxAniso;

  return {
    jungleTrack,
    jungleTrackBump,
    coralTrack,
    metroTrack,
    grassFlowers,
    grassBump,
    templePillar,
    templePillarBump,
    coralStone,
    wood,
    woodBump,
    hoverboard,
    water,
    sunbeam,
    contactShadow,
    sparkle,
    spdBanner,
    dispose: () => {
      jungleTrack.dispose();
      jungleTrackBump.dispose();
      coralTrack.dispose();
      metroTrack.dispose();
      grassFlowers.dispose();
      grassBump.dispose();
      templePillar.dispose();
      templePillarBump.dispose();
      coralStone.dispose();
      wood.dispose();
      woodBump.dispose();
      hoverboard.dispose();
      water.dispose();
      sunbeam.dispose();
      contactShadow.dispose();
      sparkle.dispose();
      spdBanner.dispose();
    },
  };
}
