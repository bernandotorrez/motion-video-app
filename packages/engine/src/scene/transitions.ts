import type { CSSProperties } from 'react';
import type { TransitionData } from '@gerak/scene-spec';
import { getEasing } from '../time/easing';
import { hash01 } from '../time/noise';
import { r4 } from '../stage/css';

export interface TransitionLayers {
  /** Gaya tambahan untuk lapisan adegan keluar (kosong bila tak ada adegan keluar). */
  outgoing: CSSProperties;
  /** Gaya tambahan untuk lapisan adegan masuk. */
  incoming: CSSProperties;
  /** Lapisan penutup di atas keduanya (mis. warna untuk dip-to-color); undefined = tidak ada. */
  overlay: CSSProperties | undefined;
}

export interface TransitionInput {
  type: TransitionData['type'];
  direction?: TransitionData['direction'] | undefined;
  /** 0..1 linear (dari resolveFrame). */
  progress: number;
  width: number;
  height: number;
  seed: number;
  /** Frame global, untuk jitter glitch yang deterministik. */
  frame: number;
  /** Warna tutup untuk dip-to-color. */
  dipColor?: string | undefined;
}

const VECTOR = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;
const ease = getEasing('easeInOutCubic');

/**
 * Gaya lapisan untuk transisi pada kemajuan tertentu. Murni (tanpa waktu dinding). Arah = sisi asal adegan
 * masuk (`left`: adegan baru datang dari kiri). Tidak ada tipe yang menyalakan opacity berkedip: perubahan
 * selalu monoton sehingga aman dari kedipan berbahaya (WCAG 2.3.1).
 */
export function transitionLayers(i: TransitionInput): TransitionLayers {
  const p = ease(Math.min(1, Math.max(0, i.progress)));
  const [dx, dy] = VECTOR[i.direction ?? 'left'];
  const none: TransitionLayers = { outgoing: {}, incoming: {}, overlay: undefined };
  const px = (v: number) => `${r4(v)}px`;

  switch (i.type) {
    case 'cut':
      return none;
    case 'crossfade':
      return { outgoing: { opacity: r4(1 - p) }, incoming: { opacity: r4(p) }, overlay: undefined };
    case 'slide':
      return {
        // Adegan masuk datang dari sisi `direction`; adegan keluar terdorong ke sisi berlawanan (paralaks 30%).
        outgoing: { transform: `translate(${px(-dx * p * i.width * 0.3)}, ${px(-dy * p * i.height * 0.3)})`, opacity: r4(1 - p * 0.5) },
        incoming: { transform: `translate(${px(dx * (1 - p) * i.width)}, ${px(dy * (1 - p) * i.height)})` },
        overlay: undefined,
      };
    case 'wipe':
    case 'ornament-wipe': {
      const hidden = r4((1 - p) * 100);
      const clip = dx < 0 ? `inset(0 ${hidden}% 0 0)` : dx > 0 ? `inset(0 0 0 ${hidden}%)` : dy < 0 ? `inset(0 0 ${hidden}% 0)` : `inset(${hidden}% 0 0 0)`;
      return { outgoing: {}, incoming: { clipPath: clip }, overlay: undefined };
    }
    case 'zoom':
      return {
        outgoing: { transform: `scale(${r4(1 + p * 0.25)})`, opacity: r4(1 - p), transformOrigin: '50% 50%' },
        incoming: { transform: `scale(${r4(0.85 + p * 0.15)})`, opacity: r4(p), transformOrigin: '50% 50%' },
        overlay: undefined,
      };
    case 'circle-reveal':
      return { outgoing: {}, incoming: { clipPath: `circle(${r4(p * 75)}% at 50% 50%)` }, overlay: undefined };
    case 'ink-bleed':
      return {
        outgoing: { opacity: r4(1 - p * 0.4) },
        incoming: { clipPath: `circle(${r4(p * 80)}% at 50% 60%)`, filter: `blur(${r4((1 - p) * 8)}px)` },
        overlay: undefined,
      };
    case 'page-turn':
      return {
        outgoing: {},
        incoming: { clipPath: `polygon(0 0, ${r4(p * 100)}% 0, ${r4(Math.max(0, p * 100 - 25))}% 100%, 0 100%)` },
        overlay: undefined,
      };
    case 'whip-pan': {
      const blur = r4(Math.sin(Math.PI * p) * 24);
      return {
        outgoing: { transform: `translate(${px(-dx * p * i.width * 0.6)}, ${px(-dy * p * i.height * 0.6)})`, filter: `blur(${blur}px)`, opacity: r4(1 - p) },
        incoming: { transform: `translate(${px(dx * (1 - p) * i.width * 0.6)}, ${px(dy * (1 - p) * i.height * 0.6)})`, filter: `blur(${blur}px)`, opacity: r4(p) },
        overlay: undefined,
      };
    }
    case 'match-cut':
      return { outgoing: { opacity: r4(1 - p), transform: `scale(${r4(1 + p * 0.1)})` }, incoming: { opacity: r4(p), transform: `scale(${r4(1.1 - p * 0.1)})` }, overlay: undefined };
    case 'glitch': {
      // Jitter posisi per langkah tetap (tanpa strobing opacity).
      const step = Math.floor(i.frame / 2);
      const jitter = (1 - p) * 30 * (hash01(i.seed, step) - 0.5) * 2;
      return { outgoing: { opacity: p < 0.5 ? 1 : 0, transform: `translateX(${px(jitter)})` }, incoming: { opacity: p < 0.5 ? 0 : 1, transform: `translateX(${px(-jitter)})` }, overlay: undefined };
    }
    case 'dip-to-color': {
      const color = i.dipColor ?? '#000000';
      // 0→0,5: adegan keluar menuju warna; 0,5→1: warna menuju adegan masuk.
      const cover = p < 0.5 ? p * 2 : (1 - p) * 2;
      return {
        outgoing: { opacity: p < 0.5 ? 1 : 0 },
        incoming: { opacity: p < 0.5 ? 0 : 1 },
        overlay: { position: 'absolute', inset: 0, backgroundColor: color, opacity: r4(cover) },
      };
    }
  }
}
