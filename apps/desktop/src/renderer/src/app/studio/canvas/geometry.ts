/** Persegi di koordinat layar (px), relatif ke viewport. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface Candidate {
  id: string;
  box: Box;
}

export const contains = (box: Box, x: number, y: number): boolean => x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height;

export const center = (box: Box): { x: number; y: number } => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

/**
 * Elemen paling depan di titik (x, y). `candidates` berurutan dari belakang ke depan (urutan z adegan), jadi dicari dari
 * belakang. Yang terkunci atau tak terlihat harus sudah disaring pemanggil.
 */
export function pickElement(candidates: readonly Candidate[], x: number, y: number): string | undefined {
  for (let i = candidates.length - 1; i >= 0; i -= 1) if (contains(candidates[i]!.box, x, y)) return candidates[i]!.id;
  return undefined;
}

/** Selisih piksel layar → unit kanvas proyek (`unitPx` = piksel layar per unit). */
export const pxToUnits = (px: number, unitPx: number): number => (unitPx > 0 ? px / unitPx : 0);

/** Skala dari jarak pointer ke pusat: menarik pegangan menjauh memperbesar. Tak valid → 1. */
export function scaleFactor(centerPt: { x: number; y: number }, start: { x: number; y: number }, now: { x: number; y: number }): number {
  const d0 = Math.hypot(start.x - centerPt.x, start.y - centerPt.y);
  const d1 = Math.hypot(now.x - centerPt.x, now.y - centerPt.y);
  return d0 < 1 ? 1 : d1 / d0;
}

/** Perubahan sudut (derajat, searah jarum jam positif) saat pointer berpindah mengitari pusat; dinormalkan ke (−180, 180]. */
export function angleDelta(centerPt: { x: number; y: number }, start: { x: number; y: number }, now: { x: number; y: number }): number {
  const a0 = Math.atan2(start.y - centerPt.y, start.x - centerPt.x);
  const a1 = Math.atan2(now.y - centerPt.y, now.x - centerPt.x);
  let d = ((a1 - a0) * 180) / Math.PI;
  while (d > 180) d -= 360;
  while (d <= -180) d += 360;
  return d;
}

export type ElementKeyAction =
  | { type: 'move'; dx: number; dy: number }
  | { type: 'scale'; factor: number }
  | { type: 'rotate'; deg: number }
  | { type: 'edit' }
  | { type: 'deselect' };

interface KeyLike {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
}

/**
 * Pintasan saat sebuah elemen terpilih dan fokus di kanvas (docs/05 §7.2): panah menggeser 1 unit, Shift+panah 10 unit;
 * `+`/`-` skala 5%; `,`/`.` putar 1° (`<`/`>` 15°); Enter edit teks; Esc lepas pilihan. Setara dengan mouse.
 */
export function elementKeyAction(e: KeyLike): ElementKeyAction | undefined {
  if (e.ctrlKey || e.metaKey || e.altKey) return undefined;
  const step = e.shiftKey ? 10 : 1;
  switch (e.key) {
    case 'ArrowLeft':
      return { type: 'move', dx: -step, dy: 0 };
    case 'ArrowRight':
      return { type: 'move', dx: step, dy: 0 };
    case 'ArrowUp':
      return { type: 'move', dx: 0, dy: -step };
    case 'ArrowDown':
      return { type: 'move', dx: 0, dy: step };
    case '+':
    case '=':
      return { type: 'scale', factor: 1.05 };
    case '-':
    case '_':
      return { type: 'scale', factor: 1 / 1.05 };
    case '.':
    case '>':
      return { type: 'rotate', deg: e.key === '>' ? 15 : 1 };
    case ',':
    case '<':
      return { type: 'rotate', deg: e.key === '<' ? -15 : -1 };
    case 'Enter':
      return { type: 'edit' };
    case 'Escape':
      return { type: 'deselect' };
    default:
      return undefined;
  }
}
