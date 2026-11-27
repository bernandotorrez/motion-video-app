import { GOLD_METAL_STOPS, LABEL_TAG_INK, LABEL_TAG_PAPER, type SceneElementData } from '@gerak/scene-spec';
import type { CSSProperties, ReactNode } from 'react';
import { mixHex } from '../ambient/color';
import { getEasing } from '../time/easing';
import { noise1D } from '../time/noise';
import { r4 } from '../stage/css';

type Text = Extract<SceneElementData, { type: 'text' }>;
export type Treatment = NonNullable<Text['treatment']>;

export interface TreatmentInput {
  treatment: Treatment;
  /** Warna dasar teks (hex). */
  color: string;
  /** `block` = seluruh elemen teks; `inline` = kata kunci `==…==` di dalam teks. */
  kind: 'block' | 'inline';
  /** Frame lokal adegan, dan awal elemen + durasi masuk (untuk shimmer & write-on). */
  frame: number;
  from: number;
  enterDuration: number | undefined;
  /** Warna garis/tinta tema (token `outline`), untuk long shadow. */
  outline: string;
  seed: number;
  /** Id unik filter SVG (ink-serif). */
  filterId: string;
}

export interface TreatmentOutput {
  css: CSSProperties;
  /** Pengali opasitas elemen (kedip halus neon); undefined = tidak diubah. */
  opacity?: number;
  /** Definisi SVG yang dibutuhkan css (mis. filter). */
  defs?: ReactNode;
}

/** Shimmer emas: menyapu SATU kali, mulai 8 frame setelah masuk selesai, lamanya 36 frame; di luar itu tak terlihat. */
export const SHIMMER_DELAY = 8;
export const SHIMMER_FRAMES = 36;
export function shimmerProgress(frame: number, from: number, enterDuration: number | undefined): number {
  const start = from + (enterDuration ?? 0) + SHIMMER_DELAY;
  return Math.min(1, Math.max(0, (frame - start) / SHIMMER_FRAMES));
}

/** Penulisan tangan: teks terungkap kiri → kanan sepanjang `enter.duration` (default 30 frame). */
export const WRITE_ON_DEFAULT_FRAMES = 30;
export function writeOnProgress(frame: number, from: number, enterDuration: number | undefined): number {
  const t = Math.min(1, Math.max(0, (frame - from) / Math.max(1, enterDuration ?? WRITE_ON_DEFAULT_FRAMES)));
  return getEasing('easeInOutSine')(t);
}

/** Laju kedip neon (Hz): di bawah batas 3 Hz WCAG 2.3.1, dan amplitudenya hanya ±6%. */
export const NEON_FLICKER_HZ = 2;

const GOLD = `linear-gradient(180deg, ${GOLD_METAL_STOPS.join(', ')})`;
const SHEEN = 'linear-gradient(105deg, rgba(255,255,255,0) 42%, rgba(255,255,255,0.9) 50%, rgba(255,255,255,0) 58%)';

/** CSS untuk satu treatment (docs/10 §7.1). Murni dari (treatment, frame, warna): tanpa timer/animasi CSS. */
export function treatmentCss(i: TreatmentInput): TreatmentOutput {
  const inline = i.kind === 'inline';
  switch (i.treatment) {
    case 'gold-metal': {
      const p = shimmerProgress(i.frame, i.from, i.enterDuration);
      const sheen = p > 0 && p < 1;
      return {
        css: {
          backgroundImage: sheen ? `${SHEEN}, ${GOLD}` : GOLD,
          backgroundSize: sheen ? '250% 100%, 100% 100%' : '100% 100%',
          backgroundPosition: sheen ? `${r4(100 * (1 - p))}% 0, 0 0` : '0 0',
          backgroundRepeat: 'no-repeat',
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          color: 'transparent',
          // Isi transparan membuat text-shadow (termasuk warisan blok, mis. ink-serif) tembus jadi gumpalan gelap.
          textShadow: 'none',
          // Bevel (tepi bawah gelap tipis) + cahaya hangat lewat filter.
          filter: 'drop-shadow(0 0.014em 0 #7A4B0F) drop-shadow(0 0 0.07em rgba(255,200,90,0.55))',
          ...(inline ? { display: 'inline-block' } : {}),
        },
      };
    }
    case 'ink-serif':
      return {
        css: {
          textShadow: '0 0 0.025em rgba(30,20,10,0.55), 0 0 0.07em rgba(30,20,10,0.25)',
          filter: `url(#${i.filterId})`,
          ...(inline ? { display: 'inline-block' } : {}),
        },
        defs: (
          <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: 'absolute' }}>
            <defs>
              <filter id={i.filterId} x="-2%" y="-5%" width="104%" height="110%">
                {/* Bleed tinta: perpindahan kecil dari noise ber-seed tetap (bukan acak per frame). */}
                <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed={(i.seed % 997) + 1} result="noise" />
                <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
              </filter>
            </defs>
          </svg>
        ),
      };
    case 'chunky-sticker':
      return {
        css: {
          fontWeight: 800,
          WebkitTextStroke: '0.2em #FFFFFF',
          paintOrder: 'stroke fill',
          textShadow: '0.05em 0.09em 0 rgba(0,0,0,0.35)',
          ...(inline ? { display: 'inline-block' } : {}),
        },
      };
    case 'poster-shadow': {
      // Bayangan panjang 45°: di blok penuh 32 langkah (0,4em); pada kata inline dibatasi 8 langkah (0,12em) agar tidak menabrak kata sebelah.
      const steps = inline ? 8 : 32;
      const step = inline ? 0.015 : 0.0125;
      const shadow = Array.from({ length: steps }, (_, k) => `${r4((k + 1) * step)}em ${r4((k + 1) * step)}em 0 ${i.outline}`).join(', ');
      return { css: { textShadow: shadow, ...(inline ? { display: 'inline-block' } : {}) } };
    }
    case 'neon-tube': {
      const glow = i.color;
      const core = mixHex(i.color, '#FFFFFF', 0.75);
      const n = (noise1D(i.seed, (i.frame / 30) * NEON_FLICKER_HZ) + 1) / 2;
      return {
        css: {
          color: core,
          textShadow: `0 0 0.04em #FFFFFF, 0 0 0.12em ${glow}, 0 0 0.3em ${glow}, 0 0 0.65em ${glow}`,
          ...(inline ? { display: 'inline-block' } : {}),
        },
        // Kedip halus ±6% (hanya blok): kelap-kelip penuh tidak dipakai (WCAG 2.3.1).
        ...(inline ? {} : { opacity: r4(1 - 0.06 * n) }),
      };
    }
    case 'clean-bold':
      return { css: { fontWeight: 700, ...(inline ? { display: 'inline-block' } : {}) } };
    case 'handwritten': {
      if (inline) return { css: { display: 'inline-block' } };
      const p = writeOnProgress(i.frame, i.from, i.enterDuration);
      return { css: p < 1 ? { clipPath: `inset(-12% ${r4((1 - p) * 100)}% -12% 0)` } : {} };
    }
    case 'label-tag':
      return {
        css: {
          display: 'inline-block',
          // Padding pita berada DI DALAM lebar yang ditentukan (tidak melebar keluar kanvas).
          boxSizing: 'border-box',
          backgroundColor: LABEL_TAG_PAPER,
          color: LABEL_TAG_INK,
          padding: '0.22em 0.65em',
          borderRadius: '0.18em',
          boxShadow: '0 0.07em 0 rgba(0,0,0,0.22)',
          // Miring ≤ ±4° (docs/07 §2.5).
          rotate: '-2deg',
        },
      };
  }
}
