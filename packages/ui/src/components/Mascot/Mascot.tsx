import type { ReactNode } from 'react';

export const MASCOT_EXPRESSIONS = ['hello', 'thinking', 'wow', 'oops', 'sleepy', 'point'] as const;
export type MascotExpression = (typeof MASCOT_EXPRESSIONS)[number];

export interface MascotProps {
  expression: MascotExpression;
  /** Animasi hanya saat event (sapaan, sukses, loading) dan otomatis mati di reduced-motion. */
  animate?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASS: Record<NonNullable<MascotProps['size']>, string> = {
  sm: 'h-[54px] w-16',
  md: 'h-[100px] w-[120px]',
  lg: 'h-[120px] w-36',
};

const FACES: Record<MascotExpression, ReactNode> = {
  hello: (
    <>
      <g fill="#0C2A33">
        <ellipse cx="57" cy="50" rx="4.2" ry="5.6" />
        <ellipse cx="71" cy="50" rx="4.2" ry="5.6" />
      </g>
      <g fill="#FFF">
        <circle cx="58.4" cy="48" r="1.6" />
        <circle cx="72.4" cy="48" r="1.6" />
      </g>
      <path d="M59 59 Q64 64 69 59" fill="none" stroke="#0C2A33" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  thinking: (
    <>
      <g id="part-eyes" fill="#0C2A33">
        <ellipse cx="59" cy="49" rx="4.2" ry="5.6" />
        <ellipse cx="73" cy="49" rx="4.2" ry="5.6" />
      </g>
      <g fill="#FFF">
        <circle cx="61.2" cy="46.6" r="1.7" />
        <circle cx="75.2" cy="46.6" r="1.7" />
      </g>
      <path id="part-mouth" d="M60 61 H68" fill="none" stroke="#0C2A33" strokeWidth="2.6" strokeLinecap="round" />
      <g fill="#6EE7C8" stroke="#0C2A33" strokeWidth="1.2">
        <circle cx="96" cy="28" r="2.4" />
        <circle cx="103" cy="20" r="3.4" />
        <circle cx="111" cy="9" r="5" />
      </g>
    </>
  ),
  wow: (
    <>
      <g fill="none" stroke="#0C2A33" strokeWidth="2.8" strokeLinecap="round">
        <path d="M52 51 Q57 45 62 51" />
        <path d="M66 51 Q71 45 76 51" />
      </g>
      <ellipse cx="64" cy="61" rx="4.6" ry="5.4" fill="#6B2E3A" stroke="#0C2A33" strokeWidth="2.4" />
      <g fill="#FFD166" stroke="#0C2A33" strokeWidth="1.5">
        <path d="M104 22 l2.4 5 5 2.4 -5 2.4 -2.4 5 -2.4 -5 -5 -2.4 5 -2.4z" />
        <path d="M24 20 l1.6 3.4 3.4 1.6 -3.4 1.6 -1.6 3.4 -1.6 -3.4 -3.4 -1.6 3.4 -1.6z" />
      </g>
    </>
  ),
  oops: (
    <>
      <g id="part-eyes" fill="#0C2A33">
        <ellipse cx="57" cy="52" rx="4" ry="5" />
        <ellipse cx="71" cy="52" rx="4" ry="5" />
      </g>
      <g fill="#FFF">
        <circle cx="58.3" cy="50.2" r="1.5" />
        <circle cx="72.3" cy="50.2" r="1.5" />
      </g>
      <g fill="none" stroke="#0C2A33" strokeWidth="2.4" strokeLinecap="round">
        <path d="M51 46 L61 43" />
        <path d="M77 46 L67 43" />
        <path id="part-mouth" d="M58 63 Q61 59.5 64 63 Q67 66.5 70 63" />
      </g>
      <path d="M88 34 Q92 40 88 44 Q84 40 88 34Z" fill="#9BE7FF" stroke="#0C2A33" strokeWidth="1.4" strokeLinejoin="round" />
    </>
  ),
  sleepy: (
    <>
      <g fill="none" stroke="#0C2A33" strokeWidth="2.6" strokeLinecap="round">
        <path d="M52 51 Q57 55 62 51" />
        <path d="M66 51 Q71 55 76 51" />
        <path d="M60 61 Q64 63 68 61" />
      </g>
      <text x="96" y="30" fontFamily="Kalam, cursive" fontWeight="700" fontSize="16" fill="#6EE7C8">
        z
      </text>
      <text x="106" y="18" fontFamily="Kalam, cursive" fontWeight="700" fontSize="12" fill="#6EE7C8">
        z
      </text>
    </>
  ),
  point: (
    <>
      <g strokeLinecap="round" fill="none">
        <path d="M94 60 Q103 64 111 58" stroke="#FF9A52" strokeWidth="11" transform="translate(1 2)" />
        <path d="M94 60 Q103 64 111 58" stroke="#FFD9A8" strokeWidth="7" />
      </g>
      <circle cx="113" cy="57" r="5" fill="#FFD9A8" stroke="#FF9A52" strokeWidth="1.5" />
      <path d="M116 55 L119 52" stroke="#FFD9A8" strokeWidth="3.2" strokeLinecap="round" />
      <g id="part-eyes" fill="#0C2A33">
        <ellipse cx="57" cy="50" rx="4.2" ry="5.6" />
        <ellipse cx="71" cy="50" rx="4.2" ry="5.6" />
      </g>
      <g fill="#FFF">
        <circle cx="58.4" cy="48" r="1.6" />
        <circle cx="72.4" cy="48" r="1.6" />
      </g>
      <path id="part-mouth" d="M58 59 Q64 66 70 59" fill="none" stroke="#0C2A33" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
};

/**
 * Maskot "Geri" (docs/05 §4.1, aset final dari `design/assets/geri/`).
 * Bersifat dekoratif: selalu `aria-hidden="true"`, tidak dapat difokus, dan disembunyikan di tema kontras tinggi.
 */
export function Mascot({ expression, animate = false, size = 'md', className }: MascotProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 100"
      aria-hidden="true"
      focusable="false"
      data-gk-mascot=""
      data-expression={expression}
      data-animate={animate ? 'true' : undefined}
      className={`block shrink-0 select-none ${SIZE_CLASS[size]}${className ? ` ${className}` : ''}`}
    >
      <g id="part-tail" strokeLinecap="round" stroke="#FF9A52" strokeWidth="5">
        <path d="M30 60 8 70" />
        <path d="M35 72 14 86" opacity=".8" />
        <path d="M44 82 30 98" opacity=".6" />
      </g>
      <polygon
        id="part-body-shadow"
        points="64,18 74,40.25 98.24,42.88 80.17,59.25 85.16,83.12 64,71 42.84,83.12 47.83,59.25 29.76,42.88 54,40.25"
        fill="#FF9A52"
        stroke="#FF9A52"
        strokeWidth="12"
        strokeLinejoin="round"
        transform="translate(3 4)"
      />
      <polygon
        id="part-body"
        points="64,18 74,40.25 98.24,42.88 80.17,59.25 85.16,83.12 64,71 42.84,83.12 47.83,59.25 29.76,42.88 54,40.25"
        fill="#FFD9A8"
        stroke="#FFD9A8"
        strokeWidth="12"
        strokeLinejoin="round"
      />
      <g id="part-cheeks" fill="#FF8FB1" opacity=".85">
        <ellipse cx="50" cy="60" rx="5.5" ry="3.4" />
        <ellipse cx="78" cy="60" rx="5.5" ry="3.4" />
      </g>
      {FACES[expression]}
    </svg>
  );
}
