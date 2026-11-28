import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Composition, type CompositionProps } from '../scene/Composition';
import { SHIP_SVG } from '../illustration/__fixtures__/ship';
import { bezierPoint, routeGeometry, toBeziers, type Pt } from './geometry';

const THEME = { colors: { bg: '#0C2A33', ink: '#F4EBD0', accent: '#FF9A52', primary: '#FF5E5B', surface: '#FFFFFF' }, fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' } };
const PTS: Pt[] = [[-300, 200], [-100, -100], [100, 100], [300, -200]];

describe('routeGeometry', () => {
  it('2 titik = garis lurus: panjang eksak, titik tengah eksak, sudut singgung benar', () => {
    const g = routeGeometry([[0, 0], [300, 400]]);
    expect(g.length).toBeCloseTo(500, 6);
    const mid = g.pointAt(0.5);
    expect(mid.x).toBeCloseTo(150, 6);
    expect(mid.y).toBeCloseTo(200, 6);
    expect(mid.angle).toBeCloseTo((Math.atan2(400, 300) * 180) / Math.PI, 6);
    expect(g.pointAt(0)).toMatchObject({ x: 0, y: 0 });
    expect(g.pointAt(1).x).toBeCloseTo(300, 6);
    expect(g.pointAt(-5)).toEqual(g.pointAt(0)); // dijepit
    expect(g.pointAt(9).y).toBeCloseTo(400, 6);
  });

  it('kurva halus melewati SEMUA titik kontrol (Catmull-Rom)', () => {
    const g = routeGeometry(PTS);
    const segs = toBeziers(PTS, true);
    expect(segs).toHaveLength(3);
    PTS.forEach((p, i) => {
      const seg = segs[Math.min(i, segs.length - 1)]!;
      const at = bezierPoint(seg, i === segs.length ? 1 : 0);
      expect([at.x, at.y]).toEqual([p[0], p[1]]);
    });
    expect(g.samples[0]).toMatchObject({ x: -300, y: 200, len: 0 });
    expect(g.samples.at(-1)).toMatchObject({ x: 300, y: -200 });
  });

  it('kemajuan = fraksi PANJANG BUSUR: panjang kurva sampai titik p ≈ p × total (tidak bergantung jumlah titik)', () => {
    const g = routeGeometry(PTS);
    for (const p of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      const { x, y } = g.pointAt(p);
      // ukur panjang dari awal ke (x,y) sepanjang sampel
      let acc = 0;
      for (let i = 1; i < g.samples.length; i += 1) {
        const a = g.samples[i - 1]!;
        const b = g.samples[i]!;
        if (b.len >= p * g.length) {
          acc = a.len + Math.hypot(x - a.x, y - a.y);
          break;
        }
      }
      expect(acc / g.length).toBeCloseTo(p, 3);
    }
  });

  it('titik pada kemajuan p berada TEPAT di kurva yang digambar (jarak ke Bézier padat < 0,05 unit)', () => {
    const g = routeGeometry(PTS);
    const dense: { x: number; y: number }[] = [];
    for (const b of g.segments) for (let k = 0; k <= 3000; k += 1) dense.push(bezierPoint(b, k / 3000));
    for (const p of [0.07, 0.33, 0.5, 0.81, 0.99]) {
      const at = g.pointAt(p);
      expect(Math.min(...dense.map((d) => Math.hypot(d.x - at.x, d.y - at.y)))).toBeLessThan(0.05);
    }
  });

  it('pathUpTo: p ≥ 1 = Bézier penuh; p < 1 = dipotong tepat di titik kemajuan; p = 0 hampir kosong', () => {
    const g = routeGeometry(PTS);
    expect(g.pathUpTo(1, 1)).toMatch(/^M-300 200 C[^L]+$/);
    const half = g.pathUpTo(0.5, 2);
    const end = g.pointAt(0.5);
    expect(half.startsWith('M-600 400')).toBe(true);
    expect(half.endsWith(`L${Math.round(end.x * 2 * 1e3) / 1e3} ${Math.round(end.y * 2 * 1e3) / 1e3}`)).toBe(true);
    expect(g.pathUpTo(0, 1)).toMatch(/^M-300 200 L-300 200$/);
  });

  it('input tidak cukup/sama semua titik tidak melempar', () => {
    expect(routeGeometry([]).pathUpTo(1, 1)).toBe('');
    expect(routeGeometry([[1, 1]]).pointAt(0.5)).toEqual({ x: 0, y: 0, angle: 0 });
    const same = routeGeometry([[5, 5], [5, 5]]).pointAt(0.5);
    expect(same.x).toBeCloseTo(5, 9);
    expect(same.y).toBeCloseTo(5, 9);
    expect(same.angle).toBe(0);
  });
});

const route = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'rute', type: 'route', name: 'Rute', from: 0, transform: { x: 20, y: -10 }, points: PTS, style: 'solid', ...extra }) as SceneElementData;
const traveler = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'kapal', type: 'shape', shape: 'rect', name: 'Kapal', from: 0, transform: { x: 0, y: 0, width: 40, height: 20 }, fill: '#FF0000', ...extra }) as SceneElementData;
const scene = (elements: SceneElementData[], extra: Partial<SceneData> = {}): SceneData =>
  ({ id: 's', storyboardId: 'sb', name: 's', recipe: 'map-journey', durationInFrames: 200, durationLocked: false, ambient: [], background: { kind: 'solid', color: '$bg' }, elements, ...extra }) as SceneData;
const doc = (s: SceneData, width = 1000): CompositionProps['doc'] => ({ settings: { aspect: '1:1', width, height: width, fps: 30, themeId: 'flat-2d', seed: 3 }, scenes: [s] });
const render = (s: SceneData, frame: number, over: Partial<CompositionProps> = {}, out = 1000) => {
  const warnings: string[] = [];
  return { html: renderToStaticMarkup(<Composition doc={doc(s)} frame={frame} theme={THEME} outputWidth={out} reportWarning={(m) => warnings.push(m)} {...over} />), warnings };
};
const style = (html: string, id: string) => new RegExp(`data-gk-el="${id}"[^>]*style="([^"]*)"`).exec(html)?.[1] ?? '';
const translate = (html: string, id: string) => {
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(style(html, id));
  return { x: Number(m?.[1]), y: Number(m?.[2]) };
};
const rotation = (html: string, id: string) => Number(/rotate\((-?[\d.]+)deg\)/.exec(style(html, id))?.[1] ?? 0);

describe('RouteView', () => {
  it('menggambar jalur: warna token, ketebalan, gaya solid/dashed/dotted, mulai di pusat+transform', () => {
    const solid = render(scene([route({ color: '$accent', strokeWidth: 10 })]), 5).html;
    expect(solid).toContain('stroke="#FF9A52"');
    expect(solid).toContain('stroke-width="10"');
    expect(solid).toContain('stroke-linecap="round"');
    expect(solid).not.toContain('stroke-dasharray');
    expect(translate(solid, 'rute')).toEqual({ x: 520, y: 490 }); // 500 + 20, 500 − 10
    expect(render(scene([route({ style: 'dashed', strokeWidth: 5 })]), 5).html).toContain('stroke-dasharray="13 10"');
    const dotted = render(scene([route({ style: 'dotted', strokeWidth: 5 })]), 5).html;
    expect(dotted).toContain('stroke-dasharray="0 11"');
    expect(dotted).toContain('stroke-linecap="round"');
  });

  it('progress statis memotong jalur; keyframe drawProgress menganimasikannya; draw-on juga', () => {
    const half = render(scene([route({ progress: 0.5 })]), 5).html;
    expect(half).toContain('data-gk-progress="0.5"');
    expect(half).toMatch(/ d="M[^"C]*L/);
    const kf = route({ keyframes: { drawProgress: [{ frame: 0, value: 0 }, { frame: 100, value: 1 }] } });
    expect(render(scene([kf]), 50).html).toContain('data-gk-progress="0.5"');
    expect(render(scene([kf]), 100).html).toMatch(/ d="M[^"L]*C/);
    expect(render(scene([route({ enter: { preset: 'draw-on', duration: 40 } })]), 5).html).toMatch(/data-gk-progress="0\.[0-9]+"/);
  });

  it('skala kanvas: koordinat jalur dikali px/unit', () => {
    const big = render(scene([route({ progress: 1 })]), 5, {}, 1000).html;
    const small = render(scene([route({ progress: 1 })]), 5, {}, 500).html;
    expect(big).toContain('M-300 200 C');
    expect(small).toContain('M-150 100 C');
    expect(big).toContain('data-gk-route-glow');
    expect(big).toContain('data-gk-route-endpoints');
  });
});

describe('AC T-143: traveler berada tepat di titik jalur sesuai progress (numerik)', () => {
  const geo = routeGeometry(PTS);
  const at = (p: number, out = 1000) => {
    const s = scene([route({ progress: p, traveler: 'kapal' }), traveler()]);
    const html = render(s, 10, {}, out).html;
    return { pos: translate(html, 'kapal'), rot: rotation(html, 'kapal') };
  };

  it.each([0, 0.1, 0.25, 0.5, 0.75, 1])('progress %s → posisi = pusat + transform rute + titik kurva', (p) => {
    const expected = geo.pointAt(p);
    const { pos } = at(p);
    expect(pos.x).toBeCloseTo(500 + 20 + expected.x, 2);
    expect(pos.y).toBeCloseTo(500 - 10 + expected.y, 2);
  });

  it('orientasi mengikuti tangen jalur', () => {
    for (const p of [0.1, 0.5, 0.9]) expect(at(p).rot).toBeCloseTo(geo.pointAt(p).angle, 2);
    const down = scene([route({ points: [[0, 0], [0, 400]], progress: 0.5, traveler: 'kapal' }), traveler()]);
    expect(rotation(render(down, 10).html, 'kapal')).toBe(90);
  });

  it('rotasi sendiri traveler ditambahkan ke arah singgung', () => {
    const s = scene([route({ points: [[0, 0], [400, 0]], progress: 0.5, traveler: 'kapal' }), traveler({ transform: { x: 0, y: 0, width: 40, height: 20, rotation: 30 } })]);
    expect(rotation(render(s, 10).html, 'kapal')).toBe(30);
  });

  it('traveler ikut bergerak saat progress dianimasikan (keyframe) dan mengikuti skala kanvas', () => {
    const s = scene([route({ traveler: 'kapal', keyframes: { drawProgress: [{ frame: 0, value: 0 }, { frame: 100, value: 1 }] } }), traveler()]);
    const a = translate(render(s, 10).html, 'kapal');
    const b = translate(render(s, 60).html, 'kapal');
    const c = translate(render(s, 100).html, 'kapal');
    expect(a).not.toEqual(b);
    expect(c.x).toBeCloseTo(500 + 20 + 300, 2);
    const half = translate(render(s, 60, {}, 500).html, 'kapal');
    expect(half.x).toBeCloseTo(b.x / 2, 2); // kanvas setengah → semua koordinat setengah
  });

  it('traveler berada di lapisan (depth) yang sama dengan rutenya', () => {
    const { html } = render(scene([route({ depth: 0.8, traveler: 'kapal' }), traveler({ depth: 0.1 })]), 5);
    expect(html).toMatch(/data-gk-layer="kapal" data-gk-depth="0\.8"/);
  });

  it('elemen yang bukan traveler tidak terpengaruh', () => {
    const { html } = render(scene([route({ progress: 0.5 }), traveler({ transform: { x: 77, y: 33, width: 40, height: 20 } })]), 5);
    expect(translate(html, 'kapal')).toEqual({ x: 500 + 77 - 0, y: 500 + 33 - 0 }); // tetap di posisinya sendiri
  });
});

const ornament = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'bingkai', type: 'ornament', name: 'Bingkai', from: 0, transform: { x: 0, y: 0, width: 400 }, libraryId: 'test/ship', ...extra }) as SceneElementData;

describe('OrnamentView', () => {
  const props = { svgSource: (id: string) => (id === 'test/ship' ? SHIP_SVG : undefined), assetUrl: (id: string) => (id === 'test/ship' ? 'gerak-asset://t/x.svg' : undefined) };
  it('menggambar SVG pustaka dengan warna → color + var(--p-ornament); palet tema tersedia', () => {
    const { html, warnings } = render(scene([ornament({ color: '$accent' })]), 5, props);
    expect(warnings).toEqual([]);
    expect(html).toContain('data-gk-ornament');
    expect(html).toMatch(/data-gk-ornament[^>]*style="[^"]*color:#FF9A52/);
    expect(html).toContain('--p-ornament:#FF9A52');
    expect(html).toContain('--p-primary:#FF5E5B');
    expect(html).toContain('aspect-ratio:400 / 300');
    expect(html).toContain('aria-hidden="true"');
  });

  it('warna bawaan $accent; drawOn menggambar garis lalu selesai identik dengan tanpa drawOn', () => {
    expect(render(scene([ornament()]), 5, props).html).toContain('--p-ornament:#FF9A52');
    const early = render(scene([ornament({ drawOn: true, enter: { preset: 'fade', duration: 40 } })]), 5, props).html;
    expect(early).toContain('stroke-dashoffset');
    const done = render(scene([ornament({ drawOn: true, enter: { preset: 'fade', duration: 40 } })]), 150, props).html;
    expect(done).not.toContain('stroke-dasharray');
  });

  it('aset tidak ada / markup berbahaya → penanda + peringatan', () => {
    expect(render(scene([ornament({ libraryId: 'tidak/ada' })]), 5, { svgSource: () => undefined, assetUrl: () => undefined }).html).toContain('data-gk-missing');
    const evil = render(scene([ornament()]), 5, { ...props, svgSource: () => '<svg xmlns="http://www.w3.org/2000/svg"><script>x()</script></svg>' });
    expect(evil.html).toContain('data-gk-missing');
    expect(evil.warnings.join(' ')).toContain('ditolak');
  });
});
