import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { checkContrast } from './check.ts';
import { loadTokens, type Tokens } from './model.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));

describe('checkContrast', () => {
  it('token desain saat ini lolos semua pasangan', () => {
    const { failures, checked } = checkContrast(loadTokens(root));
    expect(failures).toEqual([]);
    expect(checked).toBeGreaterThan(100);
  });

  it('gagal bila satu pasangan diturunkan di bawah ambang', () => {
    const tokens: Tokens = structuredClone(loadTokens(root));
    // text-muted dark dibuat terlalu mirip dengan permukaan
    tokens.themes.dark['text-muted'] = { value: '#3A6470' };
    const { failures } = checkContrast(tokens);
    expect(failures.length).toBeGreaterThan(0);
    expect(failures.every((f) => f.theme === 'dark' && f.fg === 'text-muted')).toBe(true);
  });

  it('gagal bila token yang dibutuhkan hilang', () => {
    const tokens: Tokens = structuredClone(loadTokens(root));
    delete tokens.themes.light['focus'];
    const { failures } = checkContrast(tokens);
    expect(failures.some((f) => f.fg === 'focus' && f.why.includes('tidak ditemukan'))).toBe(true);
  });
});
