import { describe, expect, it, vi } from 'vitest';
import { createHomeOptionsStore, DEFAULT_OPTIONS, sanitizeOptions } from './homeOptions';

const memory = () => {
  const m = new Map<string, string>();
  return { storage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }, m };
};

describe('sanitizeOptions', () => {
  it('nilai sah dipertahankan', () => {
    const o = { aspect: '16:9', durationSec: 60, themeId: 'kids-cartoon', audience: 'remaja', language: 'en', captions: false };
    expect(sanitizeOptions(o)).toEqual(o);
  });
  it('per kolom: yang rusak jatuh ke bawaan, yang sah tetap', () => {
    expect(sanitizeOptions({ aspect: 'aneh', durationSec: 'x', themeId: 'tidak-ada', audience: '  ', language: 'fr', captions: 'ya' })).toEqual(DEFAULT_OPTIONS);
    expect(sanitizeOptions({ aspect: '1:1', themeId: 'tidak-ada' })).toEqual({ ...DEFAULT_OPTIONS, aspect: '1:1' });
  });
  it('durasi dijepit 15–180 dan dibulatkan; audiens dipangkas', () => {
    expect(sanitizeOptions({ durationSec: 3 }).durationSec).toBe(15);
    expect(sanitizeOptions({ durationSec: 9999 }).durationSec).toBe(180);
    expect(sanitizeOptions({ durationSec: 44.6 }).durationSec).toBe(45);
    expect(sanitizeOptions({ audience: ` ${'a'.repeat(300)} ` }).audience).toHaveLength(200);
  });
  it('bukan objek → bawaan', () => {
    expect(sanitizeOptions(null)).toEqual(DEFAULT_OPTIONS);
    expect(sanitizeOptions('x')).toEqual(DEFAULT_OPTIONS);
  });
});

describe('createHomeOptionsStore', () => {
  it('opsi terakhir diingat antar instance (antar sesi)', () => {
    const { storage } = memory();
    const a = createHomeOptionsStore(storage);
    a.set({ aspect: '16:9', durationSec: 90, themeId: 'cinematic-story' });
    const b = createHomeOptionsStore(storage);
    expect(b.getSnapshot()).toMatchObject({ aspect: '16:9', durationSec: 90, themeId: 'cinematic-story' });
  });
  it('berlangganan; tidak memberi tahu bila tak ada perubahan; patch tak sah dijepit', () => {
    const { storage } = memory();
    const s = createHomeOptionsStore(storage);
    const seen = vi.fn();
    s.subscribe(seen);
    s.set({ durationSec: 60 });
    s.set({ durationSec: 60 });
    s.set({ durationSec: 1 });
    expect(seen).toHaveBeenCalledTimes(2);
    expect(s.getSnapshot().durationSec).toBe(15);
  });
  it('penyimpanan rusak/tak tersedia → bawaan tanpa melempar', () => {
    const broken = { getItem: () => '{rusak', setItem: () => { throw new Error('penuh'); } };
    const s = createHomeOptionsStore(broken);
    expect(s.getSnapshot()).toEqual(DEFAULT_OPTIONS);
    expect(() => s.set({ aspect: '1:1' })).not.toThrow();
    expect(s.getSnapshot().aspect).toBe('1:1');
    expect(createHomeOptionsStore(undefined).getSnapshot()).toEqual(DEFAULT_OPTIONS);
  });
});
