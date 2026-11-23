import { describe, expect, it, vi } from 'vitest';
import { buildRecipeScene, DEFAULT_RECIPE_THEME, makeContext } from '@gerak/themes';
import { AIError } from './errors';
import { assertAnimateContextTokens, computeCompatibility, createProbePng64Base64, probeProviderCapabilities } from './probe';
import type { LLMProvider } from './types';

function makeValidMiniScene() {
  const full = buildRecipeScene(
    'quote-kinetic',
    { quote: 'Halo Dunia' },
    makeContext({ aspect: '16:9', durationInFrames: 90, fps: 30 }),
    { id: 's1', storyboardId: 'sb-1', name: 'Intro' },
  );
  // Ganti token tema ke hex langsung agar valid tanpa ThemeResolver
  const raw = JSON.stringify(full).replace(/\$[a-z0-9-]+/gi, (m) => DEFAULT_RECIPE_THEME.colors[m.slice(1)] ?? '#ffffff');
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  delete parsed['id'];
  delete parsed['storyboardId'];
  delete parsed['generatedBy'];
  delete parsed['validation'];
  return parsed;
}

function makeMockProvider(overrides: Partial<LLMProvider> = {}): LLMProvider {
  const validScene = makeValidMiniScene();

  return {
    id: 'openai-compat',
    capabilities: { streaming: true, structured: 'json_schema', vision: true, webSearch: false, promptCaching: false },
    listModels: vi.fn(async () => [{ id: 'model-a', displayName: 'Model A', contextTokens: 128_000 }]),
    async *stream() {
      yield { type: 'text', text: 'OK' };
      yield { type: 'done', usage: { input: 5, output: 1 }, stopReason: 'end_turn' };
    },
    async *streamStructured() {
      yield { type: 'text', text: '{"ok":true}' };
      yield { type: 'done', usage: { input: 5, output: 1 }, stopReason: 'end_turn' };
    },
    structured: vi.fn(async (req) => {
      if (req.schemaName === 'ProbeCheck') return { data: { ok: true }, rawText: '{"ok":true}', usage: { input: 5, output: 2 }, stopReason: 'end_turn' };
      if (req.schemaName === 'VisionProbe') return { data: { color: 'red' }, rawText: '{"color":"red"}', usage: { input: 10, output: 3 }, stopReason: 'end_turn' };
      return { data: validScene, rawText: JSON.stringify(validScene), usage: { input: 20, output: 50 }, stopReason: 'end_turn' };
    }),
    testKey: vi.fn(async () => ({ ok: true })),
    ...overrides,
  };
}

describe('probeProviderCapabilities & degradasi (T-178)', () => {
  it('menghasilkan PNG 64x64 yang valid (signature PNG + header IHDR 64x64)', () => {
    const buf = Buffer.from(createProbePng64Base64(), 'base64');
    expect(buf.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(buf.readUInt32BE(16)).toBe(64);
    expect(buf.readUInt32BE(20)).toBe(64);
  });

  it('probe penuh: Baik ketika streaming + json_schema + vision + konteks >= 32K + adegan mini valid', async () => {
    const report = await probeProviderCapabilities(makeMockProvider(), { planModel: 'model-a', sceneModel: 'model-a' });
    expect(report.compatibility).toBe('good');
    expect(report.miniScenePassed).toBe(true);
    expect(report.capabilities.streaming).toBe(true);
    expect(report.capabilities.structured).toBe('json_schema');
    expect(report.capabilities.vision).toBe(true);
    expect(report.capabilities.webSearch).toBe(false);
    expect(report.capabilities.contextTokens).toBe(128_000);
  });

  it('tanpa vision -> Cukup + peringatan vision (CRITIC otomatis dimatikan); prompt_only -> Terbatas', async () => {
    const noVision = makeMockProvider({
      structured: vi.fn(async (req) => {
        if (req.schemaName === 'VisionProbe') throw new AIError('BAD_REQUEST', 'no vision');
        if (req.schemaName === 'ProbeCheck') return { data: { ok: true }, rawText: '{"ok":true}', usage: { input: 1, output: 1 }, stopReason: 'end_turn' };
        return {
          data: makeValidMiniScene(),
          rawText: '{}',
          usage: { input: 1, output: 1 },
          stopReason: 'end_turn',
        };
      }),
    });
    const rFair = await probeProviderCapabilities(noVision, { planModel: 'model-a' });
    expect(rFair.capabilities.vision).toBe(false);
    expect(rFair.compatibility).toBe('fair');
    expect(rFair.warnings).toContain('ai.degradation.vision');

    expect(
      computeCompatibility({ streaming: true, structured: 'prompt_only', vision: true, webSearch: false, promptCaching: false }, true),
    ).toBe('limited');
  });

  it('konteks < 32K menolak ANIMATE dengan pesan jelas', () => {
    expect(() => assertAnimateContextTokens({ contextTokens: 16_000 })).toThrow(AIError);
    expect(() => assertAnimateContextTokens({ contextTokens: 32_000 })).not.toThrow();
    expect(() => assertAnimateContextTokens({ contextTokens: undefined })).not.toThrow();
  });
});
