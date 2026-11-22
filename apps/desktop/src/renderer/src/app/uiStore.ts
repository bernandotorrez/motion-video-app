import { useSyncExternalStore } from 'react';

/** Keadaan UI lintas layar yang sifatnya preferensi tampilan (bukan data proyek). */
export interface UiState {
  railCollapsed: boolean;
  /** Tampilan Pustaka proyek (docs/06 §4.9). */
  projectsView: 'grid' | 'list';
}

const KEY = 'gerak.ui';
const DEFAULT: UiState = { railCollapsed: false, projectsView: 'grid' };

function read(storage: Pick<Storage, 'getItem'> | undefined): UiState {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return DEFAULT;
    const parsed = JSON.parse(raw) as Partial<UiState>;
    return { railCollapsed: parsed.railCollapsed === true, projectsView: parsed.projectsView === 'list' ? 'list' : 'grid' };
  } catch {
    return DEFAULT; // penyimpanan tak tersedia atau isinya rusak: tampilan bawaan, bukan crash
  }
}

/** Store kecil (tanpa library) yang disimpan ke localStorage bila ada; tiap baca/tulis dibungkus try/catch. */
export function createUiStore(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = safeLocalStorage()) {
  let state = read(storage);
  const listeners = new Set<() => void>();
  return {
    getSnapshot: (): UiState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(patch: Partial<UiState>): void {
      const next = { ...state, ...patch };
      if (next.railCollapsed === state.railCollapsed && next.projectsView === state.projectsView) return;
      state = next;
      try {
        storage?.setItem(KEY, JSON.stringify(state));
      } catch {
        /* tidak tersimpan: tetap berlaku untuk sesi ini */
      }
      listeners.forEach((l) => l());
    },
  };
}

function safeLocalStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export type UiStore = ReturnType<typeof createUiStore>;
export const uiStore: UiStore = createUiStore();

export function useUiState(store: UiStore = uiStore): UiState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
