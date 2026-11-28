import { isUnsafeSvgMarkup, type SceneData } from '@gerak/scene-spec';
import { useMemo, type CSSProperties } from 'react';
import { DepthLayer } from '../depth/DepthLayer';
import { paletteStyle, rootViewBox } from '../illustration/markup';
import { useSvgText } from '../illustration/useSvgText';
import { useStage } from '../stage/context';
import { r4 } from '../stage/css';
import type { CameraState } from './camera';

const FILL: CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' };
const TAU = Math.PI * 2;

export interface KitLayer {
  id: string;
  depth: number;
  markup: string;
}

const KNOWN_DEPTH: Record<string, number> = {
  'part-sky': 0.98,
  'part-clouds': 0.88,
  'part-far': 0.84,
  'part-cone': 0.78,
  'part-mid': 0.66,
  'part-trees': 0.64,
  'part-near': 0.48,
  'part-ground': 0.5,
};

/** Kedalaman default untuk tiap lapisan scene kit agar kamera otomatis menghasilkan paralaks antar-lapisan. */
export function kitPartDepth(id: string, index: number, total: number): number {
  const preset = KNOWN_DEPTH[id];
  if (preset !== undefined) return preset;
  if (total <= 1) return 0.85;
  return r4(0.95 - (index / (total - 1)) * 0.45);
}

/**
 * Memecah SVG scene kit menjadi lapisan-lapisan `<g id="part-*">` teratas sambil menyalin `<defs>` agar gradien
 * tetap bekerja di tiap lapisan. Murni string → data (tanpa DOM, sama di SSR/preview/render).
 */
export function splitKitLayers(rawSvg: string): { viewBox: string; defs: string; layers: KitLayer[] } {
  const vb = rootViewBox(rawSvg);
  const viewBox = vb ? vb.join(' ') : '0 0 360 240';
  const defsMatches = [...rawSvg.matchAll(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi)].map((m) => m[0]);
  const defs = defsMatches.join('');

  // Ambil hanya isi di dalam root <svg>...</svg>.
  const inner = rawSvg.replace(/^[\s\S]*?<svg\b[^>]*>/i, '').replace(/<\/svg>\s*$/i, '');
  const parts: { id: string; markup: string }[] = [];
  const openRe = /<g\b([^<>]*?)>/gi;
  let cursor = 0;

  while (cursor < inner.length) {
    openRe.lastIndex = cursor;
    const match = openRe.exec(inner);
    if (!match) break;
    const attrs = match[1] ?? '';
    const id = /\sid="([^"]*)"/.exec(attrs)?.[1];
    if (!id || !/^part-[a-z0-9-]+$/.test(id)) {
      cursor = openRe.lastIndex;
      continue;
    }
    // Telusuri tag <g> bersarang sampai pasangan penutup </g> yang sesuai.
    let depth = 1;
    const pos = openRe.lastIndex;
    const tagRe = /<(\/?)g\b[^>]*?(\/?)>/gi;
    tagRe.lastIndex = pos;
    let end = inner.length;
    while (depth > 0) {
      const next = tagRe.exec(inner);
      if (!next) break;
      if (next[1] === '/') depth -= 1;
      else if (next[2] !== '/') depth += 1;
      if (depth === 0) end = tagRe.lastIndex;
    }
    parts.push({ id, markup: inner.slice(match.index, end) });
    cursor = end;
  }

  if (parts.length === 0) {
    return { viewBox, defs: '', layers: [{ id: 'part-backdrop', depth: 0.85, markup: inner }] };
  }
  const layers = parts.map((p, idx) => ({
    id: p.id,
    depth: kitPartDepth(p.id, idx, parts.length),
    markup: p.markup,
  }));
  return { viewBox, defs, layers };
}

/** Gerak ambient mikro yang halus dan deterministik per lapisan kit (awan/jauh bergeser tipis, depan berayun lembut). */
function kitLayerDrift(id: string, t: number, u: number): CSSProperties {
  if (id === 'part-clouds') {
    return { transform: `translateX(${r4(Math.sin(TAU * 0.04 * t) * 14 * u)}px)` };
  }
  if (id === 'part-near' || id === 'part-mid') {
    const dy = Math.sin(TAU * 0.18 * t + (id === 'part-near' ? 0.8 : 0)) * (id === 'part-near' ? 3.5 : 1.8) * u;
    return { transform: `translateY(${r4(dy)}px)` };
  }
  return {};
}

export interface SceneKitViewProps {
  kit: NonNullable<SceneData['sceneKit']>;
  sceneId: string;
  frame: number;
  camera: CameraState;
  atmosphere: SceneData['atmosphere'];
  dof: NonNullable<SceneData['look']>['depthOfField'];
}

/**
 * Merender `scene.sceneKit` sebagai tumpukan lapisan paralaks (`DepthLayer`) di belakang elemen adegan.
 * Jika aset kit belum tersedia (mis. fixture minimal tanpa pustaka tema), tidak menggambar apa pun secara aman.
 */
export function SceneKitView({ kit, sceneId, frame, camera, atmosphere, dof }: SceneKitViewProps) {
  const ctx = useStage();
  const preloaded = ctx.svgSource?.(kit.kitId);
  const url = ctx.assetUrl(kit.kitId);
  const raw = useSvgText(url, preloaded, (m) => ctx.reportWarning?.(m));

  const parsed = useMemo(() => {
    if (!raw) return undefined;
    const clean = ctx.sanitizeSvg ? ctx.sanitizeSvg(raw) : isUnsafeSvgMarkup(raw) ? '' : raw;
    if (!clean) return undefined;
    return splitKitLayers(clean);
  }, [raw, ctx]);

  if (!parsed) return null;

  const vars = paletteStyle(ctx.themeColors, {});
  const t = frame / ctx.fps;
  // Overscan 6% agar paralaks dan drift mikro tidak menampakkan tepi kosong di pinggir kanvas.
  const overscan: CSSProperties = { position: 'absolute', inset: '-3%', width: '106%', height: '106%', ...vars };

  return (
    <>
      {parsed.layers.map((layer) => {
        const svgHtml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${parsed.viewBox}" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" stroke-linecap="round" stroke-linejoin="round">${parsed.defs}${layer.markup}</svg>`;
        return (
          <DepthLayer
            key={`kit-${layer.id}`}
            id={`kit-${layer.id}`}
            sceneId={sceneId}
            camera={camera}
            atmosphere={atmosphere}
            dof={dof}
            depth={layer.depth}
          >
            <div data-gk-scene-kit={kit.kitId} data-gk-kit-layer={layer.id} aria-hidden="true" style={FILL}>
              <div style={{ ...overscan, ...kitLayerDrift(layer.id, t, ctx.unit) }} dangerouslySetInnerHTML={{ __html: svgHtml }} />
            </div>
          </DepthLayer>
        );
      })}
    </>
  );
}

const LIGHTING_WASH: Record<NonNullable<SceneData['lighting']>['preset'], { glow: string; opacity: number; shadow: string; shadowOpacity: number }> = {
  day: { glow: '#FFF6DC', opacity: 0.16, shadow: '#0B1E38', shadowOpacity: 0.1 },
  'golden-hour': { glow: '#FFB85C', opacity: 0.28, shadow: '#1B112B', shadowOpacity: 0.22 },
  sunset: { glow: '#FF784E', opacity: 0.3, shadow: '#160C28', shadowOpacity: 0.28 },
  'night-moon': { glow: '#A8C4FF', opacity: 0.22, shadow: '#050A18', shadowOpacity: 0.28 },
  'interior-warm': { glow: '#FFD28E', opacity: 0.24, shadow: '#1C0F08', shadowOpacity: 0.22 },
  studio: { glow: '#FFFFFF', opacity: 0.14, shadow: '#0D1320', shadowOpacity: 0.14 },
};

/**
 * Pencahayaan atmosferik terarah dari `scene.lighting`: menyapukan cahaya radial dari sudut datang `direction`
 * dan bayangan lembut di sisi berlawanan. Deterministik dan aman WCAG (bernapas pelan 0,08 Hz).
 */
export function SceneLightingOverlay({ lighting, frame }: { lighting: NonNullable<SceneData['lighting']>; frame: number }) {
  const ctx = useStage();
  const cfg = LIGHTING_WASH[lighting.preset];
  const dir = lighting.direction ?? 315;
  const rad = (dir * Math.PI) / 180;
  const gx = r4(50 + Math.sin(rad) * 42);
  const gy = r4(50 - Math.cos(rad) * 42);
  const sx = r4(50 - Math.sin(rad) * 46);
  const sy = r4(50 + Math.cos(rad) * 46);
  const breath = 1 + 0.06 * Math.sin(TAU * 0.08 * (frame / ctx.fps));
  return (
    <>
      <div
        data-gk-lighting={lighting.preset}
        aria-hidden="true"
        style={{
          ...FILL,
          mixBlendMode: 'screen',
          opacity: r4(cfg.opacity * breath),
          background: `radial-gradient(ellipse 85% 75% at ${gx}% ${gy}%, ${cfg.glow} 0%, ${cfg.glow}44 36%, transparent 78%)`,
        }}
      />
      <div
        aria-hidden="true"
        style={{
          ...FILL,
          mixBlendMode: 'multiply',
          opacity: r4(cfg.shadowOpacity),
          background: `radial-gradient(ellipse 90% 80% at ${sx}% ${sy}%, ${cfg.shadow} 0%, transparent 72%)`,
        }}
      />
    </>
  );
}
