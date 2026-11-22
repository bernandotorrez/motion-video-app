import { describe, expect, it } from 'vitest';
import { CLAUDE_MODELS } from './models';
import {
  ESTIMATE_ASSUMPTIONS,
  MODEL_PRICES,
  PRICING_UPDATED,
  USD_TO_IDR,
  customPricingFrom,
  estimateGeneration,
  estimateTokens,
  formatIdr,
  priceFor,
  resolveSceneCount,
  usageCostUsd,
} from './pricing';

describe('tabel harga', () => {
  it('semua model Claude aplikasi punya harga dan tanggal pembaruan valid', () => {
    for (const id of Object.values(CLAUDE_MODELS)) expect(MODEL_PRICES[id], id).toBeDefined();
    expect(PRICING_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('harga sesuai docs/04 §1.1 (USD per juta token)', () => {
    expect(MODEL_PRICES[CLAUDE_MODELS.sonnet]).toMatchObject({ inputPerMTok: 2, outputPerMTok: 10, cacheReadPerMTok: 0.1 });
    expect(MODEL_PRICES[CLAUDE_MODELS.haiku]).toMatchObject({ inputPerMTok: 0.1, outputPerMTok: 0.5 });
    expect(MODEL_PRICES[CLAUDE_MODELS.opus]).toMatchObject({ inputPerMTok: 4, outputPerMTok: 20, cacheReadPerMTok: 0.2 });
  });

  it('isian pengguna menang; model tak dikenal tanpa isian = tidak diketahui', () => {
    expect(priceFor('model-asing')).toBeUndefined();
    expect(priceFor('model-asing', { inputPerMTok: 1, outputPerMTok: 3 })).toEqual({ inputPerMTok: 1, outputPerMTok: 3 });
    expect(priceFor(CLAUDE_MODELS.sonnet, { inputPerMTok: 9, outputPerMTok: 9 })?.inputPerMTok).toBe(9);
  });

  it('customPricingFrom menolak nilai rusak, bukan menganggapnya gratis', () => {
    expect(customPricingFrom(undefined)).toBeUndefined();
    expect(customPricingFrom({})).toBeUndefined();
    expect(customPricingFrom({ pricing: { inputPerMTok: 'x', outputPerMTok: 1 } })).toBeUndefined();
    expect(customPricingFrom({ pricing: { inputPerMTok: -1, outputPerMTok: 1 } })).toBeUndefined();
    expect(customPricingFrom({ pricing: { inputPerMTok: Number.NaN, outputPerMTok: 1 } })).toBeUndefined();
    expect(customPricingFrom({ pricing: { inputPerMTok: 0.5, outputPerMTok: 1.5, currency: 'USD' } })).toEqual({ inputPerMTok: 0.5, outputPerMTok: 1.5 });
  });
});

describe('usageCostUsd', () => {
  it('menghitung input, output, cache read, dan cache write', () => {
    const p = MODEL_PRICES[CLAUDE_MODELS.sonnet]!;
    // 1M input ($2) + 1M output ($10) + 1M cache read ($0,10) + 1M cache write ($2,50)
    expect(usageCostUsd({ input: 1e6, output: 1e6, cacheRead: 1e6, cacheWrite: 1e6 }, p)).toBeCloseTo(14.6, 6);
  });
  it('cache tanpa harga khusus ditagih sebagai input biasa', () => {
    expect(usageCostUsd({ input: 0, output: 0, cacheRead: 1e6, cacheWrite: 1e6 }, { inputPerMTok: 3, outputPerMTok: 9 })).toBeCloseTo(6, 6);
  });
});

describe('estimateTokens & formatIdr', () => {
  it('4 karakter per token, dibulatkan ke atas', () => {
    expect(estimateTokens('')).toBe(0);
    expect(estimateTokens('abcd')).toBe(1);
    expect(estimateTokens('abcde')).toBe(2);
  });
  it('format rupiah: ribuan titik, bulat Rp 100, tidak pernah "Rp 0"', () => {
    expect(formatIdr(1234)).toBe('Rp 1.200');
    expect(formatIdr(12_345_678)).toBe('Rp 12.345.700');
    expect(formatIdr(99)).toBe('< Rp 100');
    expect(formatIdr(0)).toBe('< Rp 100');
    expect(formatIdr(-1)).toBe('—');
    expect(formatIdr(Number.NaN)).toBe('—');
  });
});

describe('resolveSceneCount', () => {
  it('jumlah yang diketahui menang, selain itu dari durasi, dibatasi 1–40', () => {
    expect(resolveSceneCount({ sceneCount: 7, durationSec: 600 })).toBe(7);
    expect(resolveSceneCount({ durationSec: 30 })).toBe(5);
    expect(resolveSceneCount({ durationSec: 1 })).toBe(1);
    expect(resolveSceneCount({ durationSec: 3600 })).toBe(40);
    expect(resolveSceneCount({})).toBe(5);
    expect(resolveSceneCount({ sceneCount: Number.NaN, durationSec: 12 })).toBe(2);
  });
});

describe('estimateGeneration', () => {
  const base = { brief: 'Video pengenalan koperasi desa untuk warga'.repeat(10), durationSec: 30 };

  it('selalu ditandai perkiraan beserta tanggal harga', () => {
    const e = estimateGeneration(base);
    expect(e.approximate).toBe(true);
    expect(e.priceUpdated).toBe(PRICING_UPDATED);
  });

  it('rentang berurutan (low ≤ expected ≤ high) dan IDR = USD × kurs', () => {
    const e = estimateGeneration(base);
    expect(e.usd).toBeDefined();
    expect(e.usd!.low).toBeLessThanOrEqual(e.usd!.expected);
    expect(e.usd!.expected).toBeLessThanOrEqual(e.usd!.high);
    expect(e.idr!.expected / e.usd!.expected).toBeGreaterThan(USD_TO_IDR * 0.99);
    expect(e.idr!.expected / e.usd!.expected).toBeLessThan(USD_TO_IDR * 1.01);
  });

  it('30 detik mode Seimbang berada di orde ribuan rupiah (sesuai contoh UX "±Rp 1.200")', () => {
    const e = estimateGeneration(base);
    expect(e.idr!.expected).toBeGreaterThan(300);
    expect(e.idr!.expected).toBeLessThan(5_000);
  });

  it('urutan biaya: Hemat < Seimbang < Maksimal', () => {
    const cost = (mode: 'economy' | 'balanced' | 'max') => estimateGeneration({ ...base, mode }).usd!.expected;
    expect(cost('economy')).toBeLessThan(cost('balanced'));
    expect(cost('balanced')).toBeLessThan(cost('max'));
  });

  it('lebih banyak adegan → lebih mahal dan lebih lama', () => {
    const small = estimateGeneration({ ...base, sceneCount: 3 });
    const large = estimateGeneration({ ...base, sceneCount: 20 });
    expect(large.usd!.expected).toBeGreaterThan(small.usd!.expected);
    expect(large.seconds.high).toBeGreaterThan(small.seconds.high);
  });

  it('konkurensi lebih tinggi mempersingkat perkiraan waktu, bukan biaya', () => {
    const serial = estimateGeneration({ ...base, sceneCount: 8, maxParallel: 1 });
    const wide = estimateGeneration({ ...base, sceneCount: 8, maxParallel: 8 });
    expect(wide.seconds.high).toBeLessThan(serial.seconds.high);
    expect(wide.usd!.expected).toBe(serial.usd!.expected);
  });

  it('prompt caching: adegan kedua dan seterusnya membaca cache, bukan membayar penuh', () => {
    const e = estimateGeneration({ ...base, sceneCount: 10 });
    const scenes = e.stages.find((s) => s.stage === 'scenes')!;
    expect(scenes.tokens.cacheRead).toBe(9 * ESTIMATE_ASSUMPTIONS.sceneSystemTokens);
    expect(scenes.tokens.cacheWrite).toBe(ESTIMATE_ASSUMPTIONS.sceneSystemTokens);
  });

  it('harga isian pengguna dipakai untuk model kustom; model asing tanpa harga → tanpa angka uang (bukan nol)', () => {
    const models = { plan: 'x/plan', scene: 'x/scene', edit: 'x/edit', light: 'x/light' };
    const priced = estimateGeneration({ ...base, models, customPricing: { inputPerMTok: 1, outputPerMTok: 2 } });
    expect(priced.usd!.expected).toBeGreaterThan(0);
    const unpriced = estimateGeneration({ ...base, models });
    expect(unpriced.usd).toBeUndefined();
    expect(unpriced.idr).toBeUndefined();
    expect(unpriced.tokens.output).toBeGreaterThan(0);
    expect(unpriced.stages.every((s) => s.usd === undefined)).toBe(true);
  });

  it('model dari settings menimpa mode kualitas per tahap', () => {
    const opus = CLAUDE_MODELS.opus;
    const e = estimateGeneration({ ...base, mode: 'economy', models: { scene: opus } });
    expect(e.stages.find((s) => s.stage === 'scenes')!.model).toBe(opus);
    expect(e.stages.find((s) => s.stage === 'plan')!.model).toBe(CLAUDE_MODELS.haiku);
    // `undefined` eksplisit (kolom settings kosong) tidak boleh menghapus default.
    const same = estimateGeneration({ ...base, mode: 'economy', models: { scene: undefined } });
    expect(same.stages.find((s) => s.stage === 'scenes')!.model).toBe(CLAUDE_MODELS.haiku);
  });

  it('deterministik', () => {
    expect(estimateGeneration(base)).toEqual(estimateGeneration(base));
  });

  it('brief kosong dan masukan ekstrem tidak menghasilkan NaN/negatif', () => {
    for (const input of [{ brief: '' }, { brief: 'x', durationSec: Number.NaN }, { brief: 'x', sceneCount: 1_000_000 }, { brief: 'x', maxParallel: 0 }]) {
      const e = estimateGeneration(input);
      for (const n of [e.tokens.input, e.tokens.output, e.seconds.low, e.seconds.high, e.usd!.low, e.usd!.high]) {
        expect(Number.isFinite(n)).toBe(true);
        expect(n).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('biaya Stage CRITIC: off (0 panggilan) < fast (1 panggilan) < full (N adegan)', () => {
    const off = estimateGeneration({ ...base, sceneCount: 6, criticMode: 'off' });
    const fast = estimateGeneration({ ...base, sceneCount: 6, criticMode: 'fast' });
    const full = estimateGeneration({ ...base, sceneCount: 6, criticMode: 'full' });
    expect(off.stages.find((s) => s.stage === 'critic')).toBeUndefined();
    expect(fast.stages.find((s) => s.stage === 'critic')?.calls).toBe(1);
    expect(full.stages.find((s) => s.stage === 'critic')?.calls).toBe(6);
    expect(off.usd!.expected).toBeLessThan(fast.usd!.expected);
    expect(fast.usd!.expected).toBeLessThan(full.usd!.expected);
  });
});
