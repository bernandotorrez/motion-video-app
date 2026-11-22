import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { elementState } from '../animate/element';
import { Composition, type CompositionProps } from '../scene/Composition';
import { attachPoint } from './attach';
import { BLINK_CYCLE, BLINK_DURATION, blinkAmount, breathScale, talkOpenness } from './blink';
import { attachedState } from './FaceView';
import { EXPRESSION_PRESETS, faceSpec } from './faceSpec';

const THEME = { colors: { bg: '#0C2A33', ink: '#2B2350', accent: '#FFD23F' }, fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' } };
const circle = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'moon', type: 'shape', shape: 'circle', name: 'Bulan', from: 0, transform: { x: 0, y: 0, width: 400, height: 400 }, fill: '#FFD166', ...extra }) as SceneElementData;
const face = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'wajah', type: 'face', name: 'Wajah', from: 0, transform: { x: 0, y: 0 }, attachTo: 'moon', anchor: [0.5, 0.5], expression: 'happy', ...extra }) as SceneElementData;
const scene = (elements: SceneElementData[], extra: Partial<SceneData> = {}): SceneData =>
  ({ id: 's', storyboardId: 'sb', name: 's', recipe: 'object-spotlight', durationInFrames: 200, durationLocked: false, ambient: [], background: { kind: 'solid', color: '$bg' }, elements, ...extra }) as SceneData;
const doc = (s: SceneData, seed = 7): CompositionProps['doc'] => ({ settings: { aspect: '1:1', width: 1000, height: 1000, fps: 30, themeId: 'flat-2d', seed }, scenes: [s] });
const render = (s: SceneData, frame: number, over: Partial<CompositionProps> = {}, seed = 7) => {
  const warnings: string[] = [];
  const html = renderToStaticMarkup(<Composition doc={doc(s, seed)} frame={frame} theme={THEME} outputWidth={1000} reportWarning={(m) => warnings.push(m)} {...over} />);
  return { html, warnings };
};
const style = (html: string, id: string) => new RegExp(`data-gk-el="${id}"[^>]*style="([^"]*)"`).exec(html)?.[1] ?? '';
const translate = (html: string, id: string) => {
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(style(html, id));
  return { x: Number(m?.[1]), y: Number(m?.[2]) };
};
const num = (html: string, id: string, prop: string) => Number(new RegExp(`${prop}:(-?[\\d.]+)`).exec(style(html, id))?.[1]);

describe('faceSpec', () => {
  it('7 ekspresi preset memiliki bentuk yang khas', () => {
    expect(Object.keys(EXPRESSION_PRESETS).sort()).toEqual(['cool', 'curious', 'excited', 'happy', 'surprised', 'wink', 'worried']);
    expect(faceSpec({ expression: 'excited' })).toMatchObject({ eyes: 'star', mouth: 'open', cheeks: true });
    expect(faceSpec({ expression: 'surprised' })).toMatchObject({ eyes: 'oval', mouth: 'o', brows: true });
    expect(faceSpec({ expression: 'wink' })).toMatchObject({ winkRight: true });
    expect(faceSpec({ expression: 'worried' })).toMatchObject({ frown: true, brows: true });
    expect(faceSpec({ expression: 'cool' }).accessory).toBe('sunglasses');
    expect(faceSpec({ expression: 'surprised' }).eyeScale).toBeGreaterThan(faceSpec({ expression: 'happy' }).eyeScale);
  });

  it('properti elemen menimpa preset ekspresi', () => {
    expect(faceSpec({ expression: 'happy', eyes: 'star', mouth: 'o', brows: true, cheeks: false, accessory: 'hat' })).toMatchObject({ eyes: 'star', mouth: 'o', brows: true, cheeks: false, accessory: 'hat' });
    expect(faceSpec({ expression: 'cool', accessory: 'none' }).accessory).toBe('none');
  });
});

describe('blinkAmount — kedip ber-seed', () => {
  const sample = (seed: number, secs = 60) => Array.from({ length: secs * 100 }, (_, i) => blinkAmount(i / 100, seed));

  it('deterministik: seed + waktu sama → nilai sama (termasuk seek mundur)', () => {
    expect(blinkAmount(12.34, 5)).toBe(blinkAmount(12.34, 5));
    const forward = sample(5, 20);
    const again = sample(5, 20);
    expect(again).toEqual(forward);
  });

  it('rentang 0..1, tidak ada sebelum waktu 0, dan mencapai tertutup penuh', () => {
    expect(blinkAmount(-1, 5)).toBe(0);
    const v = sample(5);
    expect(Math.min(...v)).toBe(0);
    expect(Math.max(...v)).toBeGreaterThan(0.95);
    expect(Math.max(...v)).toBeLessThanOrEqual(1);
  });

  it('frekuensi wajar: ≈ 1 kedipan per siklus 3,4 dtk (+ sebagian ganda); lama tiap kedipan ≤ 0,14 dtk', () => {
    const v = sample(11, 120);
    let blinks = 0;
    let longest = 0;
    let run = 0;
    for (const x of v) {
      if (x > 0) run += 1;
      else {
        if (run > 0) blinks += 1;
        longest = Math.max(longest, run);
        run = 0;
      }
    }
    const cycles = 120 / BLINK_CYCLE;
    expect(blinks).toBeGreaterThanOrEqual(Math.floor(cycles * 0.9));
    expect(blinks).toBeLessThanOrEqual(Math.ceil(cycles * 1.4));
    expect(longest / 100).toBeLessThanOrEqual(BLINK_DURATION + 0.011);
  });

  it('seed berbeda → waktu kedip berbeda (wajah tidak berkedip serempak)', () => {
    const a = sample(1, 30);
    const b = sample(2, 30);
    expect(a).not.toEqual(b);
    const startA = a.findIndex((x) => x > 0);
    const startB = b.findIndex((x) => x > 0);
    expect(startA).not.toBe(startB);
  });

  it('breathScale: 1 ± 1,2%, dan fase tergantung seed', () => {
    for (let t = 0; t < 10; t += 0.3) expect(Math.abs(breathScale(t, 3) - 1)).toBeLessThanOrEqual(0.0121);
    expect(breathScale(0, 1)).not.toBe(breathScale(0, 2));
  });
});

describe('talkOpenness', () => {
  it('pola semu: 0..1, deterministik, bergerak ±5 Hz, ada jeda', () => {
    const v = Array.from({ length: 600 }, (_, i) => talkOpenness(i / 100, 9));
    expect(Math.min(...v)).toBe(0);
    expect(Math.max(...v)).toBeLessThanOrEqual(1);
    expect(Math.max(...v)).toBeGreaterThan(0.6);
    expect(v.filter((x) => x > 0.05).length).toBeGreaterThan(200);
    expect(v.filter((x) => x < 0.1).length).toBeGreaterThan(30);
    expect(Array.from({ length: 600 }, (_, i) => talkOpenness(i / 100, 9))).toEqual(v);
    expect(talkOpenness(-1, 9)).toBe(0);
  });

  it('amplitudo VO (level) menggantikan pola semu dan dijepit 0..1', () => {
    expect(talkOpenness(3, 9, 0.4)).toBe(0.4);
    expect(talkOpenness(3, 9, 5)).toBe(1);
    expect(talkOpenness(3, 9, -2)).toBe(0);
    expect(talkOpenness(3, 9, 0)).toBe(0);
  });
});

describe('attachPoint', () => {
  const base = { x: 100, y: 50, scale: 1, rotation: 0, width: 200, height: 100, anchor: [0.5, 0.5] as const };
  it('titik di kotak target → koordinat kanvas', () => {
    expect(attachPoint(base, [0.5, 0.5])).toEqual({ x: 100, y: 50 });
    expect(attachPoint(base, [1, 0.5])).toEqual({ x: 200, y: 50 });
    expect(attachPoint(base, [0.5, 0])).toEqual({ x: 100, y: 0 });
  });
  it('skala dan rotasi target ikut diterapkan (urutan sama dengan boxStyle)', () => {
    expect(attachPoint({ ...base, scale: 2 }, [1, 0.5])).toEqual({ x: 300, y: 50 });
    const r = attachPoint({ ...base, rotation: 90 }, [1, 0.5]);
    expect(r.x).toBeCloseTo(100, 6);
    expect(r.y).toBeCloseTo(150, 6);
  });
  it('anchor target non-tengah menggeser titik acuan', () => {
    expect(attachPoint({ ...base, anchor: [0, 0] }, [0, 0])).toEqual({ x: 100, y: 50 });
    expect(attachPoint({ ...base, anchor: [0, 0] }, [1, 1])).toEqual({ x: 300, y: 150 });
  });
});

describe('FaceView — warna', () => {
  it('garis wajah memakai token tema `outline`, bukan `ink` (ink = warna teks, terang di tema gelap)', () => {
    const s = scene([circle(), face()]);
    const dflt = render(s, 5).html;
    expect(dflt).toContain('fill="#2B2350"');
    const themed = renderToStaticMarkup(<Composition doc={doc(s)} frame={5} theme={{ ...THEME, colors: { ...THEME.colors, ink: '#F4EBD0', outline: '#101010' } }} outputWidth={1000} />);
    expect(themed).toContain('fill="#101010"');
    expect(themed).not.toContain('fill="#F4EBD0"');
  });
});

describe('FaceView — AC T-142', () => {
  it('wajah MENEMPEL: offset ke target konstan saat target digeser (slide) dan diperbesar (pop)', () => {
    const s = scene([circle({ enter: { preset: 'slide', duration: 30, params: { direction: 'left', distance: 500 } } }), face({ anchor: [0.5, 0.4] })]);
    const relative = (f: number) => {
      const { html } = render(s, f);
      return { dx: translate(html, 'wajah').x - translate(html, 'moon').x, dy: translate(html, 'wajah').y - translate(html, 'moon').y, tx: translate(html, 'moon').x };
    };
    const a = relative(2);
    const b = relative(15);
    const c = relative(60);
    expect(a.tx).not.toBe(c.tx); // targetnya memang bergerak
    expect(a.tx).not.toBe(b.tx);
    for (const r of [a, b, c]) {
      expect(r.dx).toBeCloseTo(0, 3); // anchor x 0,5 → tepat di tengah horizontal target
      expect(r.dy).toBeCloseTo(-40, 3); // (0,4−0,5) × 400
    }
  });

  it('skala target (pop) ikut: jarak wajah dari pusat target & skala wajah mengikuti', () => {
    const s = scene([circle({ enter: { preset: 'pop', duration: 30, params: { scaleFrom: 0.2 } } }), face({ anchor: [0.8, 0.5] })]);
    const early = render(s, 3).html;
    const late = render(s, 90).html;
    const dxEarly = translate(early, 'wajah').x - translate(early, 'moon').x;
    const dxLate = translate(late, 'wajah').x - translate(late, 'moon').x;
    expect(dxLate).toBeCloseTo(0.3 * 400, 3); // skala 1
    expect(dxEarly).toBeLessThan(dxLate);
    const scaleOf = (html: string, id: string) => Number(/scale\(([\d.]+)\)/.exec(style(html, id))?.[1] ?? 1);
    expect(dxEarly / dxLate).toBeCloseTo(scaleOf(early, 'moon'), 2);
    expect(scaleOf(early, 'wajah')).toBeCloseTo(scaleOf(early, 'moon'), 3);
  });

  it('rotasi target diwariskan wajah', () => {
    const s = scene([circle({ keyframes: { rotation: [{ frame: 0, value: 0 }, { frame: 100, value: 40 }] } }), face()]);
    const html = render(s, 100).html;
    expect(style(html, 'wajah')).toContain('rotate(40deg)');
  });

  it('depth wajah = depth target (parallax & kabut sama), walau depth wajah sendiri berbeda', () => {
    const { html } = render(scene([circle({ depth: 0.9 }), face({ depth: 0.1 })]), 10);
    expect(html).toMatch(/data-gk-layer="wajah" data-gk-depth="0\.9"/);
    expect(html).toMatch(/data-gk-layer="moon" data-gk-depth="0\.9"/);
  });

  it('kamera push-in menggerakkan wajah dan target sama persis', () => {
    const s = scene([circle({ depth: 0.2 }), face()], { camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 99, x: 80, y: 0, zoom: 1.3 }] } });
    const html = render(s, 99).html;
    const layer = (id: string) => new RegExp(`data-gk-layer="${id}"[^>]*style="[^"]*transform:([^;"]+)`).exec(html)?.[1];
    expect(layer('wajah')).toBe(layer('moon'));
  });

  it('opasitas = opasitas target × wajah; target belum/tidak lagi tampil → wajah tersembunyi', () => {
    const fading = scene([circle({ enter: { preset: 'fade', duration: 40 } }), face()]);
    const html = render(fading, 10).html;
    expect(num(html, 'wajah', 'opacity')).toBeCloseTo(num(html, 'moon', 'opacity'), 3);
    expect(num(html, 'wajah', 'opacity')).toBeLessThan(0.8);
    const later = render(scene([circle({ from: 50 }), face({ from: 0 })]), 10).html;
    expect(style(later, 'wajah')).toContain('visibility:hidden');
  });

  it('ukuran default = 50% sisi terpendek target; transform.width menimpa', () => {
    expect(num(render(scene([circle(), face()]), 5).html, 'wajah', 'width')).toBe(200);
    expect(num(render(scene([circle(), face({ transform: { x: 0, y: 0, width: 120 } })]), 5).html, 'wajah', 'width')).toBe(120);
  });

  it('target tidak ada / target adalah wajah lain → penanda + peringatan, tanpa crash', () => {
    const a = render(scene([face({ attachTo: 'hantu' })]), 5);
    expect(a.html).toContain('data-gk-missing');
    expect(a.warnings.join(' ')).toContain('hantu');
    const b = render(scene([circle(), face({ id: 'w1' }), face({ id: 'w2', attachTo: 'w1' })]), 5);
    expect(b.warnings.join(' ')).toContain('w1');
  });

  it('kedip deterministik per seed: seed sama → markup identik; seed berbeda → kedip di waktu berbeda', () => {
    const s = scene([circle(), face()]);
    const frames = Array.from({ length: 150 }, (_, i) => i);
    const closedAt = (seed: number) => frames.filter((f) => /<circle[^>]*transform="translate\(-20 -6\) scale\(1 0\.\d+\)"/.test(render(s, f, {}, seed).html));
    const a = closedAt(1);
    expect(a.length).toBeGreaterThan(0);
    expect(closedAt(1)).toEqual(a);
    expect(closedAt(2)).not.toEqual(a);
    expect(render(s, 20, {}, 1).html).toBe(render(s, 20, {}, 1).html);
  });

  it('bentuk per ekspresi: bintang, wink, kacamata hitam, topi, alis, pipi', () => {
    const html = (extra: Record<string, unknown>) => render(scene([circle(), face(extra)]), 10).html;
    expect(html({ expression: 'excited' })).toContain('<polygon');
    expect(html({ expression: 'wink' })).toMatch(/<path d="M13 -4 Q20 -15 27 -4"/);
    expect(html({ expression: 'cool' })).toContain('<rect x="-31"');
    expect(html({ accessory: 'hat' })).toContain('points="-22,-36 0,-76 22,-36"');
    expect(html({ expression: 'worried' })).toMatch(/M-27 [\d.-]+ L-13/);
    expect(html({ expression: 'happy' })).toContain('rx="8" ry="5"');
    expect(html({ expression: 'surprised' })).toContain('rx="6" ry="8"'); // mulut o
    expect(html({ cheeks: false })).not.toContain('rx="8" ry="5"');
  });

  it('talking: mulut bergerak mengikuti pola ber-seed; tanpa talking mulut tetap senyum', () => {
    const talk = scene([circle(), face({ talking: true })]);
    const mouths = new Set<string>();
    for (let f = 0; f < 60; f += 3) mouths.add(/<path d="(M-12 15[^"]*)"/.exec(render(talk, f).html)?.[1] ?? 'none');
    expect(mouths.size).toBeGreaterThan(3);
    const quiet = new Set<string>();
    for (let f = 0; f < 60; f += 3) quiet.add(/<path d="(M-14 14 Q0 28 14 14)"/.exec(render(scene([circle(), face()]), f).html)?.[1] ?? 'none');
    expect([...quiet]).toEqual(['M-14 14 Q0 28 14 14']);
  });

  it('talking mengikuti amplitudo VO (voiceLevel) bila tersedia', () => {
    const s = scene([circle(), face({ talking: true })]);
    expect(render(s, 10, { voiceLevel: () => 1 }).html).toContain('M-12 15 Q0 39 12 15 Z');
    expect(render(s, 10, { voiceLevel: () => 0 }).html).toContain('M-12 15 L12 15');
  });

  it('dekoratif (aria-hidden) kecuali diberi a11yLabel', () => {
    expect(render(scene([circle(), face()]), 5).html).toMatch(/data-gk-face="" data-gk-attach="moon" data-gk-expression="happy" aria-hidden="true"/);
    expect(render(scene([circle(), face({ a11yLabel: 'Bulan tersenyum' })]), 5).html).toContain('aria-label="Bulan tersenyum"');
  });

  it('deterministik (frame sama → HTML sama)', () => {
    const s = scene([circle({ enter: { preset: 'pop', duration: 20 } }), face({ talking: true })]);
    expect(render(s, 33).html).toBe(render(s, 33).html);
    expect(render(s, 33).html).not.toBe(render(s, 34).html);
  });
});

describe('attachedState', () => {
  it('menggabungkan keadaan target dan wajah', () => {
    const own = elementState(face(), { frame: 10, sceneDuration: 100, fps: 30, seed: 1 });
    const target = elementState(circle({ transform: { x: 0, y: 0, width: 100, height: 100, scale: 2, rotation: 30, opacity: 0.5 } }), { frame: 10, sceneDuration: 100, fps: 30, seed: 1 });
    const out = attachedState(own, target, { x: 10, y: 20 }, 50);
    expect(out).toMatchObject({ x: 10 + own.x, y: 20 + own.y, scale: 2 * own.scale, rotation: 30 + own.rotation, width: 50, height: 50 });
    expect(out.opacity).toBeCloseTo(0.5 * own.opacity, 6);
  });
});
