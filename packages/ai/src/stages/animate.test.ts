import { beforeAll, describe, expect, it, vi } from 'vitest';
import { warmIconSearch } from '../icons/search';
import type { LLMSceneData } from '@gerak/scene-spec';
import { createLibraryIndex } from '../library/search';
import { SAMPLE_LIBRARY } from '../library/__fixtures__/libraryIndex';
import { AIError } from '../providers/errors';
import { AnthropicProvider } from '../providers/anthropic';
import type { LLMProvider, StructuredRequest, StructuredResult } from '../providers/types';
import { createAIFetch } from '../replay/replay';
import { FIXTURES_DIR } from '../testing/fixturesDir';
import { ANIMATE_THEME, animateProject, animateResponses, resolveAnimateColor } from './__fixtures__/animateCase';
import { animate, assembleScene, type AnimateInput, type AnimateOutcome } from './animate';

// Replay memakai pencari ikon bawaan; bangun indeksnya di depan agar tes pertama tidak kena batas waktu saat mesin sibuk.
beforeAll(async () => {
  await warmIconSearch();
}, 60_000);

const failingFetch = vi.fn(async () => {
  throw new Error('jaringan TIDAK boleh dipanggil');
}) as unknown as typeof fetch;

const replayProvider = () =>
  new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: createAIFetch({ mode: 'replay', dir: FIXTURES_DIR, stage: 'animate', baseFetch: failingFetch }) });

const project = animateProject();
const responses = animateResponses(project);
const baseInput = (over: Partial<AnimateInput> = {}): AnimateInput => ({
  project,
  theme: ANIMATE_THEME,
  validation: { resolveColor: resolveAnimateColor },
  findIcons: async () => [],
  ...over,
});
const counterId = () => {
  let n = 0;
  return () => `scene${++n}`;
};
const ok = (o: AnimateOutcome) => {
  if (o.status !== 'ok') throw new Error(`diharapkan ok, dapat ${o.status}`);
  return o;
};

/** Penyedia skrip: jawaban tiap adegan ditentukan dari judul yang ada di pesan user. */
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

const userText = (req: StructuredRequest<unknown>) => {
  const c = req.messages[0]!.content;
  return typeof c === 'string' ? c : c.map((p) => (p.type === 'text' ? p.text : '')).join('');
};
const indexOfScene = (req: StructuredRequest<unknown>) => project.storyboard.findIndex((s) => userText(req).includes(JSON.stringify(s.title)));
const answer = (req: StructuredRequest<unknown>) => ({ data: responses[indexOfScene(req)] });

describe('animate() dengan replay fixture (AC)', () => {
  it('replay 6 adegan → semua valid, berurutan, tanpa jaringan', async () => {
    const ids = counterId();
    const done: number[] = [];
    const r = await animate(replayProvider(), { project, theme: ANIMATE_THEME, validation: { resolveColor: resolveAnimateColor }, makeId: ids }, { onSceneDone: (o) => done.push(o.index) });
    expect(r.outcomes).toHaveLength(6);
    expect(r.cancelled).toBe(false);
    expect(failingFetch).not.toHaveBeenCalled();
    r.outcomes.forEach((o, i) => {
      const s = ok(o);
      expect(s.index).toBe(i);
      expect(s.storyboardId).toBe(project.storyboard[i]!.id);
      expect(s.scene.storyboardId).toBe(project.storyboard[i]!.id);
      expect(s.scene.durationInFrames).toBe(Math.round(project.storyboard[i]!.targetDurationSec * 30));
      expect(s.scene.generatedBy).toMatchObject({ provider: 'anthropic', model: 'claude-sonnet-5-5' });
      expect(s.warnings).toEqual([]);
      expect(s.scene.validation).toBeUndefined();
    });
    expect(new Set(r.outcomes.map((o) => (o.status === 'ok' ? o.scene.id : ''))).size).toBe(6);
    expect([...done].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(r.usage.output).toBeGreaterThan(0);
  });

  it('keluaran identik di dua kali jalan (selain id/waktu yang disuntik)', async () => {
    const run = () => animate(replayProvider(), { project, theme: ANIMATE_THEME, validation: { resolveColor: resolveAnimateColor }, makeId: counterId(), now: () => new Date('2026-11-22T00:00:00Z') }, {});
    expect(await run()).toEqual(await run());
  });
});

describe('animate() — penjadwalan', () => {
  it('adegan pertama berjalan SENDIRIAN (pemanasan cache), lalu sisanya paralel sampai batas konkurensi', async () => {
    let inflight = 0;
    let maxInflight = 0;
    const firstAlone: number[] = [];
    const { provider, calls } = scripted(async (req, _s, call) => {
      inflight++;
      if (call === 0) firstAlone.push(inflight);
      maxInflight = Math.max(maxInflight, inflight);
      await new Promise((r) => setTimeout(r, 15));
      inflight--;
      return answer(req);
    });
    const r = await animate(provider, baseInput({ concurrency: 3 }));
    expect(r.outcomes.every((o) => o.status === 'ok')).toBe(true);
    expect(calls).toHaveLength(6);
    expect(firstAlone).toEqual([1]);
    expect(maxInflight).toBe(3);
  });

  it('konkurensi 1 = berurutan', async () => {
    let inflight = 0;
    let max = 0;
    const { provider } = scripted(async (req) => {
      max = Math.max(max, ++inflight);
      await new Promise((r) => setTimeout(r, 5));
      inflight--;
      return answer(req);
    });
    await animate(provider, baseInput({ concurrency: 1 }));
    expect(max).toBe(1);
  });

  it('blok system IDENTIK untuk semua adegan (agar cache dibagi); pesan user berbeda', async () => {
    const { provider, calls } = scripted((req) => answer(req));
    await animate(provider, baseInput());
    const systems = new Set(calls.map((c) => JSON.stringify(c.system)));
    expect(systems.size).toBe(1);
    expect(calls[0]!.system![0]!.cacheable).toBe(true);
    expect(new Set(calls.map(userText)).size).toBe(6);
  });

  it('model mengikuti mode kualitas dan bisa ditimpa', async () => {
    const a = scripted((req) => answer(req));
    await animate(a.provider, baseInput({ mode: 'economy', scenes: [{ storyboardId: 'sb1' }] }));
    expect(a.calls[0]!.model).toBe('claude-haiku-5-5');
    const b = scripted((req) => answer(req));
    await animate(b.provider, baseInput({ model: 'x/model-saya', scenes: [{ storyboardId: 'sb1' }] }));
    expect(b.calls[0]!.model).toBe('x/model-saya');
  });
});

describe('animate() — pembatalan (AC)', () => {
  it('abort di tengah: yang berjalan dihentikan, yang belum mulai TIDAK PERNAH dikirim', async () => {
    const controller = new AbortController();
    const { provider, calls } = scripted((req, signal, call) => {
      if (call === 0) return answer(req); // pemanasan selesai normal
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new AIError('CANCELLED', 'dibatalkan')));
        if (call === 2) queueMicrotask(() => controller.abort()); // setelah 2 panggilan paralel berjalan
      });
    });
    const r = await animate(provider, baseInput({ concurrency: 2 }), { signal: controller.signal });
    expect(r.cancelled).toBe(true);
    expect(r.outcomes[0]!.status).toBe('ok');
    expect(r.outcomes.slice(1).every((o) => o.status === 'cancelled')).toBe(true);
    expect(calls).toHaveLength(3); // pemanasan + 2 paralel; 3 sisanya tidak dikirim
  });

  it('sudah dibatalkan sebelum mulai → tidak ada panggilan sama sekali', async () => {
    const controller = new AbortController();
    controller.abort();
    const { provider, calls } = scripted((req) => answer(req));
    const r = await animate(provider, baseInput(), { signal: controller.signal });
    expect(calls).toHaveLength(0);
    expect(r.outcomes.map((o) => o.status)).toEqual(Array(6).fill('cancelled'));
  });

  it('onSceneDone dipanggil tepat sekali per adegan, termasuk yang dibatalkan', async () => {
    const controller = new AbortController();
    const seen: string[] = [];
    const { provider } = scripted((req, _s, call) => {
      if (call === 0) {
        queueMicrotask(() => controller.abort());
        return answer(req);
      }
      return answer(req);
    });
    await animate(provider, baseInput(), { signal: controller.signal, onSceneDone: (o) => seen.push(`${o.index}:${o.status}`) });
    expect(seen.map((s) => s.split(':')[0]).sort()).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(new Set(seen.map((s) => s.split(':')[0])).size).toBe(6);
  });
});

describe('animate() — kegagalan terisolasi', () => {
  it('error penyedia di satu adegan → failed; adegan lain tetap jadi', async () => {
    const { provider } = scripted((req) => {
      if (indexOfScene(req) === 2) throw new AIError('RATE_LIMITED', 'terlalu cepat', { retryable: true });
      return answer(req);
    });
    const r = await animate(provider, baseInput());
    const failed = r.outcomes[2]!;
    expect(failed.status).toBe('failed');
    if (failed.status === 'failed') expect(failed.error.code).toBe('RATE_LIMITED');
    expect(r.outcomes.filter((o) => o.status === 'ok')).toHaveLength(5);
  });

  it('error bukan AIError dipetakan ke UNKNOWN', async () => {
    const { provider } = scripted(() => {
      throw new Error('boom');
    });
    const r = await animate(provider, baseInput({ scenes: [{ storyboardId: 'sb1' }] }));
    expect(r.outcomes[0]).toMatchObject({ status: 'failed', error: { code: 'UNKNOWN', message: 'boom' } });
  });

  it('id storyboard tidak ada → failed BAD_REQUEST, tanpa memanggil penyedia', async () => {
    const { provider, calls } = scripted((req) => answer(req));
    const r = await animate(provider, baseInput({ scenes: [{ storyboardId: 'tidak-ada' }] }));
    expect(r.outcomes[0]).toMatchObject({ status: 'failed', error: { code: 'BAD_REQUEST' } });
    expect(calls).toHaveLength(0);
  });

  it('tanpa adegan → hasil kosong', async () => {
    const empty = { ...project, storyboard: [] };
    const { provider, calls } = scripted((req) => answer(req));
    const r = await animate(provider, baseInput({ project: empty }));
    expect(r.outcomes).toEqual([]);
    expect(calls).toHaveLength(0);
  });
});

describe('keluaran tidak valid (bahan REPAIR)', () => {
  const assemble = (over: Partial<Parameters<typeof assembleScene>[0]>) =>
    assembleScene({
      data: responses[0],
      rawText: JSON.stringify(responses[0]),
      stopReason: 'end_turn',
      usage: { input: 10, output: 20 },
      model: 'claude-sonnet-5-5',
      provider: 'anthropic',
      project,
      storyboard: project.storyboard[0]!,
      frames: Math.round(project.storyboard[0]!.targetDurationSec * 30),
      validation: { resolveColor: resolveAnimateColor },
      sceneId: 'sc1',
      now: new Date('2026-11-22T00:00:00Z'),
      ...over,
    });

  it('bukan JSON → invalid dengan isu output/not-json', () => {
    const r = assemble({ data: undefined, rawText: 'maaf, tidak bisa' });
    expect(r.status).toBe('invalid');
    if (r.status === 'invalid') {
      expect(r.issues[0]?.rule).toBe('output/not-json');
      expect(r.rawText).toBe('maaf, tidak bisa');
    }
  });

  it('terpotong (max_tokens) → invalid + truncated, bukan dicoba di-parse', () => {
    const r = assemble({ stopReason: 'max_tokens' });
    expect(r).toMatchObject({ status: 'invalid', truncated: true });
  });

  it('skema salah → isu dengan path relatif terhadap adegan (tanpa /scenes/0)', () => {
    const bad = { ...(responses[0] as object), recipe: 'tidak-ada', unknownField: 1 } as unknown;
    const r = assemble({ data: bad });
    expect(r.status).toBe('invalid');
    if (r.status === 'invalid') {
      expect(r.issues.some((i) => i.path === '/recipe')).toBe(true);
      expect(r.issues.every((i) => !i.path.startsWith('/scenes'))).toBe(true);
      expect(r.raw).toBe(bad);
    }
  });

  it('error semantik (id elemen ganda) → invalid; path & idPath relatif', () => {
    const scene = structuredClone(responses[0]) as LLMSceneData;
    scene.elements[1] = { ...scene.elements[1]!, id: scene.elements[0]!.id } as never;
    const r = assemble({ data: scene });
    expect(r.status).toBe('invalid');
    if (r.status === 'invalid') {
      expect(r.issues.length).toBeGreaterThan(0);
      expect(r.issues.every((i) => !i.path.startsWith('/scenes/0') && !i.idPath.startsWith('/scenes/@'))).toBe(true);
    }
  });

  it('usage tetap dilaporkan untuk keluaran invalid (biaya tetap terjadi)', () => {
    expect(assemble({ data: undefined }).usage).toEqual({ input: 10, output: 20 });
  });

  it('durasi dari AI diganti ke durasi yang diminta dan dicatat sebagai peringatan', () => {
    const r = assemble({ data: { ...(responses[0] as object), durationInFrames: 999 } });
    expect(r.status).toBe('ok');
    if (r.status === 'ok') {
      expect(r.scene.durationInFrames).toBe(120);
      expect(r.scene.validation?.warnings[0]).toMatch(/999/);
    }
  });

  it('integrasi: adegan invalid tidak menghentikan adegan lain', async () => {
    const { provider } = scripted((req) => (indexOfScene(req) === 1 ? { data: { bukan: 'adegan' } } : answer(req)));
    const r = await animate(provider, baseInput());
    expect(r.outcomes[1]!.status).toBe('invalid');
    expect(r.outcomes.filter((o) => o.status === 'ok')).toHaveLength(5);
    expect(r.usage.input).toBe(600); // semua 6 panggilan dihitung
  });
});

describe('konteks prompt per adegan', () => {
  it('adegan tengah memuat ringkasan sebelum & sesudah; adegan pertama/terakhir menyebut "none"', async () => {
    const { provider, calls } = scripted((req) => answer(req));
    await animate(provider, baseInput());
    const byIndex = (i: number) => userText(calls.find((c) => indexOfScene(c) === i)!);
    expect(byIndex(2)).toContain(project.storyboard[1]!.title);
    expect(byIndex(2)).toContain(project.storyboard[3]!.title);
    expect(byIndex(0)).toContain('none: first scene');
    expect(byIndex(5)).toContain('none: last scene');
  });

  it('Regenerate satu adegan tetap mendapat konteks tetangga menurut urutan storyboard', async () => {
    const { provider, calls } = scripted((req) => answer(req));
    await animate(provider, baseInput({ scenes: [{ storyboardId: 'sb4' }] }));
    expect(calls).toHaveLength(1);
    expect(userText(calls[0]!)).toContain(project.storyboard[2]!.title);
    expect(userText(calls[0]!)).toContain(project.storyboard[4]!.title);
    expect(userText(calls[0]!)).toContain('SCENE 4/6');
  });

  it('durasi & word timing dari spesifikasi dipakai (mis. durasi voiceover)', async () => {
    const { provider, calls } = scripted((req) => answer(req));
    await animate(provider, baseInput({ scenes: [{ storyboardId: 'sb1', durationInFrames: 200, wordTimings: [{ word: 'Pernahkah', frame: 5 }, { word: 'kamu', frame: 20 }] }] }));
    expect(userText(calls[0]!)).toContain('200 frames');
    expect(userText(calls[0]!)).toContain('Pernahkah@5 kamu@20');
  });

  it('kandidat ikon (lokal) dan pustaka (terfilter tema) masuk ke prompt; pustaka tema lain tidak bocor', async () => {
    const withBoat = { ...project, storyboard: project.storyboard.map((s, i) => (i === 0 ? { ...s, visualIntent: 'a little sailboat on the sea' } : s)) };
    const { provider, calls } = scripted((req) => answer(req));
    await animate(provider, baseInput({ project: withBoat, scenes: [{ storyboardId: 'sb1' }], library: createLibraryIndex(SAMPLE_LIBRARY), findIcons: async () => ['phosphor/boat', 'phosphor/sailboat'] }));
    const text = userText(calls[0]!);
    expect(text).toContain('kids/sailboat');
    expect(text).not.toContain('cine/jong-ship');
    expect(text).toContain('phosphor/sailboat');
  });
});
