import { useId, type CSSProperties } from 'react';
import { isUnsafeSvgMarkup, type SceneElementData } from '@gerak/scene-spec';
import { particleNodes } from '../ambient/ParticleNodes';
import { type ParticleKind } from '../ambient/particles';
import type { ElementVisualState } from '../animate/state';
import { revealProgress } from '../animate/text';
import { useStage, type StageContext } from '../stage/context';
import { r4 } from '../stage/css';
import { useTrackedImage } from '../readiness/react';
import { hashInts, hashString } from '../time/noise';
import { parseMarkup, splitUnits, type TextUnit } from './markup';
import { applyDashTravel, applyDrawOn, drawOnProgress } from '../illustration/markup';
import { treatmentCss } from '../text/treatments';
import { shapeGeometry } from './shapes';

type El<T extends SceneElementData['type']> = Extract<SceneElementData, { type: T }>;
export interface ViewProps<T extends SceneElementData['type']> {
  el: El<T>;
  s: ElementVisualState;
  /** Gaya posisi/transform dari `boxStyle`. */
  style: CSSProperties;
}

const salt = (el: SceneElementData, ctx: StageContext) => hashInts(ctx.seed, hashString(el.id));

// ---------- Teks ----------
function unitStyle(mode: 'chars' | 'words' | 'cascade', p: number): CSSProperties {
  if (mode === 'chars') return { opacity: p > 0 ? 1 : 0 }; // mesin ketik: muncul seketika
  // Kurva easeOutCubic per kata/karakter + micro scale-pop agar terasa kinetik, bukan linear datar.
  const e = 1 - (1 - p) ** 3;
  const rise = (1 - e) * (mode === 'cascade' ? 0.55 : 0.35);
  const scale = 0.9 + 0.1 * e;
  return {
    display: 'inline-block',
    opacity: r4(e),
    transform: `translateY(${r4(rise)}em) scale(${r4(scale)})`,
    whiteSpace: 'pre',
  };
}

/**
 * Menginterpolasi angka di dalam teks dari 0 menuju nilai target sesuai `progress` (preset `count-up`).
 * Mempertahankan pemisah ribuan (`.` atau `,`) serta jumlah desimal aslinya secara deterministik.
 */
export function applyCountUpText(text: string, progress: number): string {
  const p = Math.min(1, Math.max(0, progress));
  if (p >= 1) return text;
  return text.replace(/\d+(?:[.,]\d+)*/g, (token) => {
    // Pola ribuan: 10.210 atau 1,500,000 (tiap kelompok setelah pemisah tepat 3 digit).
    const thousandsMatch = /^(\d{1,3})((?:[.,]\d{3})+)$/.exec(token);
    if (thousandsMatch) {
      const sep = thousandsMatch[2]![0]!;
      const target = Number(token.replaceAll(sep, ''));
      const cur = Math.round(target * p);
      return String(cur).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    }
    const decMatch = /^(\d+)([.,])(\d+)$/.exec(token);
    if (decMatch) {
      const sep = decMatch[2]!;
      const fracLen = decMatch[3]!.length;
      const target = Number(`${decMatch[1]}.${decMatch[3]}`);
      return (target * p).toFixed(fracLen).replace('.', sep);
    }
    const target = Number(token);
    if (!Number.isFinite(target)) return token;
    return String(Math.round(target * p));
  });
}

export function TextView({ el, s, style, frame }: ViewProps<'text'> & { frame: number }) {
  const ctx = useStage();
  const u = ctx.unit;
  const st = el.style;
  const baseColor = ctx.resolveColor(s.color ?? st.color);
  const filterBase = `gk-ink-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const outline = ctx.themeColors['outline'] ?? '#2B2350';
  const seed = salt(el, ctx);
  const treat = (treatment: NonNullable<typeof el.treatment>, kind: 'block' | 'inline', color: string) =>
    treatmentCss({ treatment, color, kind, frame, from: el.from, enterDuration: el.enter?.duration, outline, seed, filterId: `${filterBase}-${kind}` });

  const css: CSSProperties = {
    ...style,
    margin: 0,
    fontFamily: ctx.resolveFont(st.font),
    fontSize: r4(st.size * u),
    fontWeight: st.weight,
    color: baseColor,
    textAlign: st.align,
    lineHeight: st.lineHeight ?? 1.2,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  };
  if (st.letterSpacing !== undefined) css.letterSpacing = `${r4(st.letterSpacing * u)}px`;
  if (s.width === undefined) {
    if (el.maxWidth !== undefined) css.width = r4(el.maxWidth * u);
    else css.width = 'max-content';
  }

  // Treatment elemen (docs/10 §7.1) diterapkan SEBELUM stroke/shadow eksplisit, supaya yang ditulis pengguna menang.
  const block = el.treatment ? treat(el.treatment, 'block', baseColor) : undefined;
  if (block) {
    Object.assign(css, block.css);
    if (block.opacity !== undefined) css.opacity = r4(Number(style.opacity ?? 1) * block.opacity);
  }
  if (st.stroke) {
    css.WebkitTextStroke = `${r4(st.stroke.width * u)}px ${ctx.resolveColor(st.stroke.color)}`;
    css.paintOrder = 'stroke fill';
  }
  if (st.shadow) {
    css.textShadow = `${r4(st.shadow.offsetX * u)}px ${r4(st.shadow.offsetY * u)}px ${r4(st.shadow.blur * u)}px ${ctx.resolveColor(st.shadow.color)}`;
  }

  const highlightBg = ctx.resolveColor(st.highlightColor ?? '$accent');
  const emphasis = el.emphasisStyle;
  const keepsOwnColor = emphasis?.treatment === 'gold-metal' || emphasis?.treatment === 'neon-tube' || emphasis?.treatment === 'label-tag';
  const emphasisColor = st.highlightColor && emphasis && !keepsOwnColor ? highlightBg : baseColor;
  const emphasisCss = emphasis ? treat(emphasis.treatment, 'inline', emphasisColor) : undefined;
  const render = (unit: TextUnit, key: number, extra?: CSSProperties) => {
    // Kata kunci `==…==`: dengan `emphasisStyle` diperbesar + treatment kuat; tanpa itu = penanda (highlight) biasa.
    const emphasised = unit.highlight && emphasisCss !== undefined && emphasis !== undefined;
    // Reset `-webkit-text-stroke` warisan blok (mis. `chunky-sticker`) agar bayangan kata inline tak mekar jadi blok pekat.
    const resetStroke =
      emphasised && emphasis.treatment !== 'chunky-sticker' && !st.stroke
        ? { WebkitTextStroke: '0px transparent', paintOrder: 'normal' as const }
        : {};
    return (
      <span
        key={key}
        style={{
          ...(unit.bold ? { fontWeight: 800 } : {}),
          ...(emphasised
            ? {
                fontSize: `${emphasis.scale}em`,
                lineHeight: 1,
                ...(emphasisColor !== baseColor ? { color: emphasisColor } : {}),
                ...resetStroke,
                ...emphasisCss.css,
                ...(emphasis.scale > 1 ? { marginInline: '0.06em' } : {}),
              }
            : {}),
          ...(unit.highlight && !emphasised ? { backgroundColor: highlightBg, borderRadius: '0.2em', padding: '0 0.15em' } : {}),
          ...extra,
        }}
      >
        {unit.text}
      </span>
    );
  };
  const defs = (
    <>
      {block?.defs}
      {emphasisCss?.defs}
    </>
  );

  const rawText = s.countUp !== undefined && s.countUp < 1 ? applyCountUpText(el.text, s.countUp) : el.text;
  const segments = parseMarkup(rawText);
  const hl = s.highlight && s.highlight.progress > 0 ? s.highlight : undefined;
  const highlightBar = hl ? (
    <span
      data-gk-highlight={hl.kind}
      aria-hidden="true"
      style={
        hl.kind === 'underline'
          ? {
              position: 'absolute',
              left: 0,
              bottom: '0.02em',
              width: `${r4(hl.progress * 100)}%`,
              height: '0.11em',
              borderRadius: '0.06em',
              backgroundColor: highlightBg,
              boxShadow: `0 0 0.16em ${highlightBg}`,
              pointerEvents: 'none',
            }
          : {
              position: 'absolute',
              left: '-0.08em',
              bottom: '0.08em',
              width: `calc(${r4(hl.progress * 100)}% + 0.16em)`,
              height: '0.42em',
              borderRadius: '0.12em',
              backgroundColor: highlightBg,
              opacity: 0.36,
              zIndex: -1,
              pointerEvents: 'none',
            }
      }
    />
  ) : null;
  if (hl) css.isolation = 'isolate';

  if (!s.textReveal) return <div data-gk-el={el.id} {...(el.treatment ? { 'data-gk-treatment': el.treatment } : {})} style={css}>{defs}{highlightBar}{segments.map((seg, i) => render(seg, i))}</div>;

  const { mode, progress } = s.textReveal;
  const units = splitUnits(segments, mode === 'words' ? 'words' : 'chars');
  const count = units.filter((u) => !u.space).length;
  let n = 0; // indeks hanya untuk unit yang bukan spasi
  return (
    <div data-gk-el={el.id} {...(el.treatment ? { 'data-gk-treatment': el.treatment } : {})} style={css}>
      {defs}
      {highlightBar}
      {units.map((unit, i) => render(unit, i, unit.space ? undefined : unitStyle(mode, revealProgress(n++, count, progress))))}
    </div>
  );
}

// ---------- Bentuk ----------
export function ShapeView({ el, s, style }: ViewProps<'shape'>) {
  const ctx = useStage();
  const u = ctx.unit;
  const w = (s.width ?? 100) * u;
  const h = (s.height ?? 100) * u;
  const geo = shapeGeometry({
    shape: el.shape, w, h, radius: el.radius !== undefined ? el.radius * u : undefined,
    points: el.points?.map(([x, y]) => [x * u, y * u] as const), seed: ctx.seed, salt: salt(el, ctx),
  });
  const draw = s.drawProgress ?? el.drawProgress;
  const strokeColor = el.stroke ? ctx.resolveColor(s.color ?? el.stroke) : 'none';
  const fillColor = el.fill ? ctx.resolveColor(s.fill ?? el.fill) : el.stroke ? 'none' : ctx.resolveColor('#FFFFFF');
  const drawing = draw !== undefined && draw < 1;
  const attrs = {
    ...geo.attrs,
    fill: fillColor,
    stroke: strokeColor,
    strokeWidth: r4((el.strokeWidth ?? 0) * u),
    ...(drawing ? { strokeDasharray: 1, strokeDashoffset: r4(1 - draw), fillOpacity: r4(Math.min(1, Math.max(0, (draw - 0.7) / 0.3))) } : {}),
    ...(!drawing && s.dashTravel && el.stroke ? { strokeDasharray: `${r4(s.dashTravel.dash)} ${r4(s.dashTravel.gap)}`, strokeDashoffset: r4(s.dashTravel.offset) } : {}),
  };
  const Tag = geo.kind;
  return (
    <div data-gk-el={el.id} style={{ ...style, width: r4(w), height: r4(h) }}>
      <svg width={r4(w)} height={r4(h)} viewBox={`0 0 ${r4(w)} ${r4(h)}`} style={{ display: 'block', overflow: 'visible' }}>
        <Tag {...(attrs as Record<string, string | number>)} />
      </svg>
    </div>
  );
}

// ---------- Gambar ----------
export function Missing({ id, style, what, ctx }: { id: string; style: CSSProperties; what: string; ctx: StageContext }) {
  ctx.reportWarning?.(`${what} tidak ditemukan untuk elemen ${id}`);
  // Mode render tidak menggambar apa pun; preview menunjukkan kotak putus-putus agar terlihat ada yang kurang.
  if (ctx.mode === 'render') return null;
  return <div data-gk-el={id} data-gk-missing style={{ ...style, border: '2px dashed #FF00FF', boxSizing: 'border-box' }} />;
}

export function ImageView({ el, s, style }: ViewProps<'image'>) {
  const ctx = useStage();
  const url = ctx.assetUrl(el.assetId);
  const track = useTrackedImage(url, (u) => ctx.reportWarning?.(`Gambar gagal dimuat: ${u}`));
  if (!url) return <Missing id={el.id} style={style} what={`Aset ${el.assetId}`} ctx={ctx} />;
  const img: CSSProperties = { objectFit: el.fit, borderRadius: el.radius !== undefined ? r4(el.radius * ctx.unit) : undefined };
  if (el.filter && el.filter !== 'none') img.filter = el.filter === 'blur' ? `blur(${r4(4 * ctx.unit)}px)` : `${el.filter}(1)`;
  void s;
  return (
    <div data-gk-el={el.id} style={style}>
      <img data-gk-img src={url} alt={el.a11yLabel ?? ''} style={img} {...track} />
    </div>
  );
}

// ---------- SVG ----------
export function SvgView({ el, s, style, frame }: ViewProps<'svg'> & { frame?: number }) {
  const ctx = useStage();
  const assetUrl = el.markup === undefined && el.assetId ? ctx.assetUrl(el.assetId) : undefined;
  const track = useTrackedImage(assetUrl, (u) => ctx.reportWarning?.(`SVG gagal dimuat: ${u}`));
  const color = el.colorize ? ctx.resolveColor(s.color ?? el.colorize) : undefined;
  const wrapper: CSSProperties = { ...style, ...(color ? { color } : {}) };

  if (el.markup !== undefined) {
    // Lapisan pertahanan terakhir: sanitizer (DOMPurify di renderer) bila ada, kalau tidak tolak markup berbahaya.
    const clean = ctx.sanitizeSvg ? ctx.sanitizeSvg(el.markup) : isUnsafeSvgMarkup(el.markup) ? '' : el.markup;
    if (!clean) ctx.reportWarning?.(`Markup SVG ditolak untuk elemen ${el.id}`);
    // drawOn: garis tergambar (sama dengan ilustrasi); selesai (≥ 1) = markup apa adanya.
    const draw = frame === undefined ? s.drawProgress : drawOnProgress(el, s.drawProgress, frame);
    const drawn = clean && draw !== undefined ? applyDrawOn(clean, draw) : clean;
    const html = drawn && s.dashTravel && (draw === undefined || draw >= 1) ? applyDashTravel(drawn, s.dashTravel) : drawn;
    return <div data-gk-el={el.id} data-gk-svg {...(color ? { 'data-gk-colorize': '' } : {})} style={wrapper} dangerouslySetInnerHTML={{ __html: html }} />;
  }
  if (!assetUrl) return <Missing id={el.id} style={style} what={`Aset ${el.assetId ?? '(kosong)'}`} ctx={ctx} />;
  // SVG dari aset dimuat lewat <img>: skrip di dalamnya tidak pernah dijalankan.
  return (
    <div data-gk-el={el.id} style={wrapper}>
      <img data-gk-img src={assetUrl} alt={el.a11yLabel ?? ''} {...track} />
    </div>
  );
}

// ---------- Ikon ----------
export function IconView({ el, s, style }: ViewProps<'icon'>) {
  const ctx = useStage();
  const icon = ctx.resolveIcon?.(el.set, el.iconName, el.weight ?? 'regular');
  if (!icon || isUnsafeSvgMarkup(icon.body)) {
    return <Missing id={el.id} style={style} what={`Ikon ${el.set}/${el.iconName}`} ctx={ctx} />;
  }
  const color = ctx.resolveColor(s.color ?? el.color ?? '$ink');
  return (
    <div data-gk-el={el.id} style={{ ...style, color }}>
      <svg viewBox={icon.viewBox} fill="currentColor" width="100%" height="100%" role={el.a11yLabel ? 'img' : undefined} aria-label={el.a11yLabel} aria-hidden={el.a11yLabel ? undefined : true} dangerouslySetInnerHTML={{ __html: icon.body }} />
    </div>
  );
}

// ---------- Partikel ----------
const PARTICLE_KINDS_FOR_ELEMENT: Record<El<'particles'>['preset'], ParticleKind> = {
  confetti: 'confetti', snow: 'snow', sparkles: 'sparkles', bubbles: 'bubbles', stars: 'stars', dust: 'dust',
};

export function ParticlesView({ el, s, style, frame }: ViewProps<'particles'> & { frame: number }) {
  const ctx = useStage();
  const u = ctx.unit;
  const boxW = s.width ?? ctx.width / u;
  const boxH = s.height ?? ctx.height / u;
  const kind = PARTICLE_KINDS_FOR_ELEMENT[el.preset];
  const colors = el.colors.map((c) => ctx.resolveColor(c));
  const seed = salt(el, ctx);
  const localFrame = frame - el.from;

  const nodes = particleNodes(kind, el.count, { w: boxW, h: boxH }, localFrame, ctx.fps, seed, colors);

  return (
    <div data-gk-el={el.id} style={{ ...style, width: r4(boxW * u), height: r4(boxH * u) }}>
      <svg width={r4(boxW * u)} height={r4(boxH * u)} viewBox={`0 0 ${r4(boxW)} ${r4(boxH)}`} style={{ display: 'block', overflow: 'visible' }}>
        {nodes}
      </svg>
    </div>
  );
}
