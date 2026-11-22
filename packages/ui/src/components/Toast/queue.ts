export type ToastKind = 'info' | 'success' | 'error';

export interface ToastInput {
  kind?: ToastKind;
  title: string;
  description?: string;
  /** Aksi tunggal (mis. "Batalkan"). Toast beraksi TIDAK hilang otomatis: pengguna harus sempat menekannya. */
  action?: { label: string; onPress: () => void };
  /**
   * ms sebelum hilang otomatis; 0 = tetap sampai ditutup. Bawaan 6000 tanpa aksi; toast beraksi bawaannya TETAP
   * (pengguna harus sempat menekannya) kecuali `timeout` diberikan eksplisit (mis. "Batalkan" yang kedaluwarsa).
   */
  timeout?: number;
  /**
   * Dipanggil sekali saat toast hilang: `action` = tombol aksi ditekan, `timeout` = kedaluwarsa, `dismissed` = ditutup
   * pengguna/terdesak toast lain/dibersihkan. Dasar pola "tunda lalu laksanakan" (hapus dengan undo).
   */
  onClose?: (reason: ToastCloseReason) => void;
}

export type ToastCloseReason = 'action' | 'timeout' | 'dismissed';

export interface ToastItem extends ToastInput {
  id: string;
  kind: ToastKind;
}

export const DEFAULT_TOAST_TIMEOUT = 6000;
export const MAX_VISIBLE_TOASTS = 5;

export interface ToastQueueOptions {
  max?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  now?: () => number;
}

interface Timer {
  handle: unknown;
  remaining: number;
  startedAt: number;
}

/**
 * Antrean toast (tanpa React): daftar bisa dilanggan, tiap toast punya timer sendiri yang dapat dijeda saat hover/fokus
 * (WCAG 2.2.1: waktu tampil cukup untuk dibaca). Melebihi `max` → yang tertua dibuang.
 */
export function createToastQueue(options: ToastQueueOptions = {}) {
  const max = options.max ?? MAX_VISIBLE_TOASTS;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = options.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const now = options.now ?? (() => Date.now());
  let items: readonly ToastItem[] = [];
  let counter = 0;
  const timers = new Map<string, Timer>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const stop = (id: string) => {
    const t = timers.get(id);
    if (t) clearTimer(t.handle);
    timers.delete(id);
  };
  const start = (id: string, ms: number) => {
    const handle = setTimer(() => close(id, 'timeout'), ms);
    timers.set(id, { handle, remaining: ms, startedAt: now() });
  };
  function close(id: string, reason: ToastCloseReason = 'dismissed'): void {
    stop(id);
    const closing = items.find((t) => t.id === id);
    if (!closing) return;
    items = items.filter((t) => t.id !== id);
    emit();
    closing.onClose?.(reason);
  }

  return {
    add(input: ToastInput): string {
      const id = `toast-${++counter}`;
      const item: ToastItem = { ...input, id, kind: input.kind ?? 'info' };
      items = [...items, item];
      while (items.length > max) close(items[0]!.id);
      const timeout = input.timeout ?? (input.action ? 0 : DEFAULT_TOAST_TIMEOUT);
      if (timeout > 0) start(id, timeout);
      emit();
      return id;
    },
    close,
    /** Menjeda timer (hover/fokus); sisa waktu dihitung. */
    pause(id: string): void {
      const t = timers.get(id);
      if (!t) return;
      clearTimer(t.handle);
      timers.set(id, { ...t, handle: undefined, remaining: Math.max(0, t.remaining - (now() - t.startedAt)) });
    },
    resume(id: string): void {
      const t = timers.get(id);
      if (!t || t.handle !== undefined) return;
      start(id, Math.max(1000, t.remaining));
    },
    clear(): void {
      const closing = items;
      [...timers.keys()].forEach(stop);
      items = [];
      emit();
      closing.forEach((t) => t.onClose?.('dismissed'));
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: (): readonly ToastItem[] => items,
  };
}

export type ToastQueue = ReturnType<typeof createToastQueue>;

/** Antrean bersama untuk seluruh aplikasi; tes membuat antrean sendiri. */
export const toastQueue: ToastQueue = createToastQueue();
