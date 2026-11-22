import { describe, expect, it, vi } from 'vitest';
import { AnthropicProvider } from '../providers/anthropic';
import type { LLMProvider, StructuredResult } from '../providers/types';
import { createAIFetch } from '../replay/replay';
import { FIXTURES_DIR } from '../testing/fixturesDir';
import { SEGMENT_INPUT, SEGMENT_RESPONSE, SEGMENT_SCRIPT } from './__fixtures__/segmentCase';
import { countWords } from './plan';
import { durationForWords, normalizeRanges, segment, segmentRequest, splitSentences } from './segment';

const failingFetch = vi.fn(async () => {
  throw new Error('jaringan TIDAK boleh dipanggil');
}) as unknown as typeof fetch;

const replayProvider = () =>
  new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: createAIFetch({ mode: 'replay', dir: FIXTURES_DIR, stage: 'segment', baseFetch: failingFetch }) });

const scripted = (data: unknown, stopReason = 'end_turn'): LLMProvider =>
  ({ structured: async (): Promise<StructuredResult> => ({ data, rawText: JSON.stringify(data), usage: { input: 1, output: 1 }, stopReason }) }) as unknown as LLMProvider;

const squash = (t: string) => t.replace(/\s+/g, ' ').trim();

describe('splitSentences', () => {
  it('memecah per kalimat dengan offset yang tepat ke naskah asli', () => {
    const script = 'Halo dunia. Apa kabar?  Baik sekali!\n\nParagraf baru di sini.';
    const s = splitSentences(script, 'id');
    expect(s.map((x) => x.text)).toEqual(['Halo dunia.', 'Apa kabar?', 'Baik sekali!', 'Paragraf baru di sini.']);
    for (const x of s) expect(script.slice(x.start, x.end)).toBe(x.text);
  });

  it('baris kosong dan tanda baca saja tidak menjadi kalimat; teks tanpa titik tetap satu kalimat', () => {
    expect(splitSentences('  \n\n ... \n')).toEqual([]);
    expect(splitSentences('Tanpa titik di akhir').map((x) => x.text)).toEqual(['Tanpa titik di akhir']);
  });

  it('naskah contoh: 11 kalimat, ±120 kata', () => {
    expect(splitSentences(SEGMENT_SCRIPT)).toHaveLength(11);
    expect(countWords(SEGMENT_SCRIPT)).toBeGreaterThanOrEqual(105);
    expect(countWords(SEGMENT_SCRIPT)).toBeLessThanOrEqual(130);
  });
});

describe('segment() dengan replay fixture', () => {
  it('naskah ±120 kata → 5–7 adegan, tanpa jaringan', async () => {
    const r = await segment(replayProvider(), SEGMENT_INPUT);
    expect(r.scenes.length).toBeGreaterThanOrEqual(5);
    expect(r.scenes.length).toBeLessThanOrEqual(7);
    expect(r.scenes).toHaveLength(SEGMENT_RESPONSE.scenes.length);
    expect(r.warnings).toEqual([]);
    expect(failingFetch).not.toHaveBeenCalled();
  });

  it('NARASI ASLI TIDAK DIUBAH: gabungan narasi adegan = naskah asli (hanya dipecah), tiap narasi adalah irisan harfiah', async () => {
    const r = await segment(replayProvider(), SEGMENT_INPUT);
    expect(squash(r.scenes.map((s) => s.narration).join(' '))).toBe(squash(SEGMENT_SCRIPT));
    for (const s of r.scenes) expect(SEGMENT_SCRIPT).toContain(s.narration);
    // Irisan berurutan dan tidak tumpang tindih.
    let from = 0;
    for (const s of r.scenes) {
      const at = SEGMENT_SCRIPT.indexOf(s.narration, from);
      expect(at).toBeGreaterThanOrEqual(from);
      from = at + s.narration.length;
    }
  });

  it('metadata dari model tetap, durasi dihitung dari jumlah kata (bukan dikarang model)', async () => {
    const r = await segment(replayProvider(), SEGMENT_INPUT);
    expect(r.title).toBe('Pagi di Desa Nelayan');
    expect(r.scenes[0]).toMatchObject({ title: 'Pagi tiba', layoutHint: 'title', onScreenText: 'Pagi di desa' });
    for (const s of r.scenes) expect(s.targetDurationSec).toBe(durationForWords(countWords(s.narration), 'id', 'anak SD'));
    const total = r.scenes.reduce((n, s) => n + s.targetDurationSec, 0);
    expect(total).toBeGreaterThan(40);
    expect(total).toBeLessThan(60);
  });

  it('permintaan: naskah bernomor dalam <script>, model plan, effort rendah, system cacheable', () => {
    const req = segmentRequest(SEGMENT_INPUT);
    const user = String(req.messages[0]!.content);
    expect(user).toContain('<script>\n[1] Setiap pagi');
    expect(user).toContain('[11] Warga desa bersyukur');
    expect(user).toContain('Total sentences: 11.');
    expect(req).toMatchObject({ model: 'claude-sonnet-5-5', effort: 'low', schemaName: 'SegmentOutput' });
    expect(req.system?.[0]?.cacheable).toBe(true);
    expect(req.system?.[0]?.text).toContain('You must NOT rewrite');
    expect(req.system?.[0]?.text).toContain('Produce 5–7 scenes');
  });
});

describe('segment() — ketahanan', () => {
  const base = { title: 'T', logline: 'L', musicMood: 'm', voiceStyle: 'v' };
  const sc = (first: number, last: number, title = `S${first}`) => ({ title, firstSentence: first, lastSentence: last, visualIntent: 'x' });
  const input = { ...SEGMENT_INPUT, script: 'Satu. Dua. Tiga. Empat. Lima.' };

  it('model meleset (awal salah/tumpang tindih) → dinormalkan menjadi partisi utuh + peringatan, narasi tetap utuh', async () => {
    const r = await segment(scripted({ ...base, scenes: [sc(2, 3), sc(4, 4), sc(4, 4, 'ganda')] }), input);
    expect(squash(r.scenes.map((s) => s.narration).join(' '))).toBe('Satu. Dua. Tiga. Empat. Lima.');
    expect(r.warnings.filter((w) => w.code === 'RANGES_NORMALIZED').map((w) => (w as { detail: string }).detail).sort()).toEqual(['overlap', 'start']);
  });

  it('ujung kurang: kalimat terakhir yang tertinggal dimasukkan ke adegan terakhir', async () => {
    const r = await segment(scripted({ ...base, scenes: [sc(1, 2), sc(3, 3)] }), input);
    expect(r.scenes.map((s) => s.narration)).toEqual(['Satu. Dua.', 'Tiga. Empat. Lima.']);
    expect(r.warnings).toContainEqual({ code: 'RANGES_NORMALIZED', detail: 'end' });
  });

  it('adegan tidak berurutan diurutkan; celah di tengah ditambahkan ke adegan sebelumnya', async () => {
    const r = await segment(scripted({ ...base, scenes: [sc(4, 5), sc(1, 1), sc(3, 3)] }), input);
    expect(r.scenes.map((s) => s.narration)).toEqual(['Satu. Dua.', 'Tiga.', 'Empat. Lima.']);
    expect(r.warnings).toContainEqual({ code: 'RANGES_NORMALIZED', detail: 'gap' });
  });

  it('rentang di luar jumlah kalimat dijepit', async () => {
    const r = await segment(scripted({ ...base, scenes: [sc(1, 99)] }), input);
    expect(r.scenes.map((s) => s.narration)).toEqual(['Satu. Dua. Tiga. Empat. Lima.']);
  });

  it('keluaran tidak sesuai skema → INVALID_OUTPUT; terpotong → OUTPUT_TRUNCATED; naskah kosong → BAD_REQUEST', async () => {
    await expect(segment(scripted({ nonsense: true }), input)).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
    await expect(segment(scripted(undefined, 'max_tokens'), input)).rejects.toMatchObject({ code: 'OUTPUT_TRUNCATED' });
    await expect(segment(scripted({}), { ...input, script: '  \n ' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('jumlah adegan di luar rentang kata/20 ±1 dilaporkan sebagai peringatan', async () => {
    const r = await segment(scripted({ ...base, scenes: [sc(1, 5)] }), input);
    expect(r.warnings).toContainEqual({ code: 'SCENE_COUNT_OUT_OF_RANGE', count: 1, min: 2, max: 3 });
  });
});

describe('normalizeRanges', () => {
  it('partisi yang sudah benar dibiarkan tanpa peringatan', () => {
    expect(normalizeRanges([{ first: 1, last: 2 }, { first: 3, last: 5 }], 5)).toEqual({ ranges: [{ first: 1, last: 2 }, { first: 3, last: 5 }], warnings: [] });
  });
  it('tanpa rentang atau tanpa kalimat → tidak bisa diselamatkan', () => {
    expect(normalizeRanges([], 5)).toBeUndefined();
    expect(normalizeRanges([{ first: 1, last: 1 }], 0)).toBeUndefined();
  });
  it('rentang terbalik diperlakukan sebagai satu kalimat', () => {
    expect(normalizeRanges([{ first: 3, last: 1 }], 3)?.ranges).toEqual([{ first: 1, last: 3 }]);
  });
});

describe('durationForWords', () => {
  it('dibulatkan 0,5 dtk, minimum 2 dtk, dan anak lebih lambat dari umum', () => {
    expect(durationForWords(1, 'id', 'umum')).toBe(2);
    expect(durationForWords(26, 'id', 'umum')).toBe(10.5);
    expect(durationForWords(26, 'id', 'anak SD')).toBeGreaterThan(durationForWords(26, 'id', 'umum'));
  });
});
