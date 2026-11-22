import { useStage, type StageContext } from '../stage/context';
import { boxStyle, r4 } from '../stage/css';
import type { Origin } from '../stage/css';
import { elementState } from '../animate/element';
import type { ElementVisualState } from '../animate/state';
import { starPoints } from '../elements/shapes';
import { Missing, type ViewProps } from '../elements/views';
import { hashInts, hashString } from '../time/noise';
import { presetsForElement } from '../ambient/targetMotion';
import { attachPoint } from './attach';
import { blinkAmount, breathScale, talkOpenness } from './blink';
import { faceSpec, type FaceSpec } from './faceSpec';
import { useSceneElements } from './sceneElements';

/** Warna garis/mata/mulut: token tema `outline` bila ada, selain itu ungu tua. `ink` tidak dipakai: itu warna TEKS di atas latar (terang di tema gelap) dan tidak terbaca di atas benda berwajah yang terang. */
const DEFAULT_INK = '#2B2350';
const CHEEK = '#FF8FA3';
const TONGUE = '#FF7A8A';

const stroke = (ink: string, width: number) => ({ stroke: ink, strokeWidth: width, strokeLinecap: 'round' as const, fill: 'none' });

function Eye({ side, spec, closure, ink }: { side: -1 | 1; spec: FaceSpec; closure: number; ink: string }) {
  const x = side * 20;
  const y = -6;
  const sc = spec.eyeScale;
  // Mata kanan pada ekspresi wink menjadi busur "tertutup", sisanya sesuai bentuk pilihan.
  const kind = side === 1 && spec.winkRight ? 'happy-arc' : spec.eyes;
  if (kind === 'happy-arc') return <path d={`M${x - 7} ${y + 2} Q${x} ${y - 9} ${x + 7} ${y + 2}`} {...stroke(ink, 3.5)} />;
  const squash = `translate(${x} ${y}) scale(1 ${r4(Math.max(0.08, 1 - closure))})`;
  if (kind === 'oval') return <ellipse transform={squash} rx={r4(5.5 * sc)} ry={r4(9 * sc)} fill={ink} />;
  if (kind === 'star') {
    const size = 20 * sc;
    return (
      <g transform={squash}>
        <polygon points={starPoints(size, size)} transform={`translate(${r4(-size / 2)} ${r4(-size / 2)})`} fill={ink} />
      </g>
    );
  }
  return <circle transform={squash} r={r4(6 * sc)} fill={ink} />;
}

function Brows({ spec, ink }: { spec: FaceSpec; ink: string }) {
  const { tilt, raise, rightOnly } = spec.browPose;
  const slope = (tilt / 16) * 6;
  const y = -24;
  const left = rightOnly ? 0 : raise;
  return (
    <g {...stroke(ink, 3)}>
      <path d={`M-27 ${r4(y - left + slope * 0.4)} L-13 ${r4(y - left - slope)}`} />
      <path d={`M13 ${r4(y - raise - slope)} L27 ${r4(y - raise + slope * 0.4)}`} />
    </g>
  );
}

function Mouth({ spec, openness, ink }: { spec: FaceSpec; openness: number | undefined; ink: string }) {
  if (openness !== undefined) {
    if (openness < 0.06) return <path d="M-12 15 L12 15" {...stroke(ink, 4)} />;
    return <path d={`M-12 15 Q0 ${r4(15 + 24 * openness)} 12 15 Z`} fill={ink} />;
  }
  switch (spec.mouth) {
    case 'open':
      return (
        <g>
          <path d="M-13 13 Q0 38 13 13 Z" fill={ink} />
          <ellipse cx="0" cy="26" rx="6" ry="3.5" fill={TONGUE} />
        </g>
      );
    case 'o':
      return <ellipse cx="0" cy="20" rx="6" ry="8" fill={ink} />;
    case 'flat':
      return <path d={spec.frown ? 'M-12 24 Q0 14 12 24' : 'M-10 20 L10 20'} {...stroke(ink, 4)} />;
    case 'talk-cycle':
    case 'smile':
      return <path d="M-14 14 Q0 28 14 14" {...stroke(ink, 4)} />;
  }
}

function Accessory({ kind, ink, accent }: { kind: FaceSpec['accessory']; ink: string; accent: string }) {
  if (kind === 'sunglasses') {
    return (
      <g fill={ink}>
        <rect x="-31" y="-14" width="22" height="15" rx="5" />
        <rect x="9" y="-14" width="22" height="15" rx="5" />
        <rect x="-9" y="-10" width="18" height="3" />
      </g>
    );
  }
  if (kind === 'hat') {
    return (
      <g>
        <polygon points="-22,-36 0,-76 22,-36" fill={accent} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
        <rect x="-24" y="-38" width="48" height="6" rx="3" fill={ink} />
        <circle cx="0" cy="-78" r="5" fill="#FFFFFF" stroke={ink} strokeWidth="2" />
      </g>
    );
  }
  return null;
}

/** Keadaan visual wajah: ikut target (posisi/skala/rotasi/opasitas) ditambah animasi miliknya sendiri. */
export function attachedState(own: ElementVisualState, target: ElementVisualState, point: { x: number; y: number }, faceSize: number): ElementVisualState {
  return {
    ...own,
    visible: own.visible && target.visible,
    x: point.x + own.x,
    y: point.y + own.y,
    scale: target.scale * own.scale,
    rotation: target.rotation + own.rotation,
    opacity: own.opacity * target.opacity,
    width: faceSize,
    height: faceSize,
  };
}

export function FaceView({ el, s, frame, sceneDuration, origin }: Pick<ViewProps<'face'>, 'el' | 's'> & { frame: number; sceneDuration: number; origin: Origin }) {
  const ctx: StageContext = useStage();
  const scene = useSceneElements();
  const target = scene?.byId.get(el.attachTo);
  const placeholder = { position: 'absolute' as const, left: 0, top: 0 };
  if (!target || target.type === 'face') {
    return <Missing id={el.id} style={placeholder} what={`Target wajah "${el.attachTo}" (harus elemen lain di adegan yang sama)`} ctx={ctx} />;
  }

  // Target dengan ambient (bob/sway/breathe) ikut bergerak, jadi wajahnya pun ikut.
  const ts = elementState(target, { frame, sceneDuration: scene?.sceneDuration ?? sceneDuration, fps: ctx.fps, seed: ctx.seed, ambient: presetsForElement(target, scene?.ambient ?? []) });
  const tw = ts.width ?? target.transform.width ?? 300;
  const th = ts.height ?? target.transform.height ?? tw;
  const point = attachPoint({ x: ts.x, y: ts.y, scale: ts.scale, rotation: ts.rotation, width: tw, height: th, anchor: target.transform.anchor ?? [0.5, 0.5] }, el.anchor);
  const faceSize = el.transform.width ?? Math.round(Math.min(tw, th) * 0.5);
  const style = boxStyle(el, attachedState(s, ts, point, faceSize), ctx, origin);

  const spec = faceSpec(el);
  const t = Math.max(0, frame - el.from) / ctx.fps;
  const seed = hashInts(ctx.seed, hashString(el.id));
  const ink = ctx.themeColors['outline'] ?? DEFAULT_INK;
  const accent = ctx.themeColors['accent'] ?? '#FFD23F';
  const closure = spec.eyes === 'happy-arc' ? 0 : blinkAmount(t, seed);
  const talking = el.talking === true || spec.mouth === 'talk-cycle';
  const openness = talking ? talkOpenness(t, seed, ctx.voiceLevel?.(frame)) : undefined;
  const breath = breathScale(t, seed);
  const accessoryCoversEyes = spec.accessory === 'sunglasses';

  return (
    <div
      data-gk-el={el.id}
      data-gk-face=""
      data-gk-attach={el.attachTo}
      data-gk-expression={el.expression}
      {...(el.a11yLabel ? { role: 'img', 'aria-label': el.a11yLabel } : { 'aria-hidden': true })}
      style={style}
    >
      <svg viewBox="-50 -50 100 100" width="100%" height="100%" style={{ display: 'block', overflow: 'visible' }}>
        <g transform={`scale(${r4(breath)})`}>
          {spec.cheeks ? (
            <g fill={CHEEK} opacity="0.55">
              <ellipse cx="-32" cy="8" rx="8" ry="5" />
              <ellipse cx="32" cy="8" rx="8" ry="5" />
            </g>
          ) : null}
          {accessoryCoversEyes ? null : (
            <g data-gk-eyes="">
              <Eye side={-1} spec={spec} closure={closure} ink={ink} />
              <Eye side={1} spec={spec} closure={closure} ink={ink} />
            </g>
          )}
          {spec.brows ? <Brows spec={spec} ink={ink} /> : null}
          <Mouth spec={spec} openness={openness} ink={ink} />
          <Accessory kind={spec.accessory} ink={ink} accent={accent} />
        </g>
      </svg>
    </div>
  );
}
