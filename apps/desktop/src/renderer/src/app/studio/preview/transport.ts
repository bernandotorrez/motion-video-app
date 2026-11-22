export type TransportAction =
  | { type: 'toggle' }
  | { type: 'seekBy'; frames: number }
  | { type: 'scene'; delta: -1 | 1 }
  | { type: 'start' }
  | { type: 'end' }
  | { type: 'loopScene' };

interface KeyLike {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

/**
 * Pintasan transport (docs/06 §5): Spasi, ←/→ (frame), Shift+←/→ (1 detik), Alt+←/→ (adegan), Home/End, L (loop adegan).
 * Hanya dipanggil saat fokus berada di preview, jadi huruf tunggal aman (WCAG 2.1.4).
 */
export function transportAction(e: KeyLike, fps: number): TransportAction | undefined {
  if (e.ctrlKey || e.metaKey) return undefined;
  const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (dir !== 0) {
    if (e.altKey) return { type: 'scene', delta: dir };
    return { type: 'seekBy', frames: e.shiftKey ? dir * Math.round(fps) : dir };
  }
  if (e.altKey) return undefined;
  switch (e.key) {
    case ' ':
    case 'Spacebar':
      return e.shiftKey ? undefined : { type: 'toggle' };
    case 'Home':
      return { type: 'start' };
    case 'End':
      return { type: 'end' };
    case 'l':
    case 'L':
      return { type: 'loopScene' };
    default:
      return undefined;
  }
}

export const ZOOM_STEPS = ['fit', '50', '100', '200'] as const;
export type Zoom = (typeof ZOOM_STEPS)[number];

/** Lebar kanvas (px) untuk zoom tertentu; `fit` memuat seluruh frame di area yang tersedia. 100% = ukuran asli proyek. */
export function stageWidth(zoom: Zoom, doc: { width: number; height: number }, area: { width: number; height: number }): number {
  if (zoom !== 'fit') return Math.round(doc.width * (Number(zoom) / 100));
  const ratio = doc.width / doc.height;
  return Math.max(1, Math.floor(Math.min(area.width, area.height * ratio)));
}
