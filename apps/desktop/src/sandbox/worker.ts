import { clampCanvas, CodeError, compileDraw, installDeterminism, makeApi, runFrame, type DrawApi } from './runtime';

/** Satu Worker = satu elemen code. Berjalan di origin opaque iframe sandbox; induk bisa `terminate()` kapan saja. */
type Scope = Record<string, unknown> & { postMessage(msg: unknown, transfer?: unknown[]): void; onmessage: ((e: { data: unknown }) => void) | null };
const scope = self as unknown as Scope;
let draw: ((api: DrawApi) => unknown) | undefined;
let mode: 'svg' | 'canvas' = 'svg';
let ids = { elementId: '', sourceHash: '' };

const fail = (seq: number, e: unknown) => {
  const phase = e instanceof CodeError ? e.phase : 'draw';
  scope.postMessage({ type: 'error', ...ids, seq, phase, message: (e instanceof Error ? e.message : String(e)).slice(0, 2000) });
};

scope.onmessage = (event) => {
  const m = event.data as Record<string, unknown>;
  if (m['type'] === 'init') {
    ids = { elementId: String(m['elementId']), sourceHash: String(m['sourceHash']) };
    mode = m['mode'] === 'canvas' ? 'canvas' : 'svg';
    try {
      draw = compileDraw(String(m['source']));
    } catch (e) {
      draw = undefined;
      fail(-1, e);
    }
    return;
  }
  if (m['type'] !== 'frame') return;
  const seq = Number(m['seq']);
  if (!draw) return fail(seq, new CodeError('compile', 'Kode belum berhasil dikompilasi.'));
  const t = Number(m['t']);
  installDeterminism(scope, { seed: Number(m['seed']), t });
  const size = clampCanvas(Number(m['w']), Number(m['h']));
  try {
    if (mode === 'canvas') {
      const canvas = new OffscreenCanvas(size.w, size.h);
      const ctx = canvas.getContext('2d');
      const api = makeApi({ frame: Number(m['frame']), t, p: Number(m['p']), fps: Number(m['fps']), w: size.w, h: size.h, u: Number(m['u']), seed: Number(m['seed']), props: m['props'] as Record<string, number> });
      runFrame(draw, { ...api, ctx } as DrawApi, 'canvas', scope);
      const bitmap = canvas.transferToImageBitmap();
      scope.postMessage({ type: 'drawn', ...ids, seq, bitmap }, [bitmap]);
    } else {
      const api = makeApi({ frame: Number(m['frame']), t, p: Number(m['p']), fps: Number(m['fps']), w: size.w, h: size.h, u: Number(m['u']), seed: Number(m['seed']), props: m['props'] as Record<string, number> });
      const { svg } = runFrame(draw, api, 'svg', scope);
      scope.postMessage({ type: 'drawn', ...ids, seq, svg });
    }
  } catch (e) {
    fail(seq, e);
  }
};
