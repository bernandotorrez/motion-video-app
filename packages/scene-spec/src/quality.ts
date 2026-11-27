import type { ProjectDocumentData } from './document';
import type { SceneElementData } from './elements';
import type { SceneData } from './scene';
import { estimateTextBox, stripMarkup } from './geometry';
import { makeIssue, type Issue } from './issues';

/** Recipe yang memang statis/tipografis: dikecualikan dari aturan kamera dan ilustrasi utama (docs/10 §3, docs/03 §4 #10). */
export const STATIC_RECIPES: ReadonlySet<string> = new Set(['quote-kinetic']);
/** Teks dengan ukuran ≥ ini (unit kanvas) dianggap judul. */
export const HEADLINE_MIN_SIZE = 80;
/** Beberapa elemen dengan `from` yang sama dan `enter` dianggap "masuk bersamaan" bila jumlahnya ≥ ini. */
export const SIMULTANEOUS_MIN = 3;
/** Tumpang tindih kotak teks dengan ilustrasi utama di atas ini = menutupi titik fokus (docs/04 §4). */
export const OVERLAP_MAX = 0.3;
/** Ilustrasi dengan depth ≥ ini dianggap latar/pemandangan (langit, gunung jauh), bukan titik fokus: teks boleh di atasnya. */
export const BACKDROP_DEPTH = 0.6;

const DEFAULT_DEPTH = 0.3;

/** Jeda terpanjang tanpa momen baru (detik) sebelum adegan terasa membeku. */
export const MAX_IDLE_SEC = 2;
/** Adegan lebih pendek dari ini tidak diperiksa ritmenya. */
export const BEATS_MIN_SCENE_SEC = 2.5;
/** Elemen dengan depth ≥ ini = latar paling jauh; kemunculannya bukan "momen" bagi penonton. */
export const FAR_BACKDROP_DEPTH = 0.9;
/** Penekanan yang memberi gerak berkelanjutan bila jendelanya menutupi sebagian besar umur elemen. */
export const CONTINUOUS_EMPHASIS: ReadonlySet<string> = new Set(['float', 'sway', 'drift', 'dash-travel', 'spin']);
/** Porsi umur elemen yang harus bergerak agar dianggap "hidup". */
export const CONTINUOUS_SHARE = 0.5;

export interface MotionBeats {
  /** Frame (relatif adegan) saat sesuatu yang baru terjadi: masuk, penekanan, keluar, keyframe. Terurut, unik. */
  beats: number[];
  /** Jeda terpanjang antar-momen (termasuk awal dan akhir adegan), dalam frame. */
  longestGap: number;
  gapStart: number;
}

/** Momen-momen gerak sebuah adegan (docs/10 §8 ritme). Murni, dipakai lint dan auto-fix. */
export function motionBeats(scene: Pick<SceneData, 'elements' | 'durationInFrames'>): MotionBeats {
  const dur = scene.durationInFrames;
  const set = new Set<number>();
  for (const el of scene.elements) {
    if ((el.depth ?? DEFAULT_DEPTH) >= FAR_BACKDROP_DEPTH || el.type === 'particles') continue;
    set.add(el.from);
    const enterDur = el.enter && el.enter.preset !== 'none' ? el.enter.duration : 0;
    for (const em of el.emphasis ?? []) set.add(el.from + (em.at ?? enterDur));
    const end = el.duration !== undefined ? el.from + el.duration : dur;
    if (el.exit && el.exit.preset !== 'none') set.add(el.exit.at !== undefined ? el.from + el.exit.at : end - el.exit.duration);
    if (el.duration !== undefined) set.add(end);
    for (const frames of Object.values(el.keyframes ?? {})) for (const k of frames ?? []) set.add(k.frame);
  }
  const beats = [...set].filter((f) => f >= 0 && f < dur).sort((a, b) => a - b);
  const points = [0, ...beats, dur];
  let longestGap = 0;
  let gapStart = 0;
  for (let i = 1; i < points.length; i++) {
    const gap = points[i]! - points[i - 1]!;
    if (gap > longestGap) {
      longestGap = gap;
      gapStart = points[i - 1]!;
    }
  }
  return { beats, longestGap, gapStart };
}

/** Elemen punya gerak berkelanjutan (bukan hanya animasi masuk)? */
export function hasContinuousMotion(el: SceneElementData, sceneDuration: number): boolean {
  const life = Math.max(1, el.duration ?? sceneDuration - el.from);
  if (el.type === 'illustration' && (el.partMotion?.length ?? 0) > 0) return true;
  for (const frames of Object.values(el.keyframes ?? {})) {
    if (frames && frames.length >= 2 && frames[frames.length - 1]!.frame - frames[0]!.frame >= life * CONTINUOUS_SHARE) return true;
  }
  return (el.emphasis ?? []).some((em) => CONTINUOUS_EMPHASIS.has(em.preset) && em.duration >= life * CONTINUOUS_SHARE);
}

/** Tipe yang wajib "hidup" bila berada di depan (ilustrasi utama dan garis/gelombang). */
export const LIVING_TYPES: ReadonlySet<SceneElementData['type']> = new Set(['illustration', 'svg', 'route']);

/** Ilustrasi/garis di lapisan depan wajib bergerak terus; rute putus-putus/titik sudah berpola dan biasanya membawa traveler. */
export function needsContinuousMotion(el: SceneElementData): boolean {
  if (!LIVING_TYPES.has(el.type) || (el.depth ?? DEFAULT_DEPTH) >= BACKDROP_DEPTH) return false;
  return !(el.type === 'route' && el.style !== 'solid');
}

/**
 * Skor gerak 1..5 dari JSON adegan (deterministik; model CRITIC hanya melihat 3 frame diam sehingga tidak bisa menilai
 * gerak). −1 per detik penuh membeku di atas batas, −1 per ilustrasi/garis depan yang diam (maks. −2).
 */
export function motionScore(scene: SceneData, fps: number): number {
  if (STATIC_RECIPES.has(scene.recipe)) return 5;
  const dur = scene.durationInFrames;
  const gap = dur >= BEATS_MIN_SCENE_SEC * fps ? motionBeats(scene).longestGap : 0;
  const idle = Math.max(0, Math.floor((gap - MAX_IDLE_SEC * fps) / fps));
  const still = Math.min(2, scene.elements.filter((e) => needsContinuousMotion(e) && !hasContinuousMotion(e, dur)).length);
  return Math.min(5, Math.max(1, 5 - idle - still));
}

export interface QualityOptions {
  /** Tema punya look bawaan? `false` + adegan tanpa `look` = peringatan; undefined = tidak diperiksa. */
  themeHasLook?: boolean;
}

const HERO = new Set<SceneElementData['type']>(['illustration', 'model3d', 'character']);

type Box = { l: number; t: number; r: number; b: number };
const area = (b: Box) => Math.max(0, b.r - b.l) * Math.max(0, b.b - b.t);
function intersection(a: Box, b: Box): number {
  return area({ l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) });
}

const boxOf = (el: SceneElementData): Box | undefined => {
  const { x, y, width, height, scale = 1 } = el.transform;
  if (width === undefined && height === undefined) return undefined;
  const w = (width ?? height!) * scale;
  const h = (height ?? width!) * scale;
  const [ax, ay] = el.transform.anchor ?? [0.5, 0.5];
  return { l: x - ax * w, t: y - ay * h, r: x + (1 - ax) * w, b: y + (1 - ay) * h };
};

/**
 * Titik terukur dari "Thumbnail Test" (docs/10 §9). Semuanya PERINGATAN (bukan galat): kualitas visual dinilai
 * akhir oleh pengguna/Stage CRITIC. Kegagalan yang disengaja (recipe statis) dikecualikan lewat `STATIC_RECIPES`.
 */
export function lintSceneQuality(doc: ProjectDocumentData, options: QualityOptions = {}): Issue[] {
  const issues: Issue[] = [];
  const warn = (rule: string, path: string, message: string) => issues.push(makeIssue(doc, 'warning', rule, path, message));

  doc.scenes.forEach((scene, s) => {
    const base = `/scenes/${s}`;
    const statik = STATIC_RECIPES.has(scene.recipe);
    const top = scene.elements;

    // 1. Minimal 3 lapis kedalaman
    const depths = new Set(top.map((e) => Math.round((e.depth ?? DEFAULT_DEPTH) * 100) / 100));
    if (!statik && top.length > 0 && depths.size < 3) {
      warn('quality-depth', `${base}/elements`, `Hanya ${depths.size} nilai depth berbeda; butuh ≥ 3 lapis (latar jauh, tengah, depan) agar terasa berkedalaman.`);
    }

    // 2. Minimal 2 gerak ambient
    if (!statik && scene.ambient.length < 2) {
      warn('quality-ambient', `${base}/ambient`, `Adegan hanya punya ${scene.ambient.length} preset ambient; butuh ≥ 2 agar tidak terasa mati (mis. partikel + gelombang/awan).`);
    }

    // 3. Kamera tidak pernah benar-benar diam
    const kf = scene.camera?.keyframes ?? [];
    const drifts = kf.length >= 2 && kf.some((k) => k.x !== kf[0]!.x || k.y !== kf[0]!.y || k.zoom !== kf[0]!.zoom || (k.rotation ?? 0) !== (kf[0]!.rotation ?? 0));
    if (!statik && !drifts) warn('quality-camera', `${base}/camera`, 'Kamera diam. Beri drift 1–3% (push-in, pull-out, atau pan) lewat camera.keyframes.');

    // 4. Ada ilustrasi utama (bukan hanya ikon)
    const hasHero = top.some((e) => HERO.has(e.type)) || scene.sceneKit !== undefined;
    if (!statik && !hasHero) warn('quality-hero', `${base}/elements`, 'Tidak ada ilustrasi utama (illustration/model3d/sceneKit). Ikon + teks saja terasa generik.');

    // 5. Entrance tidak memakai easing linear
    top.forEach((e, i) => {
      if (e.enter && e.enter.preset !== 'none' && e.enter.easing === 'linear') {
        warn('quality-easing', `${base}/elements/${i}/enter/easing`, `Entrance "${e.name}" memakai easing linear; pakai easeOutCubic/easeOutExpo/easeOutBack.`);
      }
    });

    // 6. Elemen yang masuk bersamaan perlu stagger
    const byFrom = new Map<number, number[]>();
    top.forEach((e, i) => {
      if (e.enter && e.enter.preset !== 'none' && e.type !== 'particles') byFrom.set(e.from, [...(byFrom.get(e.from) ?? []), i]);
    });
    for (const [frame, idx] of byFrom) {
      if (idx.length >= SIMULTANEOUS_MIN) warn('quality-stagger', `${base}/elements/${idx[0]}/from`, `${idx.length} elemen masuk bersamaan di frame ${frame}; beri jeda (stagger) 3–6 frame antar elemen.`);
    }

    // 7. Look aktif
    if (options.themeHasLook === false && scene.look === undefined) {
      warn('quality-look', `${base}/look`, 'Look (grain/tekstur/vignette) tidak aktif: tema tidak punya look bawaan dan adegan tidak menimpanya.');
    }

    // 8. Judul: treatment + satu kata kunci ditonjolkan
    const texts = top.filter((e): e is Extract<SceneElementData, { type: 'text' }> => e.type === 'text');
    const headline = texts.filter((t) => t.style.size >= HEADLINE_MIN_SIZE).sort((a, b) => b.style.size - a.style.size)[0];
    if (headline) {
      const i = top.indexOf(headline);
      if (!headline.treatment) warn('quality-headline', `${base}/elements/${i}/treatment`, `Judul "${stripMarkup(headline.text).slice(0, 30)}" tidak memakai treatment tema (mis. clean-bold, gold-metal).`);
      if (!/==[^=]+==/.test(headline.text)) warn('quality-headline', `${base}/elements/${i}/text`, 'Judul belum menandai kata kunci dengan ==kata== untuk ditonjolkan.');
    }

    // 10. Ritme: tidak ada jeda > 2 detik tanpa momen baru (docs/10 §8)
    const fps = doc.settings.fps;
    if (!statik && scene.durationInFrames >= BEATS_MIN_SCENE_SEC * fps) {
      const { longestGap, gapStart } = motionBeats(scene);
      if (longestGap > MAX_IDLE_SEC * fps) {
        warn(
          'quality-beats',
          `${base}/elements`,
          `Adegan membeku ${(longestGap / fps).toFixed(1)} dtk (frame ${gapStart}–${gapStart + longestGap}) tanpa momen baru. Sebar masuk/penekanan/keyframe ke 3–4 momen sepanjang adegan (maks. ${MAX_IDLE_SEC} dtk tanpa kejadian).`,
        );
      }
    }

    // 11. Ilustrasi utama & garis di depan terus bergerak, bukan hanya animasi masuk
    top.forEach((e, i) => {
      if (statik || !needsContinuousMotion(e)) return;
      if (!hasContinuousMotion(e, scene.durationInFrames)) {
        warn('quality-hero-motion', `${base}/elements/${i}`, `"${e.name}" diam setelah masuk. Beri gerak berkelanjutan: emphasis float/sway/dash-travel sepanjang adegan, partMotion, atau keyframe.`);
      }
    });

    // 9. Teks tidak menutupi ilustrasi utama (latar jauh dikecualikan)
    for (const t of texts) {
      const tb = estimateTextBox({
        text: t.text, size: t.style.size, lineHeight: t.style.lineHeight, width: t.transform.width, maxWidth: t.maxWidth,
        scale: t.transform.scale, anchor: t.transform.anchor, x: t.transform.x, y: t.transform.y,
      });
      const textBox: Box = { l: tb.left, t: tb.top, r: tb.right, b: tb.bottom };
      for (const hero of top.filter((e) => HERO.has(e.type) && (e.depth ?? DEFAULT_DEPTH) < BACKDROP_DEPTH)) {
        const hb = boxOf(hero);
        if (!hb || area(hb) === 0) continue;
        const ratio = intersection(textBox, hb) / Math.min(area(textBox), area(hb));
        if (ratio > OVERLAP_MAX) {
          warn('quality-overlap', `${base}/elements/${top.indexOf(t)}`, `Teks "${stripMarkup(t.text).slice(0, 24)}" menutupi ${(ratio * 100).toFixed(0)}% ilustrasi "${hero.name}" (maks. ${OVERLAP_MAX * 100}%): titik fokus tertutup.`);
        }
      }
    }
  });
  return issues;
}
