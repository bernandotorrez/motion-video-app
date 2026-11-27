import { createEmptyProject, lintDocument, lintSceneQuality, validateDocument, type ProjectDocumentData } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { autoFixDocument, MAX_FLASH_HZ, MIN_READABLE_FRAMES } from './autofix';

const mk = (elements: unknown[], extra: Record<string, unknown> = {}, aspect: '9:16' | '16:9' = '9:16'): ProjectDocumentData => {
  const d = createEmptyProject({ title: 't', aspect, themeId: 'flat-2d', id: 'p1', seed: 1, now: new Date('2026-01-01T00:00:00Z') });
  d.storyboard.push({ id: 'sb1', order: 0, title: 'x', narration: '', visualIntent: 'x', targetDurationSec: 4, status: 'ready' });
  d.scenes.push({ id: 's1', storyboardId: 'sb1', name: 's', recipe: 'object-spotlight', durationInFrames: 120, durationLocked: false, ambient: [], background: { kind: 'solid', color: '#0B1433' }, elements, ...extra } as never);
  return d;
};
const text = (id: string, extra: Record<string, unknown> = {}) => ({ id, type: 'text', name: id, from: 0, text: 'Halo dunia', transform: { x: 0, y: 0, width: 600 }, style: { font: 'x', size: 100, weight: 700, color: '#FFFFFF', align: 'center' }, ...extra });
const shape = (id: string, extra: Record<string, unknown> = {}) => ({ id, type: 'shape', shape: 'rect', name: id, from: 0, transform: { x: 0, y: 0, width: 100, height: 100 }, ...extra });
const rules = (d: ProjectDocumentData) => lintDocument(d).map((i) => i.rule);
const el = (d: ProjectDocumentData, id: string) => d.scenes[0]!.elements.find((e) => e.id === id)!;

describe('autoFixDocument — koreografi (adegan membeku)', () => {
  const illo = (id: string, from: number) => ({ id, type: 'illustration', name: id, from, depth: 0.2, source: { libraryId: 'x' }, transform: { x: 0, y: 0, width: 200, height: 200 }, enter: { preset: 'scale', duration: 26 } });
  it('semua masuk di detik pertama → disebar + diberi gerak berkelanjutan; peringatan beats/hero-motion hilang', () => {
    const before = mk([illo('a', 4), illo('b', 10), text('j', { from: 16, transform: { x: 0, y: -500, width: 600 } }), illo('c', 22)], { durationInFrames: 180 });
    const quality = (d: ProjectDocumentData) => lintSceneQuality(d).map((i) => i.rule);
    expect(quality(before)).toEqual(expect.arrayContaining(['quality-beats', 'quality-hero-motion']));
    const { doc, fixes } = autoFixDocument(before);
    expect(quality(doc)).not.toContain('quality-beats');
    expect(quality(doc)).not.toContain('quality-hero-motion');
    expect(fixes.map((f) => f.rule)).toEqual(expect.arrayContaining(['spread-beats', 'continuous-motion']));
    expect(validateDocument(doc).ok).toBe(true);
  });
});

/** Aturan diuji terpisah dari koreografi (yang punya tesnya sendiri di atas). */
const ISOLATED = { choreograph: false } as const;

describe('autoFixDocument — before/after per aturan', () => {
  it('teks keluar area aman: lebar dibatasi, digeser masuk, dan dikecilkan bila perlu; lint bersih sesudahnya', () => {
    const before = mk([text('a', { transform: { x: 480, y: -900, width: 3000 }, text: 'Teks yang sangat panjang sekali yang akan meluber keluar kanvas' })]);
    expect(rules(before)).toContain('text-safe-area');
    const { doc, fixes } = autoFixDocument(before, ISOLATED);
    expect(rules(doc)).not.toContain('text-safe-area');
    expect(fixes.some((f) => f.rule === 'text-safe-area' && f.elementId === 'a')).toBe(true);
    const t = el(doc, 'a');
    expect(t.type === 'text' && (t.transform.width ?? 0)).toBeLessThanOrEqual(900);
  });

  it('teks yang sudah di area aman tidak disentuh', () => {
    const before = mk([text('a')]);
    const { doc, fixes } = autoFixDocument(before, ISOLATED);
    expect(fixes.filter((f) => f.rule === 'text-safe-area')).toEqual([]);
    expect(el(doc, 'a')).toEqual(el(before, 'a'));
  });

  it('kontras rendah: warna diganti ke warna berkontras; peringatan hilang', () => {
    const before = mk([text('a', { style: { font: 'x', size: 100, weight: 700, color: '#10243A', align: 'center' } })]);
    expect(rules(before)).toContain('text-contrast');
    const { doc, fixes } = autoFixDocument(before, ISOLATED);
    expect(rules(doc)).not.toContain('text-contrast');
    expect(fixes.some((f) => f.rule === 'text-contrast')).toBe(true);
    const t = el(doc, 'a');
    expect(t.type === 'text' && t.style.color).toBe('#FFFFFF');
  });

  it('masuk terlalu mepet akhir adegan: from dimajukan sehingga tersisa ≥ 36 frame', () => {
    const before = mk([shape('a', { from: 110, enter: { preset: 'fade', duration: 10 } })]);
    const { doc, fixes } = autoFixDocument(before, ISOLATED);
    expect(el(doc, 'a').from).toBe(120 - MIN_READABLE_FRAMES);
    expect(fixes).toContainEqual(expect.objectContaining({ rule: 'late-entrance', elementId: 'a' }));
    // elemen yang masuk cukup awal, atau yang memang di luar adegan, tidak diubah
    const ok = autoFixDocument(mk([shape('b', { from: 60 })]), ISOLATED).doc;
    expect(el(ok, 'b').from).toBe(60);
  });

  it('semua elemen masuk di frame 0: diberi stagger berurutan; partikel dan latar jauh dikecualikan', () => {
    const enter = { preset: 'fade', duration: 10 };
    const before = mk([shape('a', { enter }), shape('b', { enter }), shape('c', { enter }), shape('far', { enter, depth: 0.95 }), { id: 'p', type: 'particles', name: 'p', from: 0, preset: 'dust', count: 5, colors: ['#FFF'], transform: { x: 0, y: 0 }, enter }]);
    const { doc, fixes } = autoFixDocument(before, { stagger: 5, choreograph: false });
    expect(['a', 'b', 'c'].map((id) => el(doc, id).from)).toEqual([0, 5, 10]);
    expect(el(doc, 'far').from).toBe(0);
    expect(el(doc, 'p').from).toBe(0);
    expect(fixes.some((f) => f.rule === 'simultaneous-entrance')).toBe(true);
  });

  it('stagger tidak dipaksa bila sudah ada jeda atau kurang dari 3 elemen', () => {
    const enter = { preset: 'fade', duration: 10 };
    const spaced = autoFixDocument(mk([shape('a', { enter }), shape('b', { enter, from: 6 }), shape('c', { enter, from: 12 })]), ISOLATED).doc;
    expect(['a', 'b', 'c'].map((id) => el(spaced, id).from)).toEqual([0, 6, 12]);
    const two = autoFixDocument(mk([shape('a', { enter }), shape('b', { enter })]), ISOLATED).doc;
    expect(['a', 'b'].map((id) => el(two, id).from)).toEqual([0, 0]);
  });

  it('durasi preset > durasi elemen: dipotong; lainnya tetap', () => {
    const before = mk([shape('a', { duration: 20, enter: { preset: 'fade', duration: 40 }, exit: { preset: 'fade', duration: 25 }, emphasis: [{ preset: 'pulse', duration: 30 }, { preset: 'wiggle', duration: 10 }] })]);
    const { doc, fixes } = autoFixDocument(before, ISOLATED);
    const a = el(doc, 'a');
    expect([a.enter?.duration, a.exit?.duration, a.emphasis?.map((e) => e.duration)]).toEqual([20, 20, [20, 10]]);
    expect(fixes.filter((f) => f.rule === 'preset-duration')).toHaveLength(3);
  });

  it('kedip berbahaya: frekuensi shake/glitch diturunkan ke ≤ 3 Hz; lint flash-rate hilang', () => {
    const before = mk([shape('a', { emphasis: [{ preset: 'shake', duration: 30, params: { frequency: 12 } }, { preset: 'glitch', duration: 20, params: { frequency: 2 } }] })]);
    expect(rules(before)).toContain('flash-rate');
    const { doc, fixes } = autoFixDocument(before, ISOLATED);
    expect(rules(doc)).not.toContain('flash-rate');
    expect(el(doc, 'a').emphasis?.map((e) => e.params?.frequency)).toEqual([MAX_FLASH_HZ, 2]);
    expect(fixes.filter((f) => f.rule === 'flash-rate')).toHaveLength(1);
  });

  it('timing dan keyframe di luar adegan dipotong lewat perbaikan linter', () => {
    const before = mk([shape('a', { from: 100, duration: 80, keyframes: { opacity: [{ frame: 0, value: 0 }, { frame: 500, value: 1 }] } })]);
    expect(rules(before)).toEqual(expect.arrayContaining(['element-timing', 'keyframe-range']));
    const { doc, fixes } = autoFixDocument(before, ISOLATED);
    expect(rules(doc)).not.toContain('element-timing');
    expect(rules(doc)).not.toContain('keyframe-range');
    expect(fixes.map((f) => f.rule)).toEqual(expect.arrayContaining(['element-timing', 'keyframe-range']));
  });
});

describe('sifat umum', () => {
  const messy = () => mk([
    text('a', { transform: { x: 480, y: -900, width: 3000 }, style: { font: 'x', size: 100, weight: 700, color: '#10243A', align: 'center' } }),
    shape('b', { from: 115, enter: { preset: 'fade', duration: 40 }, duration: 30 }),
    shape('c', { emphasis: [{ preset: 'shake', duration: 20, params: { frequency: 9 } }] }),
  ]);

  it('dokumen masukan TIDAK berubah (salinan)', () => {
    const input = messy();
    const snapshot = JSON.stringify(input);
    autoFixDocument(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it('deterministik dan idempoten: menjalankan dua kali tidak mengubah apa pun lagi', () => {
    const once = autoFixDocument(messy());
    expect(autoFixDocument(messy())).toEqual(once);
    const twice = autoFixDocument(once.doc);
    expect(twice.fixes).toEqual([]);
    expect(twice.doc).toEqual(once.doc);
  });

  it('hasil tetap valid terhadap skema dan semantik', () => {
    const r = validateDocument(autoFixDocument(messy()).doc);
    expect(r.ok, JSON.stringify('errors' in r ? r.errors : [])).toBe(true);
  });

  it('dokumen bersih: tanpa perbaikan', () => {
    // "Bersih" = juga bermomen: tidak ada jeda > 2 detik tanpa kejadian.
    const clean = mk([text('a'), shape('b', { from: 10 }), shape('c', { from: 50 }), shape('d', { from: 80 })]);
    const r = autoFixDocument(clean);
    expect(r.fixes).toEqual([]);
    expect(r.doc).toEqual(clean);
  });
});
