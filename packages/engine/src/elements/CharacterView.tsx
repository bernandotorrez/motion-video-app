import { isUnsafeSvgMarkup } from '@gerak/scene-spec';
import { useId, useMemo, type CSSProperties } from 'react';
import { blinkAmount, breathScale } from '../face/blink';
import { applyPartPoses, findParts, fitRootSvg, paletteStyle, patchTags, rootViewBox, type PartPoseCss } from '../illustration/markup';
import { partPose } from '../illustration/partMotion';
import { useSvgText } from '../illustration/useSvgText';
import { useStage } from '../stage/context';
import { r4 } from '../stage/css';
import { hashInts, hashString } from '../time/noise';
import { Missing, type ViewProps } from './views';

const DEFAULT_POSE = 'idle';
const VO_SPEAK_THRESHOLD = 0.05;
const ID_ATTR = /\sid="([^"]*)"/;

/** Mengaktifkan grup `pose-<activePose>` dan menyembunyikan `pose-*` lainnya; membuka mulut hanya saat `mouthOpenness > 0`. */
export function applyCharacterState(
  markup: string,
  options: { activePose: string; mouthOpenness: number; blink: number },
): { markup: string; availablePoses: string[]; matchedPose: string } {
  const poseIds: string[] = [];
  for (const m of markup.matchAll(/\sid="(pose-[a-z0-9-]+)"/g)) {
    const id = m[1]!;
    if (!poseIds.includes(id)) poseIds.push(id);
  }
  const desired = `pose-${options.activePose}`;
  const matched = poseIds.includes(desired) ? desired : (poseIds.includes(`pose-${DEFAULT_POSE}`) ? `pose-${DEFAULT_POSE}` : (poseIds[0] ?? desired));
  const speaking = options.mouthOpenness > VO_SPEAK_THRESHOLD;
  const mouthScaleY = r4(0.35 + 0.65 * Math.min(1, Math.max(0, options.mouthOpenness)));
  const eyeScaleY = r4(Math.max(0.08, 1 - options.blink));

  const next = patchTags(markup, (_tag, attrs) => {
    const id = ID_ATTR.exec(attrs)?.[1];
    if (!id) return undefined;
    if (id.startsWith('pose-')) {
      return id === matched ? { css: 'display:inline' } : { css: 'display:none' };
    }
    if (id === 'part-mouth-closed') {
      return speaking ? { css: 'display:none' } : { css: 'display:inline' };
    }
    if (id === 'part-mouth-open') {
      return speaking
        ? { css: `display:inline;transform-box:fill-box;transform-origin:50% 25%;transform:scaleY(${mouthScaleY})` }
        : { css: 'display:none' };
    }
    if ((id === 'part-eyes' || id === 'part-eye-left' || id === 'part-eye-right') && options.blink > 0.01) {
      return { css: `transform-box:fill-box;transform-origin:50% 50%;transform:scaleY(${eyeScaleY})` };
    }
    return undefined;
  });

  return { markup: next, availablePoses: poseIds.map((p) => p.slice(5)), matchedPose: matched.slice(5) };
}

/**
 * Elemen `character` (T-108): maskot ber-part dengan pergantian pose (`pose-*`), kedip deterministik,
 * gerak napas/lambai lembut, dan gerak mulut YANG HANYA aktif saat amplitudo voiceover (`ctx.voiceLevel`) > 0,05.
 */
export function CharacterView({ el, s, style, frame }: ViewProps<'character'> & { frame: number }) {
  const ctx = useStage();
  const boilId = `gk-cboil-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const url = ctx.assetUrl(el.libraryId);
  const preloaded = ctx.svgSource?.(el.libraryId);
  const raw = useSvgText(url, preloaded, (m) => ctx.reportWarning?.(m));

  const prepared = useMemo(() => {
    if (raw === undefined) return undefined;
    const clean = ctx.sanitizeSvg ? ctx.sanitizeSvg(raw) : isUnsafeSvgMarkup(raw) ? '' : raw;
    if (!clean) return { error: true as const };
    return { error: false as const, markup: fitRootSvg(clean), parts: findParts(clean), viewBox: rootViewBox(clean) };
  }, [raw, ctx]);

  if (!url && preloaded === undefined) return <Missing id={el.id} style={style} what={`Karakter ${el.libraryId}`} ctx={ctx} />;
  if (prepared?.error) {
    ctx.reportWarning?.(`Markup karakter ditolak untuk elemen ${el.id}`);
    return <Missing id={el.id} style={style} what={`Karakter ${el.libraryId} (tidak aman)`} ctx={ctx} />;
  }

  const requestedPose = el.pose ?? DEFAULT_POSE;
  const t = Math.max(0, frame - el.from) / ctx.fps;
  const seed = hashInts(ctx.seed, hashString(el.id));
  const blink = blinkAmount(t, seed);
  const breath = breathScale(t, seed);

  // Mulut maskot HANYA bergerak saat audio voiceover aktif pada frame ini dan `talking !== false`.
  const vo = ctx.voiceLevel?.(frame);
  const voActive = el.talking !== false && vo !== undefined && Number.isFinite(vo) && vo > VO_SPEAK_THRESHOLD;
  const mouthOpenness = voActive ? Math.min(1, vo) : 0;

  let markup = prepared?.markup ?? '';
  let activePose = requestedPose;
  if (prepared && markup) {
    const poses = new Map<string, PartPoseCss>();
    const byId = new Set(prepared.parts.map((p) => p.id));
    if (byId.has('part-body')) {
      poses.set('part-body', { transform: `scale(${r4(breath)})`, opacity: 1 });
    }
    if (byId.has('part-arm-wave') && requestedPose === 'wave') {
      const p = partPose({ preset: 'wave', amplitude: 18, speed: 2.2 }, t, ctx.unit, seed);
      poses.set('part-arm-wave', { transform: p.transform, opacity: p.opacity });
    }
    if (el.lookAt && byId.has('part-pupils')) {
      const lx = r4(Math.max(-1, Math.min(1, el.lookAt[0])) * 4);
      const ly = r4(Math.max(-1, Math.min(1, el.lookAt[1])) * 3);
      poses.set('part-pupils', { transform: `translate(${lx}px, ${ly}px)`, opacity: 1 });
    }
    markup = applyPartPoses(markup, poses, prepared.parts);
    const charState = applyCharacterState(markup, { activePose: requestedPose, mouthOpenness, blink });
    markup = charState.markup;
    activePose = charState.matchedPose;
  }

  const vars = paletteStyle(ctx.themeColors, {});
  const boil = ctx.themeLook?.texture?.kind === 'paper' && ctx.lookQuality === 'full';
  const boilStep = boil ? Math.floor(Math.max(0, frame) / Math.max(1, Math.round(ctx.fps / 6))) : 0;
  const boilSeed = boil ? (hashInts(ctx.seed, hashString(el.id), boilStep) % 997) + 1 : 1;
  const boilScale = boil ? r4(1.25 * ctx.unit * Math.max(0.5, s.scale)) : 0;
  const box: CSSProperties = { ...style };
  if (s.width === undefined && s.height === undefined) box.width = r4(ctx.unit * 340);
  if (prepared?.viewBox && (s.width === undefined || s.height === undefined)) box.aspectRatio = `${prepared.viewBox[2]} / ${prepared.viewBox[3]}`;

  return (
    <div
      data-gk-el={el.id}
      data-gk-character={el.libraryId}
      data-gk-pose={activePose}
      data-gk-expression={el.expression ?? 'happy'}
      data-gk-mouth-open={voActive ? 'true' : 'false'}
      data-gk-mouth-value={r4(mouthOpenness)}
      {...(boil ? { 'data-gk-boil': String(boilSeed) } : {})}
      role="img"
      aria-label={el.a11yLabel ?? el.name}
      style={box}
    >
      {boil ? (
        <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: 'absolute' }}>
          <defs>
            <filter id={boilId} colorInterpolationFilters="sRGB" x="-6%" y="-6%" width="112%" height="112%">
              <feTurbulence type="turbulence" baseFrequency="0.02" numOctaves="2" seed={boilSeed} result="boilNoise" />
              <feDisplacementMap in="SourceGraphic" in2="boilNoise" scale={boilScale} xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
        </svg>
      ) : null}
      <div data-gk-art="" style={{ width: '100%', height: '100%', ...vars, ...(boil ? { filter: `url(#${boilId})` } : {}) }} dangerouslySetInnerHTML={{ __html: markup }} />
    </div>
  );
}
