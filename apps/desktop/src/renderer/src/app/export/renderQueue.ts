import { useSyncExternalStore } from 'react';

export type ExportPreset = 'draft' | 'standard' | 'high';

/** Satu ekspor yang sedang/pernah berjalan pada sesi ini (status diambil dari job store lewat `jobId`). */
export interface QueueEntry {
  jobId: string;
  projectId: string;
  title: string;
  preset: ExportPreset;
  /** Token lokasi pilihan pengguna: dipakai ulang saat "Coba lagi" agar hasil jatuh ke tempat yang sama. */
  outputToken?: string | undefined;
  /** Ekspor tanpa elemen kode animasi (Gratis / belum disetujui): dipertahankan saat "Coba lagi". */
  stripCode?: boolean | undefined;
}

/** Antrean ekspor lintas layar (panel kanan-bawah). Hanya di memori: ekspor yang terhenti ditawarkan lanjut dari dialog Ekspor. */
export function createRenderQueue() {
  let entries: readonly QueueEntry[] = [];
  const listeners = new Set<() => void>();
  const set = (next: readonly QueueEntry[]) => {
    entries = next;
    listeners.forEach((l) => l());
  };
  return {
    getSnapshot: () => entries,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    /** Menambah di depan; entri dengan `jobId` sama diganti (mis. "Coba lagi" memberi jobId baru → entri lama dihapus pemanggil). */
    add(entry: QueueEntry) {
      set([entry, ...entries.filter((e) => e.jobId !== entry.jobId)]);
    },
    replace(oldJobId: string, entry: QueueEntry) {
      set(entries.map((e) => (e.jobId === oldJobId ? entry : e)));
    },
    remove(jobId: string) {
      set(entries.filter((e) => e.jobId !== jobId));
    },
    clear() {
      set([]);
    },
  };
}

export const renderQueue = createRenderQueue();

export const useRenderQueue = (queue = renderQueue): readonly QueueEntry[] => useSyncExternalStore(queue.subscribe, queue.getSnapshot, queue.getSnapshot);
