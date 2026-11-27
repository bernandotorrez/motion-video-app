import type { AnimationPresetData, SceneElementData } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { elementState, revealProgress, staggerDelay, TRANSITION_PRESETS, EMPHASIS_PRESETS, type ElementContext, type ElementVisualState } from './index';

const FPS = 30;
const ctx = (frame: number, extra: Partial<ElementContext> = {}): ElementContext => ({ frame, sceneDuration: 120, fps: FPS, seed: 42, ...extra });

const shape = (extra: Record<string, unknown> = {}): SceneElementData =>
  ({ id: 'el1', type: 'shape', name: 'Bentuk', shape: 'rect', from: 10, transform: { x: 100, y: 50 }, ...extra }) as SceneElementData;

const withEnter = (preset: string, extra: Partial<AnimationPresetData> = {}) =>
  shape({ enter: { preset, duration: 20, ...extra } });

/** Bandingkan keadaan tanpa bidang kemajuan (yang memang berbeda). */
const core = (s: ElementVisualState) => {
  const { enterProgress, exitProgress, ...rest } = s;
  void enterProgress;
  void exitProgress;
  return rest;
};

describe('jendela waktu elemen', () => {
  it('belum tampil sebelum from, tampil di from', () => {
    expect(elementState(shape(), ctx(9))).toMatchObject({ visible: false, opacity: 0 });
    expect(elementState(shape(), ctx(10)).visible).toBe(true);
  });

  it('dengan duration: hilang tepat di from+duration', () => {
    const el = shape({ duration: 30 });
    expect(elementState(el, ctx(39)).visible).toBe(true);
    expect(elementState(el, ctx(40)).visible).toBe(false);
  });

  it('tanpa duration: bertahan sampai adegan usai dan terus menahan (untuk transisi)', () => {
    expect(elementState(shape(), ctx(119)).visible).toBe(true);
    expect(elementState(shape(), ctx(500)).visible).toBe(true);
  });

  it('keadaan dasar memakai transform (x, y, scale, rotation, opacity)', () => {
    const s = elementState(shape({ transform: { x: 5, y: 6, scale: 2, rotation: 30, opacity: 0.5, width: 80 } }), ctx(10));
    expect(s).toMatchObject({ x: 5, y: 6, scale: 2, rotation: 30, opacity: 0.5, width: 80, blur: 0, glitch: 0 });
  });
});

describe('preset masuk', () => {
  const names = Object.keys(TRANSITION_PRESETS);
  it('mencakup semua preset masuk/keluar di spesifikasi kecuali none', () => {
    expect(names.sort()).toEqual(
      ['fade', 'slide', 'scale', 'pop', 'blur', 'rotate', 'flip', 'wipe', 'mask-reveal', 'typewriter', 'word-by-word', 'char-cascade', 'draw-on', 'bounce', 'drop', 'elastic', 'zoom-through', 'glitch'].sort(),
    );
  });

  it.each(names)('%s: awal ≠ dasar, akhir (frame from+duration) = dasar', (preset) => {
    const base = core(elementState(shape(), ctx(30)));
    const start = elementState(withEnter(preset), ctx(10));
    const end = elementState(withEnter(preset), ctx(30));
    expect(core(start), `${preset} di awal harus berbeda dari keadaan akhir`).not.toEqual(base);
    expect(core(end)).toEqual(base);
    expect(start.enterProgress).toBe(0);
    expect(end.enterProgress).toBe(1);
  });

  it('none tidak mengubah apa pun', () => {
    expect(core(elementState(withEnter('none'), ctx(10)))).toEqual(core(elementState(shape(), ctx(10))));
  });

  it('slide memakai arah asal dan jarak: dari kiri → mulai di sebelah kiri posisi akhir', () => {
    const s = elementState(withEnter('slide', { params: { direction: 'left', distance: 300 } }), ctx(10));
    expect(s.x).toBe(100 - 300);
    expect(s.y).toBe(50);
    expect(elementState(withEnter('slide', { params: { direction: 'down', distance: 100 } }), ctx(10)).y).toBe(150);
  });

  it('easing dipakai: easeOutExpo lebih cepat di awal daripada linear', () => {
    const lin = elementState(withEnter('fade', { easing: 'linear' }), ctx(15)).opacity;
    const expo = elementState(withEnter('fade', { easing: 'easeOutExpo' }), ctx(15)).opacity;
    expect(lin).toBeCloseTo(0.25);
    expect(expo).toBeGreaterThan(0.8); // 1 - 2^(-2.5) ≈ 0,82 pada seperempat jalan
    expect(expo).toBeGreaterThan(lin * 3);
  });

  it('pegas bouncy melewati 1 (overshoot) pada scale sebelum menetap', () => {
    const peak = Math.max(...Array.from({ length: 21 }, (_, i) => elementState(withEnter('scale', { easing: 'spring-bouncy' }), ctx(10 + i)).scale));
    expect(peak).toBeGreaterThan(1.01);
  });

  it('glitch tidak berkedip: opacity tidak pernah turun selama animasi masuk (aman WCAG 2.3.1)', () => {
    const opacities = Array.from({ length: 21 }, (_, i) => elementState(withEnter('glitch', { params: { frequency: 3 } }), ctx(10 + i)).opacity);
    for (let i = 1; i < opacities.length; i++) expect(opacities[i]!).toBeGreaterThanOrEqual(opacities[i - 1]! - 1e-12);
  });

  it('typewriter dan word-by-word menghasilkan textReveal; wipe menghasilkan clip; draw-on menghasilkan drawProgress', () => {
    expect(elementState(withEnter('typewriter', { easing: 'linear' }), ctx(20)).textReveal).toEqual({ mode: 'chars', progress: 0.5 });
    expect(elementState(withEnter('word-by-word', { easing: 'linear' }), ctx(20)).textReveal).toEqual({ mode: 'words', progress: 0.5 });
    expect(elementState(withEnter('char-cascade', { easing: 'linear' }), ctx(20)).textReveal?.mode).toBe('cascade');
    expect(elementState(withEnter('wipe', { easing: 'linear', params: { direction: 'right' } }), ctx(20)).clip).toEqual({ kind: 'wipe', direction: 'right', progress: 0.5 });
    expect(elementState(withEnter('draw-on', { easing: 'linear' }), ctx(20)).drawProgress).toBe(0.5);
  });
});

describe('preset keluar', () => {
  const exitEl = (preset: string) => shape({ duration: 60, exit: { preset, duration: 20, easing: 'linear' } });

  it.each(Object.keys(TRANSITION_PRESETS))('%s: di awal jendela keluar = dasar; selesai → tak terlihat', (preset) => {
    const el = exitEl(preset);
    const base = core(elementState(shape({ duration: 60 }), ctx(40)));
    // jendela keluar: frame 50..70 (from 10 + duration 60 = 70, durasi keluar 20)
    expect(core(elementState(el, ctx(50)))).toEqual(base);
    const mid = elementState(el, ctx(60));
    expect(core(mid)).not.toEqual(base);
    expect(mid.exitProgress).toBeCloseTo(0.5);
    expect(elementState(el, ctx(70))).toMatchObject({ visible: false, opacity: 0 });
  });

  it('keluar adalah kebalikan masuk: slide dari kiri keluar ke kiri', () => {
    const el = shape({ duration: 60, exit: { preset: 'slide', duration: 20, easing: 'linear', params: { direction: 'left', distance: 200 } } });
    expect(elementState(el, ctx(60)).x).toBeCloseTo(100 - 100); // setengah jalan ke kiri
  });

  it('tanpa duration elemen, keluar mengikuti akhir adegan', () => {
    const el = shape({ exit: { preset: 'fade', duration: 20, easing: 'linear' } });
    expect(elementState(el, ctx(99)).opacity).toBe(1);
    expect(elementState(el, ctx(110)).opacity).toBeCloseTo(0.5);
    expect(elementState(el, ctx(120)).visible).toBe(false);
  });
});

describe('elastic', () => {
  it('melampaui ukuran akhir (efek pegas) lalu mendarat tepat di 1, berbeda dengan pop', () => {
    const el = withEnter('elastic');
    const scales = Array.from({ length: 21 }, (_, i) => elementState(el, ctx(10 + i)).scale);
    expect(Math.max(...scales)).toBeGreaterThan(1.05);
    expect(elementState(el, ctx(30)).scale).toBe(1);
    const pop = Array.from({ length: 21 }, (_, i) => elementState(withEnter('pop'), ctx(10 + i)).scale);
    expect(Math.max(...pop)).toBeLessThanOrEqual(1);
  });
});

describe('preset penekanan', () => {
  const emph = (preset: string, params?: AnimationPresetData['params']) =>
    shape({ emphasis: [{ preset, at: 20, duration: 40, easing: 'linear', ...(params ? { params } : {}) }] });
  const at = (el: SceneElementData, f: number) => elementState(el, ctx(f));
  const base = core(elementState(shape(), ctx(40)));

  it('mencakup semua preset penekanan di spesifikasi', () => {
    expect(Object.keys(EMPHASIS_PRESETS).sort()).toEqual(
      ['pulse', 'wiggle', 'shake', 'float', 'spin', 'highlight-sweep', 'underline', 'count-up', 'heartbeat', 'sway', 'drift', 'dash-travel'].sort(),
    );
  });

  it('sway: goyang rotasi terus-menerus (tidak meluruh) dan kembali tegak di ujung jendela', () => {
    const el = emph('sway', { amount: 5 });
    const rot = Array.from({ length: 41 }, (_, i) => at(el, 30 + i).rotation);
    expect(rot[0]).toBeCloseTo(0);
    expect(rot[40]).toBeCloseTo(0);
    expect(Math.max(...rot)).toBeGreaterThan(4);
    expect(Math.min(...rot)).toBeLessThan(-4);
    // Paruh kedua masih sama kuatnya (beda dengan wiggle yang meluruh).
    expect(Math.max(...rot.slice(20).map(Math.abs))).toBeGreaterThan(4);
  });

  it('drift: bergeser pelan sejauh distance ke arah direction, lalu MENAHAN posisi setelah jendela', () => {
    const el = emph('drift', { direction: 'right', distance: 60 });
    expect(at(el, 30).x).toBeCloseTo(100);
    expect(at(el, 50).x).toBeGreaterThan(110);
    expect(at(el, 70).x).toBeCloseTo(160);
    expect(at(el, 110).x).toBeCloseTo(160);
  });

  it('dash-travel: pola garis berjalan di jendela (offset berubah tiap frame), tidak ada di luar jendela', () => {
    const el = emph('dash-travel', { amount: 10, frequency: 1.5 });
    expect(at(el, 25).dashTravel).toBeUndefined();
    expect(at(el, 75).dashTravel).toBeUndefined();
    const a = at(el, 40).dashTravel;
    const b = at(el, 41).dashTravel;
    expect(a).toBeDefined();
    expect(a!.dash + a!.gap).toBeCloseTo(0.1);
    expect(a!.offset).not.toBeCloseTo(b!.offset, 4);
    expect(at(el, 40)).toEqual(at(el, 40));
  });

  it.each(['pulse', 'heartbeat', 'wiggle', 'shake', 'float'])('%s: diam di awal dan akhir jendela, bergerak di tengah', (preset) => {
    const el = emph(preset);
    // jendela: from(10) + at(20) = 30 .. 70
    expect(core(at(el, 29))).toEqual(core(elementState(shape(), ctx(29))));
    expect(core(at(el, 30))).toEqual(core(elementState(shape(), ctx(30))));
    expect(core(at(el, 70))).toEqual(core(elementState(shape(), ctx(70))));
    const moving = Array.from({ length: 40 }, (_, i) => core(at(el, 31 + i))).some((s) => JSON.stringify(s) !== JSON.stringify(base));
    expect(moving).toBe(true);
  });

  it('pulse membesar lalu kembali; amount mengatur besar', () => {
    expect(at(emph('pulse', { amount: 0.2 }), 50).scale).toBeCloseTo(1.2);
    expect(at(emph('pulse'), 50).scale).toBeCloseTo(1.08);
  });

  it('spin memutar angle derajat; count-up dan highlight memberi kemajuan', () => {
    expect(at(emph('spin', { angle: 180 }), 70).rotation).toBeCloseTo(180);
    expect(at(emph('count-up'), 50).countUp).toBeCloseTo(0.5);
    expect(at(emph('underline'), 50).highlight).toEqual({ kind: 'underline', progress: 0.5 });
    expect(at(emph('highlight-sweep'), 50).highlight?.kind).toBe('sweep');
  });

  it('shake deterministik dan bergantung pada seed + id elemen', () => {
    const a = at(emph('shake'), 45);
    expect(at(emph('shake'), 45)).toEqual(a);
    expect(elementState(emph('shake'), ctx(45, { seed: 43 })).x).not.toBe(a.x);
    const other = { ...emph('shake'), id: 'el2' } as SceneElementData;
    expect(at(other, 45).x).not.toBe(a.x);
  });

  it('penekanan default mulai setelah animasi masuk selesai', () => {
    const el = shape({ enter: { preset: 'fade', duration: 20, easing: 'linear' }, emphasis: [{ preset: 'pulse', duration: 40, easing: 'linear' }] });
    expect(elementState(el, ctx(30)).scale).toBe(1); // jendela penekanan baru mulai di frame 30 (10 + 20)
    expect(elementState(el, ctx(50)).scale).toBeCloseTo(1.08);
  });

  it('preset masuk yang salah dipakai sebagai penekanan diabaikan (bukan error)', () => {
    expect(core(at(emph('fade'), 50))).toEqual(core(elementState(shape(), ctx(50))));
  });
});

describe('keyframe', () => {
  const kf = (keyframes: SceneElementData['keyframes'], extra: Record<string, unknown> = {}) => shape({ keyframes, ...extra });

  it('sebelum keyframe pertama pakai dasar, di antaranya interpolasi, sesudahnya menahan nilai terakhir', () => {
    const el = kf({ opacity: [{ frame: 20, value: 0, easing: 'linear' }, { frame: 40, value: 1 }] });
    expect(elementState(el, ctx(15)).opacity).toBe(1); // dasar (keyframe belum aktif)
    expect(elementState(el, ctx(20)).opacity).toBe(0);
    expect(elementState(el, ctx(30)).opacity).toBeCloseTo(0.5);
    expect(elementState(el, ctx(40)).opacity).toBe(1);
    expect(elementState(el, ctx(100)).opacity).toBe(1);
  });

  it('keyframe MENIMPA hasil preset di rentangnya', () => {
    const el = kf({ x: [{ frame: 10, value: -400, easing: 'linear' }, { frame: 30, value: 0 }] }, { enter: { preset: 'slide', duration: 20, params: { direction: 'right', distance: 999 } } });
    expect(elementState(el, ctx(20)).x).toBeCloseTo(-200); // bukan 100 + offset slide
  });

  it('easing per keyframe berlaku untuk segmen yang dimulai di keyframe itu', () => {
    const el = kf({ scale: [{ frame: 0, value: 0, easing: 'easeInQuad' }, { frame: 20, value: 1 }] });
    expect(elementState(el, ctx(10)).scale).toBeCloseTo(0.25);
  });

  it('warna hex diinterpolasi; token tema ditahan sampai keyframe berikutnya', () => {
    const hex = kf({ color: [{ frame: 0, value: '#000000', easing: 'linear' }, { frame: 10, value: '#FFFFFF' }] }, { from: 0 });
    expect(elementState(hex, ctx(5)).color).toBe('#808080');
    const token = kf({ fill: [{ frame: 0, value: '$accent' }, { frame: 10, value: '$ink' }] }, { from: 0 });
    expect(elementState(token, ctx(5)).fill).toBe('$accent');
    expect(elementState(token, ctx(10)).fill).toBe('$ink');
  });

  it('drawProgress, value, blur, width, height dan rotation bisa dianimasikan', () => {
    const el = kf({
      drawProgress: [{ frame: 0, value: 0, easing: 'linear' }, { frame: 10, value: 1 }],
      value: [{ frame: 0, value: 0, easing: 'linear' }, { frame: 10, value: 200 }],
      width: [{ frame: 0, value: 100 }],
      rotation: [{ frame: 0, value: 45 }],
    }, { from: 0 });
    const s = elementState(el, ctx(5));
    expect(s).toMatchObject({ drawProgress: 0.5, value: 100, width: 100, rotation: 45 });
  });
});

describe('determinisme dan grup', () => {
  it('hasil hanya bergantung pada masukan: urutan panggilan tidak berpengaruh (aman di-seek mundur)', () => {
    const el = shape({ enter: { preset: 'glitch', duration: 20, params: { amount: 30 } }, emphasis: [{ preset: 'shake', at: 20, duration: 40 }] });
    const frames = [10, 14, 22, 35, 60, 15, 10];
    const first = frames.map((f) => elementState(el, ctx(f)));
    const second = [...frames].reverse().map((f) => elementState(el, ctx(f))).reverse();
    expect(second).toEqual(first);
  });

  it('staggerDelay: jeda masuk anak grup', () => {
    expect(staggerDelay({ stagger: 4 }, 0)).toBe(0);
    expect(staggerDelay({ stagger: 4 }, 3)).toBe(12);
    expect(staggerDelay({}, 5)).toBe(0);
  });

  it('revealProgress: unit terungkap berurutan dengan kemajuan parsial', () => {
    expect(revealProgress(0, 4, 0)).toBe(0);
    expect(revealProgress(0, 4, 0.125)).toBeCloseTo(0.5);
    expect(revealProgress(0, 4, 0.25)).toBe(1);
    expect(revealProgress(2, 4, 0.5)).toBe(0);
    expect(revealProgress(2, 4, 1)).toBe(1);
    expect(revealProgress(0, 0, 0)).toBe(1);
  });
});
