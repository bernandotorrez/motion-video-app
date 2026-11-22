import type { CSSProperties } from 'react';
import type { SceneElementData } from '@gerak/scene-spec';
import type { ElementVisualState } from '../animate/state';
import type { StageContext } from './context';

/** Pembulatan 4 desimal agar keluaran CSS stabil (penting untuk tes snapshot dan hasil identik). */
export const r4 = (n: number): number => Math.round(n * 10000) / 10000;

/** Posisi relatif terhadap pusat kanvas (elemen tingkat atas) atau titik asal grup (anak grup). */
export type Origin = 'canvas' | 'group';

function clipPath(clip: NonNullable<ElementVisualState['clip']>): string {
  const hidden = r4((1 - clip.progress) * 100);
  // Arah = sisi asal: `left` mengungkap dari kiri ke kanan.
  switch (clip.direction) {
    case 'left': return `inset(0 ${hidden}% 0 0)`;
    case 'right': return `inset(0 0 0 ${hidden}%)`;
    case 'up': return `inset(0 0 ${hidden}% 0)`;
    case 'down': return `inset(${hidden}% 0 0 0)`;
  }
}

/**
 * Gaya posisi/transform sebuah elemen. Semua nilai dihitung dari keadaan frame (tanpa transisi/animasi
 * CSS): transform dirakit agar rotasi dan skala berporos di titik anchor elemen.
 */
export function boxStyle(el: SceneElementData, s: ElementVisualState, ctx: StageContext, origin: Origin): CSSProperties {
  const u = ctx.unit;
  const [ax, ay] = el.transform.anchor ?? [0.5, 0.5];
  const tx = (origin === 'canvas' ? ctx.width / 2 : 0) + s.x * u;
  const ty = (origin === 'canvas' ? ctx.height / 2 : 0) + s.y * u;

  const parts = [`translate(${r4(tx)}px, ${r4(ty)}px)`];
  if (s.rotateY !== 0) parts.push(`perspective(${r4(1000 * u)}px) rotateY(${r4(s.rotateY)}deg)`);
  if (s.rotation !== 0) parts.push(`rotate(${r4(s.rotation)}deg)`);
  if (s.scale !== 1) parts.push(`scale(${r4(s.scale)})`);
  parts.push(`translate(${r4(-ax * 100)}%, ${r4(-ay * 100)}%)`);

  const style: CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    transformOrigin: '0 0',
    transform: parts.join(' '),
    opacity: r4(Math.min(1, Math.max(0, s.opacity))),
    pointerEvents: 'none',
    // Elemen yang belum/tidak lagi aktif tetap dipasang (agar aset terprakira) tetapi tak terlihat.
    visibility: s.visible ? 'visible' : 'hidden',
  };
  if (s.width !== undefined) style.width = r4(s.width * u);
  if (s.height !== undefined) style.height = r4(s.height * u);
  if (s.blur > 0) style.filter = `blur(${r4(s.blur * u)}px)`;
  if (s.clip) style.clipPath = clipPath(s.clip);
  return style;
}
