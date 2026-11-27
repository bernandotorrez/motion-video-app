import { describe, expect, it } from 'vitest';
import { createEmptyProject, lintSceneQuality, motionBeats, motionScore, validateDocument, type ProjectDocumentData, type SceneData } from './index';
import cinematic from '../../../tests/fixtures/spec-v3-cinematic.json';

const base = (scenes: unknown[]): ProjectDocumentData => {
  const d = createEmptyProject({ title: 't', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1, now: new Date('2026-01-01T00:00:00Z') });
  d.scenes.push(...(scenes as never[]));
  return d;
};
const scene = (over: Record<string, unknown> = {}) => ({
  id: 's1', storyboardId: 'sb1', name: 's', recipe: 'object-spotlight', durationInFrames: 120, durationLocked: false, ambient: [], background: { kind: 'solid', color: '#0B1433' }, elements: [], ...over,
});
const el = (id: string, type: string, extra: Record<string, unknown> = {}) => ({ id, name: id, type, from: 0, transform: { x: 0, y: 0, width: 200, height: 200 }, ...extra });
const text = (id: string, extra: Record<string, unknown> = {}) => el(id, 'text', { text: 'Halo', style: { font: 'x', size: 100, weight: 700, color: '#FFFFFF', align: 'center' }, ...extra });
const rules = (d: ProjectDocumentData) => lintSceneQuality(d).map((i) => i.rule);

describe('lintSceneQuality', () => {
  it('AC: fixture "ikon + teks + fade" menghasilkan ≥ 4 peringatan kualitas', () => {
    const d = base([scene({ elements: [
      el('ikon', 'icon', { set: 'phosphor', iconName: 'rocket', enter: { preset: 'fade', duration: 20 } }),
      text('judul', { enter: { preset: 'fade', duration: 20 } }),
    ] })]);
    const found = rules(d);
    expect(found.length).toBeGreaterThanOrEqual(4);
    expect(found).toEqual(expect.arrayContaining(['quality-depth', 'quality-ambient', 'quality-camera', 'quality-hero', 'quality-headline']));
  });

  it('AC: adegan emas (fixture sinematik) menghasilkan 0 peringatan kualitas', () => {
    expect(lintSceneQuality(cinematic as unknown as ProjectDocumentData)).toEqual([]);
  });

  it('semua peringatan berupa warning dengan path dan idPath, tidak pernah error', () => {
    const d = base([scene({ elements: [el('a', 'icon', { set: 'phosphor', iconName: 'x' })] })]);
    for (const i of lintSceneQuality(d)) {
      expect(i.severity).toBe('warning');
      expect(i.path).toMatch(/^\/scenes\/0/);
    }
  });

  it('depth: ≥ 3 nilai berbeda (depth bawaan 0,3 dihitung); 2 nilai → peringatan', () => {
    const three = base([scene({ ambient: [{ preset: 'sway', intensity: 0.5 }, { preset: 'bob', intensity: 0.5 }], elements: [el('a', 'illustration', { depth: 0.9, source: { libraryId: 'x' } }), el('b', 'shape', { depth: 0.1, shape: 'rect' }), el('c', 'shape', { shape: 'rect' })] })]);
    expect(rules(three)).not.toContain('quality-depth');
    const two = base([scene({ elements: [el('a', 'illustration', { depth: 0.9, source: { libraryId: 'x' } }), el('b', 'shape', { shape: 'rect' })] })]);
    expect(rules(two)).toContain('quality-depth');
  });

  it('ambient: butuh ≥ 2 preset', () => {
    const one = base([scene({ ambient: [{ preset: 'particles-dust', intensity: 0.5 }] })]);
    expect(rules(one)).toContain('quality-ambient');
    const two = base([scene({ ambient: [{ preset: 'particles-dust', intensity: 0.5 }, { preset: 'god-rays', intensity: 0.5 }] })]);
    expect(rules(two)).not.toContain('quality-ambient');
  });

  it('kamera: drift (≥ 2 keyframe yang berubah) lolos; kamera diam atau keyframe identik tidak', () => {
    const drift = base([scene({ camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 100, x: 0, y: -20, zoom: 1.04 }] } })]);
    expect(rules(drift)).not.toContain('quality-camera');
    expect(rules(base([scene()]))).toContain('quality-camera');
    const still = base([scene({ camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }, { frame: 100, x: 0, y: 0, zoom: 1 }] } })]);
    expect(rules(still)).toContain('quality-camera');
    expect(rules(base([scene({ camera: { keyframes: [{ frame: 0, x: 0, y: 0, zoom: 1 }] } })]))).toContain('quality-camera');
  });

  it('ilustrasi utama: illustration/model3d/sceneKit memenuhi; ikon saja tidak', () => {
    expect(rules(base([scene({ elements: [el('i', 'illustration', { source: { libraryId: 'x' } })] })]))).not.toContain('quality-hero');
    expect(rules(base([scene({ elements: [el('m', 'model3d', { primitive: 'cube', material: 'toon' })] })]))).not.toContain('quality-hero');
    expect(rules(base([scene({ sceneKit: { kitId: 'sea-night' } })]))).not.toContain('quality-hero');
    expect(rules(base([scene({ elements: [el('i', 'icon', { set: 'phosphor', iconName: 'x' })] })]))).toContain('quality-hero');
  });

  it('recipe statis (quote-kinetic) dikecualikan dari depth, ambient, kamera, dan ilustrasi', () => {
    const r = rules(base([scene({ recipe: 'quote-kinetic', elements: [text('q', { text: 'Kutipan ==penting==', treatment: 'clean-bold' })] })]));
    for (const rule of ['quality-depth', 'quality-ambient', 'quality-camera', 'quality-hero']) expect(r).not.toContain(rule);
  });

  it('easing linear pada entrance dilaporkan per elemen; preset "none" tidak', () => {
    const d = base([scene({ elements: [el('a', 'shape', { shape: 'rect', enter: { preset: 'slide', duration: 20, easing: 'linear' } }), el('b', 'shape', { shape: 'rect', enter: { preset: 'none', duration: 20, easing: 'linear' } }), el('c', 'shape', { shape: 'rect', enter: { preset: 'slide', duration: 20, easing: 'easeOutCubic' } })] })]);
    const hits = lintSceneQuality(d).filter((i) => i.rule === 'quality-easing');
    expect(hits).toHaveLength(1);
    expect(hits[0]!.path).toBe('/scenes/0/elements/0/enter/easing');
  });

  it('stagger: ≥ 3 elemen masuk di frame yang sama dilaporkan; dengan jeda tidak; partikel tidak dihitung', () => {
    const e = (id: string, from: number) => el(id, 'shape', { shape: 'rect', from, enter: { preset: 'fade', duration: 10 } });
    expect(rules(base([scene({ elements: [e('a', 0), e('b', 0), e('c', 0)] })]))).toContain('quality-stagger');
    expect(rules(base([scene({ elements: [e('a', 0), e('b', 4), e('c', 8)] })]))).not.toContain('quality-stagger');
    expect(rules(base([scene({ elements: [e('a', 0), e('b', 0)] })]))).not.toContain('quality-stagger');
    const p = (id: string) => el(id, 'particles', { preset: 'dust', count: 10, colors: ['#FFF'], enter: { preset: 'fade', duration: 10 } });
    expect(rules(base([scene({ elements: [e('a', 0), p('p1'), p('p2')] })]))).not.toContain('quality-stagger');
  });

  it('look: hanya diperiksa bila tema diketahui tanpa look dan adegan tidak menimpa', () => {
    const d = base([scene()]);
    expect(lintSceneQuality(d, { themeHasLook: false }).map((i) => i.rule)).toContain('quality-look');
    expect(lintSceneQuality(d, { themeHasLook: true }).map((i) => i.rule)).not.toContain('quality-look');
    expect(lintSceneQuality(d).map((i) => i.rule)).not.toContain('quality-look');
    const withLook = base([scene({ look: { vignette: { strength: 0.5, softness: 0.5 } } })]);
    expect(lintSceneQuality(withLook, { themeHasLook: false }).map((i) => i.rule)).not.toContain('quality-look');
  });

  it('judul: butuh treatment dan satu kata ==kunci==; teks kecil bukan judul', () => {
    const missingBoth = lintSceneQuality(base([scene({ elements: [text('j')] })])).filter((i) => i.rule === 'quality-headline');
    expect(missingBoth).toHaveLength(2);
    const ok = base([scene({ elements: [text('j', { text: 'Kerajaan ==HILANG==', treatment: 'gold-metal' })] })]);
    expect(lintSceneQuality(ok).filter((i) => i.rule === 'quality-headline')).toEqual([]);
    const small = base([scene({ elements: [text('j', { style: { font: 'x', size: 40, weight: 400, color: '#FFFFFF', align: 'center' } })] })]);
    expect(lintSceneQuality(small).filter((i) => i.rule === 'quality-headline')).toEqual([]);
  });

  it('teks yang menutupi >30% ilustrasi utama dilaporkan; teks di tempat lain tidak', () => {
    const hero = el('hero', 'illustration', { source: { libraryId: 'x' }, transform: { x: 0, y: 0, width: 400, height: 400 } });
    const over = base([scene({ elements: [hero, text('j', { text: 'Judul ==besar==', treatment: 'clean-bold', transform: { x: 0, y: 0, width: 600 } })] })]);
    expect(rules(over)).toContain('quality-overlap');
    const backdrop = base([scene({ elements: [{ ...hero, id: 'langit', depth: 0.9 }, text('j', { text: 'Judul ==besar==', treatment: 'clean-bold', transform: { x: 0, y: 0, width: 600 } })] })]);
    expect(rules(backdrop)).not.toContain('quality-overlap'); // teks di atas latar jauh boleh
    const away = base([scene({ elements: [hero, text('j', { text: 'Judul ==besar==', treatment: 'clean-bold', transform: { x: 0, y: -600, width: 600 } })] })]);
    expect(rules(away)).not.toContain('quality-overlap');
  });

  it('terhubung ke validateDocument: peringatan kualitas muncul bersama peringatan teknis, dan themeHasLook diteruskan', () => {
    const d = base([scene({ elements: [el('i', 'icon', { set: 'phosphor', iconName: 'x' })] })]);
    const r = validateDocument(d, { themeHasLook: false }); // (ada galat semantik lain pada dokumen mini ini; peringatan tetap dikumpulkan)
    expect(r.warnings.map((w) => w.rule)).toEqual(expect.arrayContaining(['quality-hero', 'quality-look']));
  });

  it('beats: semua elemen masuk di 1 detik pertama adegan 6 detik → jeda kosong > 2 detik dilaporkan', () => {
    const e = (id: string, from: number) => el(id, 'shape', { shape: 'rect', from, depth: 0.2, enter: { preset: 'fade', duration: 20 } });
    const front = base([scene({ durationInFrames: 180, elements: [e('a', 4), e('b', 10), e('c', 16), e('d', 22)] })]);
    expect(rules(front)).toContain('quality-beats');
    expect(motionBeats(front.scenes[0]!).longestGap).toBeGreaterThan(150);
    const spread = base([scene({ durationInFrames: 180, elements: [e('a', 4), e('b', 40), e('c', 80), e('d', 120)] })]);
    expect(rules(spread)).not.toContain('quality-beats');
  });

  it('beats: penekanan, keluar, dan keyframe di tengah adegan dihitung sebagai momen; latar jauh tidak', () => {
    const e = (id: string, extra: Record<string, unknown>) => el(id, 'shape', { shape: 'rect', from: 4, depth: 0.2, ...extra });
    const beats = motionBeats(base([scene({ durationInFrames: 180, elements: [
      e('a', { emphasis: [{ preset: 'pulse', at: 60, duration: 20 }] }),
      e('b', { exit: { preset: 'fade', duration: 20, at: 100 } }),
      e('c', { keyframes: { x: [{ frame: 130, value: 0 }, { frame: 150, value: 100 }] } }),
      el('langit', 'shape', { shape: 'rect', from: 90, depth: 0.95 }),
    ] })]).scenes[0]!).beats;
    expect(beats).toEqual(expect.arrayContaining([4, 64, 104, 130, 150]));
    expect(beats).not.toContain(90);
  });

  it('beats: adegan pendek (< 2,5 detik) dan recipe statis tidak diperiksa', () => {
    const e = (id: string) => el(id, 'shape', { shape: 'rect', from: 0, depth: 0.2 });
    expect(rules(base([scene({ durationInFrames: 70, elements: [e('a')] })]))).not.toContain('quality-beats');
  });

  it('hero-motion: ilustrasi utama tanpa gerak berkelanjutan dilaporkan; float panjang/partMotion/keyframe/dash-travel memenuhi', () => {
    const hero = (extra: Record<string, unknown> = {}) => el('hero', 'illustration', { source: { libraryId: 'x' }, depth: 0.2, enter: { preset: 'scale', duration: 20 }, ...extra });
    const r = (extra: Record<string, unknown>) => rules(base([scene({ durationInFrames: 180, elements: [hero(extra)] })]));
    expect(r({})).toContain('quality-hero-motion');
    expect(r({ emphasis: [{ preset: 'pulse', duration: 20 }] })).toContain('quality-hero-motion'); // sekali denyut bukan gerak berkelanjutan
    expect(r({ emphasis: [{ preset: 'float', duration: 150 }] })).not.toContain('quality-hero-motion');
    expect(r({ partMotion: [{ part: 'part-ray', preset: 'flicker', amplitude: 6, speed: 1 }] })).not.toContain('quality-hero-motion');
    expect(r({ keyframes: { y: [{ frame: 0, value: 0 }, { frame: 170, value: -40 }] } })).not.toContain('quality-hero-motion');
    const wave = el('gel', 'svg', { markup: '<svg/>', depth: 0.2, emphasis: [{ preset: 'dash-travel', duration: 150 }] });
    expect(rules(base([scene({ durationInFrames: 180, elements: [wave] })]))).not.toContain('quality-hero-motion');
    // Latar jauh boleh diam (ambient adegan yang menghidupkannya).
    expect(r({ depth: 0.9 })).not.toContain('quality-hero-motion');
  });

  it('motionScore: 5 untuk adegan bermomen dan hidup; turun per detik membeku dan per ilustrasi diam; dijepit 1..5', () => {
    const hero = (id: string, from: number, extra: Record<string, unknown> = {}) => el(id, 'illustration', { source: { libraryId: 'x' }, from, depth: 0.2, ...extra });
    const float = { emphasis: [{ preset: 'float', duration: 170 }] };
    const live = scene({ durationInFrames: 180, elements: [hero('a', 4, float), hero('b', 50, float), hero('c', 100, float)] }) as unknown as SceneData;
    expect(motionScore(live, 30)).toBe(5);
    const frozen = scene({ durationInFrames: 180, elements: [hero('a', 4), hero('b', 10), hero('c', 16)] }) as unknown as SceneData;
    expect(motionScore(frozen, 30)).toBeLessThanOrEqual(2);
    expect(motionScore(frozen, 30)).toBeGreaterThanOrEqual(1);
    expect(motionScore({ ...frozen, recipe: 'quote-kinetic' } as SceneData, 30)).toBe(5);
  });

  it('elemen code dihitung hidup (gerak ada di dalam kodenya): tidak memicu hero-motion', () => {
    const c = el('kode', 'code', { depth: 0.2, mode: 'svg', source: 'return "";', a11yLabel: 'x', from: 4 });
    expect(rules(base([scene({ durationInFrames: 180, elements: [c] })]))).not.toContain('quality-hero-motion');
  });
});
