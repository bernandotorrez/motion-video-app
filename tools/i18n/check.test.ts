import { describe, expect, it } from 'vitest';
import { compareLocales, flattenKeys } from './check.ts';

describe('compareLocales', () => {
  it('lolos bila kunci sama', () => {
    expect(compareLocales({ a: { b: 'x' } }, { a: { b: 'y' } })).toEqual([]);
  });
  it('mendeteksi kunci hilang dan teks kosong', () => {
    const problems = compareLocales({ a: 'x', b: 'y', c: '' }, { a: 'x', d: 'z', c: 'w' });
    expect(problems).toEqual(
      expect.arrayContaining([
        { key: 'b', problem: 'hilang di en.json' },
        { key: 'd', problem: 'hilang di id.json' },
        { key: 'c', problem: 'teks kosong' },
      ]),
    );
  });
  it('flattenKeys meratakan objek bersarang', () => {
    expect(flattenKeys({ a: { b: 'x' }, c: 'y' })).toEqual({ 'a.b': 'x', c: 'y' });
  });
});
