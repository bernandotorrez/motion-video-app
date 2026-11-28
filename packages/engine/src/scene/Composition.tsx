import { useMemo, type CSSProperties } from 'react';
import { buildTimelineCaptions, safeRect, type ProjectDocumentData, type SceneData, type SceneElementData } from '@gerak/scene-spec';
import { CaptionView } from '../captions/CaptionView';
import { DepthLayer, FogFilters, resolveDepth, usedFogSteps } from '../depth/DepthLayer';
import { ElementView } from '../elements/ElementView';
import { SceneElementsProvider } from '../face/sceneElements';
import { AmbientLayerView, ambientDepth, isSceneLayerPreset } from '../ambient/layers';
import { contentFilter, LookOverlays } from '../look/LookView';
import { resolveLook, type LookQuality } from '../look/params';
import { resolveEffectiveMotionStyle } from '../motionStyle/map';
import { lightingOf, LightingProvider } from '../illustration/lighting';
import { ReadinessProvider, useFontReadiness } from '../readiness/react';
import type { ReadinessRegistry } from '../readiness/registry';
import { createStageContext, StageProvider, useStage, type RenderTheme, type StageOptions } from '../stage/context';
import { r4 } from '../stage/css';
import { StageStyles } from '../stage/styles';
import { Stage3DView } from '../stage3d/Stage3DView';
import { resolveFrame } from '../timeline/resolve';
import { BackgroundView } from './background';
import { cameraAt } from './camera';
import { SceneKitView, SceneLightingOverlay } from './SceneKitView';
import { transitionLayers } from './transitions';

export interface CompositionProps {
  doc: Pick<ProjectDocumentData, 'settings' | 'scenes'> & Partial<Pick<ProjectDocumentData, 'audio' | 'captions'>>;
  /** Frame global. Boleh pecahan/di luar rentang: dijepit oleh resolveFrame. */
  frame: number;
  theme?: RenderTheme;
  mode?: 'preview' | 'render';
  /** Lebar keluaran (px). Default ukuran asli proyek; preview memakai ukuran lebih kecil dengan rasio sama. */
  outputWidth?: number;
  assetUrl?: StageOptions['assetUrl'];
  resolveIcon?: StageOptions['resolveIcon'];
  sanitizeSvg?: StageOptions['sanitizeSvg'];
  svgSource?: StageOptions['svgSource'];
  lutSource?: StageOptions['lutSource'];
  /** 0..1: skala kekuatan semua efek look (pengguna mengubah intensitasnya). Default 1. */
  lookIntensity?: number;
  /** Kualitas look preview (`light` = tanpa bloom/chromatic/blur DoF, `off`). Render ekspor selalu `full`. */
  lookQuality?: LookQuality;
  voiceLevel?: StageOptions['voiceLevel'];
  reportWarning?: StageOptions['reportWarning'];
  readiness?: ReadinessRegistry;
  /** Runtime elemen `code` (CodeHost di aplikasi). */
  codeRunner?: StageOptions['codeRunner'];
  /** Gambar bingkai area aman teks (bantu penyusunan layout). */
  showSafeArea?: boolean;
}

const FILL: CSSProperties = { position: 'absolute', inset: 0 };

function fontsOf(scene: SceneData, resolveFont: (f: string) => string): string[] {
  const out = new Set<string>();
  const visit = (list: SceneData['elements']) => {
    for (const el of list) {
      if (el.type === 'text') out.add(`${el.style.weight} 16px ${resolveFont(el.style.font)}`);
      if (el.type === 'group') visit(el.children);
    }
  };
  visit(scene.elements);
  return [...out].sort();
}

/** Satu adegan: latar tetap, lalu elemen berurutan z di dalam kamera 2D. */
function SceneLayer({ scene, frame, style, projectMotionStyle }: { scene: SceneData; frame: number; style?: CSSProperties | undefined; projectMotionStyle?: ProjectDocumentData['settings']['motionStyle'] | undefined }) {
  const stage = useStage();
  const cam = cameraAt(scene.camera, frame);
  useFontReadiness(fontsOf(scene, stage.resolveFont));
  // Blur DoF hanya pada kualitas penuh; parameter dari adegan atau, bila tidak ada, dari look bawaan tema.
  const dof = stage.lookQuality === 'full' ? (scene.look?.depthOfField ?? stage.themeLook?.depthOfField) : undefined;
  const byId = useMemo(() => new Map(scene.elements.map((e) => [e.id, e])), [scene.elements]);
  const elements = useMemo(() => {
    const travelers = new Map<string, SceneElementData>();
    for (const e of scene.elements) if (e.type === 'route' && e.traveler) travelers.set(e.traveler, e);
    return { byId, sceneDuration: scene.durationInFrames, travelers, ambient: scene.ambient, hasStage3d: Boolean(scene.stage3d), projectMotionStyle, sceneMotionStyle: scene.motionStyle };
  }, [byId, scene.elements, scene.durationInFrames, scene.ambient, scene.stage3d, projectMotionStyle, scene.motionStyle]);
  // Lapisan ambient: depth > 0,5 di belakang elemen (langit, awan, bintang), selain itu di depan (gelombang, debu, hujan);
  // di dalam tiap kelompok urut dari jauh ke dekat.
  const layers = useMemo(() => {
    const all = scene.ambient.map((preset, index) => ({ preset, index, depth: ambientDepth(preset) })).filter((l) => isSceneLayerPreset(l.preset));
    const far = (a: { depth: number; index: number }, b: { depth: number; index: number }) => b.depth - a.depth || a.index - b.index;
    return { back: all.filter((l) => l.depth > 0.5).sort(far), front: all.filter((l) => l.depth <= 0.5).sort(far) };
  }, [scene.ambient]);
  const extraFogDepths = useMemo(() => {
    const ds = [...layers.back.map((l) => l.depth), ...layers.front.map((l) => l.depth)];
    if (scene.sceneKit) ds.push(0.98, 0.88, 0.84, 0.78, 0.66, 0.64, 0.5, 0.48);
    return ds;
  }, [layers, scene.sceneKit]);
  const renderAmbient = (l: { preset: SceneData['ambient'][number]; index: number; depth: number }) => (
    <DepthLayer key={`ambient-${l.index}`} id={`ambient-${l.index}`} sceneId={scene.id} camera={cam} atmosphere={scene.atmosphere} dof={dof} depth={l.depth}>
      <AmbientLayerView preset={l.preset} frame={frame} sceneId={scene.id} index={l.index} />
    </DepthLayer>
  );
  return (
    <LightingProvider value={lightingOf(scene.lighting)}>
    <SceneElementsProvider value={elements}>
    <div data-gk-scene={scene.id} style={{ ...FILL, overflow: 'hidden', ...style }}>
      <BackgroundView background={scene.background} frame={frame} />
      {scene.stage3d ? <Stage3DView scene={scene} frame={frame} /> : null}
      {scene.atmosphere ? <FogFilters sceneId={scene.id} atmosphere={scene.atmosphere} steps={usedFogSteps(scene.elements, scene.atmosphere, byId, elements.travelers, extraFogDepths)} /> : null}
      {/* Kamera diterapkan per elemen menurut depth (parallax); layer dengan depth sama bergerak sama. */}
      <div data-gk-camera style={FILL}>
        {scene.sceneKit ? <SceneKitView kit={scene.sceneKit} sceneId={scene.id} frame={frame} camera={cam} atmosphere={scene.atmosphere} dof={dof} /> : null}
        {layers.back.map(renderAmbient)}
        {scene.elements.map((el) => (
          <DepthLayer key={el.id} id={el.id} sceneId={scene.id} camera={cam} atmosphere={scene.atmosphere} dof={dof} depth={resolveDepth(el, byId, elements.travelers)}>
            <ElementView el={el} frame={frame} sceneDuration={scene.durationInFrames} />
          </DepthLayer>
        ))}
        {layers.front.map(renderAmbient)}
      </div>
      {scene.lighting ? <SceneLightingOverlay lighting={scene.lighting} frame={frame} /> : null}
    </div>
    </SceneElementsProvider>
    </LightingProvider>
  );
}

function Inner({ props }: { props: CompositionProps }) {
  const stage = useStage();
  const resolved = resolveFrame(props.doc, props.frame, undefined, { fractional: props.mode === 'render' });
  const u = stage.unit;

  let layers: React.ReactNode = null;
  if (resolved) {
    const t = resolved.transition;
    const fx = t
      ? transitionLayers({
          type: t.type, direction: t.direction, progress: t.progress, width: stage.width, height: stage.height,
          seed: stage.seed, frame: resolved.frame, dipColor: stage.resolveColor('$bg').toUpperCase() === '#FF00FF' ? '#000000' : stage.resolveColor('$bg'),
        })
      : undefined;
    layers = (
      <>
        {t?.outgoing ? <SceneLayer key={t.outgoing.scene.id} scene={t.outgoing.scene} frame={t.outgoing.sceneFrame} style={fx?.outgoing} projectMotionStyle={props.doc.settings.motionStyle} /> : null}
        <SceneLayer key={resolved.scene.id} scene={resolved.scene} frame={resolved.sceneFrame} style={fx?.incoming} projectMotionStyle={props.doc.settings.motionStyle} />
        {fx?.overlay ? <div data-gk-overlay style={fx.overlay} /> : null}
      </>
    );
  }

  const motionEff = resolveEffectiveMotionStyle(props.doc.settings.motionStyle, resolved?.scene.motionStyle, undefined);
  const rawLook = resolveLook(stage.themeLook, resolved?.scene.look, props.lookIntensity ?? 1, stage.lookQuality);
  const look =
    motionEff && motionEff.grainFactor === 0 && rawLook.grain
      ? { ...rawLook, grain: { ...rawLook.grain, amount: 0 } }
      : rawLook;
  const content = contentFilter(look, stage, 'c');

  let safe: React.ReactNode = null;
  const cues = stage.captionCues ?? [];
  const showDocCaptions =
    Boolean(props.doc.captions?.enabled) &&
    cues.length > 0 &&
    resolved !== undefined &&
    !resolved.scene.elements.some((e) => e.type === 'caption');

  if (props.showSafeArea) {
    const r = safeRect(props.doc.settings);
    safe = (
      <div
        data-gk-safe-area
        style={{
          position: 'absolute', boxSizing: 'border-box', border: '2px dashed #00E5FF', pointerEvents: 'none',
          left: r4(stage.width / 2 + r.left * u), top: r4(stage.height / 2 + r.top * u),
          width: r4((r.right - r.left) * u), height: r4((r.bottom - r.top) * u),
        }}
      />
    );
  }

  return (
    <div
      data-gk-composition
      style={{ position: 'relative', width: stage.width, height: stage.height, overflow: 'hidden', backgroundColor: '#000000', isolation: 'isolate' }}
    >
      <StageStyles />
      {content.defs}
      <div data-gk-content style={{ ...FILL, ...(content.filter ? { filter: content.filter } : {}) }}>
        {layers}
      </div>
      <LookOverlays look={look} frame={props.frame} />
      {showDocCaptions && props.doc.captions ? <CaptionView cues={cues} style={props.doc.captions.style} frame={props.frame} /> : null}
      {safe}
    </div>
  );
}

/**
 * Akar komposisi: menggambar satu frame video dari dokumen. Murni terhadap (dokumen, frame, tema); dipakai
 * sama persis oleh preview dan render ekspor.
 */
export function Composition(props: CompositionProps) {
  const { doc, theme, mode, outputWidth, assetUrl, resolveIcon, sanitizeSvg, svgSource, lutSource, lookQuality, voiceLevel, reportWarning, readiness, codeRunner } = props;
  const { width, height, fps, seed } = doc.settings;
  const captionCues = useMemo(
    () => (doc.captions?.enabled && doc.audio ? buildTimelineCaptions(doc.audio, doc.captions, doc.scenes) : []),
    [doc.captions, doc.audio, doc.scenes],
  );
  const stage = useMemo(() => {
    const w = outputWidth ?? width;
    return createStageContext({
      width: w, height: Math.round((w * height) / width), fps, seed, mode: mode ?? 'preview',
      ...(theme ? { theme } : {}),
      ...(assetUrl ? { assetUrl } : {}),
      ...(resolveIcon ? { resolveIcon } : {}),
      ...(sanitizeSvg ? { sanitizeSvg } : {}),
      ...(svgSource ? { svgSource } : {}),
      ...(lutSource ? { lutSource } : {}),
      ...(lookQuality ? { lookQuality } : {}),
      ...(voiceLevel ? { voiceLevel } : {}),
      captionCues,
      globalFrame: props.frame,
      ...(reportWarning ? { reportWarning } : {}),
      ...(codeRunner ? { codeRunner } : {}),
    });
  }, [outputWidth, width, height, fps, seed, mode, theme, assetUrl, resolveIcon, sanitizeSvg, svgSource, lutSource, lookQuality, voiceLevel, captionCues, props.frame, reportWarning, codeRunner]);

  return (
    <StageProvider value={stage}>
      <ReadinessProvider registry={readiness}>
        <Inner props={props} />
      </ReadinessProvider>
    </StageProvider>
  );
}
