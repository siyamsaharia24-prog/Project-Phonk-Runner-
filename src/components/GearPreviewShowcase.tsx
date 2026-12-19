import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Rocket, Wind, Zap } from 'lucide-react';
import {
  createJetpackModel,
  createSkateboardModel,
  disposeObjectTree,
} from '../game/gearModels';
import type { JetpackId, SkateboardId } from '../game/types';

export type GearKind = 'skateboard' | 'jetpack';

const ALL_BOARDS: readonly SkateboardId[] = [
  'circuit',
  'cruiser',
  'plasma',
  'energy',
  'rotor',
];
const ALL_PACKS: readonly JetpackId[] = [
  'industrial',
  'retro',
  'winged',
  'mech',
];

const thumbnailCache = new Map<string, string>();
let batchGenerated = false;

function thumbKey(kind: GearKind, id: SkateboardId | JetpackId): string {
  return `${kind}:${id}`;
}

function fitModelInPivot(
  model: THREE.Group,
  kind: GearKind,
): { pivot: THREE.Group; radius: number } {
  const pivot = new THREE.Group();
  // Tilt skateboards slightly so deck graphics + wheels/thrusters read cleanly
  if (kind === 'skateboard') {
    model.rotation.set(0.28, Math.PI * 0.24, -0.08);
  } else {
    model.rotation.set(0.08, Math.PI * 0.85, 0);
  }
  model.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(model);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getCenter(center);
    box.getSize(size);
    model.position.sub(center);
  }

  const maxDim = Math.max(size.x, size.y, size.z, 0.5);
  const targetSize = kind === 'skateboard' ? 1.85 : 1.6;
  const s = targetSize / maxDim;
  pivot.scale.setScalar(s);
  pivot.add(model);

  return { pivot, radius: Math.max(size.x, size.y, size.z) * s * 0.55 };
}

function buildStudioLights(scene: THREE.Scene): void {
  const hemi = new THREE.HemisphereLight(0xc4b5fd, 0x1e0938, 1.35);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(2.8, 3.8, 3.5);
  scene.add(key);

  const rimMagenta = new THREE.DirectionalLight(0xf472b6, 1.45);
  rimMagenta.position.set(-3.2, 2.0, -2.6);
  scene.add(rimMagenta);

  const rimCyan = new THREE.DirectionalLight(0x22d3ee, 1.25);
  rimCyan.position.set(2.6, -1.0, -2.4);
  scene.add(rimCyan);
}

/**
 * Generates crisp 3D PNG thumbnails for all 5 skateboards and 4 jetpacks once
 * using a single short-lived offscreen WebGL context that is immediately released.
 */
export function ensureGearThumbnails(): Map<string, string> {
  if (batchGenerated || typeof document === 'undefined') {
    return thumbnailCache;
  }
  batchGenerated = true;

  let renderer: THREE.WebGLRenderer | null = null;
  try {
    const size = 192;
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    buildStudioLights(scene);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    camera.position.set(0, 0.42, 3.45);
    camera.lookAt(0, 0, 0);

    const renderItem = (kind: GearKind, id: SkateboardId | JetpackId) => {
      const model =
        kind === 'skateboard'
          ? createSkateboardModel(id as SkateboardId, { withPlumes: true })
          : createJetpackModel(id as JetpackId);
      const upd = model.userData.update as
        | ((dt: number, state?: { throttle?: number; thrust?: number; steer?: number }) => void)
        | undefined;
      if (upd) {
        upd(0.016, { throttle: 0.72, thrust: 0.72, steer: 0 });
      }
      const { pivot } = fitModelInPivot(model, kind);
      scene.add(pivot);
      renderer!.render(scene, camera);
      thumbnailCache.set(thumbKey(kind, id), renderer!.domElement.toDataURL('image/png'));
      scene.remove(pivot);
      disposeObjectTree(pivot);
    };

    for (const id of ALL_BOARDS) renderItem('skateboard', id);
    for (const id of ALL_PACKS) renderItem('jetpack', id);
  } catch {
    // Graceful fallback to Lucide icons if WebGL is unavailable
  } finally {
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }

  return thumbnailCache;
}

export function GearThumbnail({
  kind,
  id,
  badgeGradient,
}: {
  kind: GearKind;
  id: SkateboardId | JetpackId;
  badgeGradient: string;
}) {
  const [src, setSrc] = useState<string | null>(() => {
    const key = thumbKey(kind, id);
    return thumbnailCache.get(key) ?? null;
  });

  useEffect(() => {
    const map = ensureGearThumbnails();
    setSrc(map.get(thumbKey(kind, id)) ?? null);
  }, [kind, id]);

  return (
    <div
      className={`relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-[#a855f7]/60 bg-gradient-to-b ${badgeGradient} shadow-inner`}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.18),rgba(10,3,22,0.55))]" />
      {src ? (
        <img
          src={src}
          alt={id}
          className="relative z-10 h-full w-full scale-110 object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.65)]"
        />
      ) : kind === 'skateboard' ? (
        id === 'rotor' ? (
          <Wind className="relative z-10 h-6 w-6 text-white" />
        ) : (
          <Zap className="relative z-10 h-6 w-6 text-white" />
        )
      ) : (
        <Rocket className="relative z-10 h-6 w-6 text-white" />
      )}
    </div>
  );
}

interface GearShowcaseProps {
  kind: GearKind;
  id: SkateboardId | JetpackId;
  name: string;
  tierLabel: string;
  subtitle: string;
  accentHex: string;
  statusLabel: string;
}

/**
 * Interactive single-context 3D showcase turntable for previewing any
 * skateboard or jetpack inside the Store modal (supports drag-to-rotate).
 */
export function GearShowcase({
  kind,
  id,
  name,
  tierLabel,
  subtitle,
  accentHex,
  statusLabel,
}: GearShowcaseProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const modelHolderRef = useRef<THREE.Group | null>(null);
  const updateFnRef = useRef<
    ((dt: number, state?: { throttle?: number; thrust?: number; steer?: number }) => void) | null
  >(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const yawRef = useRef(0);
  const dragRef = useRef<{ active: boolean; lastX: number }>({
    active: false,
    lastX: 0,
  });
  const [webglError, setWebglError] = useState(false);

  // Initialize one lightweight studio WebGLRenderer for the open showcase panel
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'default',
      });
    } catch {
      setWebglError(true);
      return;
    }

    setWebglError(false);
    const width = container.clientWidth || 320;
    const height = container.clientHeight || 168;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = 'block h-full w-full touch-none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    buildStudioLights(scene);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 20);
    camera.position.set(0, 0.55, 3.35);
    camera.lookAt(0, -0.02, 0);

    // Subtle neon turntable halo ring
    const ringGeo = new THREE.TorusGeometry(0.95, 0.024, 12, 48);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(accentHex),
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -0.62;
    scene.add(ring);
    ringMatRef.current = ringMat;

    const holder = new THREE.Group();
    scene.add(holder);
    modelHolderRef.current = holder;

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 168;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastMs = performance.now();
    let elapsed = 0;
    const animate = (nowMs: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) * 0.001));
      lastMs = nowMs;
      elapsed += dt;

      if (!dragRef.current.active) {
        yawRef.current += dt * 0.95;
      }
      holder.rotation.y = yawRef.current;
      holder.position.y = Math.sin(elapsed * 2.4) * 0.07;

      if (updateFnRef.current) {
        updateFnRef.current(dt, { throttle: 0.78, thrust: 0.75, steer: 0 });
      }
      ringMat.opacity = 0.45 + Math.sin(elapsed * 3.0) * 0.16;

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      if (modelHolderRef.current) {
        disposeObjectTree(modelHolderRef.current);
        modelHolderRef.current = null;
      }
      updateFnRef.current = null;
      ringMatRef.current = null;
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
    // Intentionally mounted once per GearShowcase lifetime
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Swap the displayed 3D model cleanly whenever kind, id, or accent changes
  useEffect(() => {
    const holder = modelHolderRef.current;
    if (!holder) return;

    while (holder.children.length > 0) {
      const child = holder.children[0];
      holder.remove(child);
      disposeObjectTree(child);
    }

    const model =
      kind === 'skateboard'
        ? createSkateboardModel(id as SkateboardId, { withPlumes: true })
        : createJetpackModel(id as JetpackId);
    updateFnRef.current =
      (model.userData.update as
        | ((dt: number, state?: { throttle?: number; thrust?: number; steer?: number }) => void)
        | undefined) ?? null;

    const { pivot } = fitModelInPivot(model, kind);
    holder.add(pivot);
    yawRef.current = kind === 'skateboard' ? 0.3 : 0.15;

    if (ringMatRef.current) {
      ringMatRef.current.color.set(accentHex);
    }
  }, [kind, id, accentHex]);

  return (
    <div className="relative mb-3 overflow-hidden rounded-2xl border-[3px] border-[#9333ea]/70 bg-gradient-to-b from-[#1a0836] via-[#100422] to-[#080212] shadow-[0_0_24px_rgba(147,51,234,0.28)]">
      <div
        className="relative h-40 w-full cursor-grab select-none active:cursor-grabbing sm:h-44"
        onPointerDown={(e) => {
          dragRef.current.active = true;
          dragRef.current.lastX = e.clientX;
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.lastX;
          dragRef.current.lastX = e.clientX;
          yawRef.current += dx * 0.014;
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
      >
        <div ref={mountRef} className="h-full w-full" />
        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center text-purple-200/80">
            {kind === 'skateboard' ? (
              <Zap className="h-10 w-10" />
            ) : (
              <Rocket className="h-10 w-10" />
            )}
          </div>
        )}

        {/* Corner Badges */}
        <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <span
            className="font-display rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#0b1318]"
            style={{ backgroundColor: accentHex }}
          >
            {tierLabel}
          </span>
          <span className="font-display rounded-md bg-black/55 px-2 py-0.5 text-[10px] font-bold tracking-wide text-purple-100">
            {statusLabel}
          </span>
        </div>
        <div className="pointer-events-none absolute top-2.5 right-2.5 rounded-md bg-black/45 px-2 py-0.5 text-[9px] font-semibold tracking-wider text-purple-200/80 uppercase">
          Drag to spin
        </div>

        {/* Bottom Caption */}
        <div className="pointer-events-none absolute right-2.5 bottom-2 left-2.5 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <div className="font-display truncate text-base font-bold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
              {name}
            </div>
            <div className="truncate text-[11px] text-purple-200/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {subtitle}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
