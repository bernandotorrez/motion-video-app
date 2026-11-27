import type { AnimationParamsData, PresetName } from '@gerak/scene-spec';
import { getEasing } from '../time/easing';
import { hash01, noise1D } from '../time/noise';
import { clamp01, DIRECTION_VECTOR, lerp, type Direction, type ElementVisualState } from './state';

/** Lingkungan satu panggilan preset. */
export interface PresetEnv {
  /** Kemajuan setelah easing (boleh keluar 0..1 untuk overshoot). Untuk keluar sudah dibalik (1 → 0). */
  p: number;
  /** Kemajuan mentah 0..1 sebelum easing. */
  raw: number;
  params: AnimationParamsData;
  fps: number;
  seed: number;
  /** Frame lokal adegan (untuk acak/noise deterministik). */
  frame: number;
  /** Hash tetap per elemen agar dua elemen tidak bergoyang serempak. */
  salt: number;
  /** Panjang jendela animasi ini dalam frame. */
  windowFrames: number;
}
export type Apply = (s: ElementVisualState, e: PresetEnv) => void;

const dir = (e: PresetEnv, fallback: Direction): Direction => e.params.direction ?? fallback;
const bounceOut = getEasing('easeOutBounce');
const elasticOut = getEasing('easeOutElastic');

/** Preset masuk/keluar: p=0 → tersembunyi/awal, p=1 → tampil penuh. Keluar memakai p yang dibalik. */
export const TRANSITION_PRESETS: Partial<Record<PresetName, Apply>> = {
  fade: (s, e) => {
    s.opacity *= clamp01(e.p);
  },
  slide: (s, e) => {
    const [dx, dy] = DIRECTION_VECTOR[dir(e, 'left')];
    const dist = (e.params.distance ?? 200) * (1 - e.p);
    s.x += dx * dist;
    s.y += dy * dist;
    s.opacity *= clamp01(e.p * 4);
  },
  scale: (s, e) => {
    s.scale *= lerp(e.params.scaleFrom ?? 0.6, 1, e.p);
    s.opacity *= clamp01(e.p * 2);
  },
  pop: (s, e) => {
    s.scale *= lerp(e.params.scaleFrom ?? 0, 1, e.p);
    s.opacity *= clamp01(e.p * 3);
  },
  blur: (s, e) => {
    s.blur += (1 - e.p) * (e.params.amount ?? 24);
    s.opacity *= clamp01(e.p * 1.5);
  },
  rotate: (s, e) => {
    s.rotation += (1 - e.p) * (e.params.angle ?? -90);
    s.scale *= lerp(0.7, 1, e.p);
    s.opacity *= clamp01(e.p * 2);
  },
  flip: (s, e) => {
    s.rotateY += (1 - e.p) * (e.params.angle ?? 90);
    s.opacity *= clamp01(e.p * 3);
  },
  // Efek berbasis kemajuan (clip, pengungkapan teks, garis tergambar) hanya aktif selama p < 1: setelah
  // tuntas, elemen identik dengan elemen biasa (renderer menganggap `undefined` = tampil penuh).
  wipe: (s, e) => {
    if (e.p < 1) s.clip = { kind: 'wipe', direction: dir(e, 'left'), progress: clamp01(e.p) };
  },
  'mask-reveal': (s, e) => {
    if (e.p < 1) s.clip = { kind: 'mask', direction: dir(e, 'up'), progress: clamp01(e.p) };
    s.y += (1 - e.p) * (e.params.distance ?? 30);
  },
  typewriter: (s, e) => {
    if (e.p < 1) s.textReveal = { mode: 'chars', progress: clamp01(e.p) };
  },
  'word-by-word': (s, e) => {
    if (e.p < 1) s.textReveal = { mode: 'words', progress: clamp01(e.p) };
  },
  'char-cascade': (s, e) => {
    if (e.p < 1) s.textReveal = { mode: 'cascade', progress: clamp01(e.p) };
  },
  'draw-on': (s, e) => {
    if (e.p < 1) s.drawProgress = clamp01(e.p);
  },
  bounce: (s, e) => {
    s.y -= (1 - bounceOut(clamp01(e.p))) * (e.params.distance ?? 300);
    s.opacity *= clamp01(e.p * 6);
  },
  drop: (s, e) => {
    s.y -= (1 - e.p) * (e.params.distance ?? 400);
    s.opacity *= clamp01(e.p * 5);
  },
  elastic: (s, e) => {
    // Kurva pegas sendiri (seperti bounce): easing bawaan elemen tidak pernah melampaui 1, jadi tak ada pantulan.
    s.scale *= lerp(e.params.scaleFrom ?? 0, 1, elasticOut(clamp01(e.p)));
    s.opacity *= clamp01(e.p * 5);
  },
  'zoom-through': (s, e) => {
    s.scale *= lerp(e.params.scaleFrom ?? 3, 1, e.p);
    s.blur += (1 - clamp01(e.p)) * 12;
    s.opacity *= clamp01(e.p * 2);
  },
  glitch: (s, e) => {
    // Jitter posisi saja (tanpa strobing opacity) agar aman dari kedipan berbahaya (WCAG 2.3.1).
    const rate = Math.max(1, e.params.frequency ?? 3);
    const step = Math.floor((e.frame * rate) / e.fps);
    const strength = 1 - clamp01(e.p);
    s.x += (hash01(e.seed, e.salt, step) - 0.5) * 2 * (e.params.amount ?? 20) * strength;
    s.glitch = Math.max(s.glitch, strength);
    s.opacity *= clamp01(e.p * 4);
  },
};

const bump = (t: number) => (t > 0 && t < 1 ? Math.sin(Math.PI * t) : 0);

/** Preset penekanan: `raw` = 0..1 sepanjang jendela penekanan. */
export const EMPHASIS_PRESETS: Partial<Record<PresetName, Apply>> = {
  pulse: (s, e) => {
    s.scale *= 1 + (e.params.amount ?? 0.08) * bump(e.raw);
  },
  heartbeat: (s, e) => {
    const a = e.params.amount ?? 0.1;
    s.scale *= 1 + a * (bump(e.raw * 2) + 0.6 * bump(e.raw * 2 - 1));
  },
  wiggle: (s, e) => {
    s.rotation += (e.params.amount ?? 6) * Math.sin(2 * Math.PI * 3 * e.raw) * (1 - e.raw);
  },
  shake: (s, e) => {
    const rate = Math.max(1, e.params.frequency ?? 3);
    const amount = (e.params.amount ?? 10) * bump(e.raw); // mulai dan berakhir dalam keadaan diam
    const t = (e.frame * rate) / e.fps;
    s.x += noise1D(e.seed + e.salt, t) * amount;
    s.y += noise1D(e.seed + e.salt + 7919, t) * amount;
  },
  float: (s, e) => {
    // Satu siklus naik-turun per ±2 detik (minimal satu), selalu kembali ke posisi awal di ujung jendela.
    const cycles = Math.max(1, Math.round(e.windowFrames / e.fps / 2));
    s.y += (e.params.amount ?? 12) * Math.sin(2 * Math.PI * cycles * e.raw);
  },
  sway: (s, e) => {
    // Goyang rotasi berkelanjutan (beda dengan wiggle yang meluruh): ±amount derajat, satu ayunan per ±2 detik.
    const cycles = Math.max(1, Math.round(e.windowFrames / e.fps / 2));
    s.rotation += (e.params.amount ?? 4) * Math.sin(2 * Math.PI * cycles * e.raw);
  },
  drift: (s, e) => {
    const [dx, dy] = DIRECTION_VECTOR[dir(e, 'right')];
    const dist = (e.params.distance ?? 40) * getEasing('easeInOutSine')(clamp01(e.raw));
    s.x += dx * dist;
    s.y += dy * dist;
  },
  'dash-travel': (s, e) => {
    // `amount` = jumlah ruas sepanjang garis, `frequency` = periode pola yang lewat per detik. Ruas panjang + celah
    // pendek: garis tetap terbaca utuh (gelombang tetap gelombang) dengan celah yang mengalir.
    const period = 1 / Math.max(2, e.params.amount ?? 5);
    const speed = e.params.frequency ?? 1.2;
    s.dashTravel = { dash: period * 0.82, gap: period * 0.18, offset: -((e.frame / e.fps) * speed * period) };
  },
  spin: (s, e) => {
    s.rotation += (e.params.angle ?? 360) * e.p;
  },
  'highlight-sweep': (s, e) => {
    s.highlight = { kind: 'sweep', progress: clamp01(e.p) };
  },
  underline: (s, e) => {
    s.highlight = { kind: 'underline', progress: clamp01(e.p) };
  },
  'count-up': (s, e) => {
    s.countUp = clamp01(e.p);
  },
};
