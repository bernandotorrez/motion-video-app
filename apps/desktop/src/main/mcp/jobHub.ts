import type { AppErrorData } from '@gerak/ipc-contract';
import type { RenderEmitter } from '../render/renderService';

export type JobOutcome = { ok: true; result: unknown } | { ok: false; error: AppErrorData };

export interface JobHub {
  /** Emitter untuk `RenderService`: mengisi hasil dan meneruskan progres. */
  emitter: RenderEmitter;
  /** Menandai job sebagai aktif (agar bisa dibatalkan saat sesi berakhir). */
  track(jobId: string): void;
  active(): string[];
  /** Menunggu job selesai; hasil yang datang sebelum `wait` dipanggil tetap diterima. */
  wait(jobId: string): Promise<JobOutcome>;
  onProgress(jobId: string, cb: (pct: number, message?: string) => void): () => void;
}

export function createJobHub(): JobHub {
  const outcomes = new Map<string, JobOutcome>();
  const waiters = new Map<string, ((o: JobOutcome) => void)[]>();
  const progress = new Map<string, Set<(pct: number, message?: string) => void>>();
  const live = new Set<string>();

  const settle = (jobId: string, outcome: JobOutcome) => {
    outcomes.set(jobId, outcome);
    live.delete(jobId);
    for (const w of waiters.get(jobId) ?? []) w(outcome);
    waiters.delete(jobId);
  };

  return {
    emitter: {
      progress(jobId, _stage, pct, message) {
        for (const cb of progress.get(jobId) ?? []) cb(pct, message);
      },
      delta() {
        /* rincian potongan tidak dipakai MCP */
      },
      done: (jobId, result) => settle(jobId, { ok: true, result }),
      error: (jobId, error) => settle(jobId, { ok: false, error }),
    },
    // Job yang sudah selesai sebelum sempat dicatat tidak boleh menjadi "aktif" selamanya.
    track: (jobId) => void (outcomes.has(jobId) || live.add(jobId)),
    active: () => [...live],
    wait(jobId) {
      const known = outcomes.get(jobId);
      if (known) return Promise.resolve(known);
      return new Promise((resolve) => waiters.set(jobId, [...(waiters.get(jobId) ?? []), resolve]));
    },
    onProgress(jobId, cb) {
      const set = progress.get(jobId) ?? new Set();
      set.add(cb);
      progress.set(jobId, set);
      return () => void set.delete(cb);
    },
  };
}
