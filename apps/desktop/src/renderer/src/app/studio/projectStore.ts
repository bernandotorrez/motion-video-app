import { applyPatches, enablePatches, produceWithPatches, type Draft, type Patch } from 'immer';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ProjectDocumentData } from '@gerak/scene-spec';

enablePatches();

export type StudioSaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

/** Satu langkah undo: patch maju + patch balik, dengan label yang ditampilkan di menu ("Batalkan <label>"). */
export interface HistoryEntry {
  label: string;
  patches: Patch[];
  inverse: Patch[];
  /** Entri dengan `gesture` yang sama (selama gesture belum diakhiri) digabung menjadi satu langkah. */
  gesture?: string;
}

export interface ProjectStoreState {
  doc: ProjectDocumentData | undefined;
  past: readonly HistoryEntry[];
  future: readonly HistoryEntry[];
  saveState: StudioSaveState;
}

export interface ProjectStoreOptions {
  save: (doc: ProjectDocumentData) => Promise<void>;
  /** Jeda autosave setelah perubahan terakhir. Default 1000 ms (docs/08 T-065). */
  saveDelayMs?: number;
  /** Waktu sekarang untuk `meta.updatedAt` (diganti pada tes). */
  now?: () => Date;
}

export interface ApplyOptions {
  /** Menggabungkan perubahan beruntun (mis. menggeser slider) menjadi SATU langkah undo sampai `endGesture()`. */
  gesture?: string;
}

export interface ProjectStore {
  store: StoreApi<ProjectStoreState>;
  /** Mengganti dokumen (muat awal / muat ulang setelah AI menulis) dan mengosongkan riwayat. */
  load(doc: ProjectDocumentData): void;
  /** Satu aksi = satu langkah undo berlabel. Mengembalikan false bila tidak ada yang berubah atau store terkunci. */
  apply(label: string, recipe: (draft: Draft<ProjectDocumentData>) => void, options?: ApplyOptions): boolean;
  /**
   * Mengganti isi dokumen dengan `next` (hasil patch yang sudah tervalidasi, mis. dari chat AI) sebagai SATU langkah undo.
   * Hanya bagian tingkat atas yang berbeda yang diganti; tak ada beda = false.
   */
  applyDoc(label: string, next: ProjectDocumentData, options?: ApplyOptions): boolean;
  endGesture(): void;
  undo(): HistoryEntry | undefined;
  redo(): HistoryEntry | undefined;
  /** Selama terkunci (AI mengerjakan proyek) tidak ada perubahan lokal maupun penyimpanan: main menulis sendiri. */
  setLocked(locked: boolean): void;
  /** Simpan sekarang (dipanggil saat layar ditutup). Menunggu penyimpanan yang sedang berjalan. */
  flush(): Promise<void>;
  dispose(): void;
}

const INITIAL: ProjectStoreState = { doc: undefined, past: [], future: [], saveState: 'idle' };

export function createProjectStore(options: ProjectStoreOptions): ProjectStore {
  const delay = options.saveDelayMs ?? 1000;
  const now = options.now ?? (() => new Date());
  const store = createStore<ProjectStoreState>(() => INITIAL);

  let locked = false;
  let openGesture: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inflight: Promise<void> | undefined;
  let dirty = false;
  let disposed = false;

  const cancelTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };

  const markDirty = () => {
    dirty = true;
    store.setState({ saveState: 'dirty' });
    cancelTimer();
    timer = setTimeout(() => void runSave(), delay);
  };

  /** Penyimpanan tidak pernah tumpang tindih: perubahan saat menyimpan menjadwalkan satu putaran lagi setelahnya. */
  function runSave(): Promise<void> {
    cancelTimer();
    if (inflight) return inflight;
    if (!dirty || locked) return Promise.resolve();
    inflight = (async () => {
      try {
        while (dirty && !locked && !disposed) {
          const doc = store.getState().doc;
          if (!doc) break;
          dirty = false;
          store.setState({ saveState: 'saving' });
          try {
            await options.save(doc);
          } catch {
            dirty = true;
            store.setState({ saveState: 'error' });
            return;
          }
          if (!dirty) store.setState({ saveState: 'saved' });
        }
      } finally {
        inflight = undefined;
      }
      // Perubahan yang masuk persis saat putaran berakhir tetap dijadwalkan.
      if (dirty && !locked && !disposed && !timer) timer = setTimeout(() => void runSave(), delay);
    })();
    return inflight;
  }

  const stamp = (draft: Draft<ProjectDocumentData>) => {
    draft.meta.updatedAt = now().toISOString();
  };

  return {
    store,

    load(doc) {
      cancelTimer();
      dirty = false;
      openGesture = undefined;
      store.setState({ doc, past: [], future: [], saveState: 'idle' });
    },

    apply(label, recipe, opts) {
      const state = store.getState();
      if (!state.doc || locked) return false;
      const [next, patches, inverse] = produceWithPatches(state.doc, (draft) => {
        recipe(draft);
      });
      if (patches.length === 0) return false;

      // `updatedAt` ikut dicap di luar patch pengguna agar riwayat tidak berisi langkah "kosong".
      const stamped = produceWithPatches(next, stamp);
      const allPatches = [...patches, ...stamped[1]];
      const allInverse = [...stamped[2], ...inverse];

      const gesture = opts?.gesture;
      const last = state.past[state.past.length - 1];
      let past: readonly HistoryEntry[];
      if (gesture !== undefined && last?.gesture === gesture && openGesture === gesture) {
        // Gabung: maju = lama lalu baru; balik = baru lalu lama.
        const merged: HistoryEntry = { label: last.label, gesture, patches: [...last.patches, ...allPatches], inverse: [...allInverse, ...last.inverse] };
        past = [...state.past.slice(0, -1), merged];
      } else {
        past = [...state.past, { label, patches: allPatches, inverse: allInverse, ...(gesture !== undefined ? { gesture } : {}) }];
      }
      openGesture = gesture;
      store.setState({ doc: stamped[0], past, future: [] });
      markDirty();
      return true;
    },

    applyDoc(label, next, opts) {
      return this.apply(
        label,
        (draft) => {
          for (const key of Object.keys(next) as (keyof ProjectDocumentData)[]) {
            if (JSON.stringify(draft[key]) !== JSON.stringify(next[key])) (draft as Record<string, unknown>)[key] = next[key];
          }
        },
        opts,
      );
    },

    endGesture() {
      openGesture = undefined;
    },

    undo() {
      const { doc, past, future } = store.getState();
      const entry = past[past.length - 1];
      if (!doc || !entry || locked) return undefined;
      openGesture = undefined;
      store.setState({ doc: applyPatches(doc, entry.inverse), past: past.slice(0, -1), future: [...future, entry] });
      markDirty();
      return entry;
    },

    redo() {
      const { doc, past, future } = store.getState();
      const entry = future[future.length - 1];
      if (!doc || !entry || locked) return undefined;
      openGesture = undefined;
      store.setState({ doc: applyPatches(doc, entry.patches), past: [...past, entry], future: future.slice(0, -1) });
      markDirty();
      return entry;
    },

    setLocked(value) {
      locked = value;
      if (locked) cancelTimer();
      else if (dirty) markDirty();
    },

    async flush() {
      cancelTimer();
      if (inflight) await inflight;
      if (dirty && !locked) await runSave();
    },

    dispose() {
      disposed = true;
      cancelTimer();
    },
  };
}
