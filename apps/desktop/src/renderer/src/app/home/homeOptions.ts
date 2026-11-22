import { useSyncExternalStore } from 'react';

export const ASPECTS = ['9:16', '16:9', '1:1', '4:5'] as const;
export type AspectOption = (typeof ASPECTS)[number];

export const THEME_IDS = ['flat-2d', 'kinetic-type', 'kids-cartoon', 'isometric-3d', 'lowpoly-3d', 'infographic', 'corporate', 'whiteboard', 'retro-neon', 'paper-history', 'cinematic-story', 'kawaii-explainer'] as const;
export type ThemeOption = (typeof THEME_IDS)[number];

export const DURATION_MIN = 15;
export const DURATION_MAX = 180;

/** Opsi video yang diingat antar sesi ("opsi terakhir diingat", docs/06 §4.3). */
export interface HomeOptions {
  aspect: AspectOption;
  durationSec: number;
  themeId: ThemeOption;
  audience: string;
  language: 'id' | 'en';
  captions: boolean;
}

export const DEFAULT_OPTIONS: HomeOptions = { aspect: '9:16', durationSec: 30, themeId: 'flat-2d', audience: 'umum', language: 'id', captions: true };

const KEY = 'gerak.home.options';

/** Nilai tersimpan yang rusak/di luar rentang diganti bawaan per kolom (bukan membuang semuanya). */
export function sanitizeOptions(raw: unknown, fallback: HomeOptions = DEFAULT_OPTIONS): HomeOptions {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const duration = typeof o['durationSec'] === 'number' && Number.isFinite(o['durationSec']) ? Math.round(o['durationSec']) : fallback.durationSec;
  return {
    aspect: (ASPECTS as readonly unknown[]).includes(o['aspect']) ? (o['aspect'] as AspectOption) : fallback.aspect,
    durationSec: Math.min(DURATION_MAX, Math.max(DURATION_MIN, duration)),
    themeId: (THEME_IDS as readonly unknown[]).includes(o['themeId']) ? (o['themeId'] as ThemeOption) : fallback.themeId,
    audience: typeof o['audience'] === 'string' && o['audience'].trim() !== '' ? o['audience'].trim().slice(0, 200) : fallback.audience,
    language: o['language'] === 'en' || o['language'] === 'id' ? o['language'] : fallback.language,
    captions: typeof o['captions'] === 'boolean' ? o['captions'] : fallback.captions,
  };
}

export function createHomeOptionsStore(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = safeStorage(), fallback: HomeOptions = DEFAULT_OPTIONS) {
  let state = (() => {
    try {
      const raw = storage?.getItem(KEY);
      return raw ? sanitizeOptions(JSON.parse(raw), fallback) : fallback;
    } catch {
      return fallback;
    }
  })();
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    set(patch: Partial<HomeOptions>) {
      const next = sanitizeOptions({ ...state, ...patch }, state);
      if (JSON.stringify(next) === JSON.stringify(state)) return;
      state = next;
      try {
        storage?.setItem(KEY, JSON.stringify(state));
      } catch {
        /* tetap berlaku untuk sesi ini */
      }
      listeners.forEach((l) => l());
    },
  };
}

function safeStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export type HomeOptionsStore = ReturnType<typeof createHomeOptionsStore>;
export const homeOptionsStore: HomeOptionsStore = createHomeOptionsStore();

export function useHomeOptions(store: HomeOptionsStore = homeOptionsStore): HomeOptions {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
