import {
  applyIdPatch,
  choreographScene,
  estimateTextBox,
  lintDocument,
  safeRect,
  type PatchOp,
  type ProjectDocumentData,
  type SceneData,
  type SceneElementData,
  type ValidationContext,
} from '@gerak/scene-spec';

/**
 * Perbaikan deterministik pasca-validasi (docs/04 §4), dijalankan sebelum adegan ditampilkan. Tanpa LLM dan tanpa
 * acak: dokumen sama → hasil sama. Setiap perbaikan dicatat agar UI bisa menampilkan "N hal dirapikan".
 */
export type AutoFixRule =
  | 'text-safe-area'
  | 'text-contrast'
  | 'late-entrance'
  | 'simultaneous-entrance'
  | 'preset-duration'
  | 'flash-rate'
  | 'element-timing'
  | 'keyframe-range'
  | 'spread-beats'
  | 'accent-beat'
  | 'continuous-motion';

export interface AppliedFix {
  rule: AutoFixRule;
  sceneId: string;
  /** Id elemen yang diubah (kosong untuk perbaikan tingkat adegan). */
  elementId?: string;
  detail: string;
}

export interface AutoFixOptions extends ValidationContext {
  /** Jeda stagger tema (frame) untuk elemen yang semua masuk di frame 0. Default 4. */
  stagger?: number;
  /** Jalankan koreografi (sebar momen + gerak berkelanjutan). Default true; false hanya untuk menguji aturan lain terpisah. */
  choreograph?: boolean;
}

export interface AutoFixResult {
  doc: ProjectDocumentData;
  fixes: AppliedFix[];
}

/** Elemen masuk setelah `durasi − 36` frame (1,2 dtk @30fps) tidak sempat terbaca. */
export const MIN_READABLE_FRAMES = 36;
/** Batas kedip aman (Hz, WCAG 2.3.1). */
export const MAX_FLASH_HZ = 3;
const FLASHY = new Set(['shake', 'glitch']);
const round1 = (n: number) => Math.round(n * 10) / 10;

type TextEl = Extract<SceneElementData, { type: 'text' }>;

function fixTextSafeArea(el: TextEl, scene: SceneData, doc: ProjectDocumentData, log: (d: string) => void): void {
  const area = safeRect(doc.settings);
  const box = () =>
    estimateTextBox({
      text: el.text, size: el.style.size, lineHeight: el.style.lineHeight, width: el.transform.width, maxWidth: el.maxWidth,
      scale: el.transform.scale, anchor: el.transform.anchor, x: el.transform.x, y: el.transform.y,
    });
  const outside = (b: ReturnType<typeof box>) => b.left < area.left || b.right > area.right || b.top < area.top || b.bottom > area.bottom;
  if (!outside(box())) return;
  void scene;

  const before = `${el.transform.x},${el.transform.y} w=${el.transform.width ?? el.maxWidth ?? '-'} size=${el.style.size}`;
  const maxW = area.right - area.left;
  // 1) lebar tidak boleh melebihi area aman
  const limit = el.transform.width ?? el.maxWidth;
  if (limit === undefined || limit > maxW) {
    if (el.transform.width !== undefined) el.transform.width = round1(maxW);
    else el.maxWidth = round1(maxW);
  }
  // 2) geser masuk; 3) bila masih tidak muat (terlalu tinggi/lebar), kecilkan 8% per langkah
  for (let step = 0; step < 12; step += 1) {
    const b = box();
    const [ax, ay] = el.transform.anchor ?? [0.5, 0.5];
    const w = b.right - b.left;
    const h = b.bottom - b.top;
    if (w <= maxW && h <= area.bottom - area.top) {
      el.transform.x = round1(Math.min(Math.max(el.transform.x, area.left + ax * w), area.right - (1 - ax) * w));
      el.transform.y = round1(Math.min(Math.max(el.transform.y, area.top + ay * h), area.bottom - (1 - ay) * h));
      if (!outside(box())) break;
    }
    el.style.size = Math.max(12, round1(el.style.size * 0.92));
  }
  log(`teks dimasukkan ke area aman (${before} → ${el.transform.x},${el.transform.y} w=${el.transform.width ?? el.maxWidth ?? '-'} size=${el.style.size})`);
}

function fixScene(scene: SceneData, doc: ProjectDocumentData, stagger: number, fixes: AppliedFix[]): void {
  const dur = scene.durationInFrames;
  const note = (rule: AutoFixRule, el: SceneElementData | undefined, detail: string) =>
    fixes.push({ rule, sceneId: scene.id, ...(el ? { elementId: el.id } : {}), detail });

  for (const el of scene.elements) {
    // Durasi preset tidak boleh melebihi durasi elemen (dipotong)
    if (el.duration !== undefined) {
      for (const [slot, p] of [['enter', el.enter], ['exit', el.exit], ...(el.emphasis ?? []).map((e, i) => [`emphasis[${i}]`, e] as const)] as const) {
        if (p && p.duration > el.duration) {
          note('preset-duration', el, `${slot} ${p.duration} → ${el.duration} frame (durasi elemen)`);
          p.duration = el.duration;
        }
      }
    }

    // Kedip berbahaya: turunkan frekuensi shake/glitch
    for (const [slot, p] of [['enter', el.enter], ['exit', el.exit], ...(el.emphasis ?? []).map((e, i) => [`emphasis[${i}]`, e] as const)] as const) {
      const hz = p?.params?.frequency;
      if (p && FLASHY.has(p.preset) && hz !== undefined && hz > MAX_FLASH_HZ && p.params) {
        note('flash-rate', el, `${slot} ${p.preset} ${hz} Hz → ${MAX_FLASH_HZ} Hz`);
        p.params.frequency = MAX_FLASH_HZ;
      }
    }

    // Masuk terlalu mepet akhir adegan → majukan `from`
    if (el.from < dur && el.from > dur - MIN_READABLE_FRAMES) {
      const next = Math.max(0, dur - MIN_READABLE_FRAMES);
      note('late-entrance', el, `from ${el.from} → ${next} (sisakan ≥ ${MIN_READABLE_FRAMES} frame agar terbaca)`);
      el.from = next;
    }

    if (el.type === 'text') fixTextSafeArea(el, scene, doc, (d) => note('text-safe-area', el, d));
  }

  // Semua elemen masuk di frame 0 → terapkan stagger (urutan z = urutan masuk). Partikel dan lapisan latar jauh dikecualikan.
  const entering = scene.elements.filter((e) => e.enter && e.enter.preset !== 'none' && e.type !== 'particles' && (e.depth ?? 0.3) < 0.9);
  if (entering.length >= 3 && entering.every((e) => e.from === 0)) {
    entering.forEach((e, i) => {
      e.from = Math.min(i * stagger, Math.max(0, dur - MIN_READABLE_FRAMES));
    });
    note('simultaneous-entrance', undefined, `${entering.length} elemen masuk bersamaan di frame 0 → stagger ${stagger} frame`);
  }
}

/**
 * Menjalankan semua perbaikan deterministik pada salinan dokumen. Urutan: perbaikan struktural per adegan, lalu
 * perbaikan yang diusulkan linter (`element-timing`, `keyframe-range`, `text-contrast`) lewat patch, karena kontras
 * bergantung pada latar yang sudah final. Dokumen masukan tidak berubah.
 */
export function autoFixDocument(input: ProjectDocumentData, options: AutoFixOptions = {}): AutoFixResult {
  const doc = structuredClone(input);
  const fixes: AppliedFix[] = [];
  const stagger = options.stagger ?? 4;
  for (const scene of doc.scenes) fixScene(scene, doc, stagger, fixes);
  // Koreografi setelah perbaikan struktural (stagger/late-entrance) agar momen dihitung dari `from` final.
  const CHOREO_RULE = { spread: 'spread-beats', accent: 'accent-beat', continuous: 'continuous-motion' } as const;
  if (options.choreograph !== false) doc.scenes = doc.scenes.map((scene) => {
    const { scene: next, changes } = choreographScene(scene, doc.settings.fps);
    for (const c of changes) fixes.push({ rule: CHOREO_RULE[c.kind], sceneId: scene.id, elementId: c.elementId, detail: c.detail });
    return next;
  });

  // Perbaikan yang diusulkan linter. Satu operasi per path agar patch tidak bertabrakan.
  const ctx: ValidationContext = { ...(options.icons ? { icons: options.icons } : {}), ...(options.libraryIds ? { libraryIds: options.libraryIds } : {}), ...(options.resolveColor ? { resolveColor: options.resolveColor } : {}) };
  const wanted = new Set<AutoFixRule>(['element-timing', 'keyframe-range', 'text-contrast']);
  const issues = lintDocument(doc, ctx).filter((i) => i.fix && wanted.has(i.rule as AutoFixRule));
  const seen = new Set<string>();
  const ops: PatchOp[] = [];
  const meta: { rule: AutoFixRule; idPath: string; detail: string }[] = [];
  for (const i of issues) {
    if (seen.has(i.path)) continue;
    seen.add(i.path);
    ops.push({ op: i.fix!.op, path: i.idPath, ...(i.fix!.value !== undefined ? { value: i.fix!.value } : {}) } as PatchOp);
    meta.push({ rule: i.rule as AutoFixRule, idPath: i.idPath, detail: i.message });
  }
  if (ops.length > 0) {
    const patched = applyIdPatch(doc, ops);
    if (patched.ok) {
      Object.assign(doc, patched.doc);
      for (const m of meta) {
        const sceneId = /\/scenes\/@([^/]+)/.exec(m.idPath)?.[1] ?? '';
        const elementId = /\/elements\/@([^/]+)/.exec(m.idPath)?.[1];
        fixes.push({ rule: m.rule, sceneId, ...(elementId ? { elementId } : {}), detail: m.detail });
      }
    }
  }
  return { doc, fixes };
}
