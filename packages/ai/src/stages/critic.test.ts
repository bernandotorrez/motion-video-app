import { describe, expect, it } from 'vitest';
import { validateDocument } from '@gerak/scene-spec';
import { AnthropicProvider } from '../providers/anthropic';
import { createAIFetch } from '../replay/replay';
import type { LLMProvider, StructuredRequest, StructuredResult } from '../providers/types';
import { FIXTURES_DIR } from '../testing/fixturesDir';
import { averageCriticScore, criticFrameNumbers, criticRequest, evaluateScene, runCritic, type CriticOutputData, type CriticRenderFramesFn } from './critic';
import { CRITIC_LOWER_SCORE, CRITIC_PASS, CRITIC_THEME, CRITIC_WEAK_IMPROVE, makeWeakProject, TINY_PNG_BASE64 } from './__fixtures__/criticCase';

function fakeProvider(answers: CriticOutputData[]) {
  const calls: StructuredRequest<unknown>[] = [];
  let i = 0;
  const provider = {
    id: 'anthropic',
    async structured(req: StructuredRequest<unknown>): Promise<StructuredResult> {
      calls.push(req);
      const data = answers[Math.min(i++, answers.length - 1)]!;
      return { data, rawText: JSON.stringify(data), usage: { input: 900, output: 180 }, stopReason: 'end_turn' };
    },
  } as unknown as LLMProvider;
  return { provider, calls };
}

const fakeFrames: CriticRenderFramesFn = async () => [TINY_PNG_BASE64, TINY_PNG_BASE64, TINY_PNG_BASE64];

describe('helper Stage CRITIC', () => {
  it('criticFrameNumbers memilih frame pada 25%, 60%, dan 95%', () => {
    expect(criticFrameNumbers(150)).toEqual([37, 89, 142]);
    expect(criticFrameNumbers(1)).toEqual([0, 0, 0]);
  });

  it('averageCriticScore menghitung rata-rata 5 kriteria dan menjepit ke [1, 5]', () => {
    expect(averageCriticScore({ composition: 4, depth: 3, readability: 5, themeFit: 4, polish: 4 })).toBe(4);
    expect(averageCriticScore({ composition: 0, depth: 10, readability: 3, themeFit: 3, polish: 3 })).toBe(3);

  });

  it('criticRequest mengirim 3 blok gambar PNG dalam pesan user dengan prompt system cacheable', () => {
    const p = makeWeakProject();
    const req = criticRequest({
      scene: p.scenes[0]!,
      theme: CRITIC_THEME,
      framesPngBase64: [TINY_PNG_BASE64, TINY_PNG_BASE64, TINY_PNG_BASE64],
    });
    expect(req.system?.[0]?.cacheable).toBe(true);
    expect(req.effort).toBe('medium');
    expect(req.schemaName).toBe('CriticOutput');
    const parts = req.messages[0]!.content;
    expect(Array.isArray(parts)).toBe(true);
    if (Array.isArray(parts)) {
      const images = parts.filter((x) => x.type === 'image');
      expect(images).toHaveLength(3);
    }
  });
});

describe('runCritic (unit + AC T-152)', () => {
  it('mode off: 0 panggilan LLM dan dokumen tidak berubah', async () => {
    const project = makeWeakProject();
    const { provider, calls } = fakeProvider([CRITIC_WEAK_IMPROVE]);
    const res = await runCritic(provider, { project, theme: CRITIC_THEME, renderFrames: fakeFrames, criticMode: 'off' });
    expect(calls).toHaveLength(0);
    expect(res.results).toEqual([]);
    expect(res.project).toEqual(project);
  });

  it('mode fast: hanya meninjau adegan pembuka dan menerapkan patch perbaikan layer/ambient pada adegan lemah', async () => {
    const project = makeWeakProject();
    const { provider, calls } = fakeProvider([CRITIC_WEAK_IMPROVE]);
    const res = await runCritic(provider, { project, theme: CRITIC_THEME, renderFrames: fakeFrames, criticMode: 'fast' });

    expect(calls).toHaveLength(1);
    expect(res.results).toHaveLength(1);
    expect(res.results[0]).toMatchObject({ sceneId: 's1', patched: true, reverted: false });
    // Skor gerak dihitung dari JSON adegan akhir (bukan dari model) dan selalu 1..5.
    expect(res.results[0]!.motionScore).toBeGreaterThanOrEqual(1);
    expect(res.results[0]!.motionScore).toBeLessThanOrEqual(5);

    const s1 = res.project.scenes[0]!;
    expect(s1.ambient.length).toBe(1);
    expect(s1.elements.some((e) => e.id === 'bg-glow')).toBe(true);
    expect((s1.elements[0] as { style: { size: number } }).style.size).toBe(96);
    expect(validateDocument(res.project, { resolveColor: (c) => (c.startsWith('$') ? '#FFFFFF' : c) }).ok).toBe(true);
  });

  it('mode full (AC T-152): patch yang justru menurunkan skor saat re-evaluasi dibatalkan (reverted)', async () => {
    const project = makeWeakProject();
    // Adegan 1: evaluasi awal lemah (2,8) -> diberi patch -> evaluasi ulang skor turun (2,2) -> BATALKAN patch!
    // Adegan 2: lolos (4,2).
    const { provider, calls } = fakeProvider([CRITIC_WEAK_IMPROVE, CRITIC_LOWER_SCORE, CRITIC_PASS]);
    const renderSizes: number[] = [];
    const spyingRender: CriticRenderFramesFn = async (doc, frames, width) => {
      renderSizes.push(width);
      expect(frames).toHaveLength(3);
      return [TINY_PNG_BASE64, TINY_PNG_BASE64, TINY_PNG_BASE64];
    };

    const res = await runCritic(provider, { project, theme: CRITIC_THEME, renderFrames: spyingRender, criticMode: 'full' });

    expect(calls).toHaveLength(3);
    expect(renderSizes).toEqual([540, 540, 540]);
    expect(res.results[0]).toMatchObject({ sceneId: 's1', patched: false, reverted: true, scoreBefore: 2.8, scoreAfter: 2.2 });
    expect(res.results[1]).toMatchObject({ sceneId: 's2', patched: false, reverted: false, scoreBefore: 4.2 });
    // Adegan 1 kembali persis seperti sebelum patch.
    expect(res.project.scenes[0]).toEqual(project.scenes[0]);
  });

  it('mode full: mempertahankan patch ketika re-evaluasi menaikkan skor (>= sebelum)', async () => {
    const project = makeWeakProject();
    const { provider } = fakeProvider([CRITIC_WEAK_IMPROVE, CRITIC_PASS, CRITIC_PASS]);
    const res = await runCritic(provider, { project, theme: CRITIC_THEME, renderFrames: fakeFrames, criticMode: 'full' });

    expect(res.results[0]).toMatchObject({ sceneId: 's1', patched: true, reverted: false, scoreBefore: 2.8, scoreAfter: 4.2 });
    expect(res.project.scenes[0]!.ambient).toHaveLength(1);
  });

  it('menolak patch yang menarget adegan lain', async () => {
    const project = makeWeakProject();
    const evilPatch: CriticOutputData = {
      ...CRITIC_WEAK_IMPROVE,
      patch: [{ op: 'replace', path: '/scenes/@s2/durationInFrames', valueJson: '90' }],
    };
    const { provider } = fakeProvider([evilPatch]);
    const res = await runCritic(provider, { project, theme: CRITIC_THEME, renderFrames: fakeFrames, criticMode: 'fast' });

    expect(res.results[0]!.patched).toBe(false);
    expect(res.results[0]!.warning).toContain('di luar adegan sasaran');
    expect(res.project.scenes[1]!.durationInFrames).toBe(150);
  });

  it('replay fixture sintetis Stage CRITIC', async () => {
    const fetch = createAIFetch({ mode: 'replay', dir: FIXTURES_DIR, stage: 'critic' });
    const provider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch, retry: { maxAttempts: 1 } });
    const project = makeWeakProject();
    const r = await evaluateScene(provider, {
      scene: project.scenes[0]!,
      theme: CRITIC_THEME,
      framesPngBase64: [TINY_PNG_BASE64, TINY_PNG_BASE64, TINY_PNG_BASE64],
    });
    expect(r.output.verdict).toBe('improve');
    expect(r.output.patch.length).toBeGreaterThan(0);
    expect(r.avgScore).toBeLessThan(3.5);
  });
});
