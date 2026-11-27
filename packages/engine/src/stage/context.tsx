import type { CodeRunner } from '../code/types';
import { createContext, useContext, type ReactNode } from 'react';

import type { CaptionCue, LookOverrideData } from '@gerak/scene-spec';

/** Token warna & font hasil resolusi tema (diisi paket themes; di sini hanya bentuknya). */
export interface RenderTheme {
  /** `{ accent: '#FF9A52', ink: '#0C2A33' }` → dipakai untuk `$accent`, `$ink`. */
  colors: Readonly<Record<string, string>>;
  /** `{ display: '"Baloo 2", sans-serif', body: '"Plus Jakarta Sans", sans-serif' }`. */
  fonts: Readonly<Record<string, string>>;
  /** Look bawaan tema (docs/03 §3.6); adegan menimpanya efek per efek. */
  look?: LookOverrideData;
}

export interface StageContext {
  /** Ukuran keluaran dalam piksel. */
  width: number;
  height: number;
  /** Piksel per unit kanvas (sisi pendek = 1000 unit). */
  unit: number;
  fps: number;
  /** `settings.seed` proyek. */
  seed: number;
  mode: 'preview' | 'render';
  resolveColor(color: string): string;
  resolveFont(font: string): string;
  /** URL aset proyek (`gerak-asset://…`); undefined bila tidak ada. */
  assetUrl(assetId: string): string | undefined;
  /** Isi SVG ikon (`viewBox` + isi tanpa tag <svg>) dari set, nama, dan ketebalan; undefined bila tidak ada. */
  resolveIcon?(set: string, name: string, weight: string): { viewBox: string; body: string } | undefined;
  /**
   * Amplitudo voiceover (0..1) pada frame lokal adegan; undefined = tidak ada audio. Wajah `talking` menggerakkan mulut
   * mengikutinya; tanpa ini dipakai pola suku kata semu ber-seed. Diisi analisis audio di render runtime (T-1xx).
   */
  voiceLevel?(frame: number): number | undefined;
  /** Token warna tema (`bg`, `ink`, …) sudah dalam bentuk hex; dipakai untuk variabel palet SVG prop (`--p-<token>`). */
  themeColors: Readonly<Record<string, string>>;
  /**
   * Isi SVG prop yang sudah dimuat sebelumnya (pustaka/aset), sinkron. Bila tidak disediakan, engine memuatnya lewat
   * `assetUrl` dan mendaftarkannya di registry kesiapan.
   */
  svgSource?(id: string): string | undefined;
  /** Isi berkas LUT `.cube` menurut nama (`colorGrade.lut`); undefined bila tidak ada. */
  lutSource?(name: string): string | undefined;
  /** Kualitas look preview: `light` mematikan bloom/chromatic/blur DoF, `off` mematikan look. Render ekspor selalu `full`. */
  lookQuality: 'full' | 'light' | 'off';
  /** Look bawaan tema (dari `RenderTheme.look`). */
  themeLook?: LookOverrideData;
  /** Pembersih SVG (mis. DOMPurify di renderer). Default: tolak markup yang tidak aman. */
  sanitizeSvg?(markup: string): string;
  /** Cue takarir global (untuk `<CaptionElement>` atau overlay takarir komposisi). */
  captionCues?: readonly CaptionCue[];
  /** Frame komposisi global untuk sinkronisasi takarir. */
  globalFrame?: number;
  /** Runtime elemen `code` (sandbox di aplikasi); tanpa ini elemen code tidak dijalankan. */
  codeRunner?: CodeRunner;
  /** Peringatan render (token tak dikenal, elemen belum didukung, dll.). */
  reportWarning?(message: string): void;
}

const MISSING_COLOR = '#FF00FF'; // magenta: sengaja mencolok agar token yang tak terselesaikan segera terlihat

export interface StageOptions {
  width: number;
  height: number;
  fps: number;
  seed: number;
  mode?: 'preview' | 'render';
  theme?: RenderTheme;
  assetUrl?: StageContext['assetUrl'];
  resolveIcon?: StageContext['resolveIcon'];
  sanitizeSvg?: StageContext['sanitizeSvg'];
  svgSource?: StageContext['svgSource'];
  lutSource?: StageContext['lutSource'];
  lookQuality?: StageContext['lookQuality'];
  voiceLevel?: StageContext['voiceLevel'];
  captionCues?: readonly CaptionCue[];
  globalFrame?: number;
  reportWarning?: StageContext['reportWarning'];
  codeRunner?: CodeRunner;
}

export function createStageContext(options: StageOptions): StageContext {
  const { width, height, theme, reportWarning } = options;
  const warn = (m: string) => reportWarning?.(m);
  return {
    width,
    height,
    unit: Math.min(width, height) / 1000,
    fps: options.fps,
    seed: options.seed,
    mode: options.mode ?? 'preview',
    themeColors: theme?.colors ?? {},
    lookQuality: options.lookQuality ?? 'full',
    ...(theme?.look ? { themeLook: theme.look } : {}),
    resolveColor(color) {
      if (!color.startsWith('$')) return color;
      const hit = theme?.colors[color.slice(1)];
      if (hit === undefined) {
        warn(`Token warna tidak dikenal: ${color}`);
        return MISSING_COLOR;
      }
      return hit;
    },
    resolveFont(font) {
      if (!font.startsWith('$')) return cssFontFamily(font);
      const hit = theme?.fonts[font.slice(1)];
      if (hit === undefined) {
        warn(`Token font tidak dikenal: ${font}`);
        return 'sans-serif';
      }
      return cssFontFamily(hit);
    },
    assetUrl: options.assetUrl ?? (() => undefined),
    ...(options.resolveIcon ? { resolveIcon: options.resolveIcon } : {}),
    ...(options.sanitizeSvg ? { sanitizeSvg: options.sanitizeSvg } : {}),
    ...(options.svgSource ? { svgSource: options.svgSource } : {}),
    ...(options.lutSource ? { lutSource: options.lutSource } : {}),
    ...(options.voiceLevel ? { voiceLevel: options.voiceLevel } : {}),
    ...(options.captionCues ? { captionCues: options.captionCues } : {}),
    ...(options.globalFrame !== undefined ? { globalFrame: options.globalFrame } : {}),
    ...(reportWarning ? { reportWarning } : {}),
    ...(options.codeRunner ? { codeRunner: options.codeRunner } : {}),
  };
}

/**
 * Nama font bebas (Brand Kit) harus dikutip: `font-family: Baloo 2` tidak valid karena "2" bukan identifier,
 * sehingga seluruh deklarasi dibuang dan teks jatuh ke serif. Daftar yang sudah dikutip/berkoma dibiarkan.
 */
export function cssFontFamily(name: string): string {
  const n = name.trim();
  if (n.includes(',') || n.startsWith('"') || n.startsWith("'")) return n;
  return `"${n.replace(/["\\]/g, '')}", sans-serif`;
}

const Ctx = createContext<StageContext | undefined>(undefined);

export function StageProvider({ value, children }: { value: StageContext; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStage(): StageContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useStage dipakai di luar <StageProvider>');
  return ctx;
}
