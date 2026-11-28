import { isUnsafeSvgMarkup } from '@gerak/scene-spec';
import { useId, useMemo, type CSSProperties } from 'react';
import { useStage } from '../stage/context';
import { r4 } from '../stage/css';
import { hashInts, hashString } from '../time/noise';
import { Missing, type ViewProps } from '../elements/views';
import { useSvgText } from './useSvgText';
import { useLighting, rimOffset } from './lighting';
import { applyDashTravel, applyDrawOn, applyPartPoses, drawOnProgress, findParts, fitRootSvg, paletteStyle, rootViewBox, type PartPoseCss } from './markup';
import { partPose } from './partMotion';

const RIM_UNITS = 3.5;

export function IllustrationView({ el, s, style, frame }: ViewProps<'illustration'> & { frame: number }) {
  const ctx = useStage();
  const light = useLighting();
  const rimId = `gk-rim-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const source = el.source;
  const id = 'libraryId' in source ? source.libraryId : 'assetId' in source ? source.assetId : undefined;
  const url = id ? ctx.assetUrl(id) : undefined;
  const preloaded = id ? ctx.svgSource?.(id) : undefined;
  const raw = useSvgText(url, preloaded, (m) => ctx.reportWarning?.(m));

  const prepared = useMemo(() => {
    if (raw === undefined) return undefined;
    const clean = ctx.sanitizeSvg ? ctx.sanitizeSvg(raw) : isUnsafeSvgMarkup(raw) ? '' : raw;
    if (!clean) return { error: true as const };
    return { error: false as const, markup: fitRootSvg(clean), parts: findParts(clean), viewBox: rootViewBox(clean) };
  }, [raw, ctx]);

  if (id === undefined) {
    // `source.request`: prop menunggu Stage ILLUSTRATE (T-151); preview menampilkan penanda, bukan error.
    return <Missing id={el.id} style={style} what={`Ilustrasi belum digambar: ${'request' in source ? source.request : '(kosong)'}`} ctx={ctx} />;
  }
  if (!url && preloaded === undefined) return <Missing id={el.id} style={style} what={`Ilustrasi ${id}`} ctx={ctx} />;
  if (prepared?.error) {
    ctx.reportWarning?.(`Markup ilustrasi ditolak untuk elemen ${el.id}`);
    return <Missing id={el.id} style={style} what={`Ilustrasi ${id} (tidak aman)`} ctx={ctx} />;
  }

  let markup = prepared?.markup ?? '';
  if (prepared && markup) {
    const t = Math.max(0, frame - el.from) / ctx.fps;
    const poses = new Map<string, PartPoseCss>();
    const known = new Set(prepared.parts.map((p) => p.id));
    for (const motion of el.partMotion ?? []) {
      if (!known.has(motion.part)) {
        ctx.reportWarning?.(`partMotion menunjuk bagian yang tidak ada di ${id}: ${motion.part}`);
        continue;
      }
      const pose = partPose(motion, t, ctx.unit, hashInts(ctx.seed, hashString(el.id), hashString(motion.part)));
      const prev = poses.get(motion.part);
      // Beberapa gerak pada satu bagian digabung (transformasi berurutan, opasitas dikalikan).
      poses.set(motion.part, { transform: [prev?.transform, pose.transform].filter(Boolean).join(' '), opacity: (prev?.opacity ?? 1) * pose.opacity });
    }
    markup = applyPartPoses(markup, poses, prepared.parts);
    const draw = drawOnProgress(el, s.drawProgress, frame);
    if (draw !== undefined) markup = applyDrawOn(markup, draw);
    if (s.dashTravel && (draw === undefined || draw >= 1)) markup = applyDashTravel(markup, s.dashTravel);
  }

  const vars = paletteStyle(ctx.themeColors, Object.fromEntries((el.palette ?? []).map((p) => [p.name, ctx.resolveColor(p.color)])));
  const rim = el.rimLight ? rimOffset(light.direction, RIM_UNITS * ctx.unit * s.scale) : undefined;
  // Line-boil organik deterministik (6 fps, tanpa kedip opasitas) untuk tema bergaya kertas/kartun.
  const boil = ctx.themeLook?.texture?.kind === 'paper' && ctx.lookQuality === 'full';
  const boilStep = boil ? Math.floor(Math.max(0, frame) / Math.max(1, Math.round(ctx.fps / 6))) : 0;
  const boilSeed = boil ? (hashInts(ctx.seed, hashString(el.id), boilStep) % 997) + 1 : 1;
  const boilScale = boil ? r4(1.35 * ctx.unit * Math.max(0.5, s.scale)) : 0;
  const hasFilter = Boolean(rim || boil);
  const box: CSSProperties = { ...style };
  const defaultSize = ctx.unit * 300;
  if (s.width === undefined && s.height === undefined) box.width = r4(defaultSize);
  if (prepared?.viewBox && (s.width === undefined || s.height === undefined)) box.aspectRatio = `${prepared.viewBox[2]} / ${prepared.viewBox[3]}`;

  return (
    <div
      data-gk-el={el.id}
      data-gk-illustration=""
      data-gk-parts={(prepared?.parts ?? []).map((p) => p.id).join(' ')}
      {...(boil ? { 'data-gk-boil': String(boilSeed) } : {})}
      role="img"
      aria-label={el.a11yLabel ?? el.name}
      style={box}
    >
      {hasFilter ? (
        <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: 'absolute' }}>
          <defs>
            <filter id={rimId} colorInterpolationFilters="sRGB" x="-6%" y="-6%" width="112%" height="112%">
              {boil ? (
                <>
                  <feTurbulence type="turbulence" baseFrequency="0.022" numOctaves="2" seed={boilSeed} result="boilNoise" />
                  <feDisplacementMap in="SourceGraphic" in2="boilNoise" scale={boilScale} xChannelSelector="R" yChannelSelector="G" result="boiled" />
                </>
              ) : null}
              {rim ? (
                <>
                  <feOffset in="SourceAlpha" dx={rim.dx} dy={rim.dy} result="shifted" />
                  <feComposite in="SourceAlpha" in2="shifted" operator="out" result="rim" />
                  <feFlood floodColor={light.color} result="rimFlood" />
                  <feComposite in="rimFlood" in2="rim" operator="in" result="rimColor" />
                  <feMerge>
                    <feMergeNode in={boil ? 'boiled' : 'SourceGraphic'} />
                    <feMergeNode in="rimColor" />
                  </feMerge>
                </>
              ) : null}
            </filter>
          </defs>
        </svg>
      ) : null}
      <div data-gk-art="" style={{ width: '100%', height: '100%', ...vars, ...(hasFilter ? { filter: `url(#${rimId})` } : {}) }} dangerouslySetInnerHTML={{ __html: markup }} />
    </div>
  );
}
