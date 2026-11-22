/**
 * Pasangan warna yang WAJIB lolos kontras (docs/05 §2). `min` = ambang WCAG:
 * 4.5 untuk teks normal, 3 untuk komponen/indikator non-teks (WCAG 1.4.11).
 */
export type Theme = 'dark' | 'light' | 'hc';

export interface Pair {
  fg: string;
  bg: string;
  min: number;
  why: string;
}

const SURFACES = ['bg-canvas', 'bg-surface', 'bg-raised', 'bg-overlay'] as const;

const each = (fgs: string[], bgs: readonly string[], min: number, why: string): Pair[] =>
  fgs.flatMap((fg) => bgs.map((bg) => ({ fg, bg, min, why })));

export function pairsFor(theme: Theme): Pair[] {
  const pairs: Pair[] = [
    ...each(['text-primary', 'text-secondary', 'text-muted'], SURFACES, 4.5, 'teks di semua permukaan'),
    ...each(['accent-text', 'annotation'], SURFACES, 4.5, 'teks beraksen'),
    ...each(['success', 'warning', 'danger'], SURFACES, 4.5, 'status (selalu dengan ikon + teks)'),
    ...each(['focus', 'border-strong'], SURFACES, 3, 'non-teks: fokus dan batas kontrol'),
    ...each(['track-vo', 'track-music', 'track-sfx', 'track-caption'], ['bg-surface'], 3, 'non-teks: track timeline'),
    { fg: 'on-accent', bg: 'accent', min: 4.5, why: 'teks di tombol primer' },
    { fg: 'on-danger', bg: 'danger', min: 4.5, why: 'teks di tombol bahaya' },
    { fg: 'on-highlight', bg: 'highlight', min: 4.5, why: 'teks di marker kata kunci' },
    { fg: 'text-on-cream', bg: 'bg-cream', min: 4.5, why: 'teks di kartu krem' },
    { fg: 'text-muted-on-cream', bg: 'bg-cream', min: 4.5, why: 'metadata di kartu krem' },
  ];
  // Warna stiker dipakai sebagai teks hanya di tema gelap/HC; di tema terang dipakai sebagai teks juga.
  pairs.push(...each(['sticker'], theme === 'hc' ? ['bg-surface'] : SURFACES, 4.5, 'badge stiker'));
  // Aksen sebagai indikator (playhead, seleksi): di tema terang tombol selalu berborder, jadi hanya dicek di gelap/HC.
  if (theme !== 'light') pairs.push(...each(['accent'], SURFACES, 3, 'non-teks: playhead dan seleksi'));
  return pairs;
}
