import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ASPECT_SIZES, ASPECTS, createEmptyProject, fallbackScene, framesToSec, framesToTimecode, newId,
  ProjectDocument, sceneStartFrames, secToFrames, THEME_IDS, totalFrames, validateDocument,
  type ProjectDocumentData, type StoryboardSceneData,
} from './index';

const FPS = [24, 25, 30, 60] as const;
const cine = (): ProjectDocumentData =>
  ProjectDocument.parse(JSON.parse(readFileSync(new URL('../../../tests/fixtures/spec-v3-cinematic.json', import.meta.url), 'utf8')));

describe('secToFrames / framesToSec', () => {
  it.each(FPS)('1 detik = %i frame dan bolak-balik konsisten', (fps) => {
    expect(secToFrames(1, fps)).toBe(fps);
    expect(secToFrames(0.5, fps)).toBe(Math.round(fps / 2)); // 25 fps: 12,5 → 13
    expect(framesToSec(fps * 3, fps)).toBe(3);
    for (const sec of [0.2, 1.7, 5, 12.34]) {
      const back = framesToSec(secToFrames(sec, fps), fps);
      expect(Math.abs(back - sec)).toBeLessThanOrEqual(0.5 / fps + 1e-9);
    }
  });

  it('pembulatan ke frame terdekat pada fps yang tidak membagi rata', () => {
    expect(secToFrames(1 / 3, 30)).toBe(10);
    expect(secToFrames(0.1, 24)).toBe(2); // 2.4 → 2
    expect(secToFrames(0.07, 24)).toBe(2); // 1.68 → 2
    expect(secToFrames(0.02, 25)).toBe(1);
  });

  it('negatif dijepit ke 0; nilai tak wajar melempar RangeError', () => {
    expect(secToFrames(-3, 30)).toBe(0);
    expect(() => secToFrames(Infinity, 30)).toThrow(RangeError);
    expect(() => secToFrames(NaN, 30)).toThrow(RangeError);
    expect(() => secToFrames(1, 0)).toThrow(RangeError);
    expect(() => framesToSec(10, -1)).toThrow(RangeError);
  });
});

describe('framesToTimecode', () => {
  it('format sentisekon MM:SS.cc', () => {
    expect(framesToTimecode(0, 30)).toBe('00:00.00');
    expect(framesToTimecode(150, 30)).toBe('00:05.00');
    expect(framesToTimecode(165, 30)).toBe('00:05.50');
    expect(framesToTimecode(1, 24)).toBe('00:00.04');
    expect(framesToTimecode(37, 25)).toBe('00:01.48');
    expect(framesToTimecode(60 * 600, 60)).toBe('10:00.00');
  });
  it('format frame MM:SS:FF', () => {
    expect(framesToTimecode(165, 30, 'frames')).toBe('00:05:15');
    expect(framesToTimecode(24 * 61 + 5, 24, 'frames')).toBe('01:01:05');
  });
  it.each(FPS)('frame terakhir dalam detik tidak pernah menghasilkan 100 sentisekon (fps %i)', (fps) => {
    for (let f = 0; f < fps * 3; f++) expect(framesToTimecode(f, fps)).toMatch(/^\d\d:\d\d\.\d\d$/);
    expect(framesToTimecode(fps - 1, fps).slice(-2)).not.toBe('100');
  });
});

describe('timeline', () => {
  it('sceneStartFrames dan totalFrames kumulatif tanpa tumpang tindih', () => {
    const doc = cine();
    const second = { ...structuredClone(doc.scenes[0]!), id: 's2', durationInFrames: 100 };
    doc.scenes.push(second);
    expect(sceneStartFrames(doc)).toEqual([0, 165]);
    expect(totalFrames(doc)).toBe(265);
    expect(sceneStartFrames({ scenes: [] })).toEqual([]);
    expect(totalFrames({ scenes: [] })).toBe(0);
  });
});

describe('newId', () => {
  it('huruf kecil + angka, panjang sesuai, dan tidak berulang', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newId()));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]{10}$/);
    expect(newId(16)).toHaveLength(16);
  });
});

describe('createEmptyProject', () => {
  it.each(ASPECTS)('menghasilkan dokumen valid untuk rasio %s dengan ukuran yang benar', (aspect) => {
    const doc = createEmptyProject({ title: 'Uji', aspect, themeId: 'flat-2d' });
    expect(ProjectDocument.safeParse(doc).success).toBe(true);
    expect(doc.settings).toMatchObject(ASPECT_SIZES[aspect]);
    expect(validateDocument(doc).ok).toBe(true);
  });

  it.each(FPS)('mendukung fps %i', (fps) => {
    expect(createEmptyProject({ title: 'Uji', aspect: '9:16', themeId: 'kids-cartoon', fps }).settings.fps).toBe(fps);
  });

  it('semua tema dikenali dan id bisa disuntik untuk hasil deterministik', () => {
    const opts = { title: 'T', aspect: '16:9', id: 'proyek1', seed: 7, now: new Date('2026-11-22T00:00:00Z') } as const;
    for (const themeId of THEME_IDS) expect(ProjectDocument.safeParse(createEmptyProject({ ...opts, themeId })).success).toBe(true);
    const a = createEmptyProject({ ...opts, themeId: 'flat-2d' });
    expect(a).toEqual(createEmptyProject({ ...opts, themeId: 'flat-2d' }));
    expect(a.meta.createdAt).toBe('2026-11-22T00:00:00.000Z');
  });

  it('opsi audiens hanya muncul bila diberikan', () => {
    expect('audience' in createEmptyProject({ title: 'T', aspect: '1:1', themeId: 'flat-2d' }).meta).toBe(false);
    expect(createEmptyProject({ title: 'T', aspect: '1:1', themeId: 'flat-2d', audience: 'anak SD' }).meta.audience).toBe('anak SD');
  });
});

describe('fallbackScene', () => {
  const sb = (extra: Partial<StoryboardSceneData> = {}): StoryboardSceneData => ({
    id: 'sb1', order: 0, title: 'Pembuka', narration: 'Halo', visualIntent: 'apa saja', targetDurationSec: 5, status: 'error', ...extra,
  });
  const inDoc = (storyboard: StoryboardSceneData, opts: { fps: number; durationInFrames?: number }) => {
    const doc = createEmptyProject({ title: 'T', aspect: '9:16', themeId: 'flat-2d' });
    doc.storyboard.push(storyboard);
    doc.scenes.push(fallbackScene(storyboard, opts));
    return doc;
  };

  it('selalu valid dan terhubung ke storyboard-nya', () => {
    const r = validateDocument(inDoc(sb(), { fps: 30 }));
    expect(r.ok).toBe(true);
  });

  it('durasi mengikuti target storyboard, atau voiceover bila diberikan', () => {
    expect(fallbackScene(sb({ targetDurationSec: 5 }), { fps: 30 }).durationInFrames).toBe(150);
    expect(fallbackScene(sb(), { fps: 24, durationInFrames: 99 }).durationInFrames).toBe(99);
    expect(fallbackScene(sb({ targetDurationSec: 0.001 }), { fps: 30 }).durationInFrames).toBe(1);
  });

  it('memakai teks layar bila ada, kalau tidak judul; teks panjang diperkecil', () => {
    const withText = fallbackScene(sb({ onScreenText: 'Kerajaan Sriwijaya' }), { fps: 30 });
    const noText = fallbackScene(sb(), { fps: 30 });
    const long = fallbackScene(sb({ onScreenText: 'x'.repeat(40) }), { fps: 30 });
    const textOf = (s: ReturnType<typeof fallbackScene>) => {
      const el = s.elements[0]!;
      if (el.type !== 'text') throw new Error('elemen pertama bukan teks');
      return el;
    };
    expect(textOf(withText).text).toBe('Kerajaan Sriwijaya');
    expect(textOf(noText).text).toBe('Pembuka');
    expect(textOf(long).style.size).toBe(64);
    expect(textOf(withText).style.size).toBe(90);
  });

  it('diberi peringatan agar pengguna tahu adegan ini perlu dibuat ulang', () => {
    expect(fallbackScene(sb(), { fps: 30 }).validation?.warnings[0]).toMatch(/dibuat otomatis/);
  });

  it('animasi masuk tidak lebih panjang dari adegan yang sangat pendek', () => {
    const s = fallbackScene(sb(), { fps: 30, durationInFrames: 5 });
    const el = s.elements[0]!;
    expect(el.enter?.duration).toBe(5);
  });
});
