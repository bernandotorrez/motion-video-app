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
const easeExpo = getEasing('easeInOutExpo');
const easeQuart = getEasing('easeInOutQuart');

/**
 * Gaya lapisan untuk transisi pada kemajuan tertentu. Murni (tanpa waktu dinding). Arah = sisi asal adegan
 * masuk (`left`: adegan baru datang dari kiri). Tidak ada tipe yang menyalakan opacity berkedip: perubahan
 * selalu monoton sehingga aman dari kedipan berbahaya (WCAG 2.3.1).
 */
export function transitionLayers(i: TransitionInput): TransitionLayers {
  const raw = Math.min(1, Math.max(0, i.progress));
  const p = ease(raw);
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
    case 'wipe': {
      const hidden = r4((1 - p) * 100);
      const clip = dx < 0 ? `inset(0 ${hidden}% 0 0)` : dx > 0 ? `inset(0 0 0 ${hidden}%)` : dy < 0 ? `inset(0 0 ${hidden}% 0)` : `inset(${hidden}% 0 0 0)`;
      return { outgoing: {}, incoming: { clipPath: clip }, overlay: undefined };
    }
    case 'ornament-wipe': {
      const hidden = r4((1 - p) * 100);
      const clip = dx < 0 ? `inset(0 ${hidden}% 0 0)` : dx > 0 ? `inset(0 0 0 ${hidden}%)` : dy < 0 ? `inset(0 0 ${hidden}% 0)` : `inset(${hidden}% 0 0 0)`;
      const seam = r4(p * 100);
      const edgeOpacity = r4(Math.sin(Math.PI * p) * 0.85);
      const horizontal = dx !== 0;
      const posPct = dx > 0 || dy > 0 ? r4(100 - seam) : seam;
      const beamGrad = horizontal
        ? `linear-gradient(90deg, transparent ${r4(Math.max(0, posPct - 5))}%, rgba(255,220,130,0.95) ${posPct}%, transparent ${r4(Math.min(100, posPct + 5))}%)`
        : `linear-gradient(180deg, transparent ${r4(Math.max(0, posPct - 5))}%, rgba(255,220,130,0.95) ${posPct}%, transparent ${r4(Math.min(100, posPct + 5))}%)`;
      return {
        outgoing: { opacity: r4(1 - p * 0.25) },
        incoming: { clipPath: clip },
        overlay: { position: 'absolute', inset: 0, pointerEvents: 'none', mixBlendMode: 'screen', background: beamGrad, opacity: edgeOpacity },
      };
    }
    case 'zoom':
      return {
        outgoing: { transform: `scale(${r4(1 + p * 0.25)})`, opacity: r4(1 - p), transformOrigin: '50% 50%' },
        incoming: { transform: `scale(${r4(0.85 + p * 0.15)})`, opacity: r4(p), transformOrigin: '50% 50%' },
        overlay: undefined,
      };
    case 'circle-reveal':
      return {
        outgoing: {},
        incoming: { clipPath: `circle(${r4(p * 78)}% at 50% 50%)`, transform: `scale(${r4(1.04 - p * 0.04)})`, transformOrigin: '50% 50%' },
        overlay: undefined,
      };
    case 'ink-bleed':
      return {
        outgoing: { opacity: r4(1 - p * 0.45) },
        incoming: { clipPath: `circle(${r4(p * 84)}% at 50% 56%)`, filter: `blur(${r4((1 - p) * 10)}px)`, transform: `scale(${r4(1.04 - p * 0.04)})`, transformOrigin: '50% 56%' },
        overlay: undefined,
      };
    case 'page-turn': {
      const topX = r4(p * 125);
      const botX = r4(Math.max(0, p * 125 - 25));
      const fold = r4(Math.sin(Math.PI * p) * 0.55);
      const seam = r4(Math.min(100, Math.max(0, p * 100)));
      return {
        outgoing: { opacity: r4(1 - p * 0.2) },
        incoming: { clipPath: `polygon(0 0, ${Math.min(100, topX)}% 0, ${Math.min(100, botX)}% 100%, 0 100%)` },
        overlay: {
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          background: `linear-gradient(104deg, transparent ${r4(Math.max(0, seam - 8))}%, rgba(12,10,20,0.65) ${seam}%, rgba(255,248,225,0.28) ${r4(Math.min(100, seam + 3))}%, transparent ${r4(Math.min(100, seam + 9))}%)`,
          opacity: fold,
        },
      };
    }
    case 'whip-pan': {
      const wp = easeExpo(raw);
      const blur = r4(Math.sin(Math.PI * wp) * 28);
      return {
        outgoing: { transform: `translate(${px(-dx * wp * i.width * 0.85)}, ${px(-dy * wp * i.height * 0.85)})`, filter: `blur(${blur}px)`, opacity: r4(1 - wp) },
        incoming: { transform: `translate(${px(dx * (1 - wp) * i.width * 0.85)}, ${px(dy * (1 - wp) * i.height * 0.85)})`, filter: `blur(${blur}px)`, opacity: r4(wp) },
        overlay: undefined,
      };
    }
    case 'match-cut': {
      const mp = easeQuart(raw);
      const outBlur = r4(mp * 6);
      const inBlur = r4((1 - mp) * 6);
      return {
        outgoing: { opacity: r4(1 - mp), transform: `scale(${r4(1 + mp * 0.18)})`, filter: outBlur > 0.05 ? `blur(${outBlur}px)` : undefined, transformOrigin: '50% 50%' },
        incoming: { opacity: r4(mp), transform: `scale(${r4(0.88 + mp * 0.12)})`, filter: inBlur > 0.05 ? `blur(${inBlur}px)` : undefined, transformOrigin: '50% 50%' },
        overlay: undefined,
      };
    }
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
