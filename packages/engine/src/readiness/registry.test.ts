import { describe, expect, it, vi } from 'vitest';
import { AssetTimeoutError, ReadinessRegistry, type ReadinessClock } from './registry';

/** Jam palsu: timer tidak berjalan sendiri; tes yang memicunya. */
function fakeClock() {
  const timers = new Map<number, { cb: () => void; ms: number }>();
  let id = 0;
  const clock: ReadinessClock = {
    setTimeout: (cb, ms) => {
      timers.set(++id, { cb, ms });
      return id;
    },
    clearTimeout: (h) => void timers.delete(h as number),
  };
  return { clock, timers, fire: () => [...timers.values()].forEach((t) => t.cb()) };
}

describe('ReadinessRegistry', () => {
  it('kosong = siap, dan waitUntilReady langsung selesai', async () => {
    const r = new ReadinessRegistry();
    expect(r.isReady).toBe(true);
    await expect(r.waitUntilReady()).resolves.toBeUndefined();
  });

  it('frame baru siap setelah SEMUA aset selesai dimuat (AC T-026)', async () => {
    const r = new ReadinessRegistry();
    const doneA = r.register('img:a.png');
    const doneB = r.register('font:Baloo 2');
    let resolved = false;
    const waiting = r.waitUntilReady().then(() => (resolved = true));
    await Promise.resolve();
    expect(r.pending.sort()).toEqual(['font:Baloo 2', 'img:a.png']);
    doneA();
    await Promise.resolve();
    expect(resolved).toBe(false); // masih menunggu font
    doneB();
    await waiting;
    expect(resolved).toBe(true);
    expect(r.isReady).toBe(true);
  });

  it('timeout melempar AssetTimeoutError berisi nama aset yang masih menunggu (AC T-026)', async () => {
    const r = new ReadinessRegistry();
    r.register('img:besar.png');
    const done2 = r.register('lottie:ombak');
    done2();
    const { clock, timers, fire } = fakeClock();
    const waiting = r.waitUntilReady({ timeoutMs: 10_000, clock });
    expect([...timers.values()][0]?.ms).toBe(10_000);
    fire();
    const error = await waiting.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AssetTimeoutError);
    expect(error).toMatchObject({ code: 'ASSET_TIMEOUT', pending: ['img:besar.png'], timeoutMs: 10_000 });
    expect((error as Error).message).toContain('img:besar.png');
    expect((error as Error).message).not.toContain('lottie:ombak');
  });

  it('default batas waktu 10 detik', async () => {
    const r = new ReadinessRegistry();
    r.register('x');
    const { clock, timers, fire } = fakeClock();
    const waiting = r.waitUntilReady({ clock });
    expect([...timers.values()][0]?.ms).toBe(10_000);
    fire();
    await expect(waiting).rejects.toBeInstanceOf(AssetTimeoutError);
  });

  it('timer dibersihkan saat aset selesai sebelum batas waktu', async () => {
    const r = new ReadinessRegistry();
    const done = r.register('x');
    const { clock, timers } = fakeClock();
    const waiting = r.waitUntilReady({ clock });
    expect(timers.size).toBe(1);
    done();
    await waiting;
    expect(timers.size).toBe(0);
  });

  it('done aman dipanggil berulang; kunci yang sama dihitung referensinya', () => {
    const r = new ReadinessRegistry();
    const a = r.register('img:sama');
    const b = r.register('img:sama');
    a();
    a(); // tidak boleh mengurangi referensi milik b
    expect(r.isReady).toBe(false);
    b();
    expect(r.isReady).toBe(true);
  });

  it('settle dipanggil setelah siap; aset baru yang muncul saat settle ikut ditunggu', async () => {
    const r = new ReadinessRegistry();
    r.register('a')();
    let lateDone: (() => void) | undefined;
    const settle = vi.fn(async () => {
      if (!lateDone) lateDone = r.register('img:muncul-belakangan');
    });
    let finished = false;
    const waiting = r.waitUntilReady({ settle }).then(() => (finished = true));
    await new Promise((res) => setTimeout(res, 0));
    expect(settle).toHaveBeenCalledTimes(1);
    expect(finished).toBe(false);
    lateDone!();
    await waiting;
    expect(settle).toHaveBeenCalledTimes(2);
    expect(finished).toBe(true);
  });
});
