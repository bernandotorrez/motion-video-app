import { beforeAll, describe, expect, it, vi } from 'vitest';
import { warmIconSearch } from '../icons/search';
import { validateDocument } from '@gerak/scene-spec';
import { AIError } from '../providers/errors';
import { AnthropicProvider } from '../providers/anthropic';
import type { LLMProvider, StructuredRequest, StructuredResult } from '../providers/types';
import { buildRepairPrompt, COMPACT_MAX_ELEMENTS } from '../prompts/build';
import { createAIFetch } from '../replay/replay';
import { FIXTURES_DIR } from '../testing/fixturesDir';
import { ANIMATE_THEME, animateProject, animateResponses, resolveAnimateColor } from './__fixtures__/animateCase';
import { assembleScene, scenePromptFor } from './animate';
import { generateScenes, MAX_REPAIR_ROUNDS, type GenerateScenesInput, type SceneResult } from './repair';

beforeAll(async () => {
  await warmIconSearch();
}, 60_000);

const failingFetch = vi.fn(async () => {
  throw new Error('jaringan TIDAK boleh dipanggil');
}) as unknown as typeof fetch;

const replayProvider = (variant: 'broken' | 'hopeless') =>
  new AnthropicProvider({ apiKey: `replay-${variant}-0000000000`, fetch: createAIFetch({ mode: 'replay', dir: FIXTURES_DIR, stage: 'animate', baseFetch: failingFetch }) });

const project = animateProject();
const responses = animateResponses(project);
const input = (over: Partial<GenerateScenesInput> = {}): GenerateScenesInput => ({
  project,
  theme: ANIMATE_THEME,
  validation: { resolveColor: resolveAnimateColor },
  findIcons: async () => [],
  ...over,
});
const sb2 = [{ storyboardId: 'sb2' }];

function scripted(handler: (req: StructuredRequest<unknown>, signal: AbortSignal | undefined, call: number) => Promise<Partial<StructuredResult>> | Partial<StructuredResult>) {
  const calls: StructuredRequest<unknown>[] = [];
  const provider = {
    id: 'anthropic',
    structured: async (req: StructuredRequest<unknown>, signal?: AbortSignal): Promise<StructuredResult> => {
      const call = calls.push(req) - 1;
      const r = await handler(req, signal, call);
      const data = 'data' in r ? r.data : undefined;
      return { data, rawText: r.rawText ?? JSON.stringify(data), usage: r.usage ?? { input: 100, output: 50 }, stopReason: r.stopReason ?? 'end_turn' };
    },
  } as unknown as LLMProvider;
  return { provider, calls };
}
const text = (req: StructuredRequest<unknown>) => req.messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n---\n');
const isRepair = (req: StructuredRequest<unknown>) => (req.system ?? []).some((b) => b.text.startsWith('REPAIR MODE'));
const sceneIndex = (req: StructuredRequest<unknown>) => project.storyboard.findIndex((s) => text(req).includes(JSON.stringify(s.title)));
const badScene = (i: number) => ({ ...(responses[i] as object), recipe: 'tidak-ada', unknownField: 1 });

/** Fixture direkam dengan pencari ikon bawaan (indeks lokal), jadi replay tidak boleh menimpa `findIcons`. */
const replayInput = (over: Partial<GenerateScenesInput> = {}): GenerateScenesInput => ({ project, theme: ANIMATE_THEME, validation: { resolveColor: resolveAnimateColor }, scenes: sb2, ...over });

describe('generateScenes() dengan replay fixture (AC)', () => {
  it('keluaran rusak → diperbaiki di putaran 1, id adegan tetap, tanpa jaringan', async () => {
    const [r] = (await generateScenes(replayProvider('broken'), replayInput({ makeId: () => 'adegan-2' }))).results;
    expect(r).toMatchObject({ status: 'ready', repairRounds: 1, index: 0, storyboardId: 'sb2' });
    if (r?.status !== 'ready') throw new Error('harus ready');
    expect(r.scene.id).toBe('adegan-2');
    expect(r.scene.recipe).toBe('cutaway-diagram');
    expect(r.usage.output).toBeGreaterThan(0);
    expect(failingFetch).not.toHaveBeenCalled();
  });

  it('tetap rusak setelah 2 putaran → fallbackScene + status error + isu terakhir untuk ditampilkan', async () => {
    const [r] = (await generateScenes(replayProvider('hopeless'), replayInput({ makeId: () => 'adegan-2' }))).results;
    expect(r).toMatchObject({ status: 'error', repairRounds: MAX_REPAIR_ROUNDS, reason: 'invalid-output' });
    if (r?.status !== 'error') throw new Error('harus error');
    expect(r.scene.id).toBe('adegan-2');
    expect(r.scene.storyboardId).toBe('sb2');
    expect(r.scene.recipe).toBe('quote-kinetic');
    expect(r.scene.durationInFrames).toBe(150);
    expect(r.scene.validation?.warnings[0]).toMatch(/cadangan/);
    expect(r.issues?.length).toBeGreaterThan(0);
    // Adegan cadangan harus valid agar proyek selalu utuh.
    const doc = { ...project, storyboard: [project.storyboard[1]!], scenes: [r.scene] };
    expect(validateDocument(doc, { resolveColor: resolveAnimateColor }).ok).toBe(true);
  });
});

describe('putaran repair', () => {
  it('putaran 2 membawa jawaban putaran 1 dan masalahnya (bukan yang asli)', async () => {
    const { provider, calls } = scripted((req, _s, call) => (call < 2 ? { data: badScene(1) } : { data: responses[1] }));
    const [r] = (await generateScenes(provider, input({ scenes: sb2 }))).results;
    expect(calls).toHaveLength(3);
    expect(r?.status).toBe('ready');
    expect(r).toMatchObject({ repairRounds: 2 });
    expect(text(calls[1]!)).toContain('repair attempt 1 of 2');
    expect(text(calls[2]!)).toContain('repair attempt 2 of 2');
    expect(text(calls[2]!)).toContain('"unknownField":1');
  });

  it('repair memakai blok system ter-cache yang SAMA dengan ANIMATE, ditambah satu blok instruksi', async () => {
    const { provider, calls } = scripted((_req, _s, call) => (call === 0 ? { data: badScene(1) } : { data: responses[1] }));
    await generateScenes(provider, input({ scenes: sb2 }));
    expect(calls[1]!.system![0]).toEqual(calls[0]!.system![0]);
    expect(calls[1]!.system![0]!.cacheable).toBe(true);
    expect(calls[1]!.system).toHaveLength(2);
    expect(isRepair(calls[1]!)).toBe(true);
    expect(isRepair(calls[0]!)).toBe(false);
  });

  it('maxRepairRounds membatasi jumlah putaran', async () => {
    const { provider, calls } = scripted(() => ({ data: badScene(1) }));
    const [r] = (await generateScenes(provider, input({ scenes: sb2, maxRepairRounds: 1 }))).results;
    expect(calls).toHaveLength(2);
    expect(r).toMatchObject({ status: 'error', repairRounds: 1 });
  });

  it('terpotong (max_tokens) → repair meminta adegan ringkas, tanpa mengirim JSON terpotong sebagai jawaban model', async () => {
    const { provider, calls } = scripted((_req, _s, call) =>
      call === 0 ? { data: undefined, rawText: '{"name":"Terp', stopReason: 'max_tokens' } : { data: responses[1] },
    );
    const [r] = (await generateScenes(provider, input({ scenes: sb2 }))).results;
    expect(r?.status).toBe('ready');
    expect(calls[1]!.messages).toHaveLength(1);
    expect(text(calls[1]!)).toContain(`at most ${COMPACT_MAX_ELEMENTS} elements`);
    expect(text(calls[1]!)).not.toContain('{"name":"Terp');
  });

  it('bukan JSON → repair meminta satu objek JSON saja', async () => {
    const { provider, calls } = scripted((_req, _s, call) => (call === 0 ? { data: undefined, rawText: 'Maaf, saya tidak bisa.' } : { data: responses[1] }));
    await generateScenes(provider, input({ scenes: sb2 }));
    expect(text(calls[1]!)).toContain('not valid JSON');
  });
});

describe('kegagalan & pembatalan', () => {
  it('error penyedia di tengah repair → adegan cadangan, alasan provider-error', async () => {
    const { provider } = scripted((_req, _s, call) => {
      if (call === 0) return { data: badScene(1) };
      throw new AIError('QUOTA_EXCEEDED', 'kuota habis');
    });
    const [r] = (await generateScenes(provider, input({ scenes: sb2 }))).results;
    expect(r).toMatchObject({ status: 'error', reason: 'provider-error', repairRounds: 0 });
    if (r?.status === 'error') expect(r.error?.code).toBe('QUOTA_EXCEEDED');
  });

  it('error penyedia di ANIMATE → adegan cadangan berstatus error (proyek tetap utuh); adegan lain jadi', async () => {
    const { provider } = scripted((req) => {
      if (sceneIndex(req) === 3) throw new AIError('PROVIDER_UNAVAILABLE', 'down');
      return { data: responses[sceneIndex(req)] };
    });
    const r = await generateScenes(provider, input());
    expect(r.results.map((x) => x.status)).toEqual(['ready', 'ready', 'ready', 'error', 'ready', 'ready']);
    const failed = r.results[3]!;
    if (failed.status !== 'error') throw new Error();
    expect(failed.scene.recipe).toBe('quote-kinetic');
    expect(failed.reason).toBe('provider-error');
  });

  it('dibatalkan saat repair → cancelled tanpa adegan', async () => {
    const controller = new AbortController();
    const { provider } = scripted((_req, signal, call) => {
      if (call === 0) return { data: badScene(1) };
      return new Promise((_res, reject) => {
        signal?.addEventListener('abort', () => reject(new AIError('CANCELLED', 'x')));
        queueMicrotask(() => controller.abort());
      });
    });
    const [r] = (await generateScenes(provider, input({ scenes: sb2 }), { signal: controller.signal })).results;
    expect(r?.status).toBe('cancelled');
  });

  it('dibatalkan sebelum mulai → semua cancelled, tak ada panggilan', async () => {
    const controller = new AbortController();
    controller.abort();
    const { provider, calls } = scripted(() => ({ data: responses[0] }));
    const r = await generateScenes(provider, input(), { signal: controller.signal });
    expect(r.cancelled).toBe(true);
    expect(r.results.every((x) => x.status === 'cancelled')).toBe(true);
    expect(calls).toHaveLength(0);
  });
});

describe('orkestrasi banyak adegan', () => {
  it('satu adegan rusak di antara enam: berurutan, onSceneResult sekali per adegan, usage = semua panggilan', async () => {
    const seen: SceneResult[] = [];
    const { provider, calls } = scripted((req) => {
      const i = sceneIndex(req);
      return { data: i === 2 && !isRepair(req) ? badScene(2) : responses[i], usage: { input: 10, output: 5 } };
    });
    const r = await generateScenes(provider, input({ makeId: (() => { let n = 0; return () => `s${++n}`; })() }), { onSceneResult: (x) => seen.push(x) });
    expect(r.results.map((x) => x.status)).toEqual(Array(6).fill('ready'));
    expect(r.results.map((x) => (x.status === 'ready' ? x.repairRounds : -1))).toEqual([0, 0, 1, 0, 0, 0]);
    expect(r.results.map((x) => x.index)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(seen).toHaveLength(6);
    expect(new Set(seen.map((x) => x.index)).size).toBe(6);
    expect(calls).toHaveLength(7);
    expect(r.usage.input).toBe(70);
    expect(r.usage.output).toBe(35);
    expect(r.cancelled).toBe(false);
  });
});

describe('buildRepairPrompt', () => {
  it('isi: pesan asli → jawaban yang ditolak → masalah (path relatif, pilihan) + perintah JSON lengkap', async () => {
    const { prompt, storyboard, frames } = await scenePromptFor(input(), sb2, 0);
    const bad = badScene(1);
    const outcome = assembleScene({
      data: bad, rawText: JSON.stringify(bad), stopReason: 'end_turn', usage: { input: 1, output: 1 }, model: 'm', provider: 'anthropic',
      project, storyboard, frames, validation: { resolveColor: resolveAnimateColor }, sceneId: 'x', now: new Date(0),
    });
    if (outcome.status !== 'invalid') throw new Error('harus invalid');
    const built = buildRepairPrompt({ scene: prompt, previous: { rawText: outcome.rawText, truncated: false, notJson: false }, issues: outcome.issues, round: 1, maxRounds: 2 });
    expect(built.messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(built.messages[1]!.content).toBe(JSON.stringify(bad));
    const last = built.messages[2]!.content as string;
    expect(last).toContain('/recipe');
    expect(last).toMatch(/pilihan: .*cutaway-diagram/);
    expect(last).toContain('Return the complete corrected scene JSON');
    expect(built.system.at(-1)!.text).toContain('Change ONLY what the listed problems require');
    expect(built.system[0]!.cacheable).toBe(true);
  });
});
