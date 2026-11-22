import type { SettingsData } from './document';

/** Ukuran kanvas dalam unit 0–1000 (sisi pendek = 1000), titik (0,0) di tengah, y positif ke bawah. */
export function canvasUnits(settings: Pick<SettingsData, 'width' | 'height'>): { w: number; h: number } {
  const { width, height } = settings;
  return width >= height ? { w: (1000 * width) / height, h: 1000 } : { w: 1000, h: (1000 * height) / width };
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Area aman teks: margin 5% sisi pendek di semua sisi; untuk potret (mis. 9:16) 15% tinggi bagian
 * bawah dicadangkan untuk UI platform & subtitle (docs/03 §4 aturan 4).
 */
export function safeRect(settings: Pick<SettingsData, 'width' | 'height'>): Rect {
  const { w, h } = canvasUnits(settings);
  const margin = 50;
  const bottomReserve = settings.height > settings.width ? 0.15 * h : margin;
  return { left: -w / 2 + margin, right: w / 2 - margin, top: -h / 2 + margin, bottom: h / 2 - bottomReserve };
}

export interface TextBoxInput {
  text: string;
  size: number;
  lineHeight?: number | undefined;
  width?: number | undefined;
  maxWidth?: number | undefined;
  scale?: number | undefined;
  anchor?: [number, number] | undefined;
  x: number;
  y: number;
}

/** Hapus markup mini `**tebal**` dan `==sorot==` sebelum mengukur. */
export const stripMarkup = (text: string): string => text.replace(/\*\*|==/g, '');

/**
 * Perkiraan kotak teks (tanpa mengukur font nyata): lebar rata-rata karakter 0,55×ukuran, tinggi baris
 * = ukuran × lineHeight (default 1,2), pembungkusan berdasarkan lebar yang tersedia.
 */
export function estimateTextBox(input: TextBoxInput): Rect {
  const scale = input.scale ?? 1;
  const size = input.size * scale;
  const avgChar = size * 0.55;
  const limit = input.width ?? input.maxWidth;
  const lines = stripMarkup(input.text).split('\n');
  const longest = Math.max(...lines.map((l) => l.length)) * avgChar;
  const width = limit !== undefined ? Math.min(limit * scale, Math.max(longest, 0)) : longest;
  const wrapCapacity = limit !== undefined ? Math.max(1, Math.floor((limit * scale) / avgChar)) : Infinity;
  const lineCount = lines.reduce((n, l) => n + Math.max(1, Math.ceil(l.length / wrapCapacity)), 0);
  const height = lineCount * size * (input.lineHeight ?? 1.2);
  const [ax, ay] = input.anchor ?? [0.5, 0.5];
  const left = input.x - width * ax;
  const top = input.y - height * ay;
  return { left, top, right: left + width, bottom: top + height };
}

export const exceeds = (box: Rect, area: Rect): boolean =>
  box.left < area.left || box.right > area.right || box.top < area.top || box.bottom > area.bottom;
