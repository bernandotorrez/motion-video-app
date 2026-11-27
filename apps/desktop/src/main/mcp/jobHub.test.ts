import { describe, expect, it, vi } from 'vitest';
import { createJobHub } from './jobHub';

describe('createJobHub', () => {
  it('wait menunggu job:done; hasil yang datang sebelum wait tetap diterima', async () => {
    const hub = createJobHub();
    hub.track('j1');
    const early = hub.wait('j1');
    hub.emitter.done('j1', { kind: 'render', path: '/x.mp4' });
    expect(await early).toEqual({ ok: true, result: { kind: 'render', path: '/x.mp4' } });
    expect(await hub.wait('j1')).toEqual({ ok: true, result: { kind: 'render', path: '/x.mp4' } });
  });

  it('job:error menjadi { ok: false, error }', async () => {
    const hub = createJobHub();
    const p = hub.wait('j2');
    hub.emitter.error('j2', { code: 'RENDER_FAILED', userMessage: 'error.render.failed', retryable: true });
    expect(await p).toEqual({ ok: false, error: { code: 'RENDER_FAILED', userMessage: 'error.render.failed', retryable: true } });
  });

  it('onProgress menerima persen + pesan sampai dilepas; job aktif dilacak sampai selesai', () => {
    const hub = createJobHub();
    const seen = vi.fn();
    hub.track('j3');
    const off = hub.onProgress('j3', seen);
    hub.emitter.progress('j3', 'render', 10, 'potongan 1');
    expect(seen).toHaveBeenCalledWith(10, 'potongan 1');
    expect(hub.active()).toEqual(['j3']);
    off();
    hub.emitter.progress('j3', 'render', 20);
    expect(seen).toHaveBeenCalledTimes(1);
    hub.emitter.done('j3', {});
    expect(hub.active()).toEqual([]);
  });

  it('job yang selesai sebelum track() tidak menjadi aktif selamanya', () => {
    const hub = createJobHub();
    hub.emitter.done('cepat', {});
    hub.track('cepat');
    expect(hub.active()).toEqual([]);
  });

  it('delta tidak melempar dan diabaikan', () => {
    expect(() => createJobHub().emitter.delta('j4', 'render', { a: 1 })).not.toThrow();
  });
});
