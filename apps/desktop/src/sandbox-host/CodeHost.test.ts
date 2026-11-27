import type { CodeDrawRequest, ReadinessClock } from '@gerak/engine';
import { describe, expect, it, vi } from 'vitest';
import type { HostToRunner } from '../sandbox/messages';
import { CodeHost, type SandboxFrame } from './CodeHost';

function fakeClock() {
  let now = 0;
  const timers: { at: number; cb: () => void; id: number }[] = [];
  let next = 1;
  const clock: ReadinessClock = {
    setTimeout: (cb, ms) => {
      const id = next++;
      timers.push({ at: now + ms, cb, id });
      return id;
    },
    clearTimeout: (h) => {
      const i = timers.findIndex((t) => t.id === h);
      if (i >= 0) timers.splice(i, 1);
    },
  };
  const advance = (ms: number) => {
    now += ms;
    for (const t of [...timers].sort((a, b) => a.at - b.at)) {
      if (t.at <= now && timers.includes(t)) {
        timers.splice(timers.indexOf(t), 1);
        t.cb();
      }
    }
  };
  return { clock, advance };
}

function fakeFrame() {
  const sent: HostToRunner[] = [];
  let listener: ((data: unknown, source: unknown) => void) | undefined;
  const SOURCE = { id: 'runner' };
  const frame: SandboxFrame = {
    post: (msg) => sent.push(msg),
    onMessage: (cb) => {
      listener = cb;
      return () => (listener = undefined);
    },
    isSource: (s) => s === SOURCE,
    destroy: vi.fn(),
  };
  const reply = (data: unknown, source: unknown = SOURCE) => listener?.(data, source);
  return { frame, sent, reply, SOURCE };
}

const req = (over: Partial<CodeDrawRequest> = {}): CodeDrawRequest => ({
  elementId: 'gel', mode: 'svg', source: 'return "";', sourceHash: 'h1', frame: 0, t: 0, p: 0, fps: 30, w: 100, h: 50, u: 0.1, seed: 1, props: {}, ...over,
});

function setup(mode: 'preview' | 'render' = 'render') {
  const c = fakeClock();
  const f = fakeFrame();
  const onError = vi.fn();
  const host = new CodeHost({ mode, clock: c.clock, createFrame: () => f.frame, onError, sanitizeSvg: (m) => m });
  f.reply({ type: 'ready' });
  const frames = () => f.sent.filter((m) => m.type === 'frame') as Extract<HostToRunner, { type: 'frame' }>[];
  const drawn = (m: Extract<HostToRunner, { type: 'frame' }>, svg = '<g/>') => f.reply({ type: 'drawn', elementId: m.elementId, sourceHash: m.sourceHash, seq: m.seq, svg });
  return { host, ...c, ...f, onError, frames, drawn };
}

describe('CodeHost', () => {
  it('init sekali per sumber, lalu frame; hasil di-cache dan done dipanggil', () => {
    const t = setup();
    const done = vi.fn();
    expect(t.host.draw(req(), done)).toBeUndefined();
    expect(t.sent[0]).toMatchObject({ type: 'init', elementId: 'gel', sourceHash: 'h1', mode: 'svg' });
    t.drawn(t.frames()[0]!, '<circle/>');
    expect(done).toHaveBeenCalledTimes(1);
    expect(t.host.peek(req())).toEqual({ kind: 'svg', markup: '<circle/>' });
    expect(t.host.draw(req(), vi.fn())).toEqual({ kind: 'svg', markup: '<circle/>' });
    expect(t.sent.filter((m) => m.type === 'init')).toHaveLength(1);
  });

  it('pesan dari source lain atau bentuk tidak valid diabaikan', () => {
    const t = setup();
    t.host.draw(req(), vi.fn());
    const m = t.frames()[0]!;
    t.reply({ type: 'drawn', elementId: 'gel', sourceHash: 'h1', seq: m.seq, svg: '<x/>' }, { id: 'lain' });
    t.reply({ type: 'drawn', elementId: 'gel', sourceHash: 'h1', seq: 'bukan angka' });
    expect(t.host.peek(req())).toBeUndefined();
  });

  it('preview: seq lama diabaikan; saat scrubbing hanya frame terbaru yang ditunggu (coalesce)', () => {
    const t = setup('preview');
    const d1 = vi.fn();
    const d2 = vi.fn();
    const d3 = vi.fn();
    t.host.draw(req({ frame: 1 }), d1);
    t.host.draw(req({ frame: 2 }), d2); // menunggu frame 1 selesai, lalu tergantikan oleh frame 3
    t.host.draw(req({ frame: 3 }), d3);
    expect(d2).toHaveBeenCalled(); // dilepas tanpa hasil
    t.drawn(t.frames()[0]!);
    expect(t.frames().map((m) => m.frame)).toEqual([1, 3]);
    t.reply({ type: 'drawn', elementId: 'gel', sourceHash: 'h1', seq: t.frames()[0]!.seq, svg: '<basi/>' }); // seq lama
    expect(t.host.peek(req({ frame: 3 }))).toBeUndefined();
  });

  it('source berubah → hasil sourceHash lama tidak pernah dikembalikan oleh peek/last', () => {
    const t = setup('preview');
    t.host.draw(req(), vi.fn());
    t.drawn(t.frames()[0]!, '<lama/>');
    expect(t.host.last('gel', 'h1')).toEqual({ kind: 'svg', markup: '<lama/>' });
    t.host.draw(req({ source: 'return "baru";', sourceHash: 'h2' }), vi.fn());
    expect(t.sent.filter((m) => m.type === 'init').map((m) => (m as { sourceHash: string }).sourceHash)).toEqual(['h1', 'h2']);
    expect(t.host.last('gel', 'h2')).toBeUndefined();
    expect(t.host.peek(req({ sourceHash: 'h2' }))).toBeUndefined();
  });

  it('dua elemen dengan source sama → init terpisah per elementId, hasil tidak tertukar', () => {
    const t = setup();
    t.host.draw(req({ elementId: 'a' }), vi.fn());
    t.host.draw(req({ elementId: 'b' }), vi.fn());
    expect(t.sent.filter((m) => m.type === 'init').map((m) => m.elementId)).toEqual(['a', 'b']);
    const [fa, fb] = t.frames();
    t.drawn(fb!, '<b/>');
    t.drawn(fa!, '<a/>');
    expect(t.host.peek(req({ elementId: 'a' }))).toEqual({ kind: 'svg', markup: '<a/>' });
    expect(t.host.peek(req({ elementId: 'b' }))).toEqual({ kind: 'svg', markup: '<b/>' });
  });

  it('preview: 50 ms tanpa balasan → done dipanggil, last() tetap; 3× berturut-turut → terminate + init ulang', () => {
    const t = setup('preview');
    t.host.draw(req({ frame: 0 }), vi.fn());
    t.drawn(t.frames()[0]!, '<ok/>');
    for (let i = 1; i <= 3; i++) {
      const done = vi.fn();
      t.host.draw(req({ frame: i }), done);
      t.advance(50);
      expect(done).toHaveBeenCalled();
      expect(t.host.last('gel', 'h1')).toEqual({ kind: 'svg', markup: '<ok/>' });
    }
    expect(t.sent.filter((m) => m.type === 'terminate')).toHaveLength(1);
    t.host.draw(req({ frame: 9 }), vi.fn());
    expect(t.sent.filter((m) => m.type === 'init')).toHaveLength(2);
    expect(t.onError).toHaveBeenCalledWith('gel', expect.objectContaining({ kind: 'error', phase: 'timeout' }));
  });

  it('render: 2000 ms tanpa balasan → hasil error timeout, onError dipanggil, Worker dihentikan', () => {
    const t = setup('render');
    const done = vi.fn();
    t.host.draw(req(), done);
    t.advance(1999);
    expect(done).not.toHaveBeenCalled();
    t.advance(1);
    expect(done).toHaveBeenCalled();
    expect(t.host.peek(req())).toMatchObject({ kind: 'error', phase: 'timeout' });
    expect(t.onError).toHaveBeenCalledWith('gel', expect.objectContaining({ phase: 'timeout' }));
    expect(t.sent.some((m) => m.type === 'terminate')).toBe(true);
  });

  it('galat compile (seq -1) berlaku untuk semua frame sumber itu', () => {
    const t = setup();
    const done = vi.fn();
    t.host.draw(req(), done);
    t.reply({ type: 'error', elementId: 'gel', sourceHash: 'h1', seq: -1, phase: 'compile', message: 'Unexpected token' });
    expect(done).toHaveBeenCalled();
    expect(t.host.peek(req())).toMatchObject({ kind: 'error', phase: 'compile' });
    expect(t.host.draw(req({ frame: 5 }), vi.fn())).toMatchObject({ kind: 'error', phase: 'compile' });
  });

  it('pesan sebelum runner siap ditahan lalu dikirim berurutan', () => {
    const c = fakeClock();
    const f = fakeFrame();
    const host = new CodeHost({ mode: 'render', clock: c.clock, createFrame: () => f.frame, sanitizeSvg: (m) => m });
    host.draw(req(), vi.fn());
    expect(f.sent).toHaveLength(0);
    f.reply({ type: 'ready' });
    expect(f.sent.map((m) => m.type)).toEqual(['init', 'frame']);
  });

  it('dispose menghancurkan iframe dan menghentikan elemen', () => {
    const t = setup();
    t.host.draw(req(), vi.fn());
    t.host.dispose();
    expect(t.frame.destroy).toHaveBeenCalled();
    expect(t.sent.some((m) => m.type === 'dispose')).toBe(true);
  });
});

describe('CodeHost — perbaikan review', () => {
  it('kunci cache memuat props/ukuran/mode: ubah props saat jeda → peek kosong dan permintaan baru dikirim', () => {
    const t = setup('preview');
    t.host.draw(req({ props: { color: '#f00' } }), vi.fn());
    t.drawn(t.frames()[0]!, '<merah/>');
    expect(t.host.peek(req({ props: { color: '#f00' } }))).toEqual({ kind: 'svg', markup: '<merah/>' });
    expect(t.host.peek(req({ props: { color: '#00f' } }))).toBeUndefined();
    expect(t.host.peek(req({ props: { color: '#f00' }, w: 200 }))).toBeUndefined();
    t.host.draw(req({ props: { color: '#00f' } }), vi.fn());
    expect(t.frames()).toHaveLength(2);
  });

  it('ganti mode tanpa ganti sumber → init ulang Worker', () => {
    const t = setup();
    t.host.draw(req({ mode: 'svg' }), vi.fn());
    t.host.draw(req({ mode: 'canvas' }), vi.fn());
    expect(t.sent.filter((m) => m.type === 'init').map((m) => (m as { mode: string }).mode)).toEqual(['svg', 'canvas']);
  });

  it('preview: balasan terlambat (setelah timeout) tetap disimpan dan memicu emit', () => {
    const t = setup('preview');
    const l = vi.fn();
    t.host.subscribe(l);
    t.host.draw(req({ frame: 1 }), vi.fn());
    const m = t.frames()[0]!;
    t.advance(1500); // melewati jatah frame pertama setelah init
    t.drawn(m, '<telat/>');
    expect(t.host.peek(req({ frame: 1 }))).toEqual({ kind: 'svg', markup: '<telat/>' });
    expect(l).toHaveBeenCalled();
  });

  it('preview: frame pertama setelah init diberi jatah lebih panjang (Worker baru boot)', () => {
    const t = setup('preview');
    const done = vi.fn();
    t.host.draw(req(), done);
    t.advance(60);
    expect(done).not.toHaveBeenCalled();
  });

  it('preview: Worker macet saat jeda (tanpa permintaan baru) dihentikan setelah 2 dtk dan galat dilaporkan', () => {
    const t = setup('preview');
    t.host.draw(req({ frame: 0 }), vi.fn());
    t.drawn(t.frames()[0]!);
    t.host.draw(req({ frame: 1 }), vi.fn());
    t.advance(50);
    expect(t.sent.some((m) => m.type === 'terminate')).toBe(false);
    t.advance(2000);
    expect(t.sent.some((m) => m.type === 'terminate')).toBe(true);
    expect(t.onError).toHaveBeenCalledWith('gel', expect.objectContaining({ phase: 'timeout' }));
  });

  it('render: hasil galat dari cache tetap melapor onError (ekspor tidak lolos diam-diam)', () => {
    const t = setup('render');
    t.host.draw(req(), vi.fn());
    t.reply({ type: 'error', elementId: 'gel', sourceHash: 'h1', seq: -1, phase: 'compile', message: 'Unexpected token (1:7)' });
    t.onError.mockClear();
    t.host.draw(req(), vi.fn());
    expect(t.onError).toHaveBeenCalledWith('gel', expect.objectContaining({ phase: 'compile' }));
  });

  it('galat compile lanjutan (generik) tidak menimpa pesan asli', () => {
    const t = setup();
    t.host.draw(req(), vi.fn());
    t.reply({ type: 'error', elementId: 'gel', sourceHash: 'h1', seq: -1, phase: 'compile', message: 'Unexpected token (1:7)' });
    t.reply({ type: 'error', elementId: 'gel', sourceHash: 'h1', seq: t.frames()[0]!.seq, phase: 'compile', message: 'Kode belum berhasil dikompilasi.' });
    expect(t.host.peek(req())).toMatchObject({ message: 'Unexpected token (1:7)' });
  });

  it('render: cache kecil dan bitmap yang dibuang ditutup (memori)', () => {
    const closed: number[] = [];
    class FakeBitmap { constructor(readonly id: number) {} close() { closed.push(this.id); } }
    vi.stubGlobal('ImageBitmap', FakeBitmap);
    try {
      const t = setup('render');
      for (let f = 0; f < 10; f++) {
        t.host.draw(req({ mode: 'canvas', frame: f }), vi.fn());
        const m = t.frames().at(-1)!;
        t.reply({ type: 'drawn', elementId: 'gel', sourceHash: 'h1', seq: m.seq, bitmap: new FakeBitmap(f) });
      }
      expect(closed.length).toBeGreaterThanOrEqual(5);
      expect(t.host.peek(req({ mode: 'canvas', frame: 9 }))).toMatchObject({ kind: 'bitmap' });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('onSuccess dipanggil saat gambar berhasil (lencana galat dibersihkan)', () => {
    const c = fakeClock();
    const f = fakeFrame();
    const onSuccess = vi.fn();
    const host = new CodeHost({ mode: 'render', clock: c.clock, createFrame: () => f.frame, onSuccess, sanitizeSvg: (m) => m });
    f.reply({ type: 'ready' });
    host.draw(req(), vi.fn());
    const m = f.sent.find((x) => x.type === 'frame') as Extract<HostToRunner, { type: 'frame' }>;
    f.reply({ type: 'drawn', elementId: 'gel', sourceHash: 'h1', seq: m.seq, svg: '<g/>' });
    expect(onSuccess).toHaveBeenCalledWith('gel');
  });
});
