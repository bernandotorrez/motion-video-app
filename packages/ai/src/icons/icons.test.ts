import { describe, expect, it } from 'vitest';
import { expandQuery, ID_LEXICON, stemCandidates } from './lexicon';
import { searchIcons } from './search';

const names = async (q: string, n = 5) => (await searchIcons(q, n)).map((h) => h.name);

describe('expandQuery', () => {
  it('kata Indonesia → kata kunci Inggris; kata pertama (inti) berbobot tertinggi', () => {
    const t = expandQuery('kapal laut');
    const w = (term: string) => t.find((x) => x.term === term)?.weight ?? 0;
    expect(w('ship')).toBe(1);
    expect(w('boat')).toBeGreaterThan(0.5);
    expect(w('sea')).toBeGreaterThan(0);
    expect(w('ship')).toBeGreaterThan(w('sea')); // "kapal" adalah inti, "laut" pelengkap
  });

  it('kata penghubung dibuang; kata Inggris/serapan dipakai apa adanya', () => {
    expect(expandQuery('robot yang berjalan di kota').map((x) => x.term)).toEqual(expect.arrayContaining(['robot', 'buildings']));
    expect(expandQuery('yang dan di').length).toBe(0);
    expect(expandQuery('rocket').map((x) => x.term)).toEqual(['rocket']);
  });

  it('imbuhan umum dikupas: menanam→(tanam), perahunya→perahu, pembelajaran→(belajar)', () => {
    expect(stemCandidates('perahunya')).toContain('perahu');
    expect(stemCandidates('pembelajaran')).toContain('belajar');
    expect(expandQuery('perahunya').map((x) => x.term)).toContain('boat');
    expect(expandQuery('pembelajaran').map((x) => x.term)).toContain('book-open');
  });

  it('semua isi leksikon berupa kata kunci huruf kecil tanpa spasi', () => {
    for (const [id, kws] of Object.entries(ID_LEXICON)) {
      expect(id, id).toMatch(/^[a-z]+$/);
      expect(kws.length, id).toBeGreaterThan(0);
      for (const k of kws) expect(k, `${id}→${k}`).toMatch(/^[a-z0-9-]+$/);
    }
  });
});

describe('searchIcons', () => {
  it('AC: "kapal laut" → ikon kapal/perahu dalam 5 teratas', async () => {
    const top = await names('kapal laut', 5);
    expect(top.some((n) => /ship|boat|sailboat|ferry/.test(n))).toBe(true);
  });

  it.each([
    ['matahari', /^sun/], ['bulan', /moon/], ['buku', /book/], ['uang', /money|coin|cash/], ['kucing', /cat/], ['pesawat terbang', /airplane|plane/],
    ['pohon', /tree/], ['jantung', /heart/], ['komputer', /computer|desktop|laptop/], ['api', /fire|flame/], ['peta', /map/], ['roket', /rocket/],
    ['sekolah', /school|graduation|student/], ['hujan', /rain/], ['bintang', /star/], ['hadiah', /gift/], ['kunci', /key|lock/], ['kamera', /camera/],
  ])('Indonesia "%s" → ikon yang sesuai dalam 5 teratas', async (query, expected) => {
    expect((await names(query, 5)).some((n) => expected.test(n)), `${query}: ${(await names(query, 5)).join(', ')}`).toBe(true);
  });

  it('bahasa Inggris dan salah ketik ringan tetap ketemu', async () => {
    expect((await names('ship', 5)).some((n) => /ship|boat/.test(n))).toBe(true);
    expect((await names('sailboat', 3))[0]).toBe('sailboat');
    expect((await names('rokket', 8)).some((n) => /rocket/.test(n))).toBe(true);
  });

  it('beberapa konsep: ikon yang cocok dengan keduanya naik ("matahari terbit" → horizon/sunrise/sun)', async () => {
    expect((await names('matahari terbit', 8)).some((n) => /sun/.test(n))).toBe(true);
  });

  it('hasil: nama valid untuk `iconName` ([a-z0-9-]), set diketahui, skor menurun, tanpa duplikat, batas `limit`', async () => {
    const hits = await searchIcons('kota', 12);
    expect(hits.length).toBeLessThanOrEqual(12);
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) {
      expect(h.name).toMatch(/^[a-z0-9-]{1,60}$/);
      expect(['phosphor', 'tabler']).toContain(h.set);
    }
    expect(hits.map((h) => h.score)).toEqual([...hits.map((h) => h.score)].sort((a, b) => b - a));
    expect(new Set(hits.map((h) => `${h.set}:${h.name}`)).size).toBe(hits.length);
  });

  it('filter set: hanya Phosphor atau hanya Tabler', async () => {
    expect((await searchIcons('kapal', 15, { set: 'phosphor' })).every((h) => h.set === 'phosphor')).toBe(true);
    const tabler = await searchIcons('kapal', 15, { set: 'tabler' });
    expect(tabler.length).toBeGreaterThan(0);
    expect(tabler.every((h) => h.set === 'tabler')).toBe(true);
  });

  it('query kosong/hanya kata penghubung → kosong; kata tak dikenal → tidak melempar', async () => {
    expect(await searchIcons('')).toEqual([]);
    expect(await searchIcons('yang dan di')).toEqual([]);
    await expect(searchIcons('zzzxqwv')).resolves.toBeInstanceOf(Array);
  });

  it('varian "-off" (dicoret) diturunkan kecuali diminta', async () => {
    const top = await names('kapal', 3);
    expect(top.some((n) => n.endsWith('-off'))).toBe(false);
    expect((await names('sailboat off', 6)).some((n) => n.endsWith('-off'))).toBe(true);
  });

  it('deterministik dan cepat (indeks dimuat sekali)', async () => {
    const a = await searchIcons('kapal laut', 10);
    const t = performance.now();
    const b = await searchIcons('kapal laut', 10);
    expect(b).toEqual(a);
    expect(performance.now() - t).toBeLessThan(250);
  });
});
