import Fuse from 'fuse.js';
import { expandQuery } from './lexicon';

export type IconSet = 'phosphor' | 'tabler';

export interface IconHit {
  set: IconSet;
  /** Nama ikon di set tersebut (dipakai langsung sebagai `iconName` elemen `icon`). */
  name: string;
  score: number;
  tags: readonly string[];
}

interface Entry {
  set: IconSet;
  name: string;
  /** Kata-kata dari nama (dipisah `-`). */
  words: string[];
  tags: string[];
}

interface Index {
  fuse: Fuse<Entry>;
  /** Kata persis (dari nama atau tag) → entri, untuk kecocokan pasti yang tidak boleh terlewat oleh batas hasil fuzzy. */
  byWord: Map<string, { entry: Entry; inName: boolean }[]>;
  /** Hasil fuzzy per kata: pemindaian fuse atas ±10 ribu ikon mahal, sedangkan kata yang sama berulang antar query. */
  fuzzy: Map<string, { item: Entry; score: number }[]>;
}

/** Batas istilah per pencarian dan ambang kecocokan pasti yang membuat fuzzy dilewati. */
const MAX_TERMS = 14;
const EXACT_ENOUGH = 3;

let loading: Promise<Index> | undefined;

/** Indeks (±800 KB JSON) dimuat malas sekali; dipisah dari bundel utama lewat import dinamis. */
function load(): Promise<Index> {
  loading ??= import('./data/icon-index.json').then((mod) => {
    const raw = (mod.default as unknown as { icons: [IconSet, string, string[]][] }).icons;
    const entries: Entry[] = raw.map(([set, name, tags]) => ({ set, name, words: name.split('-'), tags }));
    const byWord = new Map<string, { entry: Entry; inName: boolean }[]>();
    const put = (word: string, entry: Entry, inName: boolean) => {
      const list = byWord.get(word) ?? [];
      list.push({ entry, inName });
      byWord.set(word, list);
    };
    for (const e of entries) {
      for (const w of e.words) put(w, e, true);
      for (const t of e.tags) put(t, e, false);
    }
    const fuse = new Fuse(entries, {
      includeScore: true,
      threshold: 0.3,
      ignoreLocation: true,
      minMatchCharLength: 3,
      keys: [
        { name: 'name', weight: 3 },
        { name: 'words', weight: 2 },
        { name: 'tags', weight: 1 },
      ],
    });
    return { fuse, byWord, fuzzy: new Map() };
  });
  return loading;
}

export interface SearchOptions {
  /** Batasi ke satu set (mis. tema memakai Phosphor saja). */
  set?: IconSet;
  /**
   * Toleransi salah ketik/bentuk turunan lewat fuse.js (bawaan `true`). Pemindaian ini sinkron dan ±25 ms per istilah;
   * pemanggil yang mencari dari teks hasil AI (tanpa salah ketik) mematikannya dan hanya memakai kecocokan pasti.
   */
  fuzzy?: boolean;
}

/**
 * Mencari ikon dari deskripsi bebas Indonesia/Inggris ("kapal laut", "matahari terbit", "money"). Mengembalikan
 * paling banyak `limit` ikon terbaik. Kecocokan pasti (kata di nama/tag) selalu diberi nilai lebih tinggi daripada
 * kecocokan fuzzy (fuse.js), dan ikon yang cocok dengan beberapa konsep dalam query naik ke atas.
 */
export async function searchIcons(query: string, limit = 30, options: SearchOptions = {}): Promise<IconHit[]> {
  // Kalimat panjang (mis. `visualIntent`) menghasilkan ratusan istilah; pemindaian fuzzy atas ±10 ribu ikon berjalan
  // sinkron di main process, jadi hanya istilah berbobot tertinggi yang dicari (kata di awal = inti).
  const terms = expandQuery(query)
    .map((t, i) => ({ ...t, i }))
    .sort((a, b) => b.weight - a.weight || a.i - b.i)
    .slice(0, MAX_TERMS);
  if (terms.length === 0) return [];
  const { fuse, byWord, fuzzy } = await load();
  const scores = new Map<Entry, number>();
  const add = (entry: Entry, amount: number) => {
    if (options.set && entry.set !== options.set) return;
    scores.set(entry, (scores.get(entry) ?? 0) + amount);
  };

  for (const { term, weight } of terms) {
    // 1) kecocokan pasti: nama (kuat) / tag (sedang)
    const exact = byWord.get(term) ?? [];
    for (const { entry, inName } of exact) add(entry, weight * (inName ? 1 : 0.55));
    // 2) fuzzy: menangkap salah ketik dan bentuk turunan ("shipping", "kapall"); tak perlu bila kata sudah punya banyak kecocokan pasti
    if (options.fuzzy === false || exact.length >= EXACT_ENOUGH) continue;
    let hits = fuzzy.get(term);
    if (!hits) {
      hits = fuse.search(term, { limit: 60 }).map((r) => ({ item: r.item, score: r.score ?? 1 }));
      fuzzy.set(term, hits);
    }
    for (const r of hits) add(r.item, weight * 0.35 * (1 - r.score));
  }

  // Varian "-off" (ikon dicoret/nonaktif) jarang yang dimaksud; turunkan kecuali pengguna memintanya.
  const wantsOff = terms.some((t) => t.term === 'off');
  if (!wantsOff) for (const [entry, score] of scores) if (entry.name.endsWith('-off')) scores.set(entry, score * 0.6);

  return [...scores.entries()]
    .sort(([a, sa], [b, sb]) => sb - sa || (a.set === b.set ? a.name.length - b.name.length : a.set === 'phosphor' ? -1 : 1) || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map(([e, score]) => ({ set: e.set, name: e.name, score: Math.round(score * 1000) / 1000, tags: e.tags }));
}

let keys: Promise<ReadonlySet<string>> | undefined;

/** Semua kunci `${set}/${nama}` ikon yang ada: konteks validasi (`ValidationContext.icons`) menolak nama ikon karangan model. */
export function iconKeySet(): Promise<ReadonlySet<string>> {
  keys ??= import('./data/icon-index.json').then((mod) => {
    const raw = (mod.default as unknown as { icons: [IconSet, string, string[]][] }).icons;
    return new Set(raw.map(([set, name]) => `${set}/${name}`));
  });
  return keys;
}

/** Membangun indeks pencarian di latar (±1–5 dtk di mesin lambat) agar pembuatan adegan pertama tidak menunggunya. */
export async function warmIconSearch(): Promise<void> {
  await load();
}
