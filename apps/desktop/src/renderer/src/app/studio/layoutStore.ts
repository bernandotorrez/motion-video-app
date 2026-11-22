import { useSyncExternalStore } from 'react';

export type StudioMode = 'compact' | 'regular' | 'wide';

/** Ambang lebar jendela (docs/05 §5.1): < 1100 compact, 1100–1599 regular, ≥ 1600 wide. */
export const COMPACT_BELOW = 1100;
export const WIDE_FROM = 1600;

export function modeForWidth(width: number): StudioMode {
  if (width < COMPACT_BELOW) return 'compact';
  return width >= WIDE_FROM ? 'wide' : 'regular';
}

/** Ukuran panel dalam persen lebar/tinggi area Studio. */
export interface StudioLayoutState {
  /** Lebar panel Chat (kiri) pada mode regular/wide. */
  chat: number;
  /** Lebar Inspector (kanan) pada mode regular/wide. */
  inspector: number;
  /** Lebar panel kanan bertab pada mode compact. */
  compactRight: number;
  /** Tinggi area atas (chat · preview · inspector); sisanya Timeline. */
  top: number;
  /** ⌘/Ctrl+\ menyembunyikan semua panel samping agar preview lega. */
  panelsHidden: boolean;
}

export const LAYOUT_LIMITS = {
  chat: { min: 14, max: 40 },
  inspector: { min: 14, max: 40 },
  compactRight: { min: 25, max: 60 },
  top: { min: 40, max: 85 },
} as const;

export const DEFAULT_LAYOUT: StudioLayoutState = { chat: 22, inspector: 27, compactRight: 36, top: 72, panelsHidden: false };

const KEY = 'gerak.studioLayout';
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function readNumber(raw: unknown, key: keyof typeof LAYOUT_LIMITS): number {
  const { min, max } = LAYOUT_LIMITS[key];
  return typeof raw === 'number' && Number.isFinite(raw) ? clamp(raw, min, max) : DEFAULT_LAYOUT[key];
}

function read(storage: Pick<Storage, 'getItem'> | undefined): StudioLayoutState {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return DEFAULT_LAYOUT;
    const p = JSON.parse(raw) as Record<string, unknown>;
    return {
      chat: readNumber(p['chat'], 'chat'),
      inspector: readNumber(p['inspector'], 'inspector'),
      compactRight: readNumber(p['compactRight'], 'compactRight'),
      top: readNumber(p['top'], 'top'),
      panelsHidden: p['panelsHidden'] === true,
    };
  } catch {
    return DEFAULT_LAYOUT; // isi rusak / penyimpanan tak tersedia: tata letak bawaan, bukan crash
  }
}

/** Ukuran panel diingat per pengguna (localStorage, tiap akses dibungkus try/catch). */
export function createStudioLayoutStore(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = safeLocalStorage()) {
  let state = read(storage);
  const listeners = new Set<() => void>();
  return {
    getSnapshot: (): StudioLayoutState => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(patch: Partial<StudioLayoutState>): void {
      const next: StudioLayoutState = { ...state, ...patch };
      for (const key of Object.keys(LAYOUT_LIMITS) as (keyof typeof LAYOUT_LIMITS)[]) {
        next[key] = clamp(next[key], LAYOUT_LIMITS[key].min, LAYOUT_LIMITS[key].max);
      }
      if ((Object.keys(next) as (keyof StudioLayoutState)[]).every((k) => next[k] === state[k])) return;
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

export const studioLayoutStore = createStudioLayoutStore();
export type StudioLayoutStore = ReturnType<typeof createStudioLayoutStore>;

export function useStudioLayout(store: StudioLayoutStore = studioLayoutStore): StudioLayoutState {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/** Mode dari lebar jendela, mengikuti perubahan ukuran. */
export function useStudioMode(): StudioMode {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('resize', cb);
      return () => window.removeEventListener('resize', cb);
    },
    () => modeForWidth(window.innerWidth),
    () => 'regular',
  );
}

/**
 * Ukuran inspector disimpan sebagai persen dari lebar Studio, tetapi pemisah dalam menghitung persen dari sisa lebar
 * setelah Chat. Dua fungsi ini menerjemahkan keduanya.
 */
export const innerPreviewSize = (chat: number, inspector: number): number => 100 - (inspector / (100 - chat)) * 100;
export const inspectorFromInner = (chat: number, previewPct: number): number => ((100 - previewPct) * (100 - chat)) / 100;
