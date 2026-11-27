import { describe, expect, it } from 'vitest';
import { choreographScene } from './choreography';
import { createEmptyProject, lintSceneQuality, motionBeats, type ProjectDocumentData, type SceneData } from './index';

const FPS = 30;
const scene = (elements: unknown[], over: Record<string, unknown> = {}): SceneData =>
  ({ id: 's1', storyboardId: 'sb1', name: 's', recipe: 'object-spotlight', durationInFrames: 180, durationLocked: false, ambient: [], background: { kind: 'solid', color: '#0B1433' }, elements, ...over }) as SceneData;
const el = (id: string, type: string, from: number, extra: Record<string, unknown> = {}) => ({ id, name: id, type, from, depth: 0.2, transform: { x: 0, y: 0, width: 200, height: 200 }, enter: { preset: 'fade', duration: 26 }, ...extra });
const hero = (id: string, from: number, extra: Record<string, unknown> = {}) => el(id, 'illustration', from, { source: { libraryId: 'x' }, ...extra });
const text = (id: string, from: number, size = 100) => el(id, 'text', from, { text: 'Halo ==dunia==', style: { font: 'x', size, weight: 700, color: '#FFFFFF', align: 'center' } });
const doc = (s: SceneData): ProjectDocumentData => {
  const d = createEmptyProject({ title: 't', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1, now: new Date('2026-01-01T00:00:00Z') });
  d.scenes.push(s);
  return d;
};
const rules = (s: SceneData) => lintSceneQuality(doc(s)).map((i) => i.rule);

/** Bentuk khas keluaran AI yang membeku: semua masuk dalam ±1 detik, lalu diam 4 detik. */
const frontLoaded = () =>
  scene([
    el('langit', 'shape', 0, { shape: 'rect', depth: 0.95 }),
    hero('matahari', 4),
    hero('prisma', 10, { keyframes: { rotation: [{ frame: 10, value: 0 }, { frame: 30, value: 8 }] } }),
    text('judul', 16),
    hero('pelangi', 22),
    text('label', 28, 48),
  ]);

describe('choreographScene', () => {
  it('adegan yang membeku: tidak ada jeda > 2 detik dan lolos quality-beats + quality-hero-motion', () => {
    const before = frontLoaded();
    expect(rules(before)).toEqual(expect.arrayContaining(['quality-beats', 'quality-hero-motion']));
    const { scene: after, changes } = choreographScene(before, FPS);
    expect(motionBeats(after).longestGap).toBeLessThanOrEqual(2 * FPS);
    expect(rules(after)).not.toContain('quality-beats');
    expect(rules(after)).not.toContain('quality-hero-motion');
    expect(changes.length).toBeGreaterThan(0);
  });

  it('separuh awal tetap (pembuka), sisanya disebar dengan urutan masuk yang sama; keyframe ikut bergeser', () => {
    const { scene: after } = choreographScene(frontLoaded(), FPS);
    const from = (id: string) => after.elements.find((e) => e.id === id)!.from;
    expect([from('matahari'), from('prisma'), from('judul')]).toEqual([4, 10, 16]);
    expect(from('pelangi')).toBeGreaterThan(22);
    expect(from('label')).toBeGreaterThan(from('pelangi'));
    expect(from('label')).toBeLessThanOrEqual(180 - 36);
    expect(from('langit')).toBe(0); // latar jauh tidak disentuh
    const prisma = after.elements.find((e) => e.id === 'prisma')!;
    expect(prisma.keyframes?.rotation?.map((k) => k.frame)).toEqual([10, 30]);
  });

  it('ilustrasi tanpa gerak berkelanjutan diberi float; svg bergaris diberi dash-travel', () => {
    const wave = el('gel', 'svg', 4, { markup: '<svg viewBox="0 0 10 10"><path d="M0 5 L10 5" stroke="#fff"/></svg>' });
    const { scene: after } = choreographScene(scene([hero('h', 4), wave]), FPS);
    const presets = (id: string) => after.elements.find((e) => e.id === id)!.emphasis?.map((e) => e.preset);
    expect(presets('h')).toContain('float');
    expect(presets('gel')).toContain('dash-travel');
  });

  it('idempoten dan tidak mengubah masukan', () => {
    const input = frontLoaded();
    const copy = structuredClone(input);
    const once = choreographScene(input, FPS).scene;
    expect(input).toEqual(copy);
    const twice = choreographScene(once, FPS);
    expect(twice.scene).toEqual(once);
    expect(twice.changes).toEqual([]);
  });

  it('adegan yang ritmenya sudah baik tidak diubah', () => {
    const good = scene([
      hero('a', 4, { emphasis: [{ preset: 'float', duration: 150 }] }),
      text('b', 40),
      hero('c', 80, { partMotion: [{ part: 'part-x', preset: 'bob', amplitude: 4, speed: 1 }] }),
      text('d', 120, 48),
    ]);
    expect(choreographScene(good, FPS)).toEqual({ scene: good, changes: [] });
  });

  it('recipe statis (quote-kinetic) tidak disentuh', () => {
    const s = { ...frontLoaded(), recipe: 'quote-kinetic' } as SceneData;
    expect(choreographScene(s, FPS).changes).toEqual([]);
  });
});
