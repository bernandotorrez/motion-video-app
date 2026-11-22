import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { generateThemeCss, generateTokensCss, tailwindColorName } from './generate.ts';
import { loadTokens } from './model.ts';

const tokens = loadTokens(fileURLToPath(new URL('../../', import.meta.url)));

describe('generateTokensCss', () => {
  const css = generateTokensCss(tokens);

  it('memuat tiga tema dan fallback ikuti-sistem', () => {
    expect(css).toContain(":root[data-theme='light']");
    expect(css).toContain(":root[data-theme='hc']");
    expect(css).toContain('@media (prefers-color-scheme: light)');
    expect(css).toContain(':root:not([data-theme])');
  });

  it('nilai warna sama persis dengan design/tokens.json', () => {
    expect(css).toContain('--color-accent: #FF9A52;');
    expect(css).toContain('--color-bg-canvas: #0C2A33;');
    expect(css).toContain('--color-focus: #0B6E99;');
  });

  it('semua tema punya set token yang sama (tidak ada yang hilang)', () => {
    const dark = Object.keys(tokens.themes.dark).sort();
    expect(Object.keys(tokens.themes.light).sort()).toEqual(dark);
    expect(Object.keys(tokens.themes.hc).sort()).toEqual(dark);
  });

  it('font dengan spasi diberi tanda kutip dan skala teks mengikuti konvensi Tailwind v4', () => {
    expect(css).toContain('--font-display: "Baloo 2", system-ui, sans-serif;');
    expect(css).toContain('--text-body--line-height: 1.375rem;');
  });

  it('deterministik: dua kali generate menghasilkan teks identik', () => {
    expect(generateTokensCss(tokens)).toBe(css);
  });
});

describe('generateThemeCss', () => {
  const css = generateThemeCss(tokens);
  it('mematikan palet bawaan dan memetakan alias warna ke variabel runtime', () => {
    expect(css).toContain('--color-*: initial;');
    expect(css).toContain('--color-ui-canvas: var(--color-bg-canvas);');
    expect(css).toContain('--color-ui-ink: var(--color-text-primary);');
    expect(css).toContain('--color-ui-accent: var(--color-accent);');
  });
  it('nama alias unik', () => {
    const names = Object.keys(tokens.themes.dark).map(tailwindColorName);
    expect(new Set(names).size).toBe(names.length);
  });
});
