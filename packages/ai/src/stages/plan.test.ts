import { describe, expect, it, vi } from 'vitest';
import { FIXTURES_DIR } from '../testing/fixturesDir';
import { AnthropicProvider } from '../providers/anthropic';
import { createAIFetch } from '../replay/replay';
import type { LLMProvider, StreamChunk } from '../providers/types';
import { PLAN_INPUT, PLAN_RESPONSE } from './__fixtures__/planCase';
import { ArrayItemExtractor } from './partialJson';
import { checkPlan, countWords, plan, planRequest, PlanOutput, toStoryboard, type PlanOutputData, type StoryboardSceneDraftData } from './plan';

const failingFetch = vi.fn(async () => {
  throw new Error('jaringan TIDAK boleh dipanggil');
}) as unknown as typeof fetch;

const replayProvider = () =>
  new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: createAIFetch({ mode: 'replay', dir: FIXTURES_DIR, stage: 'plan', baseFetch: failingFetch }) });

/** Penyedia palsu yang mengalirkan teks yang diberikan (untuk kasus gagal). */
const scripted = (chunks: string[], stopReason = 'end_turn'): LLMProvider =>
  ({
    async *streamStructured(): AsyncIterable<StreamChunk> {
      for (const text of chunks) yield { type: 'text', text };
      yield { type: 'done', usage: { input: 1, output: 2 }, stopReason };
    },
  }) as unknown as LLMProvider;

describe('ArrayItemExtractor (JSON parsial)', () => {
  const scenes = (n: number) => JSON.stringify({ title: 'T', scenes: Array.from({ length: n }, (_, i) => ({ title: `S${i}`, narration: `kata } { ] [ " \\" ${i}`, nested: { a: [1, { b: 2 }] } })), musicMood: 'x' });

  it('mengeluarkan tiap adegan begitu objeknya selesai, apa pun ukuran potongannya (1 karakter pun)', () => {
    const text = scenes(4);
    for (const size of [1, 3, 7, 50, text.length]) {
      const ex = new ArrayItemExtractor('scenes');
      const out: string[] = [];
      for (let i = 0; i < text.length; i += size) out.push(...ex.push(text.slice(i, i + size)));
      expect(out, `ukuran ${size}`).toHaveLength(4);
      expect(JSON.parse(out[2]!)).toMatchObject({ title: 'S2', nested: { a: [1, { b: 2 }] } });
    }
  });

  it('objek baru dikeluarkan SEBELUM sisa dokumen tiba (progresif)', () => {
    const text = scenes(3);
    const ex = new ArrayItemExtractor('scenes');
    const cut = text.indexOf('"S2"');
    expect(ex.push(text.slice(0, cut))).toHaveLength(2); // dua adegan pertama sudah utuh, ketiga belum
    expect(ex.push(text.slice(cut))).toHaveLength(1);
  });

  it('tanda kurung/kutip/escape di dalam string tidak mengacaukan kedalaman', () => {
    const ex = new ArrayItemExtractor('scenes');
    const out = ex.push('{"scenes":[{"narration":"a } b ] c { d [ \\" e \\\\"},{"narration":"ok"}]}');
    expect(out.map((o) => (JSON.parse(o) as { narration: string }).narration)).toEqual(['a } b ] c { d [ " e \\', 'ok']);
  });

  it('hanya array pada kunci yang diminta; kunci lain berisi array objek diabaikan; urutan kunci bebas', () => {
    const ex = new ArrayItemExtractor('scenes');
    const out = ex.push('{"others":[{"x":1}],"scenes":[{"a":1}],"more":[{"y":2}]}');
    expect(out).toEqual(['{"a":1}']);
  });

  it('keluaran sangat panjang: buffer dipangkas tetapi semua adegan tetap keluar', () => {
    const big = JSON.stringify({ scenes: Array.from({ length: 300 }, (_, i) => ({ narration: 'x'.repeat(100), i })) });
    const ex = new ArrayItemExtractor('scenes');
    let n = 0;
    for (let i = 0; i < big.length; i += 17) n += ex.push(big.slice(i, i + 17)).length;
    expect(n).toBe(300);
    expect(ex.totalChars).toBe(big.length);
  });

  it('teks yang belum lengkap tidak mengeluarkan apa pun', () => {
    expect(new ArrayItemExtractor('scenes').push('{"scenes":[{"title":"setengah')).toEqual([]);
  });
});

describe('plan() dengan replay fixture', () => {
  it('menghasilkan 6 adegan BERTAHAP (onScene dipanggil saat mengalir, bukan sekaligus di akhir) tanpa jaringan', async () => {
    const seen: { index: number; title: string; at: number }[] = [];
    let chunksFed = 0;
    const provider = replayProvider();
    const original = provider.streamStructured.bind(provider);
    provider.streamStructured = ((req, signal) => {
      const it = original(req, signal);
      return (async function* () {
        for await (const c of it) {
          if (c.type === 'text') chunksFed += 1;
          yield c;
        }
      })();
    }) as typeof provider.streamStructured;

    const result = await plan(provider, PLAN_INPUT, { onScene: (index, s) => seen.push({ index, title: s.title, at: chunksFed }) });

    expect(seen.map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(seen.map((s) => s.title)).toEqual(PLAN_RESPONSE.scenes.map((s) => s.title));
    // Bertahap: adegan pertama muncul jauh sebelum potongan terakhir, dan urutan waktu naik.
    expect(seen[0]!.at).toBeLessThan(chunksFed / 2);
    expect(seen.map((s) => s.at)).toEqual([...seen.map((s) => s.at)].sort((a, b) => a - b));
    expect(new Set(seen.map((s) => s.at)).size).toBeGreaterThanOrEqual(5);
    expect(failingFetch).not.toHaveBeenCalled();

    expect(result.output).toEqual(PlanOutput.parse(PLAN_RESPONSE));
    expect(result.usage.input).toBe(1800);
    expect(result.warnings).toEqual([]);
  });

  it('permintaan memakai model plan Seimbang, effort medium, blok system cacheable, dan brief dibungkus', () => {
    const req = planRequest(PLAN_INPUT);
    expect(req).toMatchObject({ model: 'claude-sonnet-5-5', effort: 'medium', schemaName: 'PlanOutput' });
    expect(req.system?.[0]).toMatchObject({ cacheable: true });
    expect(String(req.messages[0]!.content)).toContain('<brief>');
    expect(planRequest({ ...PLAN_INPUT, mode: 'economy' }).model).toBe('claude-haiku-5-5');
  });
});

describe('plan() — kegagalan', () => {
  it('JSON tidak valid → INVALID_OUTPUT', async () => {
    await expect(plan(scripted(['{ ini bukan json']), PLAN_INPUT)).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
  });

  it('JSON valid tetapi tidak sesuai skema → INVALID_OUTPUT dengan jalur kesalahan', async () => {
    const bad = JSON.stringify({ ...PLAN_RESPONSE, scenes: [{ title: 'x' }] });
    const err = (await plan(scripted([bad]), PLAN_INPUT).catch((e: unknown) => e)) as Error;
    expect(err).toMatchObject({ code: 'INVALID_OUTPUT' });
    expect(err.message).toContain('scenes.0');
  });

  it('terpotong (max_tokens) → OUTPUT_TRUNCATED, bukan INVALID_OUTPUT', async () => {
    await expect(plan(scripted(['{"title":"x","scenes":[{"ti'], 'max_tokens'), PLAN_INPUT)).rejects.toMatchObject({ code: 'OUTPUT_TRUNCATED' });
  });

  it('adegan yang belum valid tidak ditampilkan lebih awal, dan validasi akhir menolak seluruh rencana', async () => {
    const onScene = vi.fn();
    const broken = JSON.stringify({ ...PLAN_RESPONSE, scenes: [PLAN_RESPONSE.scenes[0], { title: 'tanpa visualIntent', narration: 'x', targetDurationSec: 5 }] });
    await expect(plan(scripted([broken]), PLAN_INPUT, { onScene })).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
    expect(onScene).toHaveBeenCalledTimes(1);
    expect(onScene).toHaveBeenCalledWith(0, expect.objectContaining({ title: 'Pertanyaan besar' }));
  });

  it('pembatalan: signal diteruskan ke penyedia', async () => {
    const seen: (AbortSignal | undefined)[] = [];
    const p = { async *streamStructured(_r: unknown, signal?: AbortSignal) { seen.push(signal); yield { type: 'done' as const, usage: { input: 0, output: 0 }, stopReason: 'end_turn' }; } } as unknown as LLMProvider;
    const ac = new AbortController();
    await plan(p, PLAN_INPUT, { signal: ac.signal }).catch(() => undefined);
    expect(seen[0]).toBe(ac.signal);
  });
});

describe('checkPlan — jumlah kata vs durasi (peringatan)', () => {
  const base = (over: Partial<StoryboardSceneDraftData> & { narration: string }): PlanOutputData => ({
    ...PLAN_RESPONSE,
    scenes: [{ ...PLAN_RESPONSE.scenes[0]!, ...over }, ...PLAN_RESPONSE.scenes.slice(1)],
  });
  const meta = { durationSec: 30, language: 'id', audience: 'anak SD' };

  it('narasi sesuai durasi → tanpa peringatan; terlalu panjang → NARRATION_TOO_LONG dengan angkanya', () => {
    expect(checkPlan(PLAN_RESPONSE, meta)).toEqual([]);
    const long = 'kata '.repeat(40).trim();
    const w = checkPlan(base({ narration: long }), meta);
    expect(w).toContainEqual({ code: 'NARRATION_TOO_LONG', sceneIndex: 0, words: 40, maxWords: 11, durationSec: 4 });
  });

  it('kecepatan narasi mengikuti bahasa/audiens (EN lebih lambat; anak lebih lambat lagi)', () => {
    const narration = 'kata '.repeat(12).trim(); // 12 kata / 4 dtk
    expect(checkPlan(base({ narration }), { ...meta, audience: 'anak SD' }).some((x) => x.code === 'NARRATION_TOO_LONG')).toBe(true); // 2,3 kata/dtk → maks 11
    expect(checkPlan(base({ narration }), { ...meta, audience: 'umum' }).some((x) => x.code === 'NARRATION_TOO_LONG')).toBe(false); // 2,6 kata/dtk → maks 12
  });

  it('jumlah adegan di luar round(durasi/5)±2 dan total durasi meleset > 20% dilaporkan', () => {
    const two: PlanOutputData = { ...PLAN_RESPONSE, scenes: PLAN_RESPONSE.scenes.slice(0, 2) };
    const w = checkPlan(two, meta);
    expect(w).toContainEqual({ code: 'SCENE_COUNT_OUT_OF_RANGE', count: 2, min: 4, max: 8 });
    expect(w).toContainEqual({ code: 'TOTAL_DURATION_OFF', totalSec: 9, targetSec: 30 });
  });

  it('layout yang sama tiga kali berturut-turut dilaporkan', () => {
    const same: PlanOutputData = { ...PLAN_RESPONSE, scenes: PLAN_RESPONSE.scenes.map((s) => ({ ...s, layoutHint: 'list' as const })) };
    const hits = checkPlan(same, meta).filter((x) => x.code === 'LAYOUT_REPEATED');
    expect(hits.map((h) => (h as { sceneIndex: number }).sceneIndex)).toEqual([2, 3, 4, 5]);
  });

  it('countWords mengabaikan tanda baca lepas dan spasi ganda', () => {
    expect(countWords('  Halo,   dunia!  — ya ')).toBe(3);
    expect(countWords('')).toBe(0);
    expect(countWords('2026 tahun baru')).toBe(3);
  });
});

describe('toStoryboard', () => {
  it('menambah id, urutan, status draft; opsional hanya bila ada; durasi dijepit', () => {
    let n = 0;
    const sb = toStoryboard([{ ...PLAN_RESPONSE.scenes[0]!, targetDurationSec: 500 }, { title: 'B', narration: '', visualIntent: 'x', targetDurationSec: 0.2 }], () => `sc${++n}`);
    expect(sb[0]).toMatchObject({ id: 'sc1', order: 0, status: 'draft', targetDurationSec: 120, layoutHint: 'title', onScreenText: 'Kenapa langit biru?' });
    expect(sb[1]).toMatchObject({ id: 'sc2', order: 1, targetDurationSec: 1 });
    expect(sb[1]).not.toHaveProperty('onScreenText');
    expect(sb[1]).not.toHaveProperty('layoutHint');
  });
});
