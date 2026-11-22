import { AMBIENT_PRESETS, type AmbientPresetData, type SceneData, type SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Composition, type CompositionProps } from '../scene/Composition';
import { hashString } from '../time/noise';
import { mixHex } from './color';
import { ambientDepth, defaultRegion, DEFAULT_AMBIENT_DEPTH, isSceneLayerPreset } from './layers';
import { ambientDelta, ELEMENT_AMBIENT, FLICKER_HZ, presetsForElement } from './targetMotion';

const THEME = { colors: { bg: '#0C2A33', ink: '#F4EBD0', accent: '#FF9A52', primary: '#2A6F97', surface: '#FFFFFF' }, fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' } };
const shape = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'perahu', type: 'shape', shape: 'rect', name: 'Perahu', from: 0, transform: { x: 0, y: 0, width: 200, height: 100 }, fill: '#FF0000', ...extra }) as SceneElementData;
const text = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'judul', type: 'text', name: 'Judul', from: 0, text: 'Halo', transform: { x: 0, y: -300, width: 600 }, style: { font: '$display', size: 100, weight: 700, color: '$ink', align: 'center' }, ...extra }) as SceneElementData;
const preset = (p: AmbientPresetData['preset'], extra: Partial<AmbientPresetData> = {}): AmbientPresetData => ({ preset: p, intensity: 0.8, ...extra });
const scene = (ambient: AmbientPresetData[], elements: SceneElementData[] = [], extra: Partial<SceneData> = {}): SceneData =>
  ({ id: 's', storyboardId: 'sb', name: 's', recipe: 'object-spotlight', durationInFrames: 400, durationLocked: false, ambient, background: { kind: 'solid', color: '$bg' }, elements, ...extra }) as SceneData;
const doc = (s: SceneData, seed = 7): CompositionProps['doc'] => ({ settings: { aspect: '1:1', width: 1000, height: 1000, fps: 30, themeId: 'flat-2d', seed }, scenes: [s] });
const render = (s: SceneData, frame: number, seed = 7) => {
  const warnings: string[] = [];
  return { html: renderToStaticMarkup(<Composition doc={doc(s, seed)} frame={frame} theme={THEME} outputWidth={1000} reportWarning={(m) => warnings.push(m)} />), warnings };
};
const style = (html: string, id: string) => new RegExp(`data-gk-el="${id}"[^>]*style="([^"]*)"`).exec(html)?.[1] ?? '';
const rotationOf = (html: string, id: string) => Number(/rotate\((-?[\d.]+)deg\)/.exec(style(html, id))?.[1] ?? 0);
const translateOf = (html: string, id: string) => {
  const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(style(html, id));
  return { x: Number(m?.[1]), y: Number(m?.[2]) };
};
const opacityOf = (html: string, id: string) => Number(/opacity:(-?[\d.]+)/.exec(style(html, id))?.[1] ?? 1);

const LAYER_PRESETS = AMBIENT_PRESETS.filter((p) => !(ELEMENT_AMBIENT as readonly string[]).includes(p));

describe('semua preset ambient (AC T-144)', () => {
  it('katalog: 18 preset dari skema, dan setiap preset punya depth bawaan', () => {
    expect(AMBIENT_PRESETS).toHaveLength(18);
    expect(Object.keys(DEFAULT_AMBIENT_DEPTH).sort()).toEqual([...AMBIENT_PRESETS].sort());
  });

  it.each(LAYER_PRESETS)('%s: dirender, berhingga, tanpa peringatan, dan berubah seiring waktu', (name) => {
    const s = scene([preset(name)]);
    const a = render(s, 10);
    expect(a.warnings).toEqual([]);
    expect(a.html).toContain(`data-gk-ambient="${name}"`);
    for (let f = 0; f < 400; f += 37) expect(render(s, f).html).not.toMatch(/NaN|Infinity/);
    expect(render(s, 200).html).not.toBe(a.html);
  });

  it.each(LAYER_PRESETS)('%s: HASH FRAME IDENTIK di dua render (deterministik, aman seek mundur)', (name) => {
    const s = scene([preset(name)]);
    const hash = (frame: number) => hashString(render(s, frame).html);
    const forward = [0, 45, 90, 180, 361].map(hash);
    const again = [0, 45, 90, 180, 361].map(hash);
    expect(again).toEqual(forward);
    expect([361, 180, 90, 45, 0].map(hash)).toEqual([...forward].reverse()); // urutan akses tidak berpengaruh
  });

  it.each(LAYER_PRESETS)('%s: seed proyek berbeda → susunan berbeda', (name) => {
    expect(render(scene([preset(name)]), 60, 1).html).not.toBe(render(scene([preset(name)]), 60, 2).html);
  });

  it('intensitas 0 tidak menggambar apa pun; intensitas tinggi menggambar lebih banyak partikel', () => {
    expect(render(scene([preset('particles-snow', { intensity: 0 })]), 10).html).not.toContain('data-gk-ambient');
    const count = (intensity: number) => (render(scene([preset('particles-snow', { intensity })]), 10).html.match(/<circle/g) ?? []).length;
    expect(count(1)).toBeGreaterThan(count(0.3));
    expect(count(0.3)).toBeGreaterThan(0);
  });

  it('jumlah struktur sesuai intensitas: gelombang 2–4 lapis, 6 berkas god-rays, awan 3–6', () => {
    const waves = (i: number) => (render(scene([preset('waves-layered', { intensity: i })]), 10).html.match(/<path/g) ?? []).length;
    expect(waves(0.01)).toBe(2);
    expect(waves(1)).toBe(4);
    expect((render(scene([preset('god-rays')]), 10).html.match(/<polygon/g) ?? []).length).toBe(6);
    const clouds = (i: number) => (render(scene([preset('clouds-drift', { intensity: i })]), 10).html.match(/<g /g) ?? []).length;
    expect(clouds(1)).toBeGreaterThan(clouds(0.1));
  });
});

describe('penempatan lapisan', () => {
  it('region menentukan kotak (pusat, ukuran) dan memotong isinya; default per preset', () => {
    const html = render(scene([preset('particles-dust', { region: { x: 100, y: -50, width: 400, height: 200 } })]), 10).html;
    expect(html).toMatch(/data-gk-ambient="particles-dust"[^>]*style="[^"]*left:400px;top:350px;width:400px;height:200px;overflow:hidden/);
    expect(defaultRegion('waves-layered', 1000, 1000)).toEqual({ x: 0, y: 310, width: 1000, height: 380 });
    expect(defaultRegion('clouds-drift', 1000, 1000)).toEqual({ x: 0, y: -225, width: 1000, height: 550 });
    expect(defaultRegion('particles-snow', 1000, 1778)).toEqual({ x: 0, y: 0, width: 1000, height: 1778 });
  });

  it('depth > 0,5 di BELAKANG elemen; ≤ 0,5 di DEPAN; urut jauh → dekat', () => {
    const html = render(scene([preset('particles-dust'), preset('clouds-drift'), preset('particles-stars'), preset('waves-layered')], [shape()]), 10).html;
    const at = (needle: string) => html.indexOf(needle);
    expect(at('data-gk-ambient="particles-stars"')).toBeLessThan(at('data-gk-ambient="clouds-drift"')); // 1,0 sebelum 0,9
    expect(at('data-gk-ambient="clouds-drift"')).toBeLessThan(at('data-gk-layer="perahu"'));
    expect(at('data-gk-layer="perahu"')).toBeLessThan(at('data-gk-ambient="waves-layered"')); // 0,35 di depan
    expect(at('data-gk-ambient="waves-layered"')).toBeLessThan(at('data-gk-ambient="particles-dust"')); // 0,35 sebelum 0,2
  });

  it('depth bisa ditimpa; lapisan ambient ikut parallax kamera (bintang di horizon tidak bergeser)', () => {
    expect(ambientDepth(preset('particles-dust', { depth: 0.9 }))).toBe(0.9);
    const s = scene([preset('particles-stars'), preset('particles-dust')], [shape()], { camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 99, x: 100, y: 0, zoom: 1.4 }] } });
    const html = render(s, 99).html;
    const layer = (id: string) => new RegExp(`data-gk-layer="${id}"[^>]*style="[^"]*transform:([^;"]+)`).exec(html)?.[1];
    expect(layer('ambient-0')).toContain('translate(0px, 0px) scale(1) rotate(0deg)'); // depth 1
    expect(layer('ambient-1')).not.toContain('translate(0px, 0px)'); // depth 0,2: ikut kamera
  });

  it('lapisan ambient berkabut seperti elemen sejauh depth-nya', () => {
    const s = scene([preset('clouds-drift')], [], { atmosphere: { color: '#2A3570', strength: 0.8 } });
    expect(render(s, 10).html).toMatch(/data-gk-layer="ambient-0"[^>]*filter:url\(#gk-fog-s-/);
  });

  it('preset elemen (sway/bob/breathe/light-flicker dengan target) tidak membuat lapisan; flicker tanpa target = overlay', () => {
    const html = render(scene([preset('sway', { target: 'perahu' }), preset('light-flicker', { target: 'perahu' }), preset('light-flicker')], [shape()]), 10).html;
    expect(html).not.toContain('data-gk-ambient="sway"');
    expect((html.match(/data-gk-ambient="light-flicker"/g) ?? []).length).toBe(1);
    expect(isSceneLayerPreset(preset('light-flicker'))).toBe(true);
    expect(isSceneLayerPreset(preset('light-flicker', { target: 'x' }))).toBe(false);
    expect(isSceneLayerPreset(preset('sway'))).toBe(false);
  });
});

describe('gerak ambient pada elemen (sway/bob/breathe/light-flicker)', () => {
  it('ambientDelta: batas amplitudo, skala dengan intensitas, deterministik', () => {
    for (let t = 0; t < 20; t += 0.13) {
      expect(Math.abs(ambientDelta('sway', t, 1, 5).rotation)).toBeLessThanOrEqual(4.001);
      expect(Math.abs(ambientDelta('bob', t, 1, 5).dy)).toBeLessThanOrEqual(10.001);
      expect(ambientDelta('breathe', t, 1, 5).scale).toBeGreaterThanOrEqual(0.98);
      expect(ambientDelta('breathe', t, 1, 5).scale).toBeLessThanOrEqual(1.02);
      const o = ambientDelta('light-flicker', t, 1, 5).opacity;
      expect(o).toBeGreaterThanOrEqual(0.6);
      expect(o).toBeLessThanOrEqual(1);
    }
    expect(ambientDelta('sway', 1.3, 0.5, 5).rotation).toBeCloseTo(ambientDelta('sway', 1.3, 1, 5).rotation / 2, 9);
    const none = ambientDelta('bob', 2, 0, 5);
    expect(Math.abs(none.dy)).toBe(0); // (-0 atau +0)
    expect(Math.abs(none.rotation)).toBe(0);
    expect([none.scale, none.opacity]).toEqual([1, 1]);
    expect(ambientDelta('sway', 1.3, 1, 5)).toEqual(ambientDelta('sway', 1.3, 1, 5));
    expect(ambientDelta('sway', 1.3, 1, 5)).not.toEqual(ambientDelta('sway', 1.3, 1, 6));
  });

  it('light-flicker tidak melebihi laju aman: ≤ 2,5 Hz dan perubahan antar-frame kecil (WCAG 2.3.1)', () => {
    expect(FLICKER_HZ).toBeLessThan(3);
    let reversals = 0;
    let worst = 0;
    let prev = ambientDelta('light-flicker', 0, 1, 9).opacity;
    let dir = 0;
    for (let f = 1; f < 300; f += 1) {
      const cur = ambientDelta('light-flicker', f / 30, 1, 9).opacity;
      worst = Math.max(worst, Math.abs(cur - prev));
      const d = Math.sign(cur - prev);
      if (d !== 0 && dir !== 0 && d !== dir) reversals += 1;
      if (d !== 0) dir = d;
      prev = cur;
    }
    expect(worst).toBeLessThan(0.08);
    expect(reversals / 10).toBeLessThanOrEqual(6); // 10 detik: ≤ 6 pembalikan arah per detik (≈ 3 Hz)
  });

  it('target menggerakkan elemen: rotasi sway berubah seiring waktu dan selalu dalam batas', () => {
    const s = scene([preset('sway', { target: 'perahu', intensity: 1 })], [shape()]);
    const rots = [0, 20, 40, 60, 80].map((f) => rotationOf(render(s, f).html, 'perahu'));
    expect(new Set(rots).size).toBeGreaterThan(3);
    for (const r of rots) expect(Math.abs(r)).toBeLessThanOrEqual(4.001);
    expect(rotationOf(render(scene([], [shape()]), 40).html, 'perahu')).toBe(0);
  });

  it('bob menggeser y; breathe menskalakan', () => {
    const bob = scene([preset('bob', { target: 'perahu', intensity: 1 })], [shape()]);
    const ys = [0, 15, 30, 45].map((f) => translateOf(render(bob, f).html, 'perahu').y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(5);
    const breathe = scene([preset('breathe', { target: 'perahu', intensity: 1 })], [shape()]);
    const scales = [0, 25, 50].map((f) => Number(/scale\(([\d.]+)\)/.exec(style(render(breathe, f).html, 'perahu'))?.[1] ?? 1));
    expect(new Set(scales).size).toBeGreaterThan(1);
  });

  it('light-flicker dengan target memodulasi opasitas elemen itu saja', () => {
    const s = scene([preset('light-flicker', { target: 'perahu', intensity: 1 })], [shape(), shape({ id: 'lain' })]);
    const ops = [0, 7, 19, 33, 52].map((f) => opacityOf(render(s, f).html, 'perahu'));
    expect(new Set(ops).size).toBeGreaterThan(2);
    for (const o of ops) expect(o).toBeGreaterThanOrEqual(0.6);
    expect(opacityOf(render(s, 19).html, 'lain')).toBe(1);
  });

  it('tanpa target: hanya elemen dekoratif yang bergerak (bukan teks)', () => {
    const s = scene([preset('sway', { intensity: 1 })], [shape(), text()]);
    const html = render(s, 25).html;
    expect(rotationOf(html, 'perahu')).not.toBe(0);
    expect(rotationOf(html, 'judul')).toBe(0);
    const all = [shape(), text()];
    expect(presetsForElement(all[0]!, [preset('sway')])).toHaveLength(1);
    expect(presetsForElement(all[1]!, [preset('sway')])).toHaveLength(0);
    expect(presetsForElement(all[0]!, [preset('light-flicker')])).toHaveLength(0); // flicker tanpa target = overlay
    expect(presetsForElement(all[0]!, [preset('sway', { target: 'lain' })])).toHaveLength(0);
    expect(presetsForElement(all[0]!, [preset('particles-snow')])).toHaveLength(0);
  });

  it('wajah yang menempel ikut bergerak bersama target yang bob (offset tetap)', () => {
    const face = { id: 'wajah', type: 'face', name: 'w', from: 0, attachTo: 'perahu', anchor: [0.5, 0.5], expression: 'happy', transform: { x: 0, y: 0 } } as SceneElementData;
    const s = scene([preset('bob', { target: 'perahu', intensity: 1 })], [shape(), face]);
    const rel = [0, 11, 22, 33].map((f) => {
      const html = render(s, f).html;
      return translateOf(html, 'wajah').y - translateOf(html, 'perahu').y;
    });
    for (const r of rel) expect(r).toBeCloseTo(rel[0]!, 2);
    const targetYs = [0, 11, 22, 33].map((f) => translateOf(render(s, f).html, 'perahu').y);
    expect(new Set(targetYs.map((y) => Math.round(y * 100))).size).toBeGreaterThan(1);
  });
});

describe('mixHex', () => {
  it('campuran linear, huruf besar, dan warna tak terbaca dikembalikan apa adanya', () => {
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(mixHex('#FF0000', '#0000FF', 0)).toBe('#FF0000');
    expect(mixHex('#FF0000', '#0000FF', 1)).toBe('#0000FF');
    expect(mixHex('$accent', '#0000FF', 0.5)).toBe('$accent');
    expect(mixHex('#FF0000', '#0000FF', 9)).toBe('#0000FF');
  });
});
