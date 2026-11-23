import { describe, expect, it } from 'vitest';
import type { LLMProvider } from '../providers/types';
import { ANIMATE_THEME, animateProject, animateResponses, resolveAnimateColor } from './__fixtures__/animateCase';
import { generateSceneVariations, improvePromptAndTitle, suggestHooks } from './assist';

function makeMockProvider(): { provider: LLMProvider; modelsSeen: string[] } {
  const modelsSeen: string[] = [];
  const project = animateProject();
  const sampleResponses = animateResponses(project);

  const provider: LLMProvider = {
    id: 'anthropic',
    capabilities: { streaming: true, structured: 'json_schema', vision: true, webSearch: false, promptCaching: true },
    async listModels() {
      return [];
    },
    async testKey() {
      return { ok: true };
    },
    async *stream() {
      yield { type: 'done' as const, usage: { input: 0, output: 0 }, stopReason: 'end_turn' as const };
    },
    async *streamStructured() {
      yield { type: 'done' as const, usage: { input: 0, output: 0 }, stopReason: 'end_turn' as const };
    },
    async structured(req) {
      modelsSeen.push(req.model);
      if (req.schemaName === 'PromptAssistOutput') {
        const data = {
          improvedBrief: 'Tahukah kamu? Kerajaan Sriwijaya menguasai jalur laut Nusantara selama 4 abad. Jelaskan 3 kuncinya.',
          suggestedTitle: '3 Rahasia Kejayaan Sriwijaya',
          rationales: ['Pembuka pertanyaan memicu rasa ingin tahu dalam 3 detik pertama.'],
        };
        return {
          data,
          rawText: JSON.stringify(data),
          usage: { input: 50, output: 40 },
          stopReason: 'end_turn',
        };
      }
      if (req.schemaName === 'HookSuggestOutput') {
        const data = {
          score: 84,
          feedback: 'Cukup baik, tetapi bisa dibuka dengan fakta mengejutkan di 3 detik awal.',
          alternatives: [
            'Hampir semua peta kuno mencatat nama kerajaan maritim ini!',
            'Tanpa armada modern, bagaimana Sriwijaya menguasai Selat Malaka?',
            '3 bukti kejayaan maritim Indonesia yang jarang dibahas.',
          ],
        };
        return {
          data,
          rawText: JSON.stringify(data),
          usage: { input: 45, output: 45 },
          stopReason: 'end_turn',
        };
      }
      const data = sampleResponses[0]!;
      return {
        data,
        rawText: JSON.stringify(data),
        usage: { input: 120, output: 80 },
        stopReason: 'end_turn',
      };
    },
  };
  return { provider, modelsSeen };
}

describe('M6 AI Assistants: improvePrompt, suggestHooks, generateSceneVariations (T-079, T-080, T-169)', () => {
  it('T-080 & T-169: improvePromptAndTitle dan suggestHooks memakai model light dan mengembalikan struktur valid', async () => {
    const { provider, modelsSeen } = makeMockProvider();
    const improved = await improvePromptAndTitle(provider, {
      brief: 'Ceritakan sejarah Sriwijaya',
      language: 'id',
      formatPreset: 'myth-vs-fact',
    });
    expect(improved.result.suggestedTitle).toBe('3 Rahasia Kejayaan Sriwijaya');
    expect(modelsSeen[0]).toContain('haiku');

    const hooks = await suggestHooks(provider, {
      narration: 'Kerajaan Sriwijaya berdiri abad ke-7.',
      topic: 'Sriwijaya',
      language: 'id',
    });
    expect(hooks.result.score).toBe(84);
    expect(hooks.result.alternatives).toHaveLength(3);
  });

  it('T-079: generateSceneVariations menghasilkan 3 variasi adegan tervalidasi untuk 1 adegan storyboard', async () => {
    const { provider } = makeMockProvider();
    const project = animateProject();
    const sbId = project.storyboard[0]!.id;
    const out = await generateSceneVariations(provider, {
      project,
      storyboardId: sbId,
      theme: ANIMATE_THEME,
      validation: { resolveColor: resolveAnimateColor },
    });
    expect(out.variations).toHaveLength(3);
    expect(out.variations.map((v) => v.label)).toEqual(['Fokus Tipografi', 'Kartu Terbagi', 'Urutan Dinamis']);
    expect(out.variations.every((v) => v.scene.storyboardId === sbId)).toBe(true);
  });
});
