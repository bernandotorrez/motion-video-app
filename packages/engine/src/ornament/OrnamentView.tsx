import { isUnsafeSvgMarkup } from '@gerak/scene-spec';
import { useMemo, type CSSProperties } from 'react';
import { Missing, type ViewProps } from '../elements/views';
import { applyDrawOn, drawOnProgress, fitRootSvg, paletteStyle, rootViewBox } from '../illustration/markup';
import { useSvgText } from '../illustration/useSvgText';
import { useStage } from '../stage/context';
import { r4 } from '../stage/css';

/**
 * Ornamen dekoratif dari pustaka (bingkai art-deco, mahkota, cap, garis hias): SVG satu warna yang mewarisi `color`
 * (`currentColor` / `var(--p-ornament)`) dan palet tema. `drawOn` menggambar garisnya seperti ilustrasi.
 */
export function OrnamentView({ el, s, style, frame }: ViewProps<'ornament'> & { frame: number }) {
  const ctx = useStage();
  const url = ctx.assetUrl(el.libraryId);
  const preloaded = ctx.svgSource?.(el.libraryId);
  const raw = useSvgText(url, preloaded, (m) => ctx.reportWarning?.(m));

  const prepared = useMemo(() => {
    if (raw === undefined) return undefined;
    const clean = ctx.sanitizeSvg ? ctx.sanitizeSvg(raw) : isUnsafeSvgMarkup(raw) ? '' : raw;
    return clean ? { markup: fitRootSvg(clean), viewBox: rootViewBox(clean) } : { markup: undefined, viewBox: undefined };
  }, [raw, ctx]);

  if (!url && preloaded === undefined) return <Missing id={el.id} style={style} what={`Ornamen ${el.libraryId}`} ctx={ctx} />;
  if (prepared && prepared.markup === undefined) {
    ctx.reportWarning?.(`Markup ornamen ditolak untuk elemen ${el.id}`);
    return <Missing id={el.id} style={style} what={`Ornamen ${el.libraryId} (tidak aman)`} ctx={ctx} />;
  }

  let markup = prepared?.markup ?? '';
  const draw = drawOnProgress(el, s.drawProgress, frame);
  if (markup && draw !== undefined) markup = applyDrawOn(markup, draw);

  const color = ctx.resolveColor(s.color ?? el.color ?? '$accent');
  const vars = paletteStyle(ctx.themeColors, { ornament: color });
  const box: CSSProperties = { ...style, color };
  if (s.width === undefined && s.height === undefined) box.width = r4(ctx.unit * 300);
  if (prepared?.viewBox && (s.width === undefined || s.height === undefined)) box.aspectRatio = `${prepared.viewBox[2]} / ${prepared.viewBox[3]}`;

  return (
    <div data-gk-el={el.id} data-gk-ornament="" aria-hidden="true" style={box}>
      <div data-gk-art="" style={{ width: '100%', height: '100%', ...vars }} dangerouslySetInnerHTML={{ __html: markup }} />
    </div>
  );
}
