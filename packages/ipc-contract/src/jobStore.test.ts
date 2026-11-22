import { describe, expect, it } from 'vitest';
import type { GerakBridge } from './bridge';
import type { EventName, EventPayload } from './events';
import { createJobStore } from './jobStore';

function fakeBridge() {
  const handlers = new Map<string, Set<(p: never) => void>>();
  const bridge: Pick<GerakBridge, 'on'> = {
    on(event, listener) {
      const set = handlers.get(event) ?? new Set();
      set.add(listener as (p: never) => void);
      handlers.set(event, set);
      return () => set.delete(listener as (p: never) => void);
    },
  };
  const emit = <E extends EventName>(event: E, payload: EventPayload<E>) =>
    handlers.get(event)?.forEach((h) => h(payload as never));
  return { bridge, emit };
}

describe('createJobStore', () => {
  it('menyimpan event yang tiba sebelum ada yang berlangganan', () => {
    const { bridge, emit } = fakeBridge();
    const store = createJobStore(bridge);
    emit('job:progress', { jobId: 'j1', stage: 'plan', pct: 40, message: 'Menulis naskah' });
    emit('job:delta', { jobId: 'j1', kind: 'scene', payload: { n: 1 } });
    expect(store.get('j1')).toMatchObject({ status: 'running', stage: 'plan', pct: 40, deltas: [{ n: 1 }] });
  });

  it('menandai selesai dan error, dan memberi tahu pelanggan', () => {
    const { bridge, emit } = fakeBridge();
    const store = createJobStore(bridge);
    let notified = 0;
    store.subscribe(() => notified++);
    emit('job:done', { jobId: 'a', result: { ok: 1 } });
    emit('job:error', {
      jobId: 'b',
      error: { code: 'RENDER_FAILED', userMessage: 'error.render', retryable: true },
    });
    expect(store.get('a')).toMatchObject({ status: 'done', pct: 100, result: { ok: 1 } });
    expect(store.get('b')).toMatchObject({ status: 'error', error: { code: 'RENDER_FAILED' } });
    expect(notified).toBe(2);
  });

  it('snapshot tetap sama selama tidak ada perubahan (aman untuk useSyncExternalStore)', () => {
    const { bridge, emit } = fakeBridge();
    const store = createJobStore(bridge);
    emit('job:progress', { jobId: 'j', stage: 's', pct: 1 });
    expect(store.get('j')).toBe(store.get('j'));
  });

  it('dispose menghentikan penerimaan event', () => {
    const { bridge, emit } = fakeBridge();
    const store = createJobStore(bridge);
    store.dispose();
    emit('job:done', { jobId: 'x', result: 1 });
    expect(store.get('x')).toBeUndefined();
  });
});
