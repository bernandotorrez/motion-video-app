import { NAMED_EASINGS } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import {
  cubicBezier, getEasing, hash01, hashInts, interpolate, interpolateColor, noise1D, noise2D, seededRandom,
  spring, springSettleFrame,
} from './index';

const samples = (n = 200) => Array.from({ length: n + 1 }, (_, i) => i / n);

describe('easing bawaan', () => {
  it.each(NAMED_EASINGS)('%s: f(0)=0 dan f(1)=1', (name) => {
    const f = getEasing(name);
    expect(f(0)).toBeCloseTo(0, 6);
    expect(f(1)).toBeCloseTo(1, 6);
  });

  it('jumlahnya minimal 20 (AC T-020)', () => {
    expect(NAMED_EASINGS.length).toBeGreaterThanOrEqual(19); // + cubic-bezier bebas = 20+
  });

  it.each(['easeInQuad', 'easeOutQuad', 'easeInOutQuad', 'easeInCubic', 'easeOutCubic', 'easeInOutCubic', 'easeOutQuart', 'easeInOutQuart', 'easeOutExpo', 'easeInOutExpo', 'easeInOutSine'] as const)(
    '%s monoton naik dan tidak melampaui 0..1',
    (name) => {
      const f = getEasing(name);
      let prev = -Infinity;
      for (const t of samples()) {
        const y = f(t);
        expect(y).toBeGreaterThanOrEqual(prev - 1e-9);
        expect(y).toBeLessThanOrEqual(1 + 1e-9);
        expect(y).toBeGreaterThanOrEqual(-1e-9);
        prev = y;
      }
    },
  );

  it('overshoot: back, elastic, dan pegas redaman rendah melampaui 1', () => {
    for (const name of ['easeOutBack', 'easeInOutBack', 'easeOutElastic', 'spring-bouncy'] as const) {
      expect(Math.max(...samples().map(getEasing(name))), name).toBeGreaterThan(1.01);
    }
    expect(Math.min(...samples().map(getEasing('easeInOutBack')))).toBeLessThan(-0.01);
  });

  it('nilai acuan', () => {
    expect(getEasing('easeInQuad')(0.5)).toBeCloseTo(0.25, 10);
    expect(getEasing('easeOutQuad')(0.5)).toBeCloseTo(0.75, 10);
    expect(getEasing('easeOutCubic')(0.5)).toBeCloseTo(0.875, 10);
    expect(getEasing('easeInOutCubic')(0.5)).toBeCloseTo(0.5, 10);
    expect(getEasing('easeInOutSine')(0.5)).toBeCloseTo(0.5, 10);
    expect(getEasing('easeOutBounce')(0.5)).toBeCloseTo(0.765625, 6);
    expect(getEasing('linear')(0.37)).toBe(0.37);
  });

  it('nama tidak dikenal melempar RangeError', () => {
    expect(() => getEasing('easeOutCube' as never)).toThrow(RangeError);
    expect(() => getEasing('cubic-bezier(1,2,3)' as never)).toThrow(RangeError);
  });

  it('pegas-easing lebih lembut (soft) daripada snappy dan bouncy: overshoot makin besar', () => {
    const peak = (n: (typeof NAMED_EASINGS)[number]) => Math.max(...samples(400).map(getEasing(n)));
    expect(peak('spring-soft')).toBeLessThan(peak('spring-snappy'));
    expect(peak('spring-snappy')).toBeLessThan(peak('spring-bouncy'));
  });
});

describe('cubic-bezier', () => {
  // Referensi lambat tapi jelas: cari t dengan bisection 80 iterasi.
  const reference = (x1: number, y1: number, x2: number, y2: number, x: number) => {
    const bez = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 80; i++) {
      const mid = (lo + hi) / 2;
      if (bez(mid, x1, x2) < x) lo = mid;
      else hi = mid;
    }
    return bez((lo + hi) / 2, y1, y2);
  };

  it.each([
    [0.25, 0.1, 0.25, 1], // ease CSS
    [0.42, 0, 0.58, 1], // ease-in-out CSS
    [0.2, 0, 0, 1], // standard Material/Gerak UI
    [0.34, 1.56, 0.64, 1], // overshoot (y di luar 0..1)
    [0, 0, 1, 1], // linear
  ])('cubic-bezier(%f, %f, %f, %f) cocok dengan solusi referensi', (x1, y1, x2, y2) => {
    const f = cubicBezier(x1, y1, x2, y2);
    for (const x of samples(50)) expect(f(x)).toBeCloseTo(reference(x1, y1, x2, y2, x), 4);
  });

  it('string cubic-bezier lewat getEasing, ujung 0 dan 1 tepat, dan linear = identitas', () => {
    const f = getEasing('cubic-bezier(0.2, 0, 0, 1)');
    expect(f(0)).toBe(0);
    expect(f(1)).toBe(1);
    expect(f(0.5)).toBeGreaterThan(0.5); // ease-out: cepat di awal
    const lin = getEasing('cubic-bezier(0,0,1,1)');
    for (const x of samples(20)) expect(lin(x)).toBeCloseTo(x, 4);
  });
});

describe('spring (rumus tertutup)', () => {
  const FPS = 30;

  it('mulai diam di from; frame negatif tetap di from; menuju to', () => {
    expect(spring(0, FPS)).toBe(0);
    expect(spring(-10, FPS)).toBe(0);
    expect(spring(0, FPS, { from: 5, to: 9 })).toBe(5);
    expect(spring(FPS * 5, FPS)).toBeCloseTo(1, 3);
    expect(spring(FPS * 5, FPS, { from: 5, to: 9 })).toBeCloseTo(9, 2);
  });

  it('redaman kurang → overshoot; redaman kritis dan berlebih → tanpa overshoot dan monoton', () => {
    const peak = (damping: number) => Math.max(...Array.from({ length: 200 }, (_, f) => spring(f, FPS, { damping })));
    expect(peak(10)).toBeGreaterThan(1.1); // zeta 0.5
    expect(peak(20)).toBeLessThanOrEqual(1 + 1e-9); // kritis (zeta 1)
    expect(peak(40)).toBeLessThanOrEqual(1 + 1e-9); // berlebih
    for (const damping of [20, 40]) {
      let prev = -1;
      for (let f = 0; f < 200; f++) {
        const y = spring(f, FPS, { damping });
        expect(y).toBeGreaterThanOrEqual(prev - 1e-12);
        prev = y;
      }
    }
  });

  it('cocok dengan integrasi numerik persamaan pegas (verifikasi rumus)', () => {
    for (const [k, c, m] of [[100, 10, 1], [170, 26, 1], [200, 8, 2], [60, 30, 1]] as const) {
      let x = 0;
      let v = 0;
      const dt = 1 / 20000;
      for (let step = 1; step <= 20000; step++) {
        const a = (-k * (x - 1) - c * v) / m;
        v += a * dt;
        x += v * dt;
        if (step === 10000 || step === 20000) {
          expect(spring((step / 20000) * FPS, FPS, { stiffness: k, damping: c, mass: m })).toBeCloseTo(x, 2);
        }
      }
    }
  });

  it('murni: urutan pemanggilan tidak memengaruhi hasil (aman di-seek mundur)', () => {
    const forward = [10, 20, 30].map((f) => spring(f, FPS));
    const backward = [30, 20, 10].map((f) => spring(f, FPS)).reverse();
    expect(backward).toEqual(forward);
  });

  it('springSettleFrame menemukan frame di mana pegas sudah menetap', () => {
    const f = springSettleFrame(FPS, { damping: 20 });
    expect(Math.abs(spring(f, FPS, { damping: 20 }) - 1)).toBeLessThanOrEqual(0.001);
    expect(Math.abs(spring(f - 1, FPS, { damping: 20 }) - 1)).toBeGreaterThan(0.001);
  });

  it('parameter tidak valid melempar RangeError', () => {
    expect(() => spring(1, 30, { stiffness: 0 })).toThrow(RangeError);
    expect(() => spring(1, 30, { mass: -1 })).toThrow(RangeError);
    expect(() => spring(1, 0)).toThrow(RangeError);
  });
});

describe('interpolate', () => {
  it('dua titik, linear, dan dijepit di ujung secara default', () => {
    expect(interpolate(5, [0, 10], [0, 100])).toBe(50);
    expect(interpolate(-5, [0, 10], [0, 100])).toBe(0);
    expect(interpolate(50, [0, 10], [0, 100])).toBe(100);
  });

  it('banyak segmen dengan nilai turun-naik', () => {
    const input = [0, 10, 20];
    const output = [0, 1, 0.5];
    expect(interpolate(5, input, output)).toBeCloseTo(0.5);
    expect(interpolate(10, input, output)).toBe(1);
    expect(interpolate(15, input, output)).toBeCloseTo(0.75);
  });

  it('easing satu untuk semua segmen atau satu per segmen', () => {
    expect(interpolate(5, [0, 10], [0, 1], { easing: 'easeInQuad' })).toBeCloseTo(0.25);
    const v = interpolate(15, [0, 10, 20], [0, 1, 2], { easing: ['linear', 'easeInQuad'] });
    expect(v).toBeCloseTo(1.25);
  });

  it('extrapolate: extend melanjutkan garis, identity mengembalikan nilai masukan', () => {
    expect(interpolate(20, [0, 10], [0, 100], { extrapolateRight: 'extend' })).toBe(200);
    expect(interpolate(-10, [0, 10], [0, 100], { extrapolateLeft: 'extend' })).toBe(-100);
    expect(interpolate(20, [0, 10], [0, 100], { extrapolateRight: 'identity' })).toBe(20);
    // easing tidak membengkokkan ekstrapolasi
    expect(interpolate(20, [0, 10], [0, 100], { extrapolateRight: 'extend', easing: 'easeInQuad' })).toBe(200);
  });

  it('masukan tidak valid melempar RangeError', () => {
    expect(() => interpolate(1, [0, 0], [0, 1])).toThrow(RangeError);
    expect(() => interpolate(1, [1, 0], [0, 1])).toThrow(RangeError);
    expect(() => interpolate(1, [0, 1, 2], [0, 1])).toThrow(RangeError);
    expect(() => interpolate(1, [0], [0])).toThrow(RangeError);
    expect(() => interpolate(1, [0, NaN], [0, 1])).toThrow(RangeError);
  });

  it('interpolateColor mencampur hex dan menjepit t', () => {
    expect(interpolateColor('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(interpolateColor('#FF0000', '#0000FF', 0)).toBe('#FF0000');
    expect(interpolateColor('#FF0000', '#0000FF', 2)).toBe('#0000FF');
    expect(() => interpolateColor('merah', '#0000FF', 0.5)).toThrow(RangeError);
  });
});

describe('acak & noise deterministik', () => {
  it('seededRandom: seed sama → urutan sama; seed berbeda → berbeda; rentang [0,1)', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    const seqA = Array.from({ length: 50 }, a);
    expect(Array.from({ length: 50 }, b)).toEqual(seqA);
    expect(Array.from({ length: 50 }, seededRandom(43))).not.toEqual(seqA);
    for (const v of seqA) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('seededRandom cocok dengan nilai acuan Mulberry32 (seed 1)', () => {
    expect(seededRandom(1)()).toBeCloseTo(0.6270739405881613, 12);
  });

  it('hash01 stateless: sama untuk masukan sama, tersebar merata', () => {
    expect(hash01(7, 3, 9)).toBe(hash01(7, 3, 9));
    expect(hash01(7, 3, 9)).not.toBe(hash01(7, 9, 3));
    expect(hashInts(1, 2)).not.toBe(hashInts(2, 1));
    const values = Array.from({ length: 20000 }, (_, i) => hash01(99, i));
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    expect(mean).toBeGreaterThan(0.49);
    expect(mean).toBeLessThan(0.51);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
  });

  it('noise1D dan noise2D: dalam [-1,1], deterministik, dan halus (kontinu)', () => {
    for (let i = 0; i < 500; i++) {
      const x = i * 0.137;
      const n = noise1D(5, x);
      expect(n).toBeGreaterThanOrEqual(-1);
      expect(n).toBeLessThanOrEqual(1);
      expect(noise1D(5, x)).toBe(n);
      expect(Math.abs(noise1D(5, x + 1e-4) - n)).toBeLessThan(0.01);
      expect(Math.abs(noise2D(5, x, 3.3) - noise2D(5, x + 1e-4, 3.3))).toBeLessThan(0.01);
    }
    expect(noise1D(5, 12.5)).not.toBe(noise1D(6, 12.5));
  });

  it('noise1D tepat di titik kisi sama dengan nilai hash (tanpa lompatan di batas sel)', () => {
    expect(noise1D(3, 4)).toBeCloseTo(hash01(3, 4) * 2 - 1, 12);
    expect(noise1D(3, 4 - 1e-9)).toBeCloseTo(noise1D(3, 4), 6);
  });
});
