import type { AmbientPresetData } from '@gerak/scene-spec';
import type { ReactNode } from 'react';
import { useStage } from '../stage/context';
import { r4 } from '../stage/css';
import { hash01, hashInts, hashString, noise1D } from '../time/noise';
import { mixHex } from './color';
import { particleNodes } from './ParticleNodes';
import type { ParticleKind } from './particles';
import { FLICKER_HZ, isElementAmbient } from './targetMotion';

const TAU = Math.PI * 2;
const wrap = (v: number, max: number) => ((v % max) + max) % max;
type Preset = AmbientPresetData['preset'];

/** Preset lapisan latar (kebalikan `ELEMENT_AMBIENT`); `light-flicker` tanpa target menjadi overlay adegan. */
export function isSceneLayerPreset(p: AmbientPresetData): boolean {
  return !isElementAmbient(p.preset) || (p.preset === 'light-flicker' && p.target === undefined);
}

/** Depth bawaan tiap preset: > 0,5 = di belakang elemen (latar), selain itu di depan (gelombang menutup lambung kapal, debu di depan). */
export const DEFAULT_AMBIENT_DEPTH: Record<Preset, number> = {
  'water-shimmer': 0.4, 'waves-layered': 0.35, 'clouds-drift': 0.9, sway: 0.3, bob: 0.3, breathe: 0.3, 'light-flicker': 0.2, 'god-rays': 0.8, birds: 0.7,
  'particles-dust': 0.2, 'particles-embers': 0.2, 'particles-ash': 0.25, 'particles-snow': 0.2, 'particles-fireflies': 0.3,
  'particles-stars': 1, 'particles-petals': 0.2, 'particles-bubbles': 0.25, 'particles-rain': 0.15,
};

export const ambientDepth = (p: AmbientPresetData): number => p.depth ?? DEFAULT_AMBIENT_DEPTH[p.preset];

const PARTICLE_KIND: Partial<Record<Preset, ParticleKind>> = {
  'particles-dust': 'dust', 'particles-embers': 'embers', 'particles-ash': 'ash', 'particles-snow': 'snow', 'particles-fireflies': 'fireflies',
  'particles-stars': 'stars', 'particles-petals': 'petals', 'particles-bubbles': 'bubbles', 'particles-rain': 'rain',
};
const PARTICLE_COLORS: Record<ParticleKind, readonly string[]> = {
  confetti: ['#FF9A52', '#4FD1C5', '#FFD166'], sparkles: ['#FFFFFF'], dust: ['#FFF3D6'], embers: ['#FF7A2F', '#FFB347', '#FF4E1F'], ash: ['#9A9AA6', '#C4C4CC'],
  snow: ['#FFFFFF'], fireflies: ['#FFF59D', '#D4FF7A'], stars: ['#FFFFFF', '#FFE9B8'], petals: ['#FFB7C5', '#FF9FB5', '#FFD1DC'], bubbles: ['#BDE7FF'], rain: ['#BFD8FF'],
};
/** Jumlah partikel pada intensitas 1 untuk kotak seukuran kanvas 1000×1778. */
const PARTICLE_COUNT: Record<ParticleKind, number> = {
  confetti: 60, sparkles: 30, dust: 70, embers: 40, ash: 50, snow: 90, fireflies: 22, stars: 90, petals: 28, bubbles: 26, rain: 140,
};

export interface Region {
  /** Pusat (unit kanvas, titik asal di tengah kanvas) dan ukuran. */
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Kotak tempat preset menggambar bila `region` tidak diberikan (W×H = ukuran kanvas dalam unit). */
export function defaultRegion(preset: Preset, W: number, H: number): Region {
  const band = (frac: number, top: boolean): Region => ({ x: 0, y: top ? -H / 2 + (H * frac) / 2 : H / 2 - (H * frac) / 2, width: W, height: H * frac });
  switch (preset) {
    case 'waves-layered': case 'water-shimmer': return band(0.38, false);
    case 'clouds-drift': return band(0.55, true);
    case 'birds': return band(0.5, true);
    default: return { x: 0, y: 0, width: W, height: H };
  }
}

export const regionOf = (p: AmbientPresetData, W: number, H: number): Region => p.region ?? defaultRegion(p.preset, W, H);

interface DrawEnv {
  w: number;
  h: number;
  /** Detik sejak awal adegan. */
  t: number;
  seed: number;
  intensity: number;
  theme: Readonly<Record<string, string>>;
}

function waves({ w, h, t, seed, intensity, theme }: DrawEnv): ReactNode {
  const layers = 2 + Math.round(2 * intensity);
  const base = theme['sea'] ?? theme['primary'] ?? '#2A6F97';
  const crestHighlight = mixHex(base, '#FFFFFF', 0.55);
  const deepBase = mixHex(base, '#050B16', 0.45);
  const prefix = `gk-wave-${Math.abs(seed % 99991)}`;
  return (
    <>
      <defs>
        {Array.from({ length: layers }, (_, l) => {
          const depth = l / Math.max(1, layers - 1);
          const topCol = mixHex(base, '#FFFFFF', 0.32 * (1 - depth) + 0.08);
          const botCol = mixHex(base, deepBase, 0.35 + 0.45 * depth);
          return (
            <linearGradient key={`g-${l}`} id={`${prefix}-${l}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={topCol} stopOpacity="0.95" />
              <stop offset="48%" stopColor={mixHex(topCol, botCol, 0.5)} stopOpacity="0.92" />
              <stop offset="100%" stopColor={botCol} stopOpacity="0.98" />
            </linearGradient>
          );
        })}
      </defs>
      {Array.from({ length: layers }, (_, l) => {
        const depth = l / Math.max(1, layers - 1); // 0 jauh → 1 dekat
        const amp = (4 + 14 * intensity) * (0.55 + 0.45 * depth);
        const wavelength = 260 - 90 * depth + hash01(seed, l, 1) * 60;
        const speed = 0.07 + 0.12 * depth + hash01(seed, l, 2) * 0.05;
        const phase = hash01(seed, l, 3) * TAU;
        const baseY = h * (0.18 + 0.7 * (l / layers));
        const points: string[] = [];
        for (let x = 0; x <= w + 12; x += 12) {
          const y = baseY + amp * Math.sin(TAU * (x / wavelength + speed * t) + phase) + amp * 0.35 * Math.sin(TAU * (x / (wavelength * 0.43) - speed * 1.7 * t) + phase * 1.7);
          points.push(`${r4(x)} ${r4(y)}`);
        }
        return (
          <path
            key={l}
            d={`M0 ${r4(h)} L${points.join(' L')} L${r4(w + 12)} ${r4(h)} Z`}
            fill={`url(#${prefix}-${l})`}
            stroke={crestHighlight}
            strokeWidth={r4(1.2 + depth * 1.1)}
            strokeOpacity={r4(0.28 + 0.25 * depth)}
            opacity={r4(0.92 - 0.12 * (1 - depth))}
          />
        );
      })}
    </>
  );
}

function shimmer({ w, h, t, seed, intensity, theme }: DrawEnv): ReactNode {
  const n = Math.round(10 + 30 * intensity);
  const warmTint = mixHex('#FFFFFF', theme['accent'] ?? '#FFE9B8', 0.28);
  return Array.from({ length: n }, (_, i) => {
    const f = 0.2 + hash01(seed, i, 1) * 0.5;
    const glint = Math.max(0, Math.sin(TAU * (f * t + hash01(seed, i, 2)))) ** 3;
    const len = 14 + hash01(seed, i, 3) * 38;
    const x = hash01(seed, i, 4) * w + Math.sin(TAU * (0.05 * t + hash01(seed, i, 5))) * 8;
    const y = h * (0.1 + 0.85 * hash01(seed, i, 6) ** 1.4);
    const col = i % 3 === 0 ? warmTint : '#FFFFFF';
    return <rect key={i} x={r4(x - len / 2)} y={r4(y)} width={r4(len)} height={r4(2.2 + glint * 1.4)} rx="1.6" fill={col} opacity={r4(intensity * glint * 0.92)} />;
  });
}

function clouds({ w, h, t, seed, intensity, theme }: DrawEnv): ReactNode {
  const n = 3 + Math.round(3 * intensity);
  const tint = theme['surface'] ?? '#FFFFFF';
  const topCol = mixHex('#FFFFFF', tint, 0.22);
  const botCol = mixHex(topCol, theme['bg2'] ?? '#6B7FA6', 0.28);
  const gradId = `gk-cloud-${Math.abs(seed % 99991)}`;
  return (
    <>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={topCol} stopOpacity="0.96" />
          <stop offset="68%" stopColor={topCol} stopOpacity="0.82" />
          <stop offset="100%" stopColor={botCol} stopOpacity="0.65" />
        </linearGradient>
      </defs>
      {Array.from({ length: n }, (_, i) => {
        const far = hash01(seed, i, 1); // 0 dekat → 1 jauh
        const scale = 1.25 - 0.7 * far;
        const speed = (9 + 13 * hash01(seed, i, 2)) * (1 - 0.6 * far);
        const cw = 260 * scale;
        const x = wrap(hash01(seed, i, 3) * (w + cw * 2) + speed * t, w + cw * 2) - cw;
        const y = h * (0.12 + 0.62 * hash01(seed, i, 4));
        return (
          <g key={i} transform={`translate(${r4(x)} ${r4(y)}) scale(${r4(scale)})`} opacity={r4(0.46 + 0.42 * (1 - far))}>
            <path
              d="M-118 22 C-124 4 -102 -8 -84 -4 C-78 -30 -44 -42 -20 -26 C-6 -56 44 -56 58 -24 C80 -30 106 -14 104 8 C122 10 124 30 106 34 L-104 34 C-118 34 -124 28 -118 22 Z"
              fill={`url(#${gradId})`}
            />
            <path
              d="M-76 -4 C-66 -24 -38 -32 -18 -20 C-2 -44 36 -42 50 -18"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              strokeLinecap="round"
              opacity="0.45"
            />
          </g>
        );
      })}
    </>
  );
}

function godRays({ w, h, t, seed, intensity, theme }: DrawEnv): ReactNode {
  const rays = 6;
  const ox = w * (0.5 + (hash01(seed, 99) - 0.5) * 0.3);
  const reach = Math.hypot(w, h) * 1.2;
  const rayColor = mixHex('#FFE9B0', theme['accent'] ?? '#FFE9B0', 0.25);
  const gradId = `gk-ray-${Math.abs(seed % 99991)}`;
  const blurId = `gk-ray-blur-${Math.abs(seed % 99991)}`;
  return (
    <>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF8DE" stopOpacity="0.95" />
          <stop offset="42%" stopColor={rayColor} stopOpacity="0.48" />
          <stop offset="100%" stopColor={rayColor} stopOpacity="0" />
        </linearGradient>
        <filter id={blurId} x="-15%" y="-10%" width="130%" height="120%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      {Array.from({ length: rays }, (_, i) => {
        const angle = -70 + (140 / (rays - 1)) * i + 3 * Math.sin(TAU * (0.03 * t + hash01(seed, i, 1)));
        const half = 2.6 + hash01(seed, i, 2) * 2.2;
        const a1 = ((angle - half) * Math.PI) / 180;
        const a2 = ((angle + half) * Math.PI) / 180;
        const pulse = 0.62 + 0.38 * Math.sin(TAU * (0.05 * t + hash01(seed, i, 3)));
        // Sudut diukur dari vertikal ke bawah: sin → x, cos → y.
        return (
          <polygon
            key={i}
            points={`${r4(ox)},0 ${r4(ox + Math.sin(a1) * reach)},${r4(Math.cos(a1) * reach)} ${r4(ox + Math.sin(a2) * reach)},${r4(Math.cos(a2) * reach)}`}
            fill={`url(#${gradId})`}
            filter={`url(#${blurId})`}
            opacity={r4(intensity * 0.24 * pulse)}
          />
        );
      })}
    </>
  );
}

function birds({ w, h, t, seed, intensity, theme }: DrawEnv): ReactNode {
  const n = 3 + Math.round(5 * intensity);
  const ink = theme['outline'] ?? '#1B1B3A';
  const speed = 38 + hash01(seed, 7) * 30;
  const y0 = h * (0.2 + hash01(seed, 8) * 0.4);
  const x0 = hash01(seed, 9) * (w + 240);
  return Array.from({ length: n }, (_, i) => {
    const row = Math.ceil(i / 2);
    const side = i === 0 ? 0 : i % 2 === 1 ? -1 : 1; // formasi V di belakang pemimpin
    const margin = 120; // kawanan masuk/keluar tepat di luar kotak: sering terlihat, tidak menghilang lama
    const lead = wrap(x0 + speed * t, w + margin * 2) - margin;
    const x = lead - row * 34;
    const y = y0 + side * row * 22 + 12 * Math.sin(TAU * (0.12 * t + hash01(seed, i, 1) * 0.2));
    const flap = Math.sin(TAU * ((1.5 + hash01(seed, i, 2) * 0.5) * t + hash01(seed, i, 3)));
    const scale = 0.9 + hash01(seed, i, 4) * 0.5;
    const tip = flap * 7;
    return <path key={i} d={`M-10 ${r4(tip)} Q-5 ${r4(-5 - flap * 2)} 0 0 Q5 ${r4(-5 - flap * 2)} 10 ${r4(tip)}`} fill="none" stroke={ink} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" transform={`translate(${r4(x)} ${r4(y)}) scale(${r4(scale)})`} />;
  });
}

function flickerOverlay({ w, h, t, seed, intensity }: DrawEnv): ReactNode {
  const n = (noise1D(seed, t * FLICKER_HZ) + 1) / 2;
  return <rect x="0" y="0" width={r4(w)} height={r4(h)} fill="#000000" opacity={r4(intensity * 0.12 * n)} />;
}

export interface AmbientLayerProps {
  preset: AmbientPresetData;
  /** Frame lokal adegan. */
  frame: number;
  sceneId: string;
  index: number;
}

/**
 * Satu lapisan ambient prosedural (docs/10 §4): murni dari (frame, seed). Digambar di kotak `region` (default per
 * preset) dalam unit kanvas dan dipotong di batasnya. Intensitas 0 tidak menggambar apa pun.
 */
export function AmbientLayerView({ preset, frame, sceneId, index }: AmbientLayerProps) {
  const ctx = useStage();
  if (preset.intensity <= 0) return null;
  const u = ctx.unit;
  const W = ctx.width / u;
  const H = ctx.height / u;
  const region = regionOf(preset, W, H);
  const seed = hashInts(ctx.seed, hashString(sceneId), index);
  const t = frame / ctx.fps;
  const env: DrawEnv = { w: region.width, h: region.height, t, seed, intensity: Math.min(1, preset.intensity), theme: ctx.themeColors };

  let body: ReactNode = null;
  const kind = PARTICLE_KIND[preset.preset];
  if (kind) {
    const area = Math.min(1.5, Math.max(0.3, (region.width * region.height) / (1000 * 1778)));
    const count = Math.max(1, Math.round(PARTICLE_COUNT[kind] * env.intensity * area));
    body = particleNodes(kind, count, { w: region.width, h: region.height }, frame, ctx.fps, seed, PARTICLE_COLORS[kind]);
  } else {
    switch (preset.preset) {
      case 'waves-layered': body = waves(env); break;
      case 'water-shimmer': body = shimmer(env); break;
      case 'clouds-drift': body = clouds(env); break;
      case 'god-rays': body = godRays(env); break;
      case 'birds': body = birds(env); break;
      case 'light-flicker': body = flickerOverlay(env); break;
      default: return null;
    }
  }

  const left = ctx.width / 2 + (region.x - region.width / 2) * u;
  const top = ctx.height / 2 + (region.y - region.height / 2) * u;
  return (
    <div
      data-gk-ambient={preset.preset}
      aria-hidden="true"
      style={{ position: 'absolute', left: r4(left), top: r4(top), width: r4(region.width * u), height: r4(region.height * u), overflow: 'hidden', pointerEvents: 'none' }}
    >
      <svg width={r4(region.width * u)} height={r4(region.height * u)} viewBox={`0 0 ${r4(region.width)} ${r4(region.height)}`} style={{ display: 'block' }}>
        {body}
      </svg>
    </div>
  );
}
