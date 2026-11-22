import { useEffect, useRef, useState, type RefObject } from 'react';

export interface WindowState {
  /** Indeks baris pertama dan terakhir (eksklusif) yang dirender. */
  start: number;
  end: number;
  columns: number;
  rows: number;
  totalHeight: number;
}

/** Perhitungan jendela murni (dites langsung): baris tetap setinggi `rowHeight`, ditambah `overscan` baris di tiap sisi. */
export function computeWindow(args: { count: number; columns: number; rowHeight: number; scrollTop: number; viewportHeight: number; overscan?: number }): WindowState {
  const { count, rowHeight, scrollTop, viewportHeight, overscan = 3 } = args;
  const columns = Math.max(1, Math.floor(args.columns));
  const rows = Math.ceil(count / columns);
  // Dijepit ke baris terakhir: scroll berlebih (mis. daftar menyusut saat filter) tidak menghasilkan jendela di luar daftar.
  const first = Math.min(Math.max(0, rows - 1), Math.floor(Math.max(0, scrollTop) / rowHeight));
  const visible = Math.ceil(viewportHeight / rowHeight);
  return { start: Math.max(0, first - overscan), end: Math.min(rows, first + visible + overscan), columns, rows, totalHeight: rows * rowHeight };
}

const FALLBACK = { width: 900, height: 600 };

/**
 * Jendela virtual untuk daftar panjang: hanya baris yang terlihat yang dirender (500 proyek = ±20 elemen). Ukuran wadah
 * dibaca dari `ResizeObserver`; tanpa itu (mis. jsdom) dipakai ukuran cadangan.
 */
export function useWindow(ref: RefObject<HTMLElement | null>, opts: { count: number; rowHeight: number; minColumnWidth: number; gap: number }): WindowState {
  const [size, setSize] = useState(FALLBACK);
  const [scrollTop, setScrollTop] = useState(0);
  const raf = useRef<number | undefined>(undefined);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) setSize({ width: el.clientWidth, height: el.clientHeight });
    };
    measure();
    const onScroll = () => {
      cancelAnimationFrame(raf.current ?? 0);
      raf.current = requestAnimationFrame(() => setScrollTop(el.scrollTop));
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    ro?.observe(el);
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro?.disconnect();
      cancelAnimationFrame(raf.current ?? 0);
    };
  }, [ref]);

  const columns = Math.max(1, Math.floor((size.width + opts.gap) / (opts.minColumnWidth + opts.gap)));
  return computeWindow({ count: opts.count, columns, rowHeight: opts.rowHeight, scrollTop, viewportHeight: size.height });
}
