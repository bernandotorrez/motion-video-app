import type { ProjectDocumentData } from './document';
import type { SceneElementData } from './elements';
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

export interface QualityOptions {
  /** Tema punya look bawaan? `false` + adegan tanpa `look` = peringatan; undefined = tidak diperiksa. */
  themeHasLook?: boolean;
}

const DEFAULT_DEPTH = 0.3;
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
