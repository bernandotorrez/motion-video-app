import type { Tokens } from './model.ts';

const HEADER =
  '/* GENERATED — jangan diedit. Sumber: design/tokens.json. Jalankan `pnpm tokens:build`. */\n';

/** Nama alias Tailwind (`bg-ui-canvas`, `text-ui-ink`, …) untuk token warna yang namanya panjang. */
const ALIAS: Record<string, string> = {
  'bg-canvas': 'canvas',
  'bg-surface': 'surface',
  'bg-raised': 'raised',
  'bg-overlay': 'overlay',
  'bg-cream': 'cream',
  'border-subtle': 'line',
  'border-strong': 'line-strong',
  'text-primary': 'ink',
  'text-secondary': 'ink-2',
  'text-muted': 'ink-muted',
  'text-on-cream': 'ink-on-cream',
  'text-muted-on-cream': 'ink-muted-on-cream',
};
export const tailwindColorName = (key: string): string => ALIAS[key] ?? key;

const fontStack = (stack: string[]): string =>
  stack.map((f) => (/[\s]/.test(f) ? `"${f}"` : f)).join(', ');

function themeBlock(tokens: Tokens, theme: 'dark' | 'light' | 'hc', indent: string): string {
  const entries = Object.entries(tokens.themes[theme]);
  const lines = entries.map(([k, t]) => `${indent}--color-${k}: ${t.value};`);
  const canvas = tokens.themes[theme]['bg-canvas'];
  lines.push(`${indent}--gradient-canvas: ${canvas?.gradient ?? 'var(--color-bg-canvas)'};`);
  return lines.join('\n');
}

export function generateTokensCss(tokens: Tokens): string {
  const shared: string[] = [];
  for (const [k, v] of Object.entries(tokens.fonts)) shared.push(`  --font-${k}: ${fontStack(v)};`);
  for (const [k, t] of Object.entries(tokens.text)) {
    shared.push(`  --text-${k}: ${t.size};`);
    shared.push(`  --text-${k}--line-height: ${t.lineHeight};`);
    shared.push(`  --text-${k}--font-weight: ${t.weight};`);
  }
  for (const [k, v] of Object.entries(tokens.space)) shared.push(`  --space-${k}: ${v};`);
  for (const [k, v] of Object.entries(tokens.radius)) shared.push(`  --radius-${k}: ${v};`);
  for (const [k, v] of Object.entries(tokens.shadow)) shared.push(`  --shadow-${k}: ${v};`);
  for (const [k, v] of Object.entries(tokens.motion)) {
    shared.push(k.startsWith('ease-') ? `  --${k}: ${v};` : `  --motion-${k}: ${v};`);
  }
  for (const [k, v] of Object.entries(tokens.size)) shared.push(`  --size-${k}: ${v};`);
  for (const [k, v] of Object.entries(tokens.z)) shared.push(`  --z-${k}: ${v};`);

  return `${HEADER}
/* Tema gelap "Laut Malam" = default. Tema lain dipilih lewat atribut data-theme pada <html>. */
:root,
:root[data-theme='dark'] {
${themeBlock(tokens, 'dark', '  ')}
  color-scheme: dark;
}

/* "Ikuti sistem": tanpa atribut data-theme, mengikuti preferensi terang OS. */
@media (prefers-color-scheme: light) {
  :root:not([data-theme]) {
${themeBlock(tokens, 'light', '    ')}
    color-scheme: light;
  }
}

:root[data-theme='light'] {
${themeBlock(tokens, 'light', '  ')}
  color-scheme: light;
}

:root[data-theme='hc'] {
${themeBlock(tokens, 'hc', '  ')}
  color-scheme: dark;
}

:root {
${shared.join('\n')}
}
`;
}

/** Preset Tailwind v4: hanya token desain yang tersedia sebagai utility (palet bawaan dimatikan). */
export function generateThemeCss(tokens: Tokens): string {
  const colorAliases = Object.keys(tokens.themes.dark).map(
    (k) => `  --color-ui-${tailwindColorName(k)}: var(--color-${k});`,
  );
  const fonts = Object.entries(tokens.fonts).map(([k, v]) => `  --font-${k}: ${fontStack(v)};`);
  const texts = Object.entries(tokens.text).flatMap(([k, t]) => [
    `  --text-${k}: ${t.size};`,
    `  --text-${k}--line-height: ${t.lineHeight};`,
    `  --text-${k}--font-weight: ${t.weight};`,
  ]);
  const radii = Object.entries(tokens.radius).map(([k, v]) => `  --radius-${k}: ${v};`);
  const shadows = Object.entries(tokens.shadow).map(([k, v]) => `  --shadow-${k}: ${v};`);
  const eases = Object.entries(tokens.motion)
    .filter(([k]) => k.startsWith('ease-'))
    .map(([k, v]) => `  --${k}: ${v};`);

  return `${HEADER}
/* Matikan palet, font, ukuran teks, radius, dan bayangan bawaan Tailwind: hanya token kita yang valid. */
@theme {
  --color-*: initial;
  --font-*: initial;
  --text-*: initial;
  --radius-*: initial;
  --shadow-*: initial;
  --ease-*: initial;
}

/* Warna dirujuk lewat variabel runtime agar ikut berganti saat tema berubah. */
@theme inline {
${colorAliases.join('\n')}
}

@theme {
${[...fonts, ...texts, ...radii, ...shadows, ...eases].join('\n')}
}
`;
}
