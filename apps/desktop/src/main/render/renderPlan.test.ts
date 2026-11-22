import { describe, expect, it } from 'vitest';
import { chunkFramesFor, estimateRender, etaSeconds, outputSize, planChunks, PRESETS } from './renderPlan';

describe('planChunks', () => {
  it('membagi berurutan tanpa celah/tumpang tindih; potongan terakhir boleh lebih pendek', () => {
    const c = planChunks(900, 150);
    expect(c).toHaveLength(6);
    expect(c[0]).toEqual({ index: 0, start: 0, end: 150 });
    expect(c.at(-1)).toEqual({ index: 5, start: 750, end: 900 });
    const odd = planChunks(10, 4);
    expect(odd.map((x) => [x.start, x.end])).toEqual([[0, 4], [4, 8], [8, 10]]);
    expect(odd.reduce((n, x) => n + (x.end - x.start), 0)).toBe(10);
  });
  it('kosong/tak valid → tanpa potongan; ukuran potongan minimal 1', () => {
    expect(planChunks(0, 10)).toEqual([]);
    expect(planChunks(-5, 10)).toEqual([]);
    expect(planChunks(3, 0)).toHaveLength(3);
  });
  it('potongan ≈ 5 detik', () => {
    expect(chunkFramesFor(30)).toBe(150);
    expect(chunkFramesFor(24)).toBe(120);
  });
});

describe('outputSize', () => {
  it('standar = ukuran proyek; draft = ⅔ dan selalu genap', () => {
    expect(outputSize({ width: 1080, height: 1920 }, 'standard')).toEqual({ width: 1080, height: 1920 });
    expect(outputSize({ width: 1080, height: 1920 }, 'draft')).toEqual({ width: 720, height: 1280 });
    expect(outputSize({ width: 1080, height: 1350 }, 'draft')).toEqual({ width: 720, height: 900 });
    const odd = outputSize({ width: 1001, height: 563 }, 'draft');
    expect(odd.width % 2).toBe(0);
    expect(odd.height % 2).toBe(0);
  });
  it('preset: kualitas tinggi memakai CRF lebih rendah', () => {
    expect(PRESETS.high.crf).toBeLessThan(PRESETS.standard.crf);
    expect(PRESETS.standard.crf).toBeLessThan(PRESETS.draft.crf);
  });
});

describe('etaSeconds', () => {
  it('dari laju rata-rata; tak ada data cukup → undefined; selesai → 0', () => {
    expect(etaSeconds(100, 400, 10_000)).toBe(30);
    expect(etaSeconds(0, 400, 10_000)).toBeUndefined();
    expect(etaSeconds(10, 400, 500)).toBeUndefined();
    expect(etaSeconds(400, 400, 20_000)).toBe(0);
  });
});

describe('estimateRender', () => {
  const doc = { settings: { width: 1080, height: 1920, fps: 30 }, scenes: [{ durationInFrames: 450 }, { durationInFrames: 450 }] };
  it('ukuran, durasi, dan frame sesuai preset', () => {
    const e = estimateRender(doc, 'standard', 2);
    expect(e).toMatchObject({ width: 1080, height: 1920, fps: 30, frames: 900, durationSec: 30 });
    expect(estimateRender(doc, 'draft', 2)).toMatchObject({ width: 720, height: 1280 });
  });
  it('kualitas lebih tinggi → berkas lebih besar; draft lebih kecil dan lebih cepat', () => {
    const d = estimateRender(doc, 'draft', 2);
    const s = estimateRender(doc, 'standard', 2);
    const h = estimateRender(doc, 'high', 2);
    expect(d.approxMB).toBeLessThan(s.approxMB);
    expect(s.approxMB).toBeLessThan(h.approxMB);
    expect(d.approxSeconds).toBeLessThan(s.approxSeconds);
  });
  it('lebih banyak pekerja → lebih cepat; angka masuk akal untuk 30 dtk 1080p (±MB, ± puluhan detik)', () => {
    expect(estimateRender(doc, 'standard', 4).approxSeconds).toBeLessThan(estimateRender(doc, 'standard', 1).approxSeconds);
    const e = estimateRender({ settings: { width: 1920, height: 1080, fps: 30 }, scenes: [{ durationInFrames: 900 }] }, 'standard', 4);
    expect(e.approxSeconds).toBeGreaterThan(10);
    expect(e.approxSeconds).toBeLessThan(40);
    expect(e.approxMB).toBeGreaterThan(5);
    expect(e.approxMB).toBeLessThan(40);
  });
  it('tanpa adegan: nol', () => {
    expect(estimateRender({ settings: doc.settings, scenes: [] }, 'standard', 2)).toMatchObject({ frames: 0, durationSec: 0, approxMB: 0, approxSeconds: 0 });
  });
});
