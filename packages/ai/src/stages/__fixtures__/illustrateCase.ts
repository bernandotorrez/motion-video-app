import { kidsCartoon } from '../../prompts/__fixtures__/kidsCartoon';
import type { IllustrateInput, IllustrationOutputData } from '../illustrate';

/** Kasus uji Stage ILLUSTRATE. Fixture sintetis di tests/fixtures/ai/anthropic/illustrate (varian default, redraw, hopeless). */
export const ILLUSTRATE_INPUT: IllustrateInput = {
  description: 'Kapal jong Nusantara dengan dua layar anyaman dan bendera di puncak tiang',
  parts: ['part-sail-front', 'part-flag', 'part-hull'],
  aspect: 1.4,
  theme: kidsCartoon,
  styleGuide: 'Thick dark outlines (var(--p-ink)), flat colors with one shadow tone and one highlight, round friendly shapes.',
  examples: [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g id="part-body" data-pivot="0.5,1"><circle cx="50" cy="55" r="30" fill="var(--p-primary)" stroke="var(--p-ink)" stroke-width="4"/></g></svg>',
  ],
};

const SHIP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 400">
<defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--p-accent2)"/><stop offset="1" stop-color="var(--p-primary)"/></linearGradient></defs>
<g id="part-hull" data-pivot="0.5,0.2"><path d="M70 270 L490 270 Q470 350 400 360 L160 360 Q90 350 70 270 Z" fill="var(--p-primary)" stroke="var(--p-ink)" stroke-width="8" stroke-linejoin="round"/><path d="M95 300 L465 300" stroke="var(--p-surface)" stroke-width="6" stroke-linecap="round" fill="none"/></g>
<rect x="272" y="60" width="16" height="215" rx="6" fill="var(--p-ink)"/>
<g id="part-sail-front" data-pivot="0.1,0"><path d="M292 70 Q430 120 440 250 L292 250 Z" fill="var(--p-surface)" stroke="var(--p-ink)" stroke-width="8" stroke-linejoin="round"/><path d="M292 130 Q380 150 392 250" fill="none" stroke="var(--p-accent)" stroke-width="6" stroke-linecap="round"/></g>
<g id="part-sail-back" data-pivot="0.9,0"><path d="M268 90 Q150 130 140 250 L268 250 Z" fill="var(--p-accent)" stroke="var(--p-ink)" stroke-width="8" stroke-linejoin="round"/></g>
<g id="part-flag" data-pivot="0,0.5"><path d="M280 62 L350 38 L338 62 L350 86 Z" fill="var(--p-primary)" stroke="var(--p-ink)" stroke-width="6" stroke-linejoin="round"/></g>
<circle cx="280" cy="58" r="10" fill="var(--p-accent)" stroke="var(--p-ink)" stroke-width="5"/>
</svg>`;

export const ILLUSTRATE_GOOD: IllustrationOutputData = {
  viewBox: '0 0 560 400',
  svg: SHIP_SVG,
  parts: [
    { id: 'part-hull', pivot: [0.5, 0.2], description: 'wooden hull that bobs' },
    { id: 'part-sail-front', pivot: [0.1, 0], description: 'front woven sail that sways' },
    { id: 'part-sail-back', pivot: [0.9, 0], description: 'back woven sail that sways' },
    { id: 'part-flag', pivot: [0, 0.5], description: 'flag that waves' },
  ],
};

/** Berisi <script> dan warna literal: ditolak validasi. */
export const ILLUSTRATE_UNSAFE: IllustrationOutputData = {
  viewBox: '0 0 560 400',
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 400"><script>alert(1)</script><g id="part-hull"><rect width="500" height="100" fill="#ff0000"/></g></svg>',
  parts: [{ id: 'part-hull', pivot: [0.5, 0.5], description: 'hull' }],
};

/** Valid secara struktur tetapi tidak punya `part-flag` dan `part-sail-front` yang diminta. */
export const ILLUSTRATE_MISSING_PARTS: IllustrationOutputData = {
  viewBox: '0 0 560 400',
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 400"><g id="part-hull"><rect x="70" y="270" width="420" height="90" rx="20" fill="var(--p-primary)"/></g></svg>',
  parts: [{ id: 'part-hull', pivot: [0.5, 0.2], description: 'hull' }],
};
