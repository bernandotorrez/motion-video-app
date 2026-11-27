/**
 * Logika murni runner elemen `code` (spec custom-code-scene §5.2–5.3). Dipakai Worker di dalam iframe sandbox; tidak
 * menyentuh DOM, sehingga bisa diuji di Vitest. Batas waktu TIDAK di sini: timer di iframe kecil diperlambat Chromium
 * (lihat code-scene-spike.md), jadi `CodeHost` (induk) yang menghentikan Worker.
 */

/** Batas sama dengan `CODE_MARKUP_MAX_BYTES`/`CODE_CANVAS_MAX_PX` di scene-spec (runner tidak mengimpor paket lain agar bundelnya mandiri). */
export const MARKUP_MAX_CHARS = 2 * 1024 * 1024;
export const CANVAS_MAX_PX = 4096;
export const FROZEN_EPOCH_MS = Date.UTC(2026, 0, 1);

export type CodePhase = 'compile' | 'draw' | 'determinism' | 'timeout';
export class CodeError extends Error {
  constructor(
    readonly phase: CodePhase,
    message: string,
  ) {
    super(message);
    this.name = 'CodeError';
  }
}

export interface DrawApi {
  readonly frame: number;
  readonly t: number;
  readonly p: number;
  readonly fps: number;
  readonly w: number;
  readonly h: number;
  readonly u: number;
  readonly seed: number;
  readonly props: Readonly<Record<string, number | string | boolean>>;
  readonly rand: (i: number) => number;
  readonly ease: Readonly<{ in(x: number): number; out(x: number): number; inOut(x: number): number; spring(x: number): number }>;
  readonly ctx?: unknown;
}

/** mulberry32 atas (seed, i): deterministik dan tanpa state, jadi `rand(i)` sama di frame mana pun. */
export function makePrng(seed: number): (i: number) => number {
  return (i: number) => {
    let a = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(i | 0, 0x85ebca6b)) >>> 0;
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const EASE = Object.freeze({
  in: (x: number) => clamp01(x) ** 3,
  out: (x: number) => 1 - (1 - clamp01(x)) ** 3,
  inOut: (x: number) => {
    const v = clamp01(x);
    return v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2;
  },
  spring: (x: number) => {
    const v = clamp01(x);
    return v >= 1 ? 1 : 1 - Math.exp(-6 * v) * Math.cos(10 * v);
  },
});

export function makeApi(input: Omit<DrawApi, 'rand' | 'ease' | 'props'> & { props: Record<string, number | string | boolean> }): DrawApi {
  return Object.freeze({ ...input, props: Object.freeze({ ...input.props }), rand: makePrng(input.seed), ease: EASE });
}

const REMOVED = ['fetch', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'queueMicrotask', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'Worker'] as const;

/** Menghapus properti dari objek dan seluruh rantai prototipenya (global Worker sering didefinisikan di prototipe). */
function removeEverywhere(scope: Record<string, unknown>, key: string): void {
  let o: object | null = scope;
  while (o && o !== Object.prototype) {
    if (Object.prototype.hasOwnProperty.call(o, key)) {
      try {
        Object.defineProperty(o, key, { value: undefined, configurable: true, writable: false });
      } catch {
        // properti tak bisa diubah: biarkan; CSP & origin opaque tetap memblokir efeknya
      }
    }
    o = Object.getPrototypeOf(o) as object | null;
  }
}

/** Shim determinisme (dipasang ulang tiap frame agar PRNG mulai dari awal dan `performance.now` mengikuti `t`). */
export function installDeterminism(scope: Record<string, unknown>, opts: { seed: number; t: number }): void {
  const prng = makePrng(opts.seed);
  let n = 0;
  const next = () => prng(n++);
  const M = scope['Math'] as Math | undefined;
  if (M) Object.defineProperty(M, 'random', { value: next, configurable: true, writable: true });

  const RealDate = (scope['Date'] as DateConstructor | undefined) ?? Date;
  const Base = (RealDate as unknown as { __real?: DateConstructor }).__real ?? RealDate;
  const Frozen = function (this: unknown, ...args: unknown[]) {
    const d = args.length === 0 ? new Base(FROZEN_EPOCH_MS) : new (Base as unknown as new (...a: unknown[]) => Date)(...args);
    return new.target ? d : d.toString();
  } as unknown as DateConstructor;
  Object.setPrototypeOf(Frozen, Base);
  Object.defineProperties(Frozen, {
    now: { value: () => FROZEN_EPOCH_MS },
    prototype: { value: Base.prototype },
    __real: { value: Base },
  });
  scope['Date'] = Frozen;

  const perf = scope['performance'] as { now?: () => number } | undefined;
  if (perf) Object.defineProperty(perf, 'now', { value: () => opts.t * 1000, configurable: true, writable: true });

  const crypto = scope['crypto'] as Record<string, unknown> | undefined;
  if (crypto) {
    Object.defineProperty(crypto, 'getRandomValues', {
      configurable: true,
      writable: true,
      value: <T extends ArrayBufferView>(arr: T): T => {
        const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(next() * 256);
        return arr;
      },
    });
    Object.defineProperty(crypto, 'randomUUID', { configurable: true, writable: true, value: () => `00000000-0000-4000-8000-${Math.floor(next() * 2 ** 48).toString(16).padStart(12, '0')}` });
  }
  for (const key of REMOVED) removeEverywhere(scope, key);
}

/** `source` = badan fungsi; mode ketat agar penugasan ke variabel tak dideklarasikan gagal, bukan membuat global. */
export function compileDraw(source: string): (api: DrawApi) => unknown {
  try {
    return new Function('api', `"use strict";\n${source}`) as (api: DrawApi) => unknown;
  } catch (e) {
    throw new CodeError('compile', e instanceof Error ? e.message : String(e));
  }
}

/** Satu frame. Global baru yang ditulis kode = galat determinisme (dan dihapus) agar seek mundur tetap identik. */
export function runFrame(draw: (api: DrawApi) => unknown, api: DrawApi, mode: 'svg' | 'canvas', scope: Record<string, unknown>): { svg?: string } {
  const before = new Set(Object.keys(scope));
  let result: unknown;
  try {
    result = draw(api);
  } catch (e) {
    throw new CodeError('draw', e instanceof Error ? e.message : String(e));
  }
  const leaked = Object.keys(scope).filter((k) => !before.has(k));
  if (leaked.length > 0) {
    for (const k of leaked) delete scope[k];
    throw new CodeError('determinism', `Kode menulis variabel global (${leaked.join(', ')}); simpan state di variabel lokal, karena draw dipanggil ulang tiap frame.`);
  }
  if (mode === 'canvas') return {};
  if (typeof result !== 'string') throw new CodeError('draw', `Mode svg: draw harus mengembalikan string markup SVG, bukan ${typeof result}.`);
  if (result.length > MARKUP_MAX_CHARS) throw new CodeError('draw', `Markup SVG terlalu besar (${result.length} karakter; maks ${MARKUP_MAX_CHARS}).`);
  return { svg: result };
}

export function clampCanvas(w: number, h: number): { w: number; h: number } {
  const side = (v: number) => Math.min(CANVAS_MAX_PX, Math.max(1, Math.round(v)));
  return { w: side(w), h: side(h) };
}
