import type { TEXT_TREATMENTS } from './elements';

type Treatment = (typeof TEXT_TREATMENTS)[number];

/** Empat titik gradien emas `gold-metal` (atas → bawah). Dipakai engine untuk menggambar dan linter untuk memperkirakan warna. */
export const GOLD_METAL_STOPS = ['#FFF1B5', '#F2C14E', '#B9791F', '#F7D67A'] as const;
/** Warna efektif perkiraan `gold-metal` (gradien menggantikan `style.color`) untuk pemeriksaan kontras. */
export const GOLD_METAL_EFFECTIVE = '#E0A93B';
/** Tinta teks di atas pita kertas `label-tag` (latarnya kertas, bukan latar adegan). */
export const LABEL_TAG_PAPER = '#FFF6E0';
export const LABEL_TAG_INK = '#2B2350';

/**
 * Warna teks yang BENAR-BENAR tampak untuk pemeriksaan kontras terhadap latar adegan:
 * - `gold-metal`: gradien emas → perkiraan warna rata-rata;
 * - `label-tag`: teks berada di atas pita kertas sendiri → kontras terhadap latar adegan tidak relevan (`skip`);
 * - `chunky-sticker`: outline putih tebal membuat teks terbaca di atas latar apa pun (`skip`);
 * - lainnya: `style.color`.
 */
export function treatmentForeground(treatment: Treatment | undefined, styleColor: string): { skip: true } | { skip: false; color: string; replaced: boolean } {
  switch (treatment) {
    case 'label-tag':
    case 'chunky-sticker':
      return { skip: true };
    case 'gold-metal':
      return { skip: false, color: GOLD_METAL_EFFECTIVE, replaced: true };
    default:
      return { skip: false, color: styleColor, replaced: false };
  }
}
