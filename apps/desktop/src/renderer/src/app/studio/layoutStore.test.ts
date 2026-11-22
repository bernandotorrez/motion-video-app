import { describe, expect, it } from 'vitest';
import { COMPACT_BELOW, DEFAULT_LAYOUT, LAYOUT_LIMITS, WIDE_FROM, createStudioLayoutStore, innerPreviewSize, inspectorFromInner, modeForWidth } from './layoutStore';

function memoryStorage(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [['gerak.studioLayout', initial]]);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('modeForWidth (docs/05 §5.1)', () => {
  it('compact < 1100 ≤ regular < 1600 ≤ wide', () => {
    expect(modeForWidth(960)).toBe('compact');
    expect(modeForWidth(COMPACT_BELOW - 1)).toBe('compact');
    expect(modeForWidth(COMPACT_BELOW)).toBe('regular');
    expect(modeForWidth(WIDE_FROM - 1)).toBe('regular');
    expect(modeForWidth(WIDE_FROM)).toBe('wide');
  });
});

describe('studioLayoutStore — ukuran panel diingat per pengguna', () => {
  it('bawaan bila belum ada data; perubahan tersimpan dan terbaca oleh store baru', () => {
    const storage = memoryStorage();
    const a = createStudioLayoutStore(storage);
    expect(a.getSnapshot()).toEqual(DEFAULT_LAYOUT);
    a.set({ chat: 30, top: 60, panelsHidden: true });
    const b = createStudioLayoutStore(storage);
    expect(b.getSnapshot()).toMatchObject({ chat: 30, top: 60, panelsHidden: true, inspector: DEFAULT_LAYOUT.inspector });
  });

  it('nilai dijepit ke batas, baik saat ditulis maupun dibaca', () => {
    const s = createStudioLayoutStore(memoryStorage());
    s.set({ chat: 5, inspector: 99 });
    expect(s.getSnapshot().chat).toBe(LAYOUT_LIMITS.chat.min);
    expect(s.getSnapshot().inspector).toBe(LAYOUT_LIMITS.inspector.max);
    const r = createStudioLayoutStore(memoryStorage(JSON.stringify({ chat: 1000, top: -4, inspector: 'x', compactRight: null })));
    expect(r.getSnapshot()).toMatchObject({ chat: LAYOUT_LIMITS.chat.max, top: LAYOUT_LIMITS.top.min, inspector: DEFAULT_LAYOUT.inspector, compactRight: DEFAULT_LAYOUT.compactRight });
  });

  it('isi rusak atau penyimpanan melempar → bawaan, bukan crash', () => {
    expect(createStudioLayoutStore(memoryStorage('{bukan json')).getSnapshot()).toEqual(DEFAULT_LAYOUT);
    const throwing = {
      getItem: () => {
        throw new Error('diblokir');
      },
      setItem: () => {
        throw new Error('diblokir');
      },
    };
    const s = createStudioLayoutStore(throwing);
    expect(s.getSnapshot()).toEqual(DEFAULT_LAYOUT);
    s.set({ chat: 25 });
    expect(s.getSnapshot().chat).toBe(25);
  });

  it('pelanggan diberi tahu hanya saat ada perubahan nyata', () => {
    const s = createStudioLayoutStore(memoryStorage());
    let n = 0;
    const off = s.subscribe(() => n++);
    s.set({ chat: DEFAULT_LAYOUT.chat });
    expect(n).toBe(0);
    s.set({ chat: 25 });
    expect(n).toBe(1);
    off();
    s.set({ chat: 26 });
    expect(n).toBe(1);
  });
});

describe('konversi ukuran pemisah dalam', () => {
  it('bolak-balik inspector ↔ persen preview konsisten', () => {
    for (const [chat, inspector] of [[22, 22], [14, 40], [40, 14], [30, 25]] as const) {
      const preview = innerPreviewSize(chat, inspector);
      expect(inspectorFromInner(chat, preview)).toBeCloseTo(inspector, 10);
      // Lebar preview nyata = persen dalam × sisa lebar setelah chat.
      expect((preview * (100 - chat)) / 100 + chat + inspector).toBeCloseTo(100, 10);
    }
  });
});
