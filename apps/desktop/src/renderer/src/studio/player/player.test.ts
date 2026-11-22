import { describe, expect, it, vi } from 'vitest';
import type { FrameScheduler, PlayerClock } from './clock';
import { PlayerController, type PlayerTimeline } from './PlayerController';
import { initialQuality, nextQuality, qualityScale, QUALITY_STEPS } from './quality';

class FakeLoop implements PlayerClock, FrameScheduler {
  t = 100;
  private next = 1;
  private pending = new Map<number, () => void>();
  now = () => this.t;
  request = (cb: () => void) => {
    const id = this.next++;
    this.pending.set(id, cb);
    return id;
  };
  cancel = (id: number) => void this.pending.delete(id);
  get scheduled() {
    return this.pending.size;
  }
  /** Majukan jam `dt` detik lalu jalankan satu frame tampilan. */
  step(dt: number) {
    this.t += dt;
    const [id, cb] = [...this.pending.entries()][0] ?? [];
    if (id === undefined || !cb) return;
    this.pending.delete(id);
    cb();
  }
}

// 3 adegan: 0–59, 60–89, 90–149 @30fps (total 150 = 5 dtk)
const TL: PlayerTimeline = { fps: 30, starts: [0, 60, 90], total: 150 };
const make = (extra: Partial<ConstructorParameters<typeof PlayerController>[1]> = {}, tl = TL) => {
  const loop = new FakeLoop();
  const c = new PlayerController(tl, { clock: loop, scheduler: loop, ...extra });
  return { loop, c };
};
const FRAME = 1 / 30;

describe('PlayerController — transport', () => {
  it('mulai di frame 0, tidak memutar, dan seek tepat ±0 frame (bilangan bulat, dijepit)', () => {
    const { c } = make();
    expect(c.getSnapshot()).toMatchObject({ frame: 0, playing: false });
    c.seek(37);
    expect(c.getSnapshot().frame).toBe(37);
    c.seek(37.9);
    expect(c.getSnapshot().frame).toBe(37);
    c.seek(-5);
    expect(c.getSnapshot().frame).toBe(0);
    c.seek(9999);
    expect(c.getSnapshot().frame).toBe(149);
    c.seek(Number.NaN);
    expect(c.getSnapshot().frame).toBe(0);
  });

  it('frame mengikuti jam, bukan jumlah tick: 1 detik = 30 frame meski tampilan lambat', () => {
    const { c, loop } = make();
    c.play();
    loop.step(FRAME);
    expect(c.getSnapshot().frame).toBe(1);
    loop.step(1 - FRAME); // satu tick besar (tampilan tersendat)
    expect(c.getSnapshot().frame).toBe(30);
    expect(c.getSnapshot().droppedFrames).toBe(28);
  });

  it('pause menahan frame dan membatalkan rAF; play melanjutkan dari frame itu', () => {
    const { c, loop } = make();
    c.play();
    loop.step(0.5);
    c.pause();
    const paused = c.getSnapshot().frame;
    expect(paused).toBe(15);
    expect(loop.scheduled).toBe(0);
    loop.t += 10; // waktu lewat saat dijeda
    c.play();
    loop.step(FRAME);
    expect(c.getSnapshot().frame).toBe(paused + 1);
  });

  it('seek saat memutar: pemutaran berlanjut dari frame baru', () => {
    const { c, loop } = make();
    c.play();
    loop.step(0.2);
    c.seek(100);
    loop.step(FRAME);
    expect(c.getSnapshot().frame).toBe(101);
    expect(c.getSnapshot().playing).toBe(true);
  });

  it('di akhir tanpa loop: berhenti di frame terakhir; play lagi mulai dari awal', () => {
    const { c, loop } = make();
    c.seek(148);
    c.play();
    loop.step(0.5);
    expect(c.getSnapshot()).toMatchObject({ frame: 149, playing: false });
    expect(loop.scheduled).toBe(0);
    c.play();
    expect(c.getSnapshot().frame).toBe(0);
    expect(c.getSnapshot().playing).toBe(true);
  });

  it('loop seluruh video membungkus tanpa kehilangan fase', () => {
    const { c, loop } = make();
    c.setLoop(true);
    c.seek(140);
    c.play();
    loop.step(0.5); // +15 frame → 155 → bungkus ke 5
    expect(c.getSnapshot().frame).toBe(5);
    loop.step(FRAME * 10);
    expect(c.getSnapshot().frame).toBe(15);
  });

  it('loop satu adegan: tetap di dalam rentang adegan dan melompat ke awalnya', () => {
    const { c, loop } = make();
    c.loopScene(1); // frame 60–89
    expect(c.getSnapshot()).toMatchObject({ frame: 60, loop: true });
    c.play();
    loop.step(29 * FRAME);
    expect(c.getSnapshot().frame).toBe(89);
    loop.step(FRAME * 2);
    expect(c.getSnapshot().frame).toBe(61);
    for (let i = 0; i < 100; i += 1) {
      loop.step(FRAME * 3);
      const f = c.getSnapshot().frame;
      expect(f).toBeGreaterThanOrEqual(60);
      expect(f).toBeLessThan(90);
    }
    c.loopScene(undefined);
    loop.step(FRAME * 100);
    expect(c.getSnapshot().frame).toBeGreaterThanOrEqual(0);
  });

  it('seekToScene dan sceneIndex', () => {
    const { c } = make();
    c.seekToScene(2);
    expect(c.getSnapshot().frame).toBe(90);
    expect(c.sceneIndex).toBe(2);
    c.seek(75);
    expect(c.sceneIndex).toBe(1);
    c.seekToScene(99);
    expect(c.getSnapshot().frame).toBe(90);
    c.seekToScene(-1);
    expect(c.getSnapshot().frame).toBe(0);
  });

  it('setRate mengubah kecepatan tanpa melompat; dijepit 0,25–4', () => {
    const { c, loop } = make();
    c.play();
    loop.step(0.5); // frame 15
    c.setRate(2);
    loop.step(0.5); // +30 frame
    expect(c.getSnapshot().frame).toBe(45);
    c.setRate(100);
    expect(c.getSnapshot().rate).toBe(4);
    c.setRate(0);
    expect(c.getSnapshot().rate).toBe(0.25);
  });

  it('setTimeline: frame dijepit ulang ketika video memendek, dan rentang loop usang dibuang', () => {
    const { c } = make();
    c.loopScene(2);
    c.seek(140);
    c.setTimeline({ fps: 30, starts: [0, 60], total: 90 });
    expect(c.getSnapshot().frame).toBe(89);
    c.setTimeline({ fps: 30, starts: [0, 60], total: 200 });
    expect(c.getSnapshot().frame).toBe(89);
  });

  it('timeline kosong: play tidak melakukan apa-apa', () => {
    const { c, loop } = make({}, { fps: 30, starts: [], total: 0 });
    c.play();
    expect(c.getSnapshot().playing).toBe(false);
    expect(loop.scheduled).toBe(0);
    c.seekToScene(0);
    expect(c.getSnapshot().frame).toBe(0);
  });

  it('onTransport menyelaraskan audio: play/pause/seek dengan waktu detik', () => {
    const onTransport = vi.fn();
    const { c, loop } = make({ onTransport });
    c.seek(30);
    c.play();
    loop.step(0.5);
    c.pause();
    expect(onTransport.mock.calls.map((m) => [m[0].type, m[0].timeSeconds])).toEqual([
      ['seek', 1],
      ['play', 1],
      ['pause', 1.5],
    ]);
  });

  it('dispose membatalkan rAF dan melepas pendengar', () => {
    const { c, loop } = make();
    const l = vi.fn();
    c.subscribe(l);
    c.play();
    c.dispose();
    expect(loop.scheduled).toBe(0);
    l.mockClear();
    c.seek(10);
    expect(l).not.toHaveBeenCalled();
  });
});

describe('PlayerController — langganan', () => {
  it('snapshot stabil bila tidak ada perubahan; pendengar hanya dipanggil saat berubah', () => {
    const { c, loop } = make();
    const l = vi.fn();
    const off = c.subscribe(l);
    const a = c.getSnapshot();
    c.seek(0);
    expect(c.getSnapshot()).toBe(a);
    expect(l).not.toHaveBeenCalled();
    c.play();
    expect(l).toHaveBeenCalledTimes(1);
    loop.step(FRAME * 0.2); // frame belum berganti
    expect(l).toHaveBeenCalledTimes(1);
    loop.step(FRAME);
    expect(l).toHaveBeenCalledTimes(2);
    off();
    loop.step(FRAME);
    expect(l).toHaveBeenCalledTimes(2);
  });
});

describe('kualitas adaptif', () => {
  it('menurunkan skala setelah fps nyata terus di bawah target, dan histeresis menaikkannya perlahan', () => {
    let s = initialQuality();
    expect(qualityScale(s.step)).toBe(1);
    for (let i = 0; i < 40; i += 1) s = nextQuality(s, 1 / 20, 30); // 20 fps
    expect(s.step).toBeGreaterThanOrEqual(1);
    const lowered = s.step;
    for (let i = 0; i < 100; i += 1) s = nextQuality(s, 1 / 30, 30);
    expect(s.step).toBe(lowered); // belum cukup lama stabil → tidak naik
    for (let i = 0; i < 300; i += 1) s = nextQuality(s, 1 / 30, 30);
    expect(s.step).toBeLessThan(lowered);
  });

  it('tidak berosilasi pada fps tepat di antara ambang, dan tidak melewati batas langkah', () => {
    let s = initialQuality();
    for (let i = 0; i < 1000; i += 1) s = nextQuality(s, 1 / 27, 30); // 90% target: zona netral
    expect(s.step).toBe(0);
    for (let i = 0; i < 5000; i += 1) s = nextQuality(s, 1 / 5, 30);
    expect(s.step).toBe(QUALITY_STEPS.length - 1);
    expect(qualityScale(99)).toBe(QUALITY_STEPS.at(-1));
    expect(qualityScale(-3)).toBe(1);
  });

  it('sampel tidak valid diabaikan', () => {
    const s = initialQuality();
    expect(nextQuality(s, 0, 30)).toBe(s);
    expect(nextQuality(s, -1, 30)).toBe(s);
    expect(nextQuality(s, 0.03, 0)).toBe(s);
  });

  it('controller menurunkan kualitas saat tampilan lambat dan mencatat fps', () => {
    const onFpsLog = vi.fn();
    const { c, loop } = make({ onFpsLog });
    c.setLoop(true);
    c.play();
    for (let i = 0; i < 60; i += 1) loop.step(1 / 15); // 15 fps ≪ 30
    const snap = c.getSnapshot();
    expect(snap.quality).toBeLessThan(1);
    expect(onFpsLog).toHaveBeenCalled();
    expect(onFpsLog.mock.calls.at(-1)![0]).toBeCloseTo(15, 0);
  });

  it('30 fps stabil: kualitas tetap penuh dan tidak ada frame terlewat', () => {
    const { c, loop } = make();
    c.setLoop(true);
    c.play();
    for (let i = 0; i < 300; i += 1) loop.step(FRAME);
    expect(c.getSnapshot()).toMatchObject({ quality: 1, droppedFrames: 0 });
  });
});
