import { useSyncExternalStore } from 'react';
import { createJobStore, type JobState, type JobStore } from '@gerak/ipc-contract';

let store: JobStore | undefined;

/** Dipanggil sekali saat aplikasi mulai agar event `job:*` yang datang lebih awal tidak hilang. */
export function getJobStore(): JobStore {
  return (store ??= createJobStore(window.gerak));
}

/** Status sebuah job (AI, TTS, render) berdasarkan event `job:*` dari main. */
export function useJob(jobId: string | undefined): JobState | undefined {
  const jobs = getJobStore();
  return useSyncExternalStore(jobs.subscribe, () => (jobId === undefined ? undefined : jobs.get(jobId)));
}
