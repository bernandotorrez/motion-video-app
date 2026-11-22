import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Composition, type CompositionProps } from '../scene/Composition';
import { IDENTITY_CAMERA } from '../scene/camera';
import { DEFAULT_DEPTH, dofBlurUnits, dofDistance, fogAmount, fogFilterId, fogStep, fogThreshold, layerCamera } from './depth';
import { usedFogSteps } from './DepthLayer';

const THEME = { colors: { bg: '#0C2A33', fog: '#2A3570' }, fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' } };
const rect = (id: string, depth: number | undefined, fill = '#FF0000'): SceneElementData =>
  ({ id, type: 'shape', shape: 'rect', name: id, from: 0, ...(depth === undefined ? {} : { depth }), transform: { x: 0, y: 0, width: 100, height: 100 }, fill }) as SceneElementData;
const scene = (extra: Partial<SceneData> = {}, id = 's'): SceneData =>
  ({ id, storyboardId: 'sb', name: id, recipe: 'quote-kinetic', durationInFrames: 100, durationLocked: false, ambient: [], background: { kind: 'solid', color: '$bg' }, elements: [], ...extra }) as SceneData;
const doc = (...scenes: SceneData[]): CompositionProps['doc'] => ({ settings: { aspect: '1:1', width: 1000, height: 1000, fps: 30, themeId: 'flat-2d', seed: 1 }, scenes });
const html = (d: CompositionProps['doc'], frame: number) => renderToStaticMarkup(<Composition doc={d} frame={frame} theme={THEME} outputWidth={1000} />);

const PUSH_IN = { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 99, x: 100, y: 0, zoom: 1.4 }] };
const layerTransform = (out: string, id: string) => out.match(new RegExp(`data-gk-layer="${id}"[^>]*style="[^"]*transform:([^;"]+)`))?.[1] ?? '';
const parse = (t: string) => ({ tx: Number(/translate\((-?[\d.]+)px/.exec(t)?.[1]), zoom: Number(/scale\(([\d.]+)\)/.exec(t)?.[1]) });

describe('layerCamera (parallax)', () => {
  const cam = { x: 100, y: -50, zoom: 1.4, rotation: 10 };
  it('depth 0 mengikuti kamera penuh; depth 1 diam; depth 0,5 setengah', () => {
    expect(layerCamera(cam, 0)).toEqual(cam);
    expect(layerCamera(cam, 1)).toEqual({ x: 0, y: -0, zoom: 1, rotation: 0 });
    expect(layerCamera(cam, 0.5)).toEqual({ x: 50, y: -25, zoom: 1.2, rotation: 5 });
  });
  it('depth di luar 0..1 dan NaN dijepit', () => {
    expect(layerCamera(cam, -3)).toEqual(cam);
    expect(layerCamera(cam, 7).zoom).toBe(1);
    expect(layerCamera(cam, Number.NaN)).toEqual(cam);
  });
  it('kamera diam tetap diam di semua depth', () => {
    for (const d of [0, 0.3, 0.9]) expect(layerCamera(IDENTITY_CAMERA, d)).toEqual({ x: 0, y: 0, zoom: 1, rotation: 0 });
  });
});

describe('AC: push-in menggeser layer depth 0,9 jauh lebih sedikit daripada depth 0,1', () => {
  const d = doc(scene({ camera: PUSH_IN, elements: [rect('dekat', 0.1), rect('tengah', undefined), rect('jauh', 0.9)] }));

  it('di frame akhir: geser & zoom turun monoton menurut depth, jauh ≈ 9× lebih kecil dari dekat', () => {
    const out = html(d, 99);
    const near = parse(layerTransform(out, 'dekat'));
    const mid = parse(layerTransform(out, 'tengah'));
    const far = parse(layerTransform(out, 'jauh'));
    expect(Math.abs(near.tx)).toBeCloseTo(90, 0);
    expect(Math.abs(far.tx)).toBeCloseTo(10, 0);
    expect(Math.abs(near.tx) / Math.abs(far.tx)).toBeCloseTo(9, 0);
    expect(Math.abs(near.tx)).toBeGreaterThan(Math.abs(mid.tx));
    expect(Math.abs(mid.tx)).toBeGreaterThan(Math.abs(far.tx));
    expect(near.zoom).toBeGreaterThan(mid.zoom);
    expect(mid.zoom).toBeGreaterThan(far.zoom);
    expect(far.zoom).toBeCloseTo(1.04, 2);
  });

  it('elemen tanpa depth memakai default 0,3 (70% gerak kamera)', () => {
    expect(DEFAULT_DEPTH).toBe(0.3);
    expect(parse(layerTransform(html(d, 99), 'tengah')).zoom).toBeCloseTo(1.28, 2);
    expect(html(d, 99)).toContain('data-gk-depth="0.3"');
  });

  it('di frame 0 semua layer identik (kamera belum bergerak)', () => {
    const out = html(d, 0);
    for (const id of ['dekat', 'tengah', 'jauh']) expect(layerTransform(out, id)).toContain('translate(0px, 0px) scale(1) rotate(0deg)');
  });

  it('skala kanvas: geser dihitung dalam unit kanvas (outputWidth kecil → piksel proporsional)', () => {
    const big = parse(layerTransform(html(d, 99), 'dekat')).tx;
    const small = parse(layerTransform(renderToStaticMarkup(<Composition doc={d} frame={99} theme={THEME} outputWidth={500} />), 'dekat')).tx;
    expect(small / big).toBeCloseTo(0.5, 2);
  });

  it('urutan z tetap: DOM mengikuti urutan elemen, bukan depth', () => {
    const out = html(d, 50);
    expect(out.indexOf('data-gk-layer="dekat"')).toBeLessThan(out.indexOf('data-gk-layer="tengah"'));
    expect(out.indexOf('data-gk-layer="tengah"')).toBeLessThan(out.indexOf('data-gk-layer="jauh"'));
  });
});

describe('atmospheric perspective', () => {
  const atmosphere = { color: '$fog', strength: 0.6, fog: false };
  it('fogAmount: nol sampai ambang 0,5, lalu depth × strength; naik menurut depth', () => {
    expect(fogAmount(0.5, atmosphere)).toBe(0);
    expect(fogAmount(0.2, atmosphere)).toBe(0);
    expect(fogAmount(0.6, atmosphere)).toBeCloseTo(0.36, 6);
    expect(fogAmount(1, atmosphere)).toBeCloseTo(0.6, 6);
    expect(fogAmount(0.9, atmosphere)).toBeGreaterThan(fogAmount(0.7, atmosphere));
    expect(fogAmount(0.9, undefined)).toBe(0);
  });
  it('fog: true menurunkan ambang ke 0,3; strength dijepit 0..1', () => {
    expect(fogThreshold({ color: 'x', strength: 1, fog: true })).toBe(0.3);
    expect(fogAmount(0.4, { ...atmosphere, fog: true })).toBeCloseTo(0.24, 6);
    expect(fogAmount(0.4, atmosphere)).toBe(0);
    expect(fogAmount(1, { color: 'x', strength: 5 })).toBe(1);
  });

  const d = doc(scene({ atmosphere, elements: [rect('dekat', 0.1), rect('jauh', 0.9), rect('jauhlagi', 1)] }));
  it('layer jauh mendapat filter kabut; layer dekat tidak', () => {
    const out = html(d, 10);
    const step = fogStep(fogAmount(0.9, atmosphere));
    expect(layerTransform(out, 'dekat')).not.toBe('');
    expect(out).toMatch(new RegExp(`data-gk-layer="jauh"[^>]*filter:url\\(#${fogFilterId('s', step)}\\)`));
    expect(out).not.toMatch(/data-gk-layer="dekat"[^>]*filter:/);
  });

  it('filter didefinisikan dengan warna kabut tema yang diresolusi, alfa = langkah/50, ruang sRGB, hanya yang dipakai', () => {
    const out = html(d, 10);
    const s09 = fogStep(fogAmount(0.9, atmosphere));
    const s10 = fogStep(fogAmount(1, atmosphere));
    expect(s09).toBe(27);
    expect(s10).toBe(30);
    expect(out).toContain(`id="${fogFilterId('s', 27)}"`);
    expect(out).toContain(`id="${fogFilterId('s', 30)}"`);
    expect(out).not.toContain(`id="${fogFilterId('s', 5)}"`);
    expect(out).toContain('flood-color="#2A3570"');
    expect(out).toContain('flood-opacity="0.54"');
    expect(out).toContain('color-interpolation-filters="sRGB"');
    expect(usedFogSteps(scene({ elements: [rect('a', 0.1)] }).elements, atmosphere as never)).toEqual([]);
  });

  it('tanpa atmosphere: tidak ada filter maupun defs', () => {
    const out = html(doc(scene({ elements: [rect('jauh', 0.9)] })), 10);
    expect(out).not.toContain('filter:');
    expect(out).not.toContain('data-gk-fog-defs');
  });

  it('id filter unik per adegan: adegan keluar & masuk saat transisi tidak saling menimpa', () => {
    const a = scene({ atmosphere: { color: '#FF0000', strength: 1 }, elements: [rect('x', 0.8)] }, 'a');
    const b = scene({ atmosphere: { color: '#0000FF', strength: 1 }, elements: [rect('y', 0.8)], transitionIn: { type: 'crossfade', duration: 20 } }, 'b');
    const out = html(doc(a, b), 110);
    expect(out).toContain(`id="${fogFilterId('a', 40)}"`);
    expect(out).toContain(`id="${fogFilterId('b', 40)}"`);
    expect(out).toContain('flood-color="#FF0000"');
    expect(out).toContain('flood-color="#0000FF"');
  });

  it('deterministik', () => {
    expect(html(d, 33)).toBe(html(d, 33));
  });
});

describe('penanda & blur depth of field', () => {
  it('jarak = |depth − fokus| × kekuatan; blur maksimum 6 unit', () => {
    expect(dofDistance(0.9, { focusDepth: 0.3, strength: 0.5 })).toBeCloseTo(0.3, 6);
    expect(dofDistance(0.3, { focusDepth: 0.3, strength: 1 })).toBe(0);
    expect(dofDistance(0.5, undefined)).toBe(0);
    expect(dofBlurUnits(1)).toBe(6);
    expect(dofBlurUnits(2)).toBe(6);
  });

  it('look.depthOfField: layer di luar fokus ditandai dan sedikit di-blur; layer di bidang fokus bersih', () => {
    const d = doc(scene({ look: { depthOfField: { focusDepth: 0.3, strength: 1 } }, elements: [rect('fokus', 0.3), rect('jauh', 0.9)] }));
    const out = html(d, 10);
    expect(out).toMatch(/data-gk-layer="jauh"[^>]*data-gk-dof="0\.6"[^>]*filter:blur\(3\.6px\)/);
    expect(out).not.toMatch(/data-gk-layer="fokus"[^>]*data-gk-dof/);
    expect(out).not.toMatch(/data-gk-layer="fokus"[^>]*blur/);
  });

  it('tanpa look.depthOfField: tidak ada penanda maupun blur', () => {
    const out = html(doc(scene({ elements: [rect('jauh', 0.9)] })), 10);
    expect(out).not.toContain('data-gk-dof');
    expect(out).not.toContain('blur(');
  });

  it('kabut + DoF digabung dalam satu properti filter', () => {
    const d = doc(scene({ atmosphere: { color: '#FFFFFF', strength: 1 }, look: { depthOfField: { focusDepth: 0, strength: 1 } }, elements: [rect('jauh', 1)] }));
    expect(html(d, 5)).toMatch(/filter:url\(#gk-fog-s-50\) blur\(6px\)/);
  });
});
