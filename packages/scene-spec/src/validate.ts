import { lintCodeElements } from './codeLint';
import { contrastRatio, bestTextColor, hexToRgb } from './contrast';
import { canvasUnits, estimateTextBox, exceeds, safeRect, stripMarkup } from './geometry';
import { makeIssue, issuesFromZod, type Issue } from './issues';
import { ProjectDocument, type ProjectDocumentData } from './document';
import { SVG_MAX_BYTES, type SceneElementData } from './elements';
import { MAX_DURATION_SEC } from './primitives';
import { lintSceneQuality } from './quality';
import { treatmentForeground } from './treatment';

/** Informasi dari luar dokumen (tema aktif, pustaka, indeks ikon). Yang tidak diberikan dilewati. */
export interface ValidationContext {
  /** Kunci `${set}/${name}`, mis. `phosphor/rocket`. */
  icons?: ReadonlySet<string>;
  libraryIds?: Partial<Record<'lottie' | 'character' | 'illustration' | 'ornament' | 'sceneKit', ReadonlySet<string>>>;
  /** Mengubah token tema (`$ink`) menjadi hex untuk pemeriksaan kontras. */
  resolveColor?: (token: string) => string | undefined;
  /** Tema punya look bawaan? `false` memicu peringatan kualitas "look tidak aktif" pada adegan tanpa `look`. */
  themeHasLook?: boolean;
}

export type ValidationResult =
  | { ok: true; doc: ProjectDocumentData; warnings: Issue[] }
  | { ok: false; errors: Issue[]; warnings: Issue[] };

// ---------- penelusuran elemen ----------
interface Visit {
  el: SceneElementData;
  pointer: string;
  sceneIndex: number;
  nested: boolean;
}

function* walkElements(doc: ProjectDocumentData): Generator<Visit> {
  function* visit(list: readonly SceneElementData[], base: string, sceneIndex: number, nested: boolean): Generator<Visit> {
    for (let i = 0; i < list.length; i++) {
      const el = list[i]!;
      const pointer = `${base}/${i}`;
      yield { el, pointer, sceneIndex, nested };
      if (el.type === 'group') yield* visit(el.children, `${pointer}/children`, sceneIndex, true);
    }
  }
  for (let s = 0; s < doc.scenes.length; s++) {
    yield* visit(doc.scenes[s]!.elements, `/scenes/${s}/elements`, s, false);
  }
}

// ---------- pemeriksaan kecil ----------
const BEZIER = /^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/;
const SVG_UNSAFE = /<\s*script|\son[a-z]+\s*=|<\s*foreignObject|(?:xlink:)?href\s*=\s*["']?\s*(?:https?:|\/\/|javascript:|data:text)/i;
const FLASHY = new Set(['shake', 'glitch']);

/** Dipakai juga oleh engine sebagai lapisan pertahanan terakhir sebelum merender markup SVG. */
export const isUnsafeSvgMarkup = (markup: string): boolean => SVG_UNSAFE.test(markup);

interface EasingSite {
  value: string;
  pointer: string;
}

function easingSites(el: SceneElementData, pointer: string): EasingSite[] {
  const out: EasingSite[] = [];
  const add = (v: string | undefined, p: string) => v !== undefined && out.push({ value: v, pointer: p });
  add(el.enter?.easing, `${pointer}/enter/easing`);
  add(el.exit?.easing, `${pointer}/exit/easing`);
  el.emphasis?.forEach((e, i) => add(e.easing, `${pointer}/emphasis/${i}/easing`));
  for (const [prop, frames] of Object.entries(el.keyframes ?? {})) {
    frames?.forEach((k, i) => add(k.easing, `${pointer}/keyframes/${prop}/${i}/easing`));
  }
  return out;
}

const hexFrom = (color: string, ctx: ValidationContext): string | undefined =>
  color.startsWith('$') ? ctx.resolveColor?.(color) : hexToRgb(color) ? color.slice(0, 7) : undefined;

/** Warna latar yang bisa ditentukan: solid, atau setiap stop gradien. Selain itu tidak diketahui. */
function backgroundColors(scene: ProjectDocumentData['scenes'][number], ctx: ValidationContext): string[] | undefined {
  const bg = scene.background;
  const colors = bg.kind === 'solid' ? [bg.color] : bg.kind === 'gradient' ? bg.stops.map((s) => s.color) : undefined;
  if (!colors) return undefined;
  const resolved = colors.map((c) => hexFrom(c, ctx));
  return resolved.every((c): c is string => c !== undefined) ? resolved : undefined;
}

// ---------- aturan semantik (error) ----------
export function validateSemantics(doc: ProjectDocumentData, ctx: ValidationContext = {}): Issue[] {
  const issues: Issue[] = [];
  const err = (rule: string, path: string, message: string, extra: { allowed?: string[] } = {}) =>
    issues.push(makeIssue(doc, 'error', rule, path, message, extra));

  // ID unik: storyboard, adegan, dan elemen per adegan.
  const dupes = (ids: string[], base: string, label: string) => {
    const seen = new Set<string>();
    ids.forEach((id, i) => {
      if (seen.has(id)) err('id-unique', `${base}/${i}/id`, `ID ${label} ganda: ${id}. Setiap ID harus unik.`);
      seen.add(id);
    });
  };
  dupes(doc.storyboard.map((s) => s.id), '/storyboard', 'storyboard');
  dupes(doc.scenes.map((s) => s.id), '/scenes', 'adegan');
  const storyboardIds = new Set(doc.storyboard.map((s) => s.id));
  const sceneIds = new Set(doc.scenes.map((s) => s.id));
  const assetIds = new Set(doc.assets.map((a) => a.id));
  const idsByScene = new Map<number, Set<string>>();

  doc.scenes.forEach((scene, s) => {
    if (!storyboardIds.has(scene.storyboardId)) {
      err('ref-storyboard', `/scenes/${s}/storyboardId`, `storyboardId "${scene.storyboardId}" tidak ada di storyboard.`, { allowed: [...storyboardIds] });
    }
    const elementIds = new Set<string>();
    for (const v of walkElements(doc)) {
      if (v.sceneIndex !== s) continue;
      if (elementIds.has(v.el.id)) err('id-unique', `${v.pointer}/id`, `ID elemen ganda dalam adegan: ${v.el.id}.`);
      elementIds.add(v.el.id);
    }
    idsByScene.set(s, elementIds);
    // Referensi ke elemen lain di adegan yang sama.
    scene.ambient.forEach((a, i) => {
      if (a.target && !elementIds.has(a.target)) err('ref-element', `/scenes/${s}/ambient/${i}/target`, `Target "${a.target}" bukan id elemen di adegan ini.`, { allowed: [...elementIds] });
    });
    const prev = doc.scenes[s - 1];
    const matchable = new Set(elementIds);
    if (prev) for (const id of idsByScene.get(s - 1) ?? []) matchable.add(id);
    const match = scene.transitionIn?.matchElement;
    if (match && !matchable.has(match)) err('ref-element', `/scenes/${s}/transitionIn/matchElement`, `matchElement "${match}" tidak ada di adegan ini atau sebelumnya.`);
    if (scene.background.kind === 'image' && !assetIds.has(scene.background.assetId)) {
      err('ref-asset', `/scenes/${s}/background/assetId`, `Aset "${scene.background.assetId}" tidak ada di daftar aset proyek.`, { allowed: [...assetIds] });
    }
    const kit = scene.sceneKit?.kitId;
    const kits = ctx.libraryIds?.sceneKit;
    if (kit && kits && !kits.has(kit)) err('library-unknown', `/scenes/${s}/sceneKit/kitId`, `Scene kit "${kit}" tidak ada di tema aktif.`, { allowed: [...kits].slice(0, 30) });
    scene.camera?.keyframes.forEach((k, i) => {
      if (k.frame > scene.durationInFrames) err('keyframe-range', `/scenes/${s}/camera/keyframes/${i}/frame`, `Frame ${k.frame} melewati durasi adegan (${scene.durationInFrames}).`);
    });
  });

  doc.audio.voiceover.forEach((v, i) => {
    if (!sceneIds.has(v.sceneId)) err('ref-scene', `/audio/voiceover/${i}/sceneId`, `sceneId "${v.sceneId}" tidak ada di adegan.`, { allowed: [...sceneIds] });
  });

  // Total durasi.
  const totalFrames = doc.scenes.reduce((n, s) => n + s.durationInFrames, 0);
  if (totalFrames / doc.settings.fps > MAX_DURATION_SEC) {
    err('duration-total', '/scenes', `Total durasi ${(totalFrames / doc.settings.fps).toFixed(1)} dtk melebihi batas ${MAX_DURATION_SEC} dtk.`);
  }

  for (const { el, pointer, sceneIndex } of walkElements(doc)) {
    const scene = doc.scenes[sceneIndex]!;
    // easing cubic-bezier: x1 dan x2 wajib 0..1
    for (const site of easingSites(el, pointer)) {
      const m = BEZIER.exec(site.value);
      if (m && (Number(m[1]) < 0 || Number(m[1]) > 1 || Number(m[3]) < 0 || Number(m[3]) > 1)) {
        err('bezier-range', site.pointer, `cubic-bezier: x1 dan x2 harus 0..1 (diterima: ${site.value}).`);
      }
    }
    // keyframe harus naik menurut frame
    for (const [prop, frames] of Object.entries(el.keyframes ?? {})) {
      frames?.forEach((k, i) => {
        const before = frames[i - 1];
        if (before && k.frame <= before.frame) err('keyframe-order', `${pointer}/keyframes/${prop}/${i}/frame`, `Keyframe ${prop} harus berurutan naik menurut frame, tanpa duplikat.`);
      });
    }
    if (el.type === 'model3d' && !scene.stage3d) {
      err('model3d-needs-stage', pointer, 'Elemen model3d hanya valid bila adegan memiliki stage3d.');
    }
    const sceneIds_ = idsByScene.get(sceneIndex) ?? new Set<string>();
    if (el.type === 'face' && !sceneIds_.has(el.attachTo)) {
      err('ref-element', `${pointer}/attachTo`, `attachTo "${el.attachTo}" bukan id elemen di adegan ini.`, { allowed: [...sceneIds_] });
    }
    if (el.type === 'route' && el.traveler && !sceneIds_.has(el.traveler)) {
      err('ref-element', `${pointer}/traveler`, `traveler "${el.traveler}" bukan id elemen di adegan ini.`);
    }
    if (el.type === 'image' && !assetIds.has(el.assetId)) {
      err('ref-asset', `${pointer}/assetId`, `Aset "${el.assetId}" tidak ada di daftar aset proyek.`, { allowed: [...assetIds] });
    }
    if (el.type === 'illustration' && 'assetId' in el.source && !assetIds.has(el.source.assetId)) {
      err('ref-asset', `${pointer}/source/assetId`, `Aset "${el.source.assetId}" tidak ada di daftar aset proyek.`, { allowed: [...assetIds] });
    }
    if ((el.type === 'svg' || el.type === 'lottie' || el.type === 'model3d') && el.assetId && !el.assetId.includes('/') && !assetIds.has(el.assetId)) {
      err('ref-asset', `${pointer}/assetId`, `Aset "${el.assetId}" tidak ada di daftar aset proyek.`, { allowed: [...assetIds] });
    }
    if (el.type === 'svg' && el.markup) {
      if (new TextEncoder().encode(el.markup).length > SVG_MAX_BYTES) err('svg-size', `${pointer}/markup`, `SVG melebihi ${SVG_MAX_BYTES} byte.`);
      if (SVG_UNSAFE.test(el.markup)) err('svg-unsafe', `${pointer}/markup`, 'SVG tidak boleh berisi <script>, atribut on*, <foreignObject>, atau tautan eksternal.');
    }
    // Pustaka & ikon (hanya bila konteks menyediakan indeksnya)
    if (el.type === 'icon' && ctx.icons && !ctx.icons.has(`${el.set}/${el.iconName}`)) {
      err('icon-unknown', `${pointer}/iconName`, `Ikon "${el.set}/${el.iconName}" tidak ada di indeks ikon.`);
    }
    const lib = ctx.libraryIds;
    const checkLib = (kind: keyof NonNullable<typeof lib>, id: string | undefined, at: string) => {
      const set = lib?.[kind];
      // Prop `user/...` dari Pustaka Saya diselesaikan oleh `resolveUserLibraryRefs` setelah generasi.
      if (id && set && !id.startsWith('user/') && !set.has(id)) err('library-unknown', at, `Id pustaka ${kind} "${id}" tidak ada di tema aktif.`, { allowed: [...set].slice(0, 30) });
    };
    if (el.type === 'lottie') checkLib('lottie', el.libraryId, `${pointer}/libraryId`);
    if (el.type === 'character') checkLib('character', el.libraryId, `${pointer}/libraryId`);
    if (el.type === 'ornament') checkLib('ornament', el.libraryId, `${pointer}/libraryId`);
    if (el.type === 'illustration' && 'libraryId' in el.source) checkLib('illustration', el.source.libraryId, `${pointer}/source/libraryId`);
  }
  return issues;
}

// ---------- lint (peringatan) ----------
const MAX_ELEMENTS = 40;

export function lintDocument(doc: ProjectDocumentData, ctx: ValidationContext = {}): Issue[] {
  const issues: Issue[] = [];
  const warn = (rule: string, path: string, message: string, extra: { fix?: Issue['fix'] } = {}) =>
    issues.push(makeIssue(doc, 'warning', rule, path, message, extra));
  const area = safeRect(doc.settings);
  const fps = doc.settings.fps;

  doc.scenes.forEach((scene, s) => {
    let count = 0;
    for (const v of walkElements(doc)) if (v.sceneIndex === s) count++;
    if (count > MAX_ELEMENTS) warn('element-count', `/scenes/${s}/elements`, `Adegan memiliki ${count} elemen (> ${MAX_ELEMENTS}); bisa memperlambat preview.`);
  });

  for (const { el, pointer, sceneIndex, nested } of walkElements(doc)) {
    const scene = doc.scenes[sceneIndex]!;
    const dur = scene.durationInFrames;

    // 1. Waktu elemen (auto-clamp disarankan sebagai fix)
    if (el.from >= dur) {
      warn('element-timing', `${pointer}/from`, `Elemen mulai di frame ${el.from}, setelah adegan berakhir (${dur}); tidak akan pernah tampil.`);
    } else if (el.duration !== undefined && el.from + el.duration > dur) {
      warn('element-timing', `${pointer}/duration`, `from + duration (${el.from + el.duration}) melewati durasi adegan (${dur}); akan dipotong.`, {
        fix: { op: 'replace', path: `${pointer}/duration`, value: dur - el.from },
      });
    }
    for (const [prop, frames] of Object.entries(el.keyframes ?? {})) {
      frames?.forEach((k, i) => {
        if (k.frame > dur) warn('keyframe-range', `${pointer}/keyframes/${prop}/${i}/frame`, `Frame ${k.frame} melewati durasi adegan (${dur}).`, { fix: { op: 'replace', path: `${pointer}/keyframes/${prop}/${i}/frame`, value: dur } });
      });
    }

    // 9. Kedipan berbahaya (WCAG 2.3.1)
    for (const [slot, preset] of [['enter', el.enter], ['exit', el.exit], ...(el.emphasis ?? []).map((e, i) => [`emphasis/${i}`, e] as const)] as const) {
      if (!preset || !FLASHY.has(preset.preset)) continue;
      const hz = preset.params?.frequency ?? 0;
      if (hz > 3) warn('flash-rate', `${pointer}/${slot}`, `${preset.preset} berfrekuensi ${hz} Hz (> 3 kedipan/detik): berisiko memicu kejang fotosensitif.`);
    }
    const opacity = el.keyframes?.opacity;
    if (opacity && opacity.length >= 3) {
      const nums = opacity.filter((k): k is typeof k & { value: number } => typeof k.value === 'number');
      const flips: number[] = [];
      for (let i = 2; i < nums.length; i++) {
        const a = nums[i - 2]!.value, b = nums[i - 1]!.value, c = nums[i]!.value;
        if ((b - a) * (c - b) < 0 && Math.abs(b - a) >= 0.4 && Math.abs(c - b) >= 0.4) flips.push(nums[i - 1]!.frame);
      }
      if (flips.some((f, i) => flips.filter((g, j) => j >= i && g - f < fps).length > 3)) {
        warn('flash-rate', `${pointer}/keyframes/opacity`, 'Opacity berganti terang-gelap lebih dari 3 kali dalam 1 detik.');
      }
    }

    // 4 & 5. Teks: area aman dan kontras (hanya elemen tingkat atas, karena grup punya sistem koordinat sendiri)
    if (el.type !== 'text' || nested) continue;
    const box = estimateTextBox({
      text: el.text, size: el.style.size, lineHeight: el.style.lineHeight, width: el.transform.width,
      maxWidth: el.maxWidth, scale: el.transform.scale, anchor: el.transform.anchor, x: el.transform.x, y: el.transform.y,
    });
    if (exceeds(box, area)) {
      const { w, h } = canvasUnits(doc.settings);
      warn('text-safe-area', pointer, `Teks "${stripMarkup(el.text).slice(0, 30)}…" diperkirakan keluar dari area aman (kanvas ${w.toFixed(0)}×${h.toFixed(0)} unit, margin 5%${doc.settings.height > doc.settings.width ? ', bawah 15%' : ''}). Perkecil ukuran/maxWidth atau geser.`);
    }
    // Treatment mengubah warna yang tampak (gradien emas) atau menyediakan latar/outline sendiri (label, stiker).
    const eff = treatmentForeground(el.treatment, el.style.color);
    const fg = eff.skip ? undefined : hexFrom(eff.color, ctx);
    const bgs = backgroundColors(scene, ctx);
    const hasOutline = el.style.stroke !== undefined && el.style.stroke.width >= 4;
    if (fg && bgs && !hasOutline) {
      const need = el.style.size * (el.transform.scale ?? 1) >= 60 ? 3 : 4.5;
      const worst = Math.min(...bgs.map((bg) => contrastRatio(fg, bg)));
      if (worst < need) {
        const darkest = bgs.reduce((a, b) => (contrastRatio(fg, a) <= contrastRatio(fg, b) ? a : b));
        // Untuk gold-metal mengganti style.color tidak menolong (gradien yang tampil): sarankan treatment lain.
        warn('text-contrast', `${pointer}/style/color`, `Kontras teks ${worst.toFixed(2)}:1 terhadap latar (butuh ≥ ${need}:1). Saran: ${eff.skip || eff.replaced ? 'ganti treatment (mis. clean-bold) atau ubah latar' : `${bestTextColor(darkest)} atau tambah stroke/shadow`}.`, {
          ...(!eff.skip && eff.replaced ? {} : { fix: { op: 'replace' as const, path: `${pointer}/style/color`, value: bestTextColor(darkest) } }),
        });
      }
    }
  }
  return issues;
}

// ---------- pintu masuk ----------
/** Skema Zod → aturan semantik (error) → lint (peringatan). Selalu mengembalikan `Issue` yang ramah LLM. */
export function validateDocument(input: unknown, ctx: ValidationContext = {}): ValidationResult {
  const parsed = ProjectDocument.safeParse(input);
  if (!parsed.success) return { ok: false, errors: issuesFromZod(parsed.error, input), warnings: [] };
  const doc = parsed.data;
  const errors = [...validateSemantics(doc, ctx), ...lintCodeElements(doc)];
  const warnings = [...lintDocument(doc, ctx), ...lintSceneQuality(doc, ctx.themeHasLook === undefined ? {} : { themeHasLook: ctx.themeHasLook })];
  return errors.length > 0 ? { ok: false, errors, warnings } : { ok: true, doc, warnings };
}
