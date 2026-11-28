import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import type { CSSProperties, ReactNode } from 'react';
import type { CameraState } from '../scene/camera';
import { useStage } from '../stage/context';
import { r4 } from '../stage/css';
import { DEFAULT_DEPTH, dofBlurUnits, dofDistance, fogAmount, fogFilterId, fogStep, layerCamera } from './depth';

const FILL: CSSProperties = { position: 'absolute', inset: 0 };

type Atmosphere = SceneData['atmosphere'];
type Dof = NonNullable<SceneData['look']>['depthOfField'];

export const elementDepth = (el: Pick<SceneElementData, 'depth'>): number => el.depth ?? DEFAULT_DEPTH;

/**
 * Depth efektif: wajah (`face`) memakai depth TARGETNYA agar menempel, dan traveler memakai depth RUTE-nya, supaya
 * parallax dan kabutnya sama dengan benda yang ditempeli/diikuti; selain itu depth elemen sendiri.
 */
export function resolveDepth(el: SceneElementData, byId: ReadonlyMap<string, SceneElementData>, travelers: ReadonlyMap<string, SceneElementData> = new Map()): number {
  const route = travelers.get(el.id);
  if (route) return elementDepth(route); // traveler berada di lapisan rutenya (kalau tidak, ia meluncur di atas garis yang berparallax lain)
  if (el.type === 'face') {
    const target = byId.get(el.attachTo);
    if (target && target.type !== 'face') return elementDepth(target);
  }
  return elementDepth(el);
}

/**
 * Filter SVG pencampur warna kabut, satu per langkah kuantisasi yang dipakai adegan ini. Meniru
 * `hasil = (1−a)·sumber + a·kabut` (hanya di piksel yang berisi, alfa sumber dipertahankan) dengan `sRGB` agar
 * campurannya sama di semua mesin. Id memuat id adegan: adegan keluar dan masuk saat transisi punya warna kabut berbeda.
 */
export function FogFilters({ sceneId, atmosphere, steps }: { sceneId: string; atmosphere: NonNullable<Atmosphere>; steps: readonly number[] }) {
  const stage = useStage();
  if (steps.length === 0) return null;
  const color = stage.resolveColor(atmosphere.color);
  return (
    <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} data-gk-fog-defs={sceneId}>
      <defs>
        {steps.map((step) => (
          <filter key={step} id={fogFilterId(sceneId, step)} colorInterpolationFilters="sRGB" x="-5%" y="-5%" width="110%" height="110%">
            <feFlood floodColor={color} floodOpacity={r4(step / 50)} result="fog" />
            <feComposite in="fog" in2="SourceAlpha" operator="in" result="fogOnShape" />
            <feMerge>
              <feMergeNode in="SourceGraphic" />
              <feMergeNode in="fogOnShape" />
            </feMerge>
          </filter>
        ))}
      </defs>
    </svg>
  );
}

/** Langkah kabut yang dipakai elemen-elemen adegan + lapisan tambahan (ambient/sceneKit). */
export function usedFogSteps(
  elements: readonly SceneElementData[],
  atmosphere: Atmosphere,
  byId: ReadonlyMap<string, SceneElementData> = new Map(),
  travelers: ReadonlyMap<string, SceneElementData> = new Map(),
  extraDepths: readonly number[] = [],
): number[] {
  if (!atmosphere) return [];
  const steps = new Set<number>();
  for (const el of elements) {
    const s = fogStep(fogAmount(resolveDepth(el, byId, travelers), atmosphere));
    if (s > 0) steps.add(s);
  }
  for (const d of extraDepths) {
    const s = fogStep(fogAmount(d, atmosphere));
    if (s > 0) steps.add(s);
  }
  return [...steps].sort((a, b) => a - b);
}

export interface DepthLayerProps {
  /** Id penanda lapisan (id elemen, atau `ambient-<n>`). */
  id: string;
  sceneId: string;
  camera: CameraState;
  atmosphere: Atmosphere;
  dof: Dof;
  /** Depth efektif lapisan ini. */
  depth: number;
  children: ReactNode;
}

/**
 * Satu elemen di dalam kamera: parallax menurut `depth`, perspektif atmosfer (filter kabut), dan penanda/blur DoF.
 * Wrapper memenuhi kanvas dengan titik asal di tengah, sama seperti kontainer kamera sebelumnya.
 */
export function DepthLayer({ id, sceneId, camera, atmosphere, dof, depth, children }: DepthLayerProps) {
  const stage = useStage();
  const cam = layerCamera(camera, depth);
  const u = stage.unit;
  const transform = `translate(${r4(-cam.x * u)}px, ${r4(-cam.y * u)}px) scale(${r4(cam.zoom)}) rotate(${r4(cam.rotation)}deg)`;

  const step = fogStep(fogAmount(depth, atmosphere));
  const distance = dofDistance(depth, dof);
  const blur = dofBlurUnits(distance) * u;
  const filters = [step > 0 ? `url(#${fogFilterId(sceneId, step)})` : '', blur > 0.05 ? `blur(${r4(blur)}px)` : ''].filter(Boolean).join(' ');

  return (
    <div
      data-gk-layer={id}
      data-gk-depth={r4(depth)}
      {...(distance > 0 ? { 'data-gk-dof': r4(distance) } : {})}
      style={{ ...FILL, transformOrigin: '50% 50%', transform, ...(filters ? { filter: filters } : {}) }}
    >
      {children}
    </div>
  );
}
