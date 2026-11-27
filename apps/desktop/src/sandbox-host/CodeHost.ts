import type { CodeDrawRequest, CodeDrawResult, CodeRunner, ReadinessClock } from '@gerak/engine';
import { RunnerToHostSchema, type HostToRunner } from '../sandbox/messages';
import { sanitizeCodeSvg } from './sanitize';

/**
 * Implementasi `CodeRunner` di renderer & render-runtime (spec custom-code-scene §5.3): satu iframe runner tersembunyi
 * per dokumen, satu Worker per elemen di dalamnya. Semua batas waktu dipegang DI SINI (timer iframe kecil diperlambat
 * Chromium, lihat code-scene-spike.md), lalu Worker dihentikan dengan pesan `terminate`.
 */
export interface SandboxFrame {
  post(msg: HostToRunner, transfer?: Transferable[]): void;
  onMessage(cb: (data: unknown, source: unknown) => void): () => void;
  isSource(source: unknown): boolean;
  destroy(): void;
}

type ErrorResult = Extract<CodeDrawResult, { kind: 'error' }>;
export interface CodeHostOptions {
  mode: 'preview' | 'render';
  clock: ReadinessClock;
  createFrame?: () => SandboxFrame;
  onError?: (elementId: string, result: ErrorResult) => void;
  /** Dipanggil saat elemen berhasil digambar (mis. membersihkan lencana galat). */
  onSuccess?: (elementId: string) => void;
  /** Pembersih markup svg hasil kode (bawaan DOMPurify profil SVG); hasil kode TIDAK PERNAH masuk DOM tanpa ini. */
  sanitizeSvg?: (markup: string) => string;
}

export const PREVIEW_TIMEOUT_MS = 50;
export const RENDER_TIMEOUT_MS = 2000;
/** Frame pertama setelah init menunggu Worker baru boot dan kompilasi. */
export const PREVIEW_FIRST_FRAME_MS = 1000;
/** Pratinjau dijeda dengan Worker yang tidak membalas: dihentikan setelah ini agar tidak membakar CPU. */
export const PREVIEW_HANG_MS = 2000;
const PREVIEW_STRIKES = 3;
const CACHE_PER_ELEMENT = { preview: 120, render: 4 } as const;
const SENT_MEMORY = 64;

interface Pending {
  req: CodeDrawRequest;
  waiters: (() => void)[];
}
interface ElementState {
  initKey: string | undefined;
  sourceHash: string | undefined;
  seq: number;
  fresh: boolean;
  inFlight: (Pending & { seq: number; timer: unknown; timeoutMs: number }) | undefined;
  queue: Pending[];
  sent: Map<number, CodeDrawRequest>;
  compileError: ErrorResult | undefined;
  strikes: number;
  watchdog: unknown;
}

const stableProps = (props: CodeDrawRequest['props']) =>
  Object.keys(props)
    .sort()
    .map((k) => `${k}=${JSON.stringify(props[k])}`)
    .join('&');
/** Semua yang memengaruhi piksel ikut kunci: props, ukuran, skala, seed, dan mode (spec §5.3; temuan review). */
const keyOf = (r: CodeDrawRequest) => `${r.elementId}|${r.sourceHash}|${r.mode}|${r.frame}|${r.w}x${r.h}|${r.u}|${r.seed}|${stableProps(r.props)}`;
const initKeyOf = (r: Pick<CodeDrawRequest, 'sourceHash' | 'mode'>) => `${r.sourceHash}|${r.mode}`;
const close = (r: CodeDrawResult | undefined) => {
  if (r?.kind === 'bitmap') (r.bitmap as { close?: () => void }).close?.();
};

export class CodeHost implements CodeRunner {
  readonly #opts: CodeHostOptions;
  readonly #frame: SandboxFrame;
  readonly #off: () => void;
  readonly #sanitize: (markup: string) => string;
  readonly #listeners = new Set<() => void>();
  readonly #cache = new Map<string, CodeDrawResult>();
  readonly #last = new Map<string, CodeDrawResult>();
  readonly #elements = new Map<string, ElementState>();
  #ready = false;
  readonly #outbox: HostToRunner[] = [];

  constructor(opts: CodeHostOptions) {
    this.#opts = opts;
    this.#sanitize = opts.sanitizeSvg ?? sanitizeCodeSvg;
    this.#frame = (opts.createFrame ?? createSandboxIframe)();
    this.#off = this.#frame.onMessage((data, source) => this.#onMessage(data, source));
  }

  draw(req: CodeDrawRequest, done: () => void): CodeDrawResult | undefined {
    const st = this.#state(req.elementId);
    if (st.initKey !== initKeyOf(req)) this.#init(st, req);
    const hit = st.compileError ?? this.#cache.get(keyOf(req));
    if (hit) {
      // Render: galat dari cache tetap dilaporkan tiap frame supaya ekspor tidak meloloskan frame kosong.
      if (hit.kind === 'error' && this.#opts.mode === 'render') this.#opts.onError?.(req.elementId, hit);
      return hit;
    }
    const key = keyOf(req);
    if (st.inFlight && keyOf(st.inFlight.req) === key) {
      st.inFlight.waiters.push(done);
      return undefined;
    }
    const queued = st.queue.find((p) => keyOf(p.req) === key);
    if (queued) {
      queued.waiters.push(done);
      return undefined;
    }
    if (!st.inFlight) {
      this.#send(st, { req, waiters: [done] });
      return undefined;
    }
    if (this.#opts.mode === 'preview') {
      // Scrubbing: hanya frame terbaru yang ditunggu; yang tergantikan dilepas tanpa hasil (preview menampilkan last()).
      for (const p of st.queue.splice(0)) for (const w of p.waiters) w();
    }
    st.queue.push({ req, waiters: [done] });
    return undefined;
  }

  peek(req: CodeDrawRequest): CodeDrawResult | undefined {
    const st = this.#elements.get(req.elementId);
    if (st?.compileError && st.initKey === initKeyOf(req)) return st.compileError;
    return this.#cache.get(keyOf(req));
  }

  last(elementId: string, sourceHash: string): CodeDrawResult | undefined {
    return this.#last.get(`${elementId}|${sourceHash}`);
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  dispose(): void {
    for (const [elementId, st] of this.#elements) {
      this.#clearTimers(st);
      this.#post({ type: 'dispose', elementId });
    }
    this.#elements.clear();
    for (const r of this.#cache.values()) close(r);
    this.#cache.clear();
    this.#off();
    this.#frame.destroy();
  }

  #state(elementId: string): ElementState {
    let st = this.#elements.get(elementId);
    if (!st) {
      st = { initKey: undefined, sourceHash: undefined, seq: 0, fresh: true, inFlight: undefined, queue: [], sent: new Map(), compileError: undefined, strikes: 0, watchdog: undefined };
      this.#elements.set(elementId, st);
    }
    return st;
  }

  #clearTimers(st: ElementState): void {
    if (st.inFlight) this.#opts.clock.clearTimeout(st.inFlight.timer);
    if (st.watchdog !== undefined) this.#opts.clock.clearTimeout(st.watchdog);
    st.watchdog = undefined;
  }

  #init(st: ElementState, req: CodeDrawRequest): void {
    this.#clearTimers(st);
    for (const p of [...(st.inFlight ? [st.inFlight] : []), ...st.queue]) for (const w of p.waiters) w();
    st.inFlight = undefined;
    st.queue = [];
    st.sent.clear();
    st.compileError = undefined;
    st.strikes = 0;
    st.fresh = true;
    st.initKey = initKeyOf(req);
    st.sourceHash = req.sourceHash;
    this.#post({ type: 'init', elementId: req.elementId, sourceHash: req.sourceHash, mode: req.mode, source: req.source });
  }

  #send(st: ElementState, p: Pending): void {
    const seq = ++st.seq;
    const timeoutMs = this.#opts.mode === 'render' ? RENDER_TIMEOUT_MS : st.fresh ? PREVIEW_FIRST_FRAME_MS : PREVIEW_TIMEOUT_MS;
    st.fresh = false;
    st.inFlight = { ...p, seq, timer: undefined, timeoutMs };
    st.sent.set(seq, p.req);
    if (st.sent.size > SENT_MEMORY) st.sent.delete(st.sent.keys().next().value as number);
    // Jam baru berjalan setelah runner siap: pesan yang masih di outbox belum bisa dijawab.
    if (this.#ready) this.#arm(p.req.elementId, st);
    const { req } = p;
    this.#post({
      type: 'frame', elementId: req.elementId, sourceHash: req.sourceHash, seq, frame: req.frame, t: req.t, p: req.p,
      fps: req.fps, w: req.w, h: req.h, u: req.u, seed: req.seed, props: req.props,
    });
  }

  #arm(elementId: string, st: ElementState): void {
    const cur = st.inFlight;
    if (!cur || cur.timer !== undefined) return;
    cur.timer = this.#opts.clock.setTimeout(() => this.#onTimeout(elementId, cur.seq), cur.timeoutMs);
  }

  #finish(elementId: string, st: ElementState, result: CodeDrawResult | undefined): void {
    const cur = st.inFlight;
    if (!cur) return;
    this.#opts.clock.clearTimeout(cur.timer);
    st.inFlight = undefined;
    if (result) this.#store(cur.req, result);
    for (const w of cur.waiters) w();
    const next = st.queue.shift();
    if (next) this.#send(st, next);
    if (result && result.kind !== 'error') this.#opts.onSuccess?.(elementId);
    this.#emit();
  }

  #store(req: CodeDrawRequest, result: CodeDrawResult): void {
    this.#cache.set(keyOf(req), result);
    const lastKey = `${req.elementId}|${req.sourceHash}`;
    if (result.kind !== 'error') {
      const prev = this.#last.get(lastKey);
      this.#last.set(lastKey, result);
      if (prev && prev !== result && ![...this.#cache.values()].includes(prev)) close(prev);
    }
    // Batasi cache per elemen (urutan sisip Map = tertua lebih dulu); bitmap yang dibuang ditutup.
    const prefix = `${req.elementId}|`;
    const mine = [...this.#cache.keys()].filter((k) => k.startsWith(prefix));
    const limit = CACHE_PER_ELEMENT[this.#opts.mode];
    const lasts = new Set(this.#last.values());
    for (const k of mine.slice(0, Math.max(0, mine.length - limit))) {
      const old = this.#cache.get(k);
      this.#cache.delete(k);
      if (old && !lasts.has(old)) close(old);
    }
  }

  #onTimeout(elementId: string, seq: number): void {
    const st = this.#elements.get(elementId);
    if (!st?.inFlight || st.inFlight.seq !== seq) return;
    const timeout: ErrorResult = { kind: 'error', phase: 'timeout', message: `Kode tidak selesai menggambar dalam ${st.inFlight.timeoutMs} ms.` };
    if (this.#opts.mode === 'render') {
      this.#restart(elementId, st);
      this.#finish(elementId, st, timeout);
      this.#opts.onError?.(elementId, timeout);
      return;
    }
    st.strikes += 1;
    this.#finish(elementId, st, undefined);
    if (st.strikes >= PREVIEW_STRIKES) {
      this.#restart(elementId, st);
      this.#opts.onError?.(elementId, timeout);
      return;
    }
    // Jeda tanpa permintaan baru: bila Worker tetap diam, ia macet → hentikan (balasan terlambat tetap diterima sebelum itu).
    if (!st.inFlight && st.watchdog === undefined) {
      st.watchdog = this.#opts.clock.setTimeout(() => {
        st.watchdog = undefined;
        this.#restart(elementId, st);
        this.#opts.onError?.(elementId, { kind: 'error', phase: 'timeout', message: `Kode tidak membalas selama ${PREVIEW_HANG_MS} ms.` });
        this.#emit();
      }, PREVIEW_HANG_MS);
    }
  }

  /** Worker macet: hentikan; permintaan berikutnya memicu init ulang. */
  #restart(elementId: string, st: ElementState): void {
    if (st.watchdog !== undefined) this.#opts.clock.clearTimeout(st.watchdog);
    st.watchdog = undefined;
    this.#post({ type: 'terminate', elementId });
    st.initKey = undefined;
    st.sourceHash = undefined;
    st.strikes = 0;
  }

  #onMessage(data: unknown, source: unknown): void {
    if (!this.#frame.isSource(source)) return;
    const parsed = RunnerToHostSchema.safeParse(data);
    if (!parsed.success) return;
    const m = parsed.data;
    if (m.type === 'ready') {
      this.#ready = true;
      for (const msg of this.#outbox.splice(0)) this.#frame.post(msg);
      for (const [id, st] of this.#elements) this.#arm(id, st);
      return;
    }
    const st = this.#elements.get(m.elementId);
    if (!st || st.sourceHash !== m.sourceHash) return;
    if (st.watchdog !== undefined) {
      this.#opts.clock.clearTimeout(st.watchdog);
      st.watchdog = undefined;
    }
    if (m.type === 'error' && m.phase === 'compile') {
      if (st.compileError) return; // galat lanjutan generik tidak menimpa pesan asli (baris:kolom)
      st.compileError = { kind: 'error', phase: 'compile', message: m.message };
      this.#opts.onError?.(m.elementId, st.compileError);
      if (st.inFlight) this.#finish(m.elementId, st, st.compileError);
      for (const p of st.queue.splice(0)) for (const w of p.waiters) w();
      this.#emit();
      return;
    }
    const result = this.#resultOf(m);
    if (!result) return;
    if (!st.inFlight || st.inFlight.seq !== m.seq) {
      // Balasan terlambat (frame sudah timeout/tergantikan): tetap disimpan agar pratinjau yang dijeda terisi.
      const late = st.sent.get(m.seq);
      if (late && result.kind !== 'error') {
        this.#store(late, result);
        this.#opts.onSuccess?.(m.elementId);
        this.#emit();
      }
      return;
    }
    st.strikes = 0;
    if (result.kind === 'error') {
      this.#finish(m.elementId, st, result);
      this.#opts.onError?.(m.elementId, result);
      return;
    }
    this.#finish(m.elementId, st, result);
  }

  #resultOf(m: Exclude<ReturnType<typeof RunnerToHostSchema.parse>, { type: 'ready' }>): CodeDrawResult | undefined {
    if (m.type === 'error') return { kind: 'error', phase: m.phase, message: m.message };
    if (m.bitmap !== undefined) {
      if (typeof ImageBitmap === 'undefined' || !(m.bitmap instanceof ImageBitmap)) return undefined;
      return { kind: 'bitmap', bitmap: m.bitmap };
    }
    return { kind: 'svg', markup: this.#sanitize(m.svg ?? '') };
  }

  #post(msg: HostToRunner): void {
    if (this.#ready) this.#frame.post(msg);
    else this.#outbox.push(msg);
  }

  #emit(): void {
    for (const l of [...this.#listeners]) l();
  }
}

export const SANDBOX_RUNNER_URL = 'gerak-sandbox://runner/index.html';

/** iframe runner bawaan: `sandbox="allow-scripts"` (origin opaque), tak terlihat, tanpa fokus. */
export function createSandboxIframe(): SandboxFrame {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.tabIndex = -1;
  iframe.title = 'code-sandbox';
  iframe.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;opacity:0;border:0;pointer-events:none';
  iframe.src = SANDBOX_RUNNER_URL;
  document.body.appendChild(iframe);
  return {
    post: (msg, transfer = []) => iframe.contentWindow?.postMessage(msg, '*', transfer),
    onMessage: (cb) => {
      const handler = (e: MessageEvent) => cb(e.data, e.source);
      window.addEventListener('message', handler);
      return () => window.removeEventListener('message', handler);
    },
    isSource: (source) => source !== null && source === iframe.contentWindow,
    destroy: () => iframe.remove(),
  };
}
