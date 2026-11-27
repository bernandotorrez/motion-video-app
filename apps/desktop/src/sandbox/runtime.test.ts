import { describe, expect, it } from 'vitest';
import { clampCanvas, CodeError, compileDraw, installDeterminism, makeApi, makePrng, runFrame } from './runtime';

const api = (over: Partial<Parameters<typeof makeApi>[0]> = {}) =>
  makeApi({ frame: 0, t: 0, p: 0, fps: 30, w: 100, h: 50, u: 0.1, seed: 7, props: { amp: 3 }, ...over });

describe('makePrng', () => {
  it('seed sama → deret sama; seed beda → beda; nilai 0..1', () => {
    const a = makePrng(42);
    const b = makePrng(42);
    const c = makePrng(43);
    const seq = (r: (i: number) => number) => [0, 1, 2, 3].map(r);
    expect(seq(a)).toEqual(seq(b));
    expect(seq(a)).not.toEqual(seq(c));
    for (const v of seq(a)) expect(v >= 0 && v < 1).toBe(true);
  });
});

describe('installDeterminism', () => {
  it('Math.random, Date, performance.now, crypto tetap; API jaringan/timer/penyimpanan hilang', () => {
    const scope: Record<string, unknown> = {
      Math: Object.create(Math), Date, performance: { now: () => 123 }, crypto: { getRandomValues: () => undefined, randomUUID: () => 'x' },
      fetch: () => 1, setTimeout: () => 1, setInterval: () => 1, requestAnimationFrame: () => 1, queueMicrotask: () => 1,
      XMLHttpRequest: class {}, WebSocket: class {}, EventSource: class {}, importScripts: () => 1, indexedDB: {}, caches: {}, Worker: class {},
    };
    installDeterminism(scope, { seed: 5, t: 2 });
    const M = scope['Math'] as Math;
    expect(M.random()).toBe(makePrng(5)(0));
    const D = scope['Date'] as DateConstructor;
    expect(D.now()).toBe(Date.UTC(2026, 0, 1));
    expect(new D().toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(new D(0).getTime()).toBe(0); // tanggal eksplisit tetap boleh
    expect((scope['performance'] as Performance).now()).toBe(2000);
    // PRNG dipakai bersama per frame: urutan panggilan yang sama setelah install ulang → nilai sama.
    installDeterminism(scope, { seed: 5, t: 2 });
    const buf = new Uint8Array(4);
    (scope['crypto'] as Crypto).getRandomValues(buf);
    const again = new Uint8Array(4);
    installDeterminism(scope, { seed: 5, t: 2 });
    (scope['crypto'] as Crypto).getRandomValues(again);
    expect([...buf]).toEqual([...again]);
    for (const k of ['fetch', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'queueMicrotask', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'Worker']) {
      expect(scope[k], k).toBeUndefined();
    }
  });
});

describe('compileDraw + runFrame', () => {
  it('sintaks rusak → CodeError compile', () => {
    expect(() => compileDraw('return <g')).toThrow(CodeError);
    try { compileDraw('return <g'); } catch (e) { expect((e as CodeError).phase).toBe('compile'); }
  });

  it('svg: mengembalikan markup; props dan waktu tersedia', () => {
    const draw = compileDraw("return '<rect width=\"' + api.w + '\" data-a=\"' + api.props.amp + '\"/>';");
    expect(runFrame(draw, api(), 'svg', {}).svg).toBe('<rect width="100" data-a="3"/>');
  });

  it('state lokal tidak terbawa antar-frame', () => {
    const draw = compileDraw('let n = 0; n++; return String(n);');
    expect(runFrame(draw, api(), 'svg', {}).svg).toBe('1');
    expect(runFrame(draw, api({ frame: 1 }), 'svg', {}).svg).toBe('1');
  });

  it('menulis global (self.x / variabel tak dideklarasikan) → CodeError determinism atau draw', () => {
    const scope: Record<string, unknown> = {};
    const explicit = compileDraw('api.self.leak = 1; return "";');
    expect(() => runFrame(explicit, { ...api(), self: scope } as never, 'svg', scope)).toThrow(expect.objectContaining({ phase: 'determinism' }));
    expect(scope['leak']).toBeUndefined();
    const implicit = compileDraw('leak2 = 1; return "";');
    expect(() => runFrame(implicit, api(), 'svg', scope)).toThrow(expect.objectContaining({ phase: 'draw' }));
  });

  it('svg > batas atau bukan string → CodeError draw', () => {
    expect(() => runFrame(compileDraw("return 'x'.repeat(2 * 1024 * 1024 + 1);"), api(), 'svg', {})).toThrow(expect.objectContaining({ phase: 'draw' }));
    expect(() => runFrame(compileDraw('return 42;'), api(), 'svg', {})).toThrow(expect.objectContaining({ phase: 'draw' }));
  });

  it('galat saat draw → CodeError draw dengan pesan asli', () => {
    expect(() => runFrame(compileDraw("throw new Error('boom')"), api(), 'svg', {})).toThrow(expect.objectContaining({ phase: 'draw', message: expect.stringContaining('boom') }));
  });

  it('api beku: kode tidak bisa mengubah props/ease', () => {
    const draw = compileDraw('api.props.amp = 9; return String(api.props.amp);');
    expect(() => runFrame(draw, api(), 'svg', {})).toThrow(expect.objectContaining({ phase: 'draw' }));
  });
});

describe('clampCanvas', () => {
  it('dijepit ke 4096 per sisi dan minimal 1', () => {
    expect(clampCanvas(10000, 20)).toEqual({ w: 4096, h: 20 });
    expect(clampCanvas(0.2, 5000.7)).toEqual({ w: 1, h: 4096 });
  });
});
