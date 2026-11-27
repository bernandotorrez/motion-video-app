import { readFileSync } from 'node:fs';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { ProjectDocument, SceneElement, type GroupElementData, type SceneElementData } from './index';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../tests/fixtures/${name}`, import.meta.url), 'utf8'));
const clone = <T>(v: T): T => structuredClone(v);

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- fixture JSON dimutasi dinamis di tes
const base = () => clone(fixture('spec-v3.json')) as Doc;

/** Hasil parse → daftar `path: pesan` yang mudah dibaca dan dibandingkan. */
function problems(doc: unknown): string[] {
  const r = ProjectDocument.safeParse(doc);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
}
const firstPath = (doc: unknown): string => {
  const r = ProjectDocument.safeParse(doc);
  return r.success ? '' : r.error.issues[0]!.path.join('.');
};

describe('fixture valid', () => {
  it.each(['spec-v3.json', 'spec-v3-cinematic.json'])('%s lolos parse', (name) => {
    expect(problems(fixture(name))).toEqual([]);
  });

  it('hasil parse sama dengan masukan (tanpa default tersembunyi)', () => {
    const doc = fixture('spec-v3-cinematic.json');
    expect(ProjectDocument.parse(doc)).toEqual(doc);
  });
});

describe('kasus invalid: error menunjuk path yang tepat', () => {
  const cases: Array<[string, (d: Doc) => void, string]> = [
    ['versi spec salah', (d) => (d['specVersion'] = 2), 'specVersion'],
    ['judul kosong', (d) => (d['meta'].title = ''), 'meta.title'],
    ['bahasa bukan BCP-47', (d) => (d['meta'].language = 'Indonesia'), 'meta.language'],
    ['tanggal bukan ISO', (d) => (d['meta'].createdAt = 'kemarin'), 'meta.createdAt'],
    ['aspect tidak dikenal', (d) => (d['settings'].aspect = '21:9'), 'settings.aspect'],
    ['fps 29', (d) => (d['settings'].fps = 29), 'settings.fps'],
    ['tema tidak dikenal', (d) => (d['settings'].themeId = 'neon-pink'), 'settings.themeId'],
    ['seed negatif', (d) => (d['settings'].seed = -1), 'settings.seed'],
    ['properti liar di settings', (d) => (d['settings'].warna = 'merah'), 'settings'],
    ['durasi adegan 0', (d) => (d['scenes'][0].durationInFrames = 0), 'scenes.0.durationInFrames'],
    ['durasi adegan pecahan', (d) => (d['scenes'][0].durationInFrames = 10.5), 'scenes.0.durationInFrames'],
    ['recipe tidak dikenal', (d) => (d['scenes'][0].recipe = 'bebas'), 'scenes.0.recipe'],
    ['recipe hilang', (d) => delete d['scenes'][0].recipe, 'scenes.0.recipe'],
    ['background kind salah', (d) => (d['scenes'][0].background.kind = 'video'), 'scenes.0.background.kind'],
    ['gradien hanya 1 stop', (d) => (d['scenes'][0].background.stops = [{ color: '#000000', pos: 0 }]), 'scenes.0.background.stops'],
    ['tipe elemen tidak dikenal', (d) => (d['scenes'][0].elements[0].type = 'hologram'), 'scenes.0.elements.0.type'],
    ['warna elemen bukan hex/token', (d) => (d['scenes'][0].elements[2].style.color = 'merah'), 'scenes.0.elements.2.style.color'],
    ['opacity di atas 1', (d) => (d['scenes'][0].elements[2].transform.opacity = 1.5), 'scenes.0.elements.2.transform.opacity'],
    ['ukuran font negatif', (d) => (d['scenes'][0].elements[2].style.size = -5), 'scenes.0.elements.2.style.size'],
    ['teks kosong', (d) => (d['scenes'][0].elements[2].text = ''), 'scenes.0.elements.2.text'],
    ['preset animasi tidak dikenal', (d) => (d['scenes'][0].elements[1].enter.preset = 'meledak'), 'scenes.0.elements.1.enter.preset'],
    ['easing salah ketik', (d) => (d['scenes'][0].elements[1].enter.easing = 'easeOutCube'), 'scenes.0.elements.1.enter.easing'],
    ['id elemen berisi @', (d) => (d['scenes'][0].elements[0].id = 'e@1'), 'scenes.0.elements.0.id'],
    ['properti liar di elemen', (d) => (d['scenes'][0].elements[2].warna = '#fff'), 'scenes.0.elements.2'],
    ['svg tanpa markup maupun assetId', (d) => delete d['scenes'][0].elements[1].assetId, 'scenes.0.elements.1'],
    ['svg dengan markup DAN assetId', (d) => (d['scenes'][0].elements[1].markup = '<svg/>'), 'scenes.0.elements.1'],
    ['partikel 0 buah', (d) => (d['scenes'][0].elements[3].count = 0), 'scenes.0.elements.3.count'],
    ['path suara memuat ..', (d) => (d['audio'].voiceover[0].assetPath = '../../etc/passwd'), 'audio.voiceover.0.assetPath'],
    ['volume musik 2', (d) => (d['audio'].music.volume = 2), 'audio.music.volume'],
    ['preset caption salah', (d) => (d['captions'].style.preset = 'wow'), 'captions.style.preset'],
    ['status storyboard salah', (d) => (d['storyboard'][0].status = 'selesai'), 'storyboard.0.status'],
  ];

  it.each(cases)('%s', (_name, mutate, expectedPath) => {
    const doc = base();
    mutate(doc);
    expect(problems(doc).length).toBeGreaterThan(0);
    expect(firstPath(doc).startsWith(expectedPath)).toBe(true);
  });

  it('memiliki minimal 20 kasus invalid (AC T-013)', () => {
    expect(cases.length).toBeGreaterThanOrEqual(20);
  });
});

describe('aturan khusus elemen', () => {
  const el = (extra: Record<string, unknown>) => ({
    id: 'x', name: 'x', from: 0, transform: { x: 0, y: 0 }, ...extra,
  });

  it('lottie: tepat satu dari assetId/libraryId', () => {
    expect(SceneElement.safeParse(el({ type: 'lottie', libraryId: 'a/b' })).success).toBe(true);
    expect(SceneElement.safeParse(el({ type: 'lottie' })).success).toBe(false);
    expect(SceneElement.safeParse(el({ type: 'lottie', libraryId: 'a', assetId: 'b' })).success).toBe(false);
  });

  it('model3d: tepat satu dari primitive/libraryId/assetId', () => {
    expect(SceneElement.safeParse(el({ type: 'model3d', primitive: 'cube', material: 'toon' })).success).toBe(true);
    expect(SceneElement.safeParse(el({ type: 'model3d', material: 'toon' })).success).toBe(false);
  });

  it('ilustrasi menerima sumber library, aset, atau permintaan AI Illustrator', () => {
    for (const source of [{ libraryId: 'cine/moon' }, { assetId: 'a1' }, { request: 'kapal jong dua layar' }]) {
      expect(SceneElement.safeParse(el({ type: 'illustration', source })).success).toBe(true);
    }
    expect(SceneElement.safeParse(el({ type: 'illustration', source: {} })).success).toBe(false);
  });

  it('nama bagian ilustrasi wajib berawalan part-', () => {
    const ok = el({ type: 'illustration', source: { libraryId: 'a' }, partMotion: [{ part: 'part-flag', preset: 'wave', amplitude: 8, speed: 1 }] });
    const bad = el({ type: 'illustration', source: { libraryId: 'a' }, partMotion: [{ part: 'bendera', preset: 'wave', amplitude: 8, speed: 1 }] });
    expect(SceneElement.safeParse(ok).success).toBe(true);
    expect(SceneElement.safeParse(bad).success).toBe(false);
  });

  it('grup bersarang divalidasi sampai ke anak terdalam', () => {
    const inner = el({ id: 'inner', type: 'shape', shape: 'rect', transform: { x: 0, y: 0, opacity: 3 } });
    const group = el({ type: 'group', children: [el({ id: 'g2', type: 'group', children: [inner] })] });
    const r = SceneElement.safeParse(group);
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0]!.path.join('.')).toBe('children.0.children.0.transform.opacity');
  });

  it('grup bersarang yang valid lolos', () => {
    const leaf = el({ id: 'leaf', type: 'icon', set: 'phosphor', iconName: 'rocket' });
    expect(SceneElement.safeParse(el({ type: 'group', children: [el({ id: 'g2', type: 'group', children: [leaf] })] })).success).toBe(true);
  });

  it('cubic-bezier valid diterima, format rusak ditolak', () => {
    const withEase = (easing: string) => el({ type: 'shape', shape: 'rect', enter: { preset: 'fade', duration: 10, easing } });
    expect(SceneElement.safeParse(withEase('cubic-bezier(0.2, 0, 0, 1)')).success).toBe(true);
    expect(SceneElement.safeParse(withEase('cubic-bezier(0.2, 0, 1)')).success).toBe(false);
  });
});

describe('sinkron tipe', () => {
  it('GroupElementData menyertakan children bertipe SceneElementData', () => {
    expectTypeOf<GroupElementData['children']>().toEqualTypeOf<SceneElementData[]>();
    expectTypeOf<Extract<SceneElementData, { type: 'text' }>['text']>().toEqualTypeOf<string>();
  });

  it('elemen code: batas source 8000, props 24, dan width > 0', () => {
    const scene = () => clone(fixture('spec-v3-code.json')) as Doc;
    const codeOf = (d: Doc) => (d['scenes'] as { elements: Record<string, unknown>[] }[])[0]!.elements.find((e) => e['type'] === 'code')!;
    expect(ProjectDocument.safeParse(scene()).success).toBe(true);
    const long = scene(); codeOf(long)['source'] = 'x'.repeat(8001);
    expect(ProjectDocument.safeParse(long).success).toBe(false);
    const many = scene(); codeOf(many)['props'] = Array.from({ length: 25 }, (_, i) => ({ name: `p${i}`, value: i }));
    expect(ProjectDocument.safeParse(many).success).toBe(false);
    const zero = scene(); (codeOf(zero)['transform'] as Record<string, unknown>)['width'] = 0;
    expect(ProjectDocument.safeParse(zero).success).toBe(false);
  });
});
