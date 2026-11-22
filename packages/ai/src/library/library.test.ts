import { describe, expect, it } from 'vitest';
import { SAMPLE_LIBRARY } from './__fixtures__/libraryIndex';
import { createLibraryIndex, formatLibraryCandidates, searchLibrary } from './search';

const ids = (q: string, options?: Parameters<typeof searchLibrary>[2]) => searchLibrary(SAMPLE_LIBRARY, q, options).map((h) => h.item.id);

describe('searchLibrary', () => {
  it('AC: "kapal layar di malam hari" → jong-ship + kit sea-night di 3 teratas', () => {
    const top3 = ids('kapal layar di malam hari').slice(0, 3);
    expect(top3).toContain('cine/jong-ship');
    expect(top3).toContain('sea-night');
  });

  it('AC dalam tema (cara panggil produksi): jong-ship + sea-night di 3 teratas, perahu kartun tema lain tidak ikut', () => {
    const top3 = ids('kapal layar di malam hari', { themeId: 'cinematic-story' }).slice(0, 3);
    expect(top3).toContain('cine/jong-ship');
    expect(top3).toContain('sea-night');
    expect(top3).not.toContain('kids/sailboat');
  });

  it('versi Inggris memberi hasil setara', () => {
    const top3 = ids('sailing ship at night').slice(0, 3);
    expect(top3).toContain('cine/jong-ship');
    expect(top3).toContain('sea-night');
  });

  it('aset yang cocok dengan lebih banyak konsep naik ke atas', () => {
    expect(ids('kapal layar')[0]).toBe('cine/jong-ship');
    expect(ids('laut malam')[0]).toBe('sea-night');
  });

  it('istilah lokal: gunung berapi meletus → kit gunung berapi', () => {
    expect(ids('gunung berapi meletus')[0]).toBe('cine/volcano');
  });

  it('terjemahan leksikon (kata tanpa tag Indonesia di aset): "mahkota raja" dan "pelayaran" tetap ketemu', () => {
    expect(ids('mahkota raja')[0]).toBe('cine/crown');
    expect(ids('pelayaran')).toContain('sea-night');
  });

  it("toleran salah ketik satu huruf pada kata ≥ 6 huruf, tetapi kata pendek berbeda (layar ≠ latar) tidak dicampur", () => {
    expect(ids('pelabuan senja')[0]).toBe('harbor-dusk');
    // "layar" tidak boleh cocok dengan kata "latar" di deskripsi kit laut malam.
    expect(searchLibrary(SAMPLE_LIBRARY, 'layar').find((h) => h.item.id === 'sea-night')).toBeUndefined();
  });

  it('nama bagian ikut dicari ("jarum" → kompas lewat part needle bukan; "needle" → kompas)', () => {
    expect(ids('needle')[0]).toBe('shared/compass');
  });

  it('filter tema: aset tema lain dikeluarkan, aset tanpa tema tetap ada', () => {
    const kids = ids('perahu layar', { themeId: 'kids-cartoon' });
    expect(kids).toContain('kids/sailboat');
    expect(kids).not.toContain('cine/jong-ship');
    expect(ids('kompas', { themeId: 'kids-cartoon' })).toContain('shared/compass');
  });

  it('filter jenis dan batas hasil', () => {
    expect(ids('laut', { kinds: ['kit'] }).every((id) => ['sea-night', 'sea-day'].includes(id))).toBe(true);
    expect(ids('laut', { limit: 2 })).toHaveLength(2);
  });

  it('kata penghubung saja / kosong / tanpa kecocokan → kosong', () => {
    expect(ids('')).toEqual([]);
    expect(ids('di ke dari yang')).toEqual([]);
    expect(ids('zzzzqx')).toEqual([]);
  });

  it('deterministik; skor menurun; hasil memuat kata kunci yang cocok', () => {
    const a = searchLibrary(SAMPLE_LIBRARY, 'kapal layar malam');
    expect(searchLibrary(SAMPLE_LIBRARY, 'kapal layar malam')).toEqual(a);
    for (let i = 1; i < a.length; i++) expect(a[i - 1]!.score).toBeGreaterThanOrEqual(a[i]!.score);
    expect(a[0]!.matched.length).toBeGreaterThan(0);
  });

  it('indeks bisa dipakai ulang dan urutan masukan tidak memengaruhi hasil', () => {
    const forward = createLibraryIndex(SAMPLE_LIBRARY).search('kapal layar malam');
    const reversed = createLibraryIndex([...SAMPLE_LIBRARY].reverse()).search('kapal layar malam');
    expect(reversed.map((h) => h.item.id)).toEqual(forward.map((h) => h.item.id));
  });
});

describe('formatLibraryCandidates', () => {
  it('satu baris per aset: ID persis, jenis, deskripsi, bagian yang bisa digerakkan', () => {
    const text = formatLibraryCandidates(searchLibrary(SAMPLE_LIBRARY, 'kapal layar', { limit: 1 }));
    expect(text).toBe(
      '- cine/jong-ship (prop): Kapal jong Nusantara dengan dua layar anyaman, tali, dan lambung kayu berpapan. [parts: sail-front(sway), sail-back(sway), flag(wave), hull(bob)]',
    );
  });
  it('tanpa hasil → petunjuk meminta ilustrasi baru, bukan teks kosong', () => {
    expect(formatLibraryCandidates([])).toContain('source.request');
  });
});
