import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { useReadiness } from '../readiness/react';
import { useStage } from '../stage/context';
import { buildThreeCamera, computeStage3DCamera } from './camera3d';
import { buildStage3DScene, collectModel3DElements, disposeObject3D, updateStage3DNodes } from './scene3d';

type Model3DElementData = Extract<SceneElementData, { type: 'model3d' }>;

export interface Stage3DViewProps {
  scene: SceneData;
  frame: number;
}

const FILL: CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
  pointerEvents: 'none',
};

function canCreateWebGL(canvas: HTMLCanvasElement): boolean {
  try {
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Proyeksi isometrik/perspektif 2D deterministik sebagai cadangan saat lingkungan tes tanpa GPU WebGL. */
function FallbackWireframe({
  models,
  stage3d,
  frame,
  duration,
  primary,
  accent,
  ink,
}: {
  models: readonly Model3DElementData[];
  stage3d: NonNullable<SceneData['stage3d']>;
  frame: number;
  duration: number;
  primary: string;
  accent: string;
  ink: string;
}) {
  const pose = computeStage3DCamera(stage3d, frame, duration);
  const yaw = Math.atan2(pose.position[0] - pose.lookAt[0], pose.position[2] - pose.lookAt[2]);
  return (
    <svg
      aria-hidden="true"
      data-gk-stage3d-fallback={models.length}
      viewBox="-160 -90 320 180"
      style={FILL}
    >
      {stage3d.environment === 'grid' || stage3d.environment === 'floor' ? (
        <ellipse cx={0} cy={46} rx={110} ry={22} fill="none" stroke={ink} strokeOpacity={0.18} strokeWidth={1} />
      ) : null}
      {models.map((m, i) => {
        const [px, py, pz] = m.position3d ?? [0, 0, 0];
        const sx = (px * Math.cos(yaw) - pz * Math.sin(yaw)) * 28;
        const sy = -py * 24 + (px * Math.sin(yaw) + pz * Math.cos(yaw)) * 8;
        const fill = i % 2 === 0 ? primary : accent;
        return (
          <g key={m.id} transform={`translate(${sx.toFixed(2)}, ${sy.toFixed(2)})`} data-gk-el={m.id}>
            <polygon points="0,-24 22,-11 22,15 0,28 -22,15 -22,-11" fill={fill} fillOpacity={0.85} stroke={ink} strokeWidth={1.5} />
            <polyline points="-22,-11 0,2 22,-11 M0,2 0,28" fill="none" stroke={ink} strokeOpacity={0.65} strokeWidth={1.2} />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Lapisan Stage3D Three.js untuk adegan dengan `scene.stage3d`:
 * deterministik per frame, mendukung kamera, preset cahaya, primitive/libraryId/glTF, dan melepas semua sumber daya saat unmount.
 */
export function Stage3DView({ scene, frame }: Stage3DViewProps) {
  const stage = useStage();
  const readiness = useReadiness();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  const stage3d = scene.stage3d;
  const models = useMemo(() => collectModel3DElements(scene.elements), [scene.elements]);
  const primary = stage.resolveColor('$primary');
  const accent = stage.resolveColor('$accent');
  const ink = stage.resolveColor('$ink');

  const built = useMemo(() => {
    if (!stage3d) return undefined;
    return buildStage3DScene(stage3d, models, stage.resolveColor);
  }, [stage3d, models, stage]);

  // Muat model .glb/.gltf eksternal (jika assetId diberikan) dan daftarkan ke readiness gate.
  useEffect(() => {
    if (!built || !stage3d) return;
    const gltfModels = models.filter((m) => Boolean(m.assetId));
    if (gltfModels.length === 0) return;

    let cancelled = false;
    const loader = new GLTFLoader();
    const waitKey = `stage3d:${scene.id}:${gltfModels.map((m) => m.assetId).join(',')}`;
    const markDone = readiness?.register(waitKey);

    void Promise.all(
      gltfModels.map(async (m) => {
        const url = stage.assetUrl(m.assetId!);
        if (!url) return;
        try {
          const gltf = await loader.loadAsync(url);
          if (cancelled) {
            disposeObject3D(gltf.scene);
            return;
          }
          const node = built.nodes.get(m.id);
          if (node) {
            node.add(gltf.scene);
          } else {
            disposeObject3D(gltf.scene);
          }
        } catch {
          stage.reportWarning?.(`Gagal memuat model 3D (${m.assetId ?? m.id}).`);
        }
      }),
    ).finally(() => {
      markDone?.();
    });

    return () => {
      cancelled = true;
      markDone?.();
    };
  }, [built, stage3d, models, scene.id, stage, readiness]);

  // Lepas geometri, material, dan texture Three.js ketika adegan berubah atau komponen di-unmount.
  useEffect(() => {
    return () => {
      if (built) disposeObject3D(built.scene);
    };
  }, [built]);

  // Lepas renderer WebGL saat Stage3DView di-unmount sepenuhnya.
  useEffect(() => {
    return () => {
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !stage3d || !built) return;
    if (!canCreateWebGL(canvas)) return;

    let renderer = rendererRef.current;
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
      rendererRef.current = renderer;
    }

    const w = Math.max(1, stage.width);
    const h = Math.max(1, stage.height);
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(w, h, false);
    }

    updateStage3DNodes(built, models, frame, scene.durationInFrames, stage.fps, stage.seed);
    const pose = computeStage3DCamera(stage3d, frame, scene.durationInFrames);
    const cam = buildThreeCamera(pose, w / h);
    renderer.render(built.scene, cam);
  }, [built, stage3d, models, frame, scene.durationInFrames, stage.fps, stage.seed, stage.width, stage.height]);

  if (!stage3d) return null;

  const isJsdomOrNoWebgl = typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined' || !canCreateWebGL(document.createElement('canvas'));

  return (
    <div data-gk-stage3d={scene.id} style={FILL}>
      {isJsdomOrNoWebgl ? (
        <FallbackWireframe
          models={models}
          stage3d={stage3d}
          frame={frame}
          duration={scene.durationInFrames}
          primary={primary}
          accent={accent}
          ink={ink}
        />
      ) : (
        <canvas ref={canvasRef} width={stage.width} height={stage.height} style={FILL} />
      )}
    </div>
  );
}
