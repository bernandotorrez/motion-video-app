import type { AnimationPresetData } from './animation';
import type { SceneElementData } from './elements';
import { BEATS_MIN_SCENE_SEC, FAR_BACKDROP_DEPTH, HEADLINE_MIN_SIZE, MAX_IDLE_SEC, hasContinuousMotion, motionBeats, needsContinuousMotion, STATIC_RECIPES } from './quality';
import type { SceneData } from './scene';

/**
 * Koreografi deterministik (docs/10 §8): mengubah adegan yang "semua masuk di detik pertama lalu membeku" menjadi
 * adegan bermomen. Dipakai pembuat recipe (themes) dan auto-fix keluaran AI, jadi keduanya memenuhi lint yang sama.
 * Murni: masukan tidak diubah, hasil sama untuk masukan sama, dan idempoten.
 */
export interface ChoreographyChange {
  kind: 'spread' | 'accent' | 'continuous';
  elementId: string;
  detail: string;
}

/** Elemen terakhir yang disebar tetap sempat terbaca sebelum adegan usai (1,2 dtk). */
const READABLE_SEC = 1.2;
/** Semua elemen depan masuk sebelum porsi ini = dianggap menumpuk di awal. */
const FRONT_LOADED_SHARE = 0.35;
/** Elemen yang disebar mendarat paling lambat di porsi ini. */
const SPREAD_UNTIL_SHARE = 0.6;
const ACCENT_FRAMES = 24;
const MAX_ACCENTS = 8;
const MAX_EMPHASIS = 8;
const DEFAULT_DEPTH = 0.3;

type El = SceneElementData;
const isForeground = (e: El) => (e.depth ?? DEFAULT_DEPTH) < FAR_BACKDROP_DEPTH && e.type !== 'particles';
const enterFrames = (e: El) => (e.enter && e.enter.preset !== 'none' ? e.enter.duration : 0);
const isHeadline = (e: El) => e.type === 'text' && e.style.size >= HEADLINE_MIN_SIZE;

function shiftKeyframes(e: El, delta: number): void {
  if (!e.keyframes || delta === 0) return;
  for (const frames of Object.values(e.keyframes)) for (const k of frames ?? []) k.frame = Math.max(0, k.frame + delta);
}

/** A. Separuh awal elemen depan membuka adegan; sisanya datang sebagai momen-momen sampai ±60% durasi. */
function spread(scene: SceneData, fps: number, log: (c: ChoreographyChange) => void): void {
  const dur = scene.durationInFrames;
  const movable = scene.elements.filter(isForeground).sort((a, b) => a.from - b.from);
  if (movable.length < 3 || movable[movable.length - 1]!.from >= dur * FRONT_LOADED_SHARE) return;
  const keep = Math.ceil(movable.length / 2);
  const rest = movable.slice(keep);
  const anchor = movable[keep - 1]!.from;
  const target = Math.min(Math.round(dur * SPREAD_UNTIL_SHARE), dur - Math.round(READABLE_SEC * fps));
  if (target <= anchor) return;
  rest.forEach((e, j) => {
    const next = anchor + Math.round(((j + 1) * (target - anchor)) / rest.length);
    if (next <= e.from) return;
    const delta = next - e.from;
    log({ kind: 'spread', elementId: e.id, detail: `from ${e.from} → ${next}` });
    e.from = next;
    shiftKeyframes(e, delta);
  });
}

/** B. Jeda yang masih > 2 dtk diisi aksen sekali-jalan pada elemen yang sedang tampil (bergiliran). */
function accents(scene: SceneData, fps: number, log: (c: ChoreographyChange) => void): void {
  const dur = scene.durationInFrames;
  for (let n = 0; n < MAX_ACCENTS; n++) {
    const { longestGap, gapStart } = motionBeats(scene);
    if (longestGap <= MAX_IDLE_SEC * fps) return;
    const f = gapStart + Math.round(longestGap / 2);
    const visible = scene.elements
      .filter((e) => isForeground(e) && e.type !== 'group' && e.from + enterFrames(e) <= f - 2 && (e.duration === undefined || e.from + e.duration > f + ACCENT_FRAMES))
      .filter((e) => (e.emphasis?.length ?? 0) < MAX_EMPHASIS)
      // Judul dan ilustrasi utama dulu: aksen pada elemen fokus paling terasa.
      .sort((a, b) => Number(isHeadline(b) || b.type === 'illustration') - Number(isHeadline(a) || a.type === 'illustration'));
    const target = visible[n % Math.max(1, visible.length)];
    if (!target || f + ACCENT_FRAMES > dur) return;
    const accent: AnimationPresetData =
      target.type === 'text'
        ? { preset: 'pulse', at: f - target.from, duration: ACCENT_FRAMES, params: { amount: 0.06 } }
        : n % 2 === 0
          ? { preset: 'heartbeat', at: f - target.from, duration: ACCENT_FRAMES, params: { amount: 0.06 } }
          : { preset: 'wiggle', at: f - target.from, duration: ACCENT_FRAMES, params: { amount: 4 } };
    target.emphasis = [...(target.emphasis ?? []), accent];
    log({ kind: 'accent', elementId: target.id, detail: `${accent.preset} di frame ${f}` });
  }
}

/** C. Ilustrasi/garis di depan yang diam setelah masuk diberi gerak berkelanjutan sampai akhir umurnya. */
function continuous(scene: SceneData, log: (c: ChoreographyChange) => void): void {
  const dur = scene.durationInFrames;
  for (const e of scene.elements) {
    if (!needsContinuousMotion(e) || hasContinuousMotion(e, dur) || (e.emphasis?.length ?? 0) >= MAX_EMPHASIS) continue;
    const at = enterFrames(e);
    const duration = (e.duration ?? dur - e.from) - at;
    if (duration < 1) continue;
    const stroked = e.type === 'route' || (e.type === 'svg' && /stroke=/.test(e.markup ?? ''));
    const motion: AnimationPresetData = stroked
      ? { preset: 'dash-travel', at, duration, params: { amount: 5, frequency: 1.2 } }
      : { preset: 'float', at, duration, params: { amount: 8 } };
    e.emphasis = [...(e.emphasis ?? []), motion];
    log({ kind: 'continuous', elementId: e.id, detail: `${motion.preset} ${duration} frame` });
  }
}

export function choreographScene(input: SceneData, fps: number): { scene: SceneData; changes: ChoreographyChange[] } {
  if (STATIC_RECIPES.has(input.recipe)) return { scene: input, changes: [] };
  const scene = structuredClone(input);
  const changes: ChoreographyChange[] = [];
  const log = (c: ChoreographyChange) => changes.push(c);
  if (scene.durationInFrames >= BEATS_MIN_SCENE_SEC * fps && motionBeats(scene).longestGap > MAX_IDLE_SEC * fps) spread(scene, fps, log);
  continuous(scene, log);
  if (scene.durationInFrames >= BEATS_MIN_SCENE_SEC * fps) accents(scene, fps, log);
  return changes.length === 0 ? { scene: input, changes } : { scene, changes };
}
