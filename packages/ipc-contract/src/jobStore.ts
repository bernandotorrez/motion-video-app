import type { AppErrorData } from './errors';
import type { GerakBridge } from './bridge';

export interface JobState {
  readonly id: string;
  readonly status: 'running' | 'done' | 'error';
  readonly stage: string | undefined;
  readonly pct: number;
  readonly message: string | undefined;
  readonly deltas: readonly unknown[];
  readonly result: unknown;
  readonly error: AppErrorData | undefined;
}

const initial = (id: string): JobState => ({
  id,
  status: 'running',
  stage: undefined,
  pct: 0,
  message: undefined,
  deltas: [],
  result: undefined,
  error: undefined,
});

/**
 * Menampung event `job:*` per `jobId` sejak aplikasi mulai, sehingga event yang tiba SEBELUM
 * komponen sempat berlangganan tidak hilang (jobId baru diketahui setelah `invoke` selesai).
 * Dipakai lewat hook `useJob` (useSyncExternalStore) di renderer.
 */
export function createJobStore(bridge: Pick<GerakBridge, 'on'>) {
  const jobs = new Map<string, JobState>();
  const listeners = new Set<() => void>();

  const update = (id: string, change: (prev: JobState) => JobState) => {
    jobs.set(id, change(jobs.get(id) ?? initial(id)));
    listeners.forEach((l) => l());
  };

  const unsubscribers = [
    bridge.on('job:progress', (p) =>
      update(p.jobId, (s) => ({ ...s, status: 'running', stage: p.stage, pct: p.pct, message: p.message })),
    ),
    bridge.on('job:delta', (p) => update(p.jobId, (s) => ({ ...s, deltas: [...s.deltas, p.payload] }))),
    bridge.on('job:done', (p) =>
      update(p.jobId, (s) => ({ ...s, status: 'done', pct: 100, result: p.result })),
    ),
    bridge.on('job:error', (p) => update(p.jobId, (s) => ({ ...s, status: 'error', error: p.error }))),
  ];

  return {
    get: (id: string): JobState | undefined => jobs.get(id),
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose(): void {
      unsubscribers.forEach((off) => off());
      listeners.clear();
      jobs.clear();
    },
  };
}
export type JobStore = ReturnType<typeof createJobStore>;
