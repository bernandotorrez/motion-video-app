import { getEasing } from '../time/easing';

/**
 * Manipulasi markup SVG prop yang SUDAH disanitasi (keluaran DOMPurify: tag bersih, atribut berkutip ganda).
 * Hanya string → string: tanpa DOM, sehingga sama di SSR, tes, preview, dan render runtime.
 */
const TAG = /<([a-zA-Z][\w:-]*)(\s[^<>]*?)?(\/?)>/g;
const ID = /\sid="([^"]*)"/;

export interface Part {
  id: string;
  /** Titik pivot sebagai pecahan bounding box bagian (`data-pivot="0.5,1"`); default tengah. */
  pivot: readonly [number, number];
}

const parsePivot = (attrs: string): readonly [number, number] => {
  const m = /\sdata-pivot="\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*"/.exec(attrs);
  const x = m ? Number(m[1]) : 0.5;
  const y = m ? Number(m[2]) : 0.5;
  return [Number.isFinite(x) ? x : 0.5, Number.isFinite(y) ? y : 0.5];
};

/** Semua elemen bernama `part-*` (urutan kemunculan, tanpa duplikat). */
export function findParts(markup: string): Part[] {
  const seen = new Set<string>();
  const parts: Part[] = [];
  for (const m of markup.matchAll(TAG)) {
    const attrs = m[2] ?? '';
    const id = ID.exec(attrs)?.[1];
    if (id && /^part-[a-z0-9-]+$/.test(id) && !seen.has(id)) {
      seen.add(id);
      parts.push({ id, pivot: parsePivot(attrs) });
    }
  }
  return parts;
}

/** Menambahkan deklarasi ke atribut `style` tag (menggabung bila sudah ada). */
function withStyle(attrs: string, css: string): string {
  const existing = /\sstyle="([^"]*)"/.exec(attrs);
  if (!existing) return `${attrs} style="${css}"`;
  const merged = `${existing[1]!.replace(/;?\s*$/, '')};${css}`;
  return attrs.replace(existing[0], ` style="${merged}"`);
}

export interface TagPatch {
  /** Deklarasi CSS yang ditambahkan ke tag. */
  css?: string;
  /** Atribut tambahan (nama → nilai). */
  attrs?: Record<string, string>;
}

/** Menerapkan patch ke tiap tag; `patch` mengembalikan `undefined` untuk tag yang dibiarkan. */
export function patchTags(markup: string, patch: (tag: string, attrs: string) => TagPatch | undefined): string {
  return markup.replace(TAG, (full, tag: string, rawAttrs: string | undefined, selfClose: string) => {
    const attrs = rawAttrs ?? '';
    const p = patch(tag.toLowerCase(), attrs);
    if (!p) return full;
    let next = attrs;
    for (const [k, v] of Object.entries(p.attrs ?? {})) if (!new RegExp(`\\s${k}="`).test(next)) next += ` ${k}="${v}"`;
    if (p.css) next = withStyle(next, p.css);
    return `<${tag}${next}${selfClose}>`;
  });
}

export interface PartPoseCss {
  transform: string;
  opacity: number;
}

/** Memasang transformasi per bagian: pivot via `transform-origin` pada `fill-box` (relatif bounding box bagian itu sendiri). */
export function applyPartPoses(markup: string, poses: ReadonlyMap<string, PartPoseCss>, parts: readonly Part[]): string {
  if (poses.size === 0) return markup;
  const pivots = new Map(parts.map((p) => [p.id, p.pivot]));
  return patchTags(markup, (_tag, attrs) => {
    const id = ID.exec(attrs)?.[1];
    const pose = id ? poses.get(id) : undefined;
    if (!id || !pose) return undefined;
    const [px, py] = pivots.get(id) ?? [0.5, 0.5];
    const css = [`transform-box:fill-box`, `transform-origin:${Math.round(px * 1e4) / 100}% ${Math.round(py * 1e4) / 100}%`];
    if (pose.transform) css.push(`transform:${pose.transform}`);
    if (pose.opacity < 1) css.push(`opacity:${pose.opacity}`);
    return { css: css.join(';') };
  });
}

const DRAWABLE = new Set(['path', 'line', 'polyline', 'polygon', 'circle', 'ellipse', 'rect']);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Efek "tergambar" (draw-on): garis semua bentuk digambar sepanjang `progress` (pathLength=1 + dash), lalu isiannya
 * muncul di akhir (60%→100%) supaya bentuk berisi tidak tampak kosong. Pada progress ≥ 1 markup tidak berubah.
 */
export function applyDrawOn(markup: string, progress: number): string {
  if (progress >= 1) return markup;
  const p = Math.max(0, progress);
  const fillOpacity = Math.round(smooth(0.6, 1, p) * 1e4) / 1e4;
  return patchTags(markup, (tag) =>
    DRAWABLE.has(tag)
      ? { attrs: { pathLength: '1' }, css: `stroke-dasharray:1;stroke-dashoffset:${Math.round((1 - p) * 1e4) / 1e4};fill-opacity:${fillOpacity}` }
      : undefined,
  );
}

const OPEN_STROKES = new Set(['path', 'line', 'polyline']);
const q = (v: number) => Math.round(v * 1e4) / 1e4;

/**
 * Pola garis berjalan (preset dash-travel) pada garis terbuka (path/line/polyline), dalam satuan pathLength=1.
 * Isian tidak terpengaruh dash, jadi bentuk berisi tetap utuh; hanya stroke yang "mengalir".
 */
export function applyDashTravel(markup: string, dt: { dash: number; gap: number; offset: number }): string {
  return patchTags(markup, (tag) =>
    OPEN_STROKES.has(tag)
      ? { attrs: { pathLength: '1' }, css: `stroke-dasharray:${q(dt.dash)} ${q(dt.gap)};stroke-dashoffset:${q(dt.offset)}` }
      : undefined,
  );
}

/** `viewBox` root: [x, y, w, h] atau undefined. */
export function rootViewBox(markup: string): [number, number, number, number] | undefined {
  const root = /<svg\b[^>]*>/i.exec(markup)?.[0];
  const m = root ? /\sviewBox="\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(root) : undefined;
  if (!m) return undefined;
  const v = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])] as [number, number, number, number];
  return v.every(Number.isFinite) && v[2] > 0 && v[3] > 0 ? v : undefined;
}

/** Root `<svg>` dibuat mengisi pembungkusnya (ukuran ditentukan elemen, bukan atribut width/height bawaan SVG). */
export function fitRootSvg(markup: string): string {
  return markup.replace(/<svg\b([^>]*)>/i, (_m, attrs: string) => {
    const cleaned = attrs.replace(/\s(width|height)="[^"]*"/gi, '');
    return `<svg${cleaned} width="100%" height="100%">`;
  });
}

/** Isi variabel palet `--p-<nama>` dari tema + penimpaan elemen (penimpaan menang). */
export function paletteStyle(theme: Readonly<Record<string, string>>, overrides: Readonly<Record<string, string>>): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [name, color] of Object.entries({ ...theme, ...overrides })) vars[`--p-${name}`] = color;
  return vars;
}

/** Kemajuan efek tergambar: dari preset `draw-on` (state) atau, bila `drawOn: true`, dari jendela `enter.duration` (default 36 frame). */
export function drawOnProgress(el: { drawOn?: boolean | undefined; from: number; enter?: { duration: number } | undefined }, drawProgress: number | undefined, frame: number): number | undefined {
  if (drawProgress !== undefined) return drawProgress;
  if (!el.drawOn) return undefined;
  const duration = Math.max(1, el.enter?.duration ?? 36);
  const t = Math.min(1, Math.max(0, (frame - el.from) / duration));
  return getEasing('easeOutCubic')(t);
}

