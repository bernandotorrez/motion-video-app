import type { ReactNode } from 'react';

export const TILE_NAMES = ['key', 'ticket', 'rocket', 'palette', 'book'] as const;
export type TileName = (typeof TILE_NAMES)[number];

export interface IllustratedTileProps {
  name: TileName;
  size?: 'sm' | 'md';
  className?: string;
}

const BOX_SIZE: Record<NonNullable<IllustratedTileProps['size']>, string> = {
  sm: 'size-11 rounded-xl',
  md: 'size-14 rounded-2xl',
};

const SVG_SIZE: Record<NonNullable<IllustratedTileProps['size']>, string> = {
  sm: 'size-8',
  md: 'size-11',
};

const TILES: Record<TileName, ReactNode> = {
  key: (
    <>
      <g stroke="#0C2A33" strokeWidth="2" strokeLinejoin="round">
        <rect x="25" y="17" width="19" height="7" rx="3.5" fill="#FF9A52" />
        <rect x="36" y="22" width="5" height="8" rx="1.5" fill="#FF9A52" />
        <circle cx="17" cy="21" r="12" fill="#FFD9A8" />
      </g>
      <g fill="#0C2A33">
        <circle cx="13.5" cy="19.5" r="1.8" />
        <circle cx="20.5" cy="19.5" r="1.8" />
      </g>
      <path d="M14 24.5 Q17 27.5 20 24.5" fill="none" stroke="#0C2A33" strokeWidth="1.8" strokeLinecap="round" />
      <g fill="#FF8FB1">
        <ellipse cx="10.5" cy="24" rx="2" ry="1.3" />
        <ellipse cx="23.5" cy="24" rx="2" ry="1.3" />
      </g>
    </>
  ),
  ticket: (
    <>
      <path d="M5 14h38v7a3 3 0 0 0 0 6v7H5v-7a3 3 0 0 0 0-6z" fill="#FF8FB1" stroke="#0C2A33" strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 16v16" stroke="#0C2A33" strokeWidth="2" strokeDasharray="2.5 2.5" />
      <g fill="#0C2A33">
        <circle cx="15" cy="22" r="1.8" />
        <circle cx="22" cy="22" r="1.8" />
      </g>
      <path d="M15 27 Q18.5 30 22 27" fill="none" stroke="#0C2A33" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M38 20 l1.5 3 3 1.5 -3 1.5 -1.5 3 -1.5 -3 -3 -1.5 3 -1.5z" fill="#FFF1DE" stroke="#0C2A33" strokeWidth="1.2" />
    </>
  ),
  rocket: (
    <>
      <g stroke="#0C2A33" strokeWidth="2" strokeLinejoin="round">
        <path d="M20 35 Q24 45 28 35Z" fill="#FFD166" />
        <path d="M17 27 10 36h8zM31 27l7 9h-8z" fill="#FF9A52" />
        <path d="M24 4C32 10 34 22 30 35H18C14 22 16 10 24 4Z" fill="#FFF1DE" />
        <circle cx="24" cy="16" r="4.5" fill="#9BE7FF" />
      </g>
      <g fill="#0C2A33">
        <circle cx="21" cy="25" r="1.6" />
        <circle cx="27" cy="25" r="1.6" />
      </g>
      <path d="M21.5 29 Q24 31.5 26.5 29" fill="none" stroke="#0C2A33" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  palette: (
    <>
      <path d="M24 6C36 6 44 14 43 24c-1 7-7 6-10 9s1 9-7 9C14 42 5 34 5 23 5 13 13 6 24 6Z" fill="#6EE7C8" stroke="#0C2A33" strokeWidth="2" strokeLinejoin="round" />
      <g stroke="#0C2A33" strokeWidth="1.5">
        <circle cx="14" cy="17" r="3.2" fill="#FF9A52" />
        <circle cx="24" cy="12.5" r="3.2" fill="#FFD166" />
        <circle cx="34" cy="17" r="3.2" fill="#FF8FB1" />
      </g>
      <g fill="#0C2A33">
        <circle cx="19" cy="26" r="1.7" />
        <circle cx="27" cy="26" r="1.7" />
      </g>
      <path d="M19.5 30.5 Q23 33.5 26.5 30.5" fill="none" stroke="#0C2A33" strokeWidth="1.7" strokeLinecap="round" />
    </>
  ),
  book: (
    <>
      <path d="M5 12q9.5-4 19 1 9.5-5 19-1v26q-9.5-4-19 1-9.5-5-19-1z" fill="#FFD166" stroke="#0C2A33" strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 13v26" stroke="#0C2A33" strokeWidth="2" />
      <g fill="#0C2A33">
        <circle cx="11.5" cy="22" r="1.6" />
        <circle cx="17.5" cy="22" r="1.6" />
      </g>
      <path d="M11.5 26.5 Q14.5 29 17.5 26.5" fill="none" stroke="#0C2A33" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M29 20h9M29 25h9M29 30h6" stroke="#0C2A33" strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
};

/**
 * Ilustrasi tile lobi (docs/05 §4.2, aset final dari `design/assets/tiles/`).
 * Dekoratif murni (`aria-hidden="true"`), disembunyikan di mode kontras tinggi.
 */
export function IllustratedTile({ name, size = 'md', className }: IllustratedTileProps) {
  return (
    <span
      aria-hidden="true"
      data-gk-tile={name}
      className={`inline-grid shrink-0 place-items-center border-2 border-ui-line bg-ui-overlay ${BOX_SIZE[size]}${className ? ` ${className}` : ''}`}
    >
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={SVG_SIZE[size]}>
        {TILES[name]}
      </svg>
    </span>
  );
}
