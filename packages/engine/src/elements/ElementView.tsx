import type { SceneElementData } from '@gerak/scene-spec';
import { elementState, staggerDelay } from '../animate/element';
import { useStage } from '../stage/context';
import { boxStyle, type Origin } from '../stage/css';
import { ChartView } from '../charts/ChartView';
import { OrnamentView } from '../ornament/OrnamentView';
import { presetsForElement } from '../ambient/targetMotion';
import { RouteView, routeCurve, routeProgress } from '../route/RouteView';
import { useSceneElements } from '../face/sceneElements';
import { FaceView } from '../face/FaceView';
import { IllustrationView } from '../illustration/IllustrationView';
import { LottieView } from '../lottie/LottieView';
import { CaptionView } from '../captions/CaptionView';
import { resolveEffectiveMotionStyle } from '../motionStyle/map';
import { CodeView } from '../code/CodeView';
import { CharacterView } from './CharacterView';
import { layoutOffsets, type Offset } from './layout';
import { IconView, ImageView, ParticlesView, ShapeView, SvgView, TextView } from './views';

export interface ElementViewProps {
  el: SceneElementData;
  /** Frame lokal adegan (boleh melewati durasinya saat adegan menjadi "keluar" dalam transisi). */
  frame: number;
  sceneDuration: number;
  origin?: Origin;
  /** Pergeseran dari tata letak grup (unit kanvas). */
  offset?: Offset;
}

/** Merender satu elemen sesuai tipenya pada `frame`. Tipe yang belum didukung dilaporkan, bukan digambar. */
export function ElementView({ el, frame, sceneDuration, origin = 'canvas', offset }: ElementViewProps) {
  const ctx = useStage();
  const scene = useSceneElements();
  const motionStyle = resolveEffectiveMotionStyle(scene?.projectMotionStyle, scene?.sceneMotionStyle, el.motionStyle);
  const s = elementState(el, {
    frame,
    sceneDuration,
    fps: ctx.fps,
    seed: ctx.seed,
    ambient: scene ? presetsForElement(el, scene.ambient) : undefined,
    motionStyle,
  });
  const route = scene?.travelers.get(el.id);
  if (route && route.type === 'route') {
    // Traveler: posisi mengikuti rute pada kemajuannya; arah singgung menjadi rotasi (ditambah rotasi elemen sendiri).
    const rs = elementState(route, { frame, sceneDuration: scene?.sceneDuration ?? sceneDuration, fps: ctx.fps, seed: ctx.seed, ambient: presetsForElement(route, scene?.ambient ?? []) });
    const at = routeCurve(route).pointAt(routeProgress(route, rs));
    s.x = rs.x + at.x;
    s.y = rs.y + at.y;
    s.rotation += at.angle;
  }
  if (offset) {
    s.x += offset.x;
    s.y += offset.y;
  }
  const style = boxStyle(el, s, ctx, origin);

  switch (el.type) {
    case 'text': return <TextView el={el} s={s} style={style} frame={frame} />;
    case 'shape': return <ShapeView el={el} s={s} style={style} />;
    case 'image': return <ImageView el={el} s={s} style={style} />;
    case 'svg': return <SvgView el={el} s={s} style={style} frame={frame} />;
    case 'icon': return <IconView el={el} s={s} style={style} />;
    case 'particles': return <ParticlesView el={el} s={s} style={style} frame={frame} />;
    case 'chart': return <ChartView el={el} s={s} style={style} frame={frame} />;
    case 'lottie': return <LottieView el={el} s={s} style={style} frame={frame} />;
    case 'route': return <RouteView el={el} s={s} origin={origin} />;
    case 'ornament': return <OrnamentView el={el} s={s} style={style} frame={frame} />;
    case 'face': return <FaceView el={el} s={s} frame={frame} sceneDuration={sceneDuration} origin={origin} />;
    case 'illustration': return <IllustrationView el={el} s={s} style={style} frame={frame} />;
    case 'character': return <CharacterView el={el} s={s} style={style} frame={frame} />;
    case 'code': return <CodeView el={el} s={s} style={style} frame={frame} sceneDuration={sceneDuration} />;
    case 'group': {
      const offsets = layoutOffsets(el);
      return (
        <div data-gk-el={el.id} data-gk-group style={style}>
          {el.children.map((child, i) => (
            <ElementView
              key={child.id}
              el={child}
              frame={frame - staggerDelay(el, i)}
              sceneDuration={sceneDuration}
              origin="group"
              offset={offsets[i] ?? { x: 0, y: 0 }}
            />
          ))}
        </div>
      );
    }
    case 'caption': {
      const cues = ctx.captionCues ?? [];
      return <CaptionView cues={cues} style={el.style} frame={ctx.globalFrame ?? frame} containerStyle={style} />;
    }
    case 'model3d': {
      if (scene?.hasStage3d) return null;
      ctx.reportWarning?.(`Elemen bertipe "${el.type}" belum didukung engine tanpa stage3d (id: ${el.id})`);
      return null;
    }
    default: {
      const unknownEl = el as { type: string; id: string };
      ctx.reportWarning?.(`Elemen bertipe "${unknownEl.type}" belum didukung engine (id: ${unknownEl.id})`);
      return null;
    }
  }
}
