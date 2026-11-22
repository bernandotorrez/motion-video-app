export interface BoxState {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  width: number;
  height: number;
  /** Titik jangkar elemen (pecahan kotak); default tengah. */
  anchor: readonly [number, number];
}

/**
 * Titik (ux, uy) dalam kotak elemen target (0..1, kiri-atas = 0,0) → koordinat kanvas, mengikuti keadaan animasi
 * target saat ini (posisi, skala, rotasi). Urutan sama dengan `boxStyle`: translate → rotate → scale → anchor.
 */
export function attachPoint(target: BoxState, anchor: readonly [number, number]): { x: number; y: number } {
  const lx = (anchor[0] - target.anchor[0]) * target.width * target.scale;
  const ly = (anchor[1] - target.anchor[1]) * target.height * target.scale;
  const rad = (target.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { x: target.x + lx * cos - ly * sin, y: target.y + lx * sin + ly * cos };
}
