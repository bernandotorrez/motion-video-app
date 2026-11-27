import type { SceneElementData } from '@gerak/scene-spec';
import { useMemo } from 'react';
import type { ElementVisualState } from '../animate/state';
import { Missing, type ViewProps } from '../elements/views';
import { useStage } from '../stage/context';
import { boxStyle, r4, type Origin } from '../stage/css';
import { routeGeometry, type Pt } from './geometry';

type Route = Extract<SceneElementData, { type: 'route' }>;

/** Kemajuan rute 0..1: keyframe `drawProgress`/preset `draw-on` (state) → properti `progress` → 1 (utuh). */
export const routeProgress = (el: Pick<Route, 'progress'>, s: Pick<ElementVisualState, 'drawProgress'>): number =>
  Math.min(1, Math.max(0, s.drawProgress ?? el.progress ?? 1));

/** Geometri rute (kurva halus bila ≥ 3 titik). Dipakai juga oleh traveler agar berada tepat di garis. */
export const routeCurve = (el: Pick<Route, 'points'>) => routeGeometry(el.points as readonly Pt[], true);

const DEFAULT_WIDTH = 6;

export function RouteView({ el, s, origin }: Pick<ViewProps<'route'>, 'el' | 's'> & { origin: Origin }) {
  const ctx = useStage();
  const geo = useMemo(() => routeCurve(el), [el]);
  if (geo.segments.length === 0) return <Missing id={el.id} style={{ position: 'absolute', left: 0, top: 0 }} what="Rute (butuh ≥ 2 titik)" ctx={ctx} />;

  const u = ctx.unit;
  const p = routeProgress(el, s);
  const width = (el.strokeWidth ?? DEFAULT_WIDTH) * u;
  const color = ctx.resolveColor(s.color ?? el.color ?? '$ink');
  // Titik awal rute = pusat kanvas + transform; anchor diabaikan (koordinat titik sudah relatif terhadap asal itu).
  const style = boxStyle({ ...el, transform: { ...el.transform, anchor: [0, 0] } } as SceneElementData, { ...s, width: undefined, height: undefined }, ctx, origin);
  const travel = s.dashTravel && el.style !== 'dashed' && el.style !== 'dotted' ? s.dashTravel : undefined;
  const dash = el.style === 'dashed' ? `${r4(width * 2.6)} ${r4(width * 2)}` : el.style === 'dotted' ? `0 ${r4(width * 2.2)}` : undefined;

  return (
    <div data-gk-el={el.id} data-gk-route="" data-gk-route-style={el.style} data-gk-progress={r4(p)} style={style}>
      <svg width="1" height="1" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} aria-hidden="true" focusable="false">
        <path
          d={geo.pathUpTo(p, u)}
          fill="none"
          stroke={color}
          strokeWidth={r4(width)}
          strokeLinecap={el.style === 'dashed' ? 'butt' : 'round'}
          strokeLinejoin="round"
          {...(dash ? { strokeDasharray: dash } : {})}
          {...(travel ? { pathLength: 1, strokeDasharray: `${r4(travel.dash)} ${r4(travel.gap)}`, strokeDashoffset: r4(travel.offset) } : {})}
        />
      </svg>
    </div>
  );
}
