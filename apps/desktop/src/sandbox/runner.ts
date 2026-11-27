import RunnerWorker from './worker.ts?worker&inline';

/**
 * Halaman runner di `gerak-sandbox://` (origin opaque). Hanya meneruskan pesan induk ↔ Worker per elemen; tidak pernah
 * menjalankan kode pengguna di thread ini dan tidak memakai timer (batas waktu dipegang CodeHost di induk).
 */
const workers = new Map<string, { worker: Worker; sourceHash: string }>();
const toParent = (msg: unknown, transfer: Transferable[] = []) => window.parent.postMessage(msg, '*', transfer);

function stop(elementId: string): void {
  workers.get(elementId)?.worker.terminate();
  workers.delete(elementId);
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent) return;
  const m = event.data as Record<string, unknown> | null;
  if (!m || typeof m['type'] !== 'string' || typeof m['elementId'] !== 'string') return;
  const elementId = m['elementId'];
  switch (m['type']) {
    case 'init': {
      stop(elementId);
      const worker = new RunnerWorker();
      worker.onmessage = (e: MessageEvent) => {
        const d = e.data as Record<string, unknown>;
        toParent(d, d['bitmap'] ? [d['bitmap'] as ImageBitmap] : []);
      };
      worker.onerror = (e) => toParent({ type: 'error', elementId, sourceHash: String(m['sourceHash']), seq: -1, phase: 'draw', message: e.message || 'Worker error' });
      workers.set(elementId, { worker, sourceHash: String(m['sourceHash']) });
      worker.postMessage(m);
      return;
    }
    case 'frame': {
      const w = workers.get(elementId);
      if (w && w.sourceHash === m['sourceHash']) w.worker.postMessage(m);
      return;
    }
    case 'terminate':
    case 'dispose':
      stop(elementId);
      return;
  }
});

toParent({ type: 'ready' });
