import { ID_LEXICON, ID_STOPWORDS, stemCandidates } from '../icons/lexicon';
import type { LibraryHit, LibraryItem, LibrarySearchOptions } from './types';

/** Bobot kolom: kecocokan di ID/tag (yang ditulis desainer) lebih bernilai daripada kata kebetulan di deskripsi. */
const FIELD = { id: 3, tag: 2.4, description: 1, part: 0.6 } as const;
/** Kecocokan hasil terjemahan leksikon / salah ketik sedikit di bawah kecocokan langsung. */
const TRANSLATED = 0.8;
const FUZZY = 0.55;
/** Salah ketik hanya ditoleransi untuk kata ≥ 6 huruf: kata Indonesia pendek yang beda satu huruf ("layar"/"latar") adalah kata lain. */
const FUZZY_MIN_LENGTH = 6;
/** Peluruhan bobot menurut urutan kata: landai, karena deskripsi adegan memuat beberapa konsep setara ("kapal layar malam"). */
const POSITION_DECAY = 0.15;
/** Bonus tiap konsep tambahan yang ikut cocok: aset yang menjawab lebih banyak bagian query naik di atas yang hanya cocok satu. */
const COVERAGE_BONUS = 0.3;

const WORD = /[^\p{L}\p{N}]+/u;
const words = (text: string): string[] => text.toLowerCase().split(WORD).filter((w) => w.length > 1);

interface Indexed {
  item: LibraryItem;
  fields: { field: keyof typeof FIELD; words: Set<string> }[];
}

function indexItem(item: LibraryItem): Indexed {
  return {
    item,
    fields: [
      { field: 'id', words: new Set(words(item.id)) },
      { field: 'tag', words: new Set([...item.tags.id, ...item.tags.en].flatMap((t) => words(t))) },
      { field: 'description', words: new Set(words(item.description)) },
      { field: 'part', words: new Set((item.parts ?? []).flatMap((p) => words(p.id))) },
    ],
  };
}

/** Jarak edit ≤ 1 (cukup untuk salah ketik satu huruf; murah dan tanpa dependensi). */
function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

interface Keyword {
  word: string;
  /** 1 = kata asli pengguna, <1 = hasil terjemahan leksikon. */
  weight: number;
}

/** Tiap kata bermakna dalam query = satu "konsep"; konsep memberi sumbangan skor sekali (maks. atas kata-kata kunci-nya). */
function concepts(query: string): Keyword[][] {
  const tokens = words(query).filter((t) => !ID_STOPWORDS.has(t));
  return tokens.map((token, position) => {
    const position0 = 1 / (1 + POSITION_DECAY * position);
    const out: Keyword[] = [];
    const seen = new Set<string>();
    const push = (word: string, weight: number) => {
      if (seen.has(word)) return;
      seen.add(word);
      out.push({ word, weight: weight * position0 });
    };
    push(token, 1);
    const stems = stemCandidates(token);
    for (const stem of stems) push(stem, 0.9);
    const lexicon = stems.map((s) => ID_LEXICON[s]).find((v) => v !== undefined);
    lexicon?.forEach((en, i) => push(en, TRANSLATED * Math.max(0.5, 1 - 0.15 * i)));
    return out;
  });
}

function scoreConcept(entry: Indexed, keywords: Keyword[], matched: Set<string>): number {
  let best = 0;
  for (const kw of keywords) {
    for (const { field, words: set } of entry.fields) {
      let hit = set.has(kw.word) ? 1 : 0;
      if (!hit && kw.word.length >= FUZZY_MIN_LENGTH) for (const w of set) if (w.length >= FUZZY_MIN_LENGTH && withinOneEdit(kw.word, w)) { hit = FUZZY; break; }
      const score = hit * FIELD[field] * kw.weight;
      if (score > best) {
        best = score;
        matched.add(kw.word);
      }
    }
  }
  return best;
}

export interface LibraryIndex {
  search(query: string, options?: LibrarySearchOptions): LibraryHit[];
}

/**
 * Indeks pencarian atas aset pustaka (bilingual ID/EN). Murni dan deterministik; dibuat sekali per daftar aset tema.
 * Aset yang cocok dengan LEBIH BANYAK konsep dalam query naik ke atas ("kapal layar malam": kapal + layar + malam),
 * jadi prop kapal bertag "layar" dan kit laut malam sama-sama masuk teratas.
 */
export function createLibraryIndex(items: readonly LibraryItem[]): LibraryIndex {
  const indexed = items.map(indexItem);
  return {
    search(query, options = {}) {
      const limit = Math.max(1, options.limit ?? 40);
      const groups = concepts(query);
      if (groups.length === 0) return [];
      const hits: LibraryHit[] = [];
      for (const entry of indexed) {
        const { item } = entry;
        if (options.kinds && !options.kinds.includes(item.kind)) continue;
        if (options.themeId !== undefined && item.themeId !== undefined && item.themeId !== options.themeId) continue;
        const matched = new Set<string>();
        let score = 0;
        let covered = 0;
        for (const g of groups) {
          const s = scoreConcept(entry, g, matched);
          if (s > 0) covered++;
          score += s;
        }
        score *= 1 + COVERAGE_BONUS * Math.max(0, covered - 1);
        if (score > 0) hits.push({ item, score: Math.round(score * 1000) / 1000, matched: [...matched] });
      }
      return hits.sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id)).slice(0, limit);
    },
  };
}

/** Pencarian sekali pakai (mis. tes); untuk banyak query pakai `createLibraryIndex`. */
export function searchLibrary(items: readonly LibraryItem[], query: string, options?: LibrarySearchOptions): LibraryHit[] {
  return createLibraryIndex(items).search(query, options);
}

/**
 * Baris kandidat untuk placeholder `{{libraryCandidates}}` di prompt ANIMATE: ID persis (model hanya boleh memakai ID ini),
 * jenis, deskripsi, dan nama bagian yang bisa digerakkan. Satu baris per aset agar hemat token.
 */
export function libraryCandidateLines(hits: readonly LibraryHit[]): string[] {
  return hits.map(({ item }) => {
    const parts = item.parts?.length ? ` [parts: ${item.parts.map((p) => (p.motionHint ? `${p.id}(${p.motionHint})` : p.id)).join(', ')}]` : '';
    return `${item.id} (${item.kind}): ${item.description.replace(/\s+/g, ' ').trim()}${parts}`;
  });
}

/** Seperti `libraryCandidateLines`, digabung jadi daftar bertanda "-" (tanpa hasil → petunjuk memakai `source.request`). */
export function formatLibraryCandidates(hits: readonly LibraryHit[]): string {
  if (hits.length === 0) return '(none matched; request a new illustration with `source.request`)';
  return libraryCandidateLines(hits).map((l) => `- ${l}`).join('\n');
}
